create table public.accounting_document_expense_posts (
  entity_key text not null,
  document_id uuid primary key references public.accounting_documents(id),
  document_identity text not null,
  entry_id uuid not null unique,
  payment_mode text not null check(payment_mode in ('bank','payable')),
  evidence text not null check(char_length(btrim(evidence)) between 5 and 500),
  unique(entity_key,document_identity),
  foreign key(entity_key,entry_id) references public.accounting_journal_entries(entity_key,id)
);
alter table public.accounting_document_expense_posts enable row level security;
revoke all on public.accounting_document_expense_posts from public,anon,authenticated,service_role;
grant select,insert on public.accounting_document_expense_posts to service_role;

create function public.itbmo_document_expense(
  p_entity text,p_profile uuid,p_document uuid,p_post boolean default false,
  p_account text default null,p_mode text default null,p_evidence text default null
) returns jsonb
language plpgsql security invoker set search_path = '' as $$
declare
  doc public.accounting_documents%rowtype;
  settings public.accounting_opening_settings%rowtype;
  entry uuid;
  source_identity text;
  allowed_accounts jsonb;
  contra text;
  proposal jsonb;
  gate text := 'ready';
begin
  if p_entity is distinct from 'itbmo-cr' or p_post is null or not exists (
    select 1 from public.accounting_entity_memberships m join public.accounting_members a using(profile_id)
    join public.profiles p on p.id=m.profile_id
    where m.entity_key=p_entity and m.profile_id=p_profile and (not p_post or m.can_edit)
      and a.enabled and p.email_verified and p.account_status='active'
  ) then return jsonb_build_object('status','forbidden'); end if;
  select id into doc.id from public.accounting_documents where id=p_document and entity_key=p_entity;
  if not found then return jsonb_build_object('status','missing'); end if;
  select entry_id into entry from public.accounting_document_expense_posts where entity_key=p_entity and document_id=p_document;
  if found then return jsonb_build_object('status','posted','entry_id',entry); end if;
  select * into strict doc from public.accounting_documents where id=p_document and entity_key=p_entity;
  if not doc.ready or doc.direction<>'expense' or doc.document_kind not in ('invoice','receipt')
    or doc.total is null or doc.total<=0 or doc.total>=10000000000000 or doc.total<>trunc(doc.total,2)
    then return jsonb_build_object('status','ineligible'); end if;
  if coalesce(doc.tax,0)>0 and doc.vat_treatment not in ('ineligible','not_applicable')
    then return jsonb_build_object('status','tax_review'); end if;
  if doc.subtotal is not null and doc.subtotal+coalesce(doc.tax,0)<>doc.total
    then return jsonb_build_object('status','amount_review'); end if;
  source_identity:=case when doc.document_key is not null then 'key:'||doc.document_key
    when nullif(btrim(doc.document_number),'') is not null then jsonb_build_array(
      lower(coalesce(nullif(btrim(doc.issuer_id),''),btrim(doc.issuer))),lower(btrim(doc.document_number)))::text end;
  if source_identity is null then return jsonb_build_object('status','reference_missing'); end if;
  if p_post then perform pg_advisory_xact_lock(hashtextextended(p_entity||':expense:'||source_identity,0)); end if;
  select entry_id into entry from public.accounting_document_expense_posts where entity_key=p_entity and document_identity=source_identity;
  if found then
    if exists(select 1 from public.accounting_document_expense_posts where entity_key=p_entity and document_id=p_document)
      then return jsonb_build_object('status','posted','entry_id',entry); end if;
    return jsonb_build_object('status','conflict');
  end if;

  select * into settings from public.accounting_opening_settings where entity_key=p_entity;
  if not found or not exists(select 1 from public.accounting_journal_entries where entity_key=p_entity and opening_batch_id is not null)
    then gate:='opening_pending';
  elsif doc.currency<>settings.functional_currency or doc.issue_date<=settings.cutoff_date
    then gate:='basis_pending';
  elsif (select blocked from public.accounting_period_events where entity_key=p_entity
    and period_start=date_trunc('month',doc.issue_date::timestamp)::date order by version desc limit 1)
    then gate:='period_blocked';
  end if;
  if p_account is null and not p_post then
    select coalesce(jsonb_agg(jsonb_build_object('code',code,'name',name) order by code),'[]'::jsonb) into allowed_accounts
    from public.accounting_chart_accounts where entity_key=p_entity and postable and account_type in ('expense','cost')
    and code not in ('5100','5300','6500','6600');
    return jsonb_build_object('status','select','accounts',allowed_accounts,'date',doc.issue_date,
      'currency',doc.currency,'total',doc.total::numeric(15,2)::text,'posting_status',gate);
  end if;
  if p_account is null or not coalesce(p_mode in ('bank','payable'),false)
    or coalesce(char_length(btrim(p_evidence)),0) not between 5 and 500 then return jsonb_build_object('status','invalid'); end if;
  if gate<>'ready' then return jsonb_build_object('status',gate); end if;
  if not exists(select 1 from public.accounting_chart_accounts where entity_key=p_entity and code=p_account
    and postable and account_type in ('expense','cost') and code not in ('5100','5300','6500','6600'))
    then return jsonb_build_object('status','invalid'); end if;
  contra:=case when p_mode='bank' then '1100' else '2100' end;
  select jsonb_agg(jsonb_build_object('code',code,'name',name,
    'debit',(case when code=p_account then doc.total else 0 end)::numeric(15,2)::text,
    'credit',(case when code=contra then doc.total else 0 end)::numeric(15,2)::text) order by code) into proposal
    from public.accounting_chart_accounts where entity_key=p_entity and postable and code in (p_account,contra);
  if coalesce(jsonb_array_length(proposal),0)<>2 then return jsonb_build_object('status','accounts_missing'); end if;
  if not p_post then return jsonb_build_object('status','preview','date',doc.issue_date,'currency',doc.currency,'lines',proposal); end if;
  insert into public.accounting_journal_entries(entity_key,entry_date,currency,line_count,total,posted_by)
    values(p_entity,doc.issue_date,doc.currency,2,doc.total,p_profile) returning id into entry;
  insert into public.accounting_journal_lines(entity_key,entry_id,code,debit,credit)
    select p_entity,entry,l.code,l.debit,l.credit from jsonb_to_recordset(proposal) as l(code text,debit numeric,credit numeric);
  insert into public.accounting_document_expense_posts(entity_key,document_id,document_identity,entry_id,payment_mode,evidence)
    values(p_entity,p_document,source_identity,entry,p_mode,btrim(p_evidence));
  return jsonb_build_object('status','posted','entry_id',entry);
end;
$$;
revoke all on function public.itbmo_document_expense(text,uuid,uuid,boolean,text,text,text) from public,anon,authenticated;
grant execute on function public.itbmo_document_expense(text,uuid,uuid,boolean,text,text,text) to service_role;

create table public.accounting_bank_match_members (
  entity_key text not null, bank_account text not null, currency text not null, reference text not null,
  entry_id uuid not null, active boolean not null default true,
  primary key(entity_key,bank_account,currency,reference,entry_id),
  foreign key(entity_key,bank_account,currency,reference)
    references public.accounting_bank_journal_matches(entity_key,bank_account,currency,reference),
  foreign key(entity_key,entry_id) references public.accounting_journal_entries(entity_key,id)
);
create unique index accounting_bank_member_active_entry on public.accounting_bank_match_members(entry_id) where active;
alter table public.accounting_bank_match_members enable row level security;
revoke all on public.accounting_bank_match_members from public,anon,authenticated,service_role;
grant select,insert,update(active) on public.accounting_bank_match_members to service_role;

create function public.itbmo_bank_line_review_v2(
  p_entity text,p_profile uuid,p_account text,p_currency text,p_reference text,
  p_action text default 'inspect',p_revision integer default null,p_date date default null,p_amount text default null,
  p_entry uuid default null,p_reason text default null,p_entries uuid[] default null
) returns jsonb
language plpgsql security invoker set search_path = '' as $$
declare
  member_edit boolean;
  line public.accounting_bank_statement_lines%rowtype;
  linked uuid;
  linked_entries uuid[];
  chosen uuid[];
  candidate_count integer;
  candidate_amount numeric;
  new_link uuid;
  new_date date;
  new_amount numeric;
  new_excluded boolean;
  revision integer;
  prior jsonb;
  next jsonb;
  history jsonb;
  candidates jsonb;
begin
  select m.can_edit into member_edit from public.accounting_entity_memberships m
    join public.accounting_members a using(profile_id) join public.profiles p on p.id=m.profile_id
    where m.entity_key=p_entity and m.profile_id=p_profile and a.enabled and p.email_verified and p.account_status='active';
  if p_entity is distinct from 'itbmo-cr' or not found or
    (p_action is distinct from 'inspect' and member_edit is distinct from true)
    then return jsonb_build_object('status','forbidden'); end if;
  if not coalesce(p_action in ('inspect','correct','exclude','restore','link','unlink'),false)
    or not coalesce(p_account ~ '^[A-Z0-9-]{3,40}$' and p_currency ~ '^[A-Z]{3}$' and p_reference ~ '^[A-Z0-9/_-]{3,80}$',false)
    or (p_action<>'inspect' and (p_revision is null or coalesce(char_length(btrim(p_reason)),0) not between 5 and 500))
    then return jsonb_build_object('status','invalid'); end if;

  if p_action<>'inspect' then
    perform pg_advisory_xact_lock(hashtextextended(p_entity||':'||p_account||':'||p_currency||':bank-csv',0));
  end if;
  select * into line from public.accounting_bank_statement_lines
    where entity_key=p_entity and bank_account=p_account and currency=p_currency and reference=p_reference;
  if not found then return jsonb_build_object('status','missing'); end if;
  select entry_id into linked from public.accounting_bank_journal_matches
    where entity_key=p_entity and bank_account=p_account and currency=p_currency and reference=p_reference and active;
  if linked is not null then
    select array_prepend(linked,coalesce(array_agg(m.entry_id order by m.entry_id),'{}'::uuid[])) into linked_entries
    from public.accounting_bank_match_members m where m.entity_key=p_entity and m.bank_account=p_account
      and m.currency=p_currency and m.reference=p_reference and m.active;
  end if;
  if p_action='inspect' then
    select coalesce(jsonb_agg(to_jsonb(h) order by h.revision desc),'[]'::jsonb) into history
      from (select e.revision,e.action,e.previous_state,e.new_state,e.reason,e.recorded_at,
          concat_ws(' ',p.first_name,p.last_name) as author
        from public.accounting_bank_line_events e join public.profiles p on p.id=e.recorded_by
        where e.entity_key=p_entity and e.bank_account=p_account and e.currency=p_currency and e.reference=p_reference
        order by e.revision desc limit 25) h;
    if not line.excluded and linked is null and not exists(select 1 from public.accounting_paypal_bank_transfers
      where entity_key=p_entity and bank_account=p_account and bank_reference=p_reference) then
      select coalesce(jsonb_agg(to_jsonb(c) order by c.id),'[]'::jsonb) into candidates from (
        select e.id,e.entry_date,(l.debit-l.credit)::text as amount
        from public.accounting_journal_entries e join public.accounting_journal_lines l on l.entity_key=e.entity_key and l.entry_id=e.id
        where e.entity_key=p_entity and e.currency=p_currency and e.entry_date=line.booked_on and e.opening_batch_id is null
          and l.code='1100' and sign(l.debit-l.credit)=sign(line.amount) and abs(l.debit-l.credit)<=abs(line.amount)
          and not exists(select 1 from public.accounting_paypal_bank_transfers t where t.deposit_id=e.id)
          and not exists(select 1 from public.accounting_bank_journal_matches m where m.entry_id=e.id and m.active)
          and not exists(select 1 from public.accounting_bank_match_members m where m.entry_id=e.id and m.active)
        order by (l.debit-l.credit=line.amount) desc,e.id limit 50
      ) c;
    end if;
    return jsonb_build_object('status','detail','history',history,'candidates',coalesce(candidates,'[]'::jsonb),
      'revision',line.revision,'date',line.booked_on,'amount',line.amount::text,'excluded',line.excluded,'linked',linked,'linked_entries',linked_entries);
  end if;
  if line.revision<>p_revision then return jsonb_build_object('status','conflict'); end if;
  new_link:=linked;
  new_date:=line.booked_on;
  new_amount:=line.amount;
  new_excluded:=line.excluded;
  case p_action
    when 'correct' then
      if linked is not null or line.excluded then return jsonb_build_object('status','unlink_first'); end if;
      if p_date is null or date_trunc('month',p_date::timestamp)<>date_trunc('month',line.booked_on::timestamp)
        or not coalesce(p_amount ~ '^-?[0-9]{1,13}([.][0-9]{1,2})?$',false)
        then return jsonb_build_object('status','invalid'); end if;
      new_amount:=p_amount::numeric;
      new_date:=p_date;
      if new_amount=0 or (new_date,new_amount)=(line.booked_on,line.amount)
        then return jsonb_build_object('status','invalid'); end if;
    when 'exclude' then
      if linked is not null or line.excluded then return jsonb_build_object('status','unlink_first'); end if;
      new_excluded:=true;
    when 'restore' then
      if not line.excluded then return jsonb_build_object('status','invalid'); end if;
      new_excluded:=false;
    when 'link' then
      perform pg_advisory_xact_lock(hashtextextended(p_entity||':paypal-bank',0));
      chosen:=coalesce(p_entries,case when p_entry is not null then array[p_entry] end);
      if linked is not null or line.excluded or coalesce(cardinality(chosen),0) not between 1 and 10
        or exists(select 1 from public.accounting_paypal_bank_transfers
          where entity_key=p_entity and bank_account=p_account and bank_reference=p_reference)
        then return jsonb_build_object('status','unavailable'); end if;
      select count(*),sum(l.debit-l.credit) into candidate_count,candidate_amount
      from public.accounting_journal_entries e join public.accounting_journal_lines l on l.entity_key=e.entity_key and l.entry_id=e.id
      where e.id=any(chosen) and e.entity_key=p_entity and e.currency=p_currency and e.entry_date=line.booked_on
        and e.opening_batch_id is null and l.code='1100' and sign(l.debit-l.credit)=sign(line.amount)
        and not exists(select 1 from public.accounting_paypal_bank_transfers t where t.deposit_id=e.id)
        and not exists(select 1 from public.accounting_bank_journal_matches m where m.entry_id=e.id and m.active)
        and not exists(select 1 from public.accounting_bank_match_members m where m.entry_id=e.id and m.active);
      if candidate_count<>cardinality(chosen) or candidate_amount is distinct from line.amount
        then return jsonb_build_object('status','unavailable'); end if;
      new_link:=chosen[1];
      insert into public.accounting_bank_journal_matches(entity_key,bank_account,currency,reference,entry_id,active)
        values(p_entity,p_account,p_currency,p_reference,new_link,true)
        on conflict(entity_key,bank_account,currency,reference)
        do update set entry_id=excluded.entry_id,active=true where not accounting_bank_journal_matches.active;
      if not found then return jsonb_build_object('status','unavailable'); end if;
      insert into public.accounting_bank_match_members(entity_key,bank_account,currency,reference,entry_id,active)
        select p_entity,p_account,p_currency,p_reference,member,true from unnest(chosen[2:]) member
        on conflict(entity_key,bank_account,currency,reference,entry_id) do update set active=true;
    when 'unlink' then
      if linked is null then return jsonb_build_object('status','invalid'); end if;
      update public.accounting_bank_journal_matches set active=false where entity_key=p_entity and bank_account=p_account
        and currency=p_currency and reference=p_reference;
      update public.accounting_bank_match_members set active=false where entity_key=p_entity and bank_account=p_account
        and currency=p_currency and reference=p_reference and active;
      new_link:=null;
  end case;
  revision:=line.revision+1;
  prior:=jsonb_build_object('date',line.booked_on,'amount',line.amount::text,'excluded',line.excluded,'linked',linked);
  next:=jsonb_build_object('date',new_date,'amount',new_amount::numeric(15,2)::text,'excluded',new_excluded,'linked',new_link,
    'linked_entries',case when p_action='link' then chosen when p_action<>'unlink' then linked_entries end);
  update public.accounting_bank_statement_lines set booked_on=new_date,amount=new_amount,revision=line.revision+1,excluded=new_excluded
    where entity_key=p_entity and bank_account=p_account and currency=p_currency and reference=p_reference;
  insert into public.accounting_bank_line_events(entity_key,bank_account,currency,reference,revision,action,
    previous_state,new_state,reason,recorded_by)
    values(p_entity,p_account,p_currency,p_reference,revision,p_action,prior,next,btrim(p_reason),p_profile);
  return jsonb_build_object('status','saved');
end;
$$;

revoke all on function public.itbmo_bank_line_review_v2(text,uuid,text,text,text,text,integer,date,text,uuid,text,uuid[]) from public,anon,authenticated;
grant execute on function public.itbmo_bank_line_review_v2(text,uuid,text,text,text,text,integer,date,text,uuid,text,uuid[]) to service_role;

create or replace function public.itbmo_bank_line_review(
  p_entity text,p_profile uuid,p_account text,p_currency text,p_reference text,
  p_action text default 'inspect',p_revision integer default null,p_date date default null,p_amount text default null,
  p_entry uuid default null,p_reason text default null
) returns jsonb language sql security invoker set search_path = '' as $$
  select public.itbmo_bank_line_review_v2(p_entity,p_profile,p_account,p_currency,p_reference,
    p_action,p_revision,p_date,p_amount,p_entry,p_reason);
$$;

create or replace function public.itbmo_bank_statement(
  p_entity text,p_profile uuid,p_account text,p_currency text,p_month date,p_rows jsonb default null,
  p_opening text default null,p_closing text default null,p_evidence text default null,p_offset integer default 0
) returns jsonb
language plpgsql security invoker set search_path = '' as $$
declare
  member_edit boolean;
  month_end date;
  line_count integer;
  unique_count integer;
  valid_count integer;
  inserted integer;
  opening_value numeric;
  closing_value numeric;
  check_row public.accounting_bank_month_checks%rowtype;
  statement_net numeric;
  result jsonb;
  decimal_pattern constant text := '^-?[0-9]{1,13}([.][0-9]{1,2})?$';
begin
  select m.can_edit into member_edit from public.accounting_entity_memberships m
    join public.accounting_members a using(profile_id) join public.profiles p on p.id=m.profile_id
    where m.entity_key=p_entity and m.profile_id=p_profile and a.enabled and p.email_verified and p.account_status='active';
  if p_entity is distinct from 'itbmo-cr' or not found or
    ((p_rows is not null or p_evidence is not null) and member_edit is distinct from true)
    then return jsonb_build_object('status','forbidden'); end if;
  if p_account is null or p_account !~ '^[A-Z0-9-]{3,40}$' or p_month is null or extract(day from p_month)<>1
    or p_month<date '1900-01-01' or p_month>=date '2200-01-01'
    or p_offset is null or p_offset<0 or p_offset>100000
    or not exists(select 1 from public.accounting_entity_currencies where entity_key=p_entity and currency=p_currency)
    then return jsonb_build_object('status','invalid'); end if;
  month_end:=(p_month+interval '1 month')::date;

  if p_rows is not null then
    if jsonb_typeof(p_rows)<>'array' then return jsonb_build_object('status','invalid'); end if;
    line_count:=jsonb_array_length(p_rows);
    if line_count not between 1 and 500 then return jsonb_build_object('status','invalid'); end if;
    select count(*),count(distinct l.reference) into valid_count,unique_count
    from jsonb_to_recordset(p_rows) as l(reference text,booked_on date,amount text)
    where l.reference ~ '^[A-Z0-9/_-]{3,80}$' and l.booked_on>=p_month and l.booked_on<month_end
    and case when l.amount ~ decimal_pattern then l.amount::numeric<>0 else false end;
    if valid_count<>line_count or unique_count<>line_count then return jsonb_build_object('status','invalid'); end if;

    perform pg_advisory_xact_lock(hashtextextended(p_entity||':'||p_account||':'||p_currency||':bank-csv',0));
    if exists(
      select 1 from jsonb_to_recordset(p_rows) as l(reference text,booked_on date,amount numeric)
      join public.accounting_bank_statement_lines s on s.entity_key=p_entity and s.bank_account=p_account
        and s.currency=p_currency and s.reference=l.reference
      where (s.booked_on,s.amount) is distinct from (l.booked_on,l.amount)
    ) then return jsonb_build_object('status','conflict'); end if;
    insert into public.accounting_bank_statement_lines(entity_key,bank_account,currency,reference,booked_on,amount,imported_by)
      select p_entity,p_account,p_currency,l.reference,l.booked_on,l.amount,p_profile
      from jsonb_to_recordset(p_rows) as l(reference text,booked_on date,amount numeric)
      on conflict do nothing;
    get diagnostics inserted=row_count;
    return jsonb_build_object('status','imported','inserted',inserted,'duplicates',line_count-inserted);
  end if;

  if p_evidence is not null then
    if p_opening is null or p_opening !~ decimal_pattern or p_closing is null or p_closing !~ decimal_pattern
      or char_length(btrim(p_evidence)) not between 5 and 500 then return jsonb_build_object('status','invalid'); end if;
    opening_value:=p_opening::numeric;
    closing_value:=p_closing::numeric;
    perform pg_advisory_xact_lock(hashtextextended(p_entity||':'||p_account||':'||p_currency||':bank-csv',0));
    select * into check_row from public.accounting_bank_month_checks
      where entity_key=p_entity and bank_account=p_account and currency=p_currency and period_start=p_month
      order by revision desc limit 1;
    if not found or (check_row.opening_balance,check_row.closing_balance,check_row.evidence)
      is distinct from (opening_value,closing_value,btrim(p_evidence)) then
      insert into public.accounting_bank_month_checks(entity_key,bank_account,currency,period_start,revision,
        opening_balance,closing_balance,evidence,reviewed_by)
      values(p_entity,p_account,p_currency,p_month,coalesce(check_row.revision,0)+1,opening_value,closing_value,btrim(p_evidence),p_profile);
    end if;
    return jsonb_build_object('status','saved');
  end if;

  select * into check_row from public.accounting_bank_month_checks
    where entity_key=p_entity and bank_account=p_account and currency=p_currency and period_start=p_month
    order by revision desc limit 1;
  with transfers as (
    select t.bank_reference,t.bank_amount,j.currency,j.entry_date,t.paypal_reference,t.deposit_id
    from public.accounting_paypal_bank_transfers t
    join public.accounting_journal_entries j on j.entity_key=t.entity_key and j.id=t.deposit_id
    where t.entity_key=p_entity and t.bank_account=p_account
  ), bank as (
    select s.reference,s.booked_on,case when not s.excluded then s.amount end as amount,
      coalesce(t.entry_date,j.entry_date) as entry_date,coalesce(t.bank_amount,grouped.amount) as bank_amount,
      coalesce(t.currency,j.currency) as ledger_currency,coalesce(t.deposit_id,j.id) as deposit_id,t.paypal_reference,
      s.amount as statement_amount,s.revision,m.entry_id is not null as manual_match,grouped.entries as matched_entries,
      case when s.excluded then 'excluded' when m.entry_id is not null then 'matched'
        when t.deposit_id is null then 'bank_pending'
        when (s.booked_on,s.amount,s.currency)=(t.entry_date,t.bank_amount,t.currency) then 'matched'
        else 'difference' end as state
    from public.accounting_bank_statement_lines s left join transfers t on t.bank_reference=s.reference
    left join public.accounting_bank_journal_matches m on m.entity_key=s.entity_key and m.bank_account=s.bank_account and m.currency=s.currency and m.reference=s.reference and m.active
    left join public.accounting_journal_entries j on j.id=m.entry_id and j.entity_key=s.entity_key
    left join lateral (
      select sum(l.debit-l.credit) as amount,array_agg(l.entry_id order by l.entry_id) as entries
      from public.accounting_journal_lines l
      where l.entity_key=s.entity_key and l.code='1100' and (
        l.entry_id=m.entry_id or exists(
          select 1 from public.accounting_bank_match_members x where x.entity_key=s.entity_key and x.bank_account=s.bank_account
            and x.currency=s.currency and x.reference=s.reference and x.active and x.entry_id=l.entry_id))
    ) grouped on m.entry_id is not null
    where s.entity_key=p_entity and s.bank_account=p_account and s.currency=p_currency and s.booked_on>=p_month and s.booked_on<month_end
  ), pending_ledger as (
    select t.bank_reference as reference,null::date as booked_on,null::numeric as amount,t.entry_date,t.bank_amount,
      t.currency as ledger_currency,t.deposit_id,t.paypal_reference,null::numeric as statement_amount,
      null::integer as revision,false as manual_match,null::uuid[] as matched_entries,'ledger_pending' as state
    from transfers t where t.currency=p_currency and t.entry_date>=p_month and t.entry_date<month_end
      and not exists(select 1 from bank b where b.reference=t.bank_reference and b.state<>'excluded')
  ), all_items as (
    select * from bank union all select * from pending_ledger
  ), page as (
    select * from all_items order by (state in ('matched','excluded')),coalesce(booked_on,entry_date),reference,state limit 51 offset p_offset
  ), totals as (
    select count(*) filter(where state='matched') as matched,count(*) filter(where state='difference') as differences,
      count(*) filter(where state='bank_pending') as bank_pending,count(*) filter(where state='ledger_pending') as ledger_pending,
      coalesce(sum(amount),0.00) as net from all_items
  )
  select jsonb_build_object('status','report','matched',matched,'differences',differences,'bank_pending',bank_pending,
    'ledger_pending',ledger_pending,'statement_net',net::text,
    'excluded',(select count(*) from bank where state='excluded'),
    'period_blocked',coalesce((select e.blocked from public.accounting_period_events e where e.entity_key=p_entity
      and e.period_start=p_month order by e.version desc limit 1),false),
    'check',case when check_row.revision is not null then jsonb_build_object(
      'opening',check_row.opening_balance::text,'closing',check_row.closing_balance::text,
      'evidence',check_row.evidence,'reviewed_at',check_row.reviewed_at,'revision',check_row.revision,
      'difference',(check_row.opening_balance+net-check_row.closing_balance)::text) end,
    'ready',coalesce(check_row.opening_balance+net=check_row.closing_balance,false)
      and differences=0 and bank_pending=0 and ledger_pending=0,
    'more',(select count(*)>50 from page),
    'rows',coalesce((select jsonb_agg(jsonb_build_object('reference',q.reference,'date',q.booked_on,
      'amount',q.statement_amount::text,'revision',q.revision,'manual_match',q.manual_match,'matched_entries',q.matched_entries,'journal_date',q.entry_date,'journal_amount',q.bank_amount::text,'journal_currency',q.ledger_currency,
      'entry_id',q.deposit_id,'paypal_reference',q.paypal_reference,'state',q.state)
      order by (q.state in ('matched','excluded')),coalesce(q.booked_on,q.entry_date),q.reference,q.state)
      from (select * from page limit 50) q),'[]'::jsonb))
  into result from totals;
  return result;
end;
$$;

create function public.itbmo_month_close_review(p_entity text,p_profile uuid,p_month date,p_currency text)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare
  month_end date;
  expense_pending integer;
  bank_unlinked integer;
  opening_booked boolean;
  scopes jsonb;
  banks_pending boolean;
begin
  if p_entity is distinct from 'itbmo-cr' then return jsonb_build_object('status','unavailable'); end if;
  if not exists(
    select 1 from public.accounting_entity_memberships m join public.accounting_members a using(profile_id)
    join public.profiles p on p.id=m.profile_id
    where m.entity_key=p_entity and m.profile_id=p_profile and a.enabled and p.email_verified and p.account_status='active'
  ) then return jsonb_build_object('status','forbidden'); end if;
  if p_month is null or extract(day from p_month)<>1 or p_month<date '1900-01-01' or p_month>=date '2200-01-01'
    or not exists(select 1 from public.accounting_entity_currencies where entity_key=p_entity and currency=p_currency)
    then return jsonb_build_object('status','invalid'); end if;
  month_end:=(p_month+interval '1 month')::date;
  select exists(select 1 from public.accounting_journal_entries where entity_key=p_entity and currency=p_currency
    and opening_batch_id is not null and entry_date<month_end) into opening_booked;

  select count(*) into expense_pending from public.accounting_documents d
    where d.entity_key=p_entity and d.currency=p_currency and d.ready and d.direction='expense'
      and d.document_kind in ('invoice','receipt') and d.issue_date>=p_month and d.issue_date<month_end
      and not exists(select 1 from public.accounting_document_expense_posts x where x.document_id=d.id);

  select count(*) into bank_unlinked from public.accounting_journal_entries e
    join public.accounting_journal_lines l on l.entity_key=e.entity_key and l.entry_id=e.id and l.code='1100'
    where e.entity_key=p_entity and e.currency=p_currency and e.entry_date>=p_month and e.entry_date<month_end and e.opening_batch_id is null
      and not exists(select 1 from public.accounting_paypal_bank_transfers t where t.deposit_id=e.id)
      and not exists(select 1 from public.accounting_bank_journal_matches m where m.entry_id=e.id and m.active)
      and not exists(select 1 from public.accounting_bank_match_members m where m.entry_id=e.id and m.active);

  with accounts as (
    select bank_account from public.accounting_bank_statement_lines
      where entity_key=p_entity and currency=p_currency and booked_on>=p_month and booked_on<month_end
    union select bank_account from public.accounting_bank_month_checks
      where entity_key=p_entity and currency=p_currency and period_start=p_month
    union select t.bank_account from public.accounting_paypal_bank_transfers t
      join public.accounting_journal_entries j on j.id=t.deposit_id and j.entity_key=t.entity_key
      where t.entity_key=p_entity and j.currency=p_currency and j.entry_date>=p_month and j.entry_date<month_end
  ), checks as materialized (
    select bank_account,public.itbmo_bank_statement(p_entity,p_profile,bank_account,p_currency,p_month) as detail from accounts
  )
  select coalesce(jsonb_agg(jsonb_build_object('account',bank_account,'ready',detail->'ready','differences',detail->'differences',
    'bank_pending',detail->'bank_pending','ledger_pending',detail->'ledger_pending','balance_difference',detail#>'{check,difference}')
    order by bank_account),'[]'::jsonb),coalesce(bool_or(coalesce((detail->>'ready')::boolean,false)=false),false)
  into scopes,banks_pending from checks;
  return jsonb_build_object('status','review','opening_booked',opening_booked,'expense_pending',expense_pending,
    'bank_unlinked',bank_unlinked,'bank_accounts',scopes,'ready',opening_booked and expense_pending=0 and bank_unlinked=0 and not banks_pending);
end;
$$;
revoke all on function public.itbmo_month_close_review(text,uuid,date,text) from public,anon,authenticated;
grant execute on function public.itbmo_month_close_review(text,uuid,date,text) to service_role;

create or replace function public.itbmo_accounting_reports(
  p_entity text, p_profile uuid, p_month date, p_currency text, p_code text default null, p_offset integer default 0
) returns jsonb
language plpgsql stable security invoker set search_path = '' as $$
declare
  next_month date;
  history jsonb;
  response jsonb;
begin
  if not exists (
    select 1 from public.accounting_entity_memberships m
    join public.accounting_members a using (profile_id)
    join public.profiles p on p.id = m.profile_id
    where m.entity_key = p_entity and m.profile_id = p_profile
      and a.enabled and p.email_verified and p.account_status = 'active'
  ) then return jsonb_build_object('status','forbidden'); end if;
  if p_month is null or p_month < date '1900-01-01' or p_month >= date '2200-01-01'
    or extract(day from p_month) <> 1 or p_offset is null or p_offset < 0 or p_offset > 100000
    or not exists (select 1 from public.accounting_entity_currencies
      where entity_key=p_entity and currency=p_currency) then
    return jsonb_build_object('status','invalid');
  end if;
  next_month := (p_month + interval '1 month')::date;
  if p_code is not null then
    if not exists (select 1 from public.accounting_chart_accounts
      where entity_key=p_entity and code=p_code) then
      return jsonb_build_object('status','invalid');
    end if;
    with entries as (
      select e.id, e.entry_date, e.opening_batch_id is not null as opening, l.debit, l.credit
      from public.accounting_journal_lines l
      join public.accounting_journal_entries e on e.entity_key=l.entity_key and e.id=l.entry_id
      where l.entity_key=p_entity and l.code=p_code and e.currency=p_currency and e.entry_date<next_month
    ), previous as (
      select coalesce(sum(debit-credit),0.00) balance from entries where entry_date<p_month
    ), movements as (
      select id,entry_date,opening,debit,credit,
        (select balance from previous) + sum(debit-credit) over(order by entry_date,id rows unbounded preceding) as balance
      from entries where entry_date>=p_month
      order by entry_date,id limit 51 offset p_offset
    ), page as (
      select * from movements order by entry_date,id limit 50
    )
    select jsonb_build_object('initial',(select balance::text from previous),
      'closing',((select balance from previous) +
        (select coalesce(sum(debit-credit),0.00) from entries where entry_date>=p_month))::text,
      'more',(select count(*)>50 from movements),
      'rows',coalesce((select jsonb_agg(jsonb_build_object('id',page.id,'date',page.entry_date,'opening',page.opening,
        'debit',page.debit::text,'credit',page.credit::text,'balance',page.balance::text,
        'source',case when sent.departure_id is not null then 'paypal_departure'
          when received.deposit_id is not null then 'bank_credit' when page.opening then 'opening'
          when e.refund_sale_entry_id is not null then 'refund' when e.fee_sale_entry_id is not null then 'fee'
          when e.billing_payment_id is not null then 'sale' when e.affiliate_document_id is not null then 'affiliate'
          when expense.entry_id is not null then 'expense' end,
        'source_reference',coalesce(sent.paypal_reference,received.bank_reference,e.refund_paypal_reference,
          e.fee_paypal_reference,e.billing_capture_reference,e.paypal_movement_reference,expense.document_id::text),
        'related_id',coalesce(sent.deposit_id,received.departure_id,e.refund_sale_entry_id,e.fee_sale_entry_id)
        ) order by page.entry_date,page.id) from page
        join public.accounting_journal_entries e on e.entity_key=p_entity and e.id=page.id
        left join public.accounting_paypal_bank_transfers sent on sent.entity_key=p_entity and sent.departure_id=page.id
        left join public.accounting_paypal_bank_transfers received on received.entity_key=p_entity and received.deposit_id=page.id
        left join public.accounting_document_expense_posts expense on expense.entity_key=p_entity and expense.entry_id=page.id),'[]'::jsonb))
    into response;
    return response || jsonb_build_object('status','ok');
  end if;

  select coalesce(jsonb_agg(to_jsonb(item) order by item.version desc),'[]'::jsonb) into history from (
    select e.version,e.blocked,e.reason,e.recorded_at,p.first_name,p.last_name
    from public.accounting_period_events e join public.profiles p on p.id=e.recorded_by
    where e.entity_key=p_entity and e.period_start=p_month order by e.version desc limit 10
  ) item;

  with movements as (
    select l.code,
      coalesce(sum(l.debit-l.credit) filter (where e.entry_date<p_month),0.00) as initial,
      coalesce(sum(l.debit) filter (where e.entry_date>=p_month),0.00) as debit,
      coalesce(sum(l.credit) filter (where e.entry_date>=p_month),0.00) as credit
    from public.accounting_journal_entries e
    join public.accounting_journal_lines l on l.entity_key=e.entity_key and l.entry_id=e.id
    where e.entity_key=p_entity and e.currency=p_currency and e.entry_date<next_month
    group by l.code
  ), totals as (
    select m.*, a.name, m.initial+m.debit-m.credit as closing
    from movements m join public.accounting_chart_accounts a on a.entity_key=p_entity and a.code=m.code
    where m.initial<>0 or m.debit<>0 or m.credit<>0
  )
  select jsonb_build_object('status','ok','history',history,
    'debit',coalesce(sum(debit),0.00)::text,'credit',coalesce(sum(credit),0.00)::text,
    'closing_debit',coalesce(sum(greatest(closing,0)),0.00)::text,
    'closing_credit',coalesce(sum(greatest(-closing,0)),0.00)::text,
    'rows',coalesce(jsonb_agg(jsonb_build_object('code',code,'name',name,'initial',initial::text,
      'debit',debit::text,'credit',credit::text,'closing',closing::text) order by code),'[]'::jsonb))
  into response from totals;
  return response;
end;
$$;
