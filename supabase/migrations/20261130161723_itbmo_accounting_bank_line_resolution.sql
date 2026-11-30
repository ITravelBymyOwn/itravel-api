alter table public.accounting_bank_statement_lines
  add column revision integer not null default 0 check(revision>=0),
  add column excluded boolean not null default false;
grant update(booked_on,amount,revision,excluded) on public.accounting_bank_statement_lines to service_role;

create table public.accounting_bank_journal_matches (
  entity_key text not null,
  bank_account text not null,
  currency text not null,
  reference text not null,
  entry_id uuid not null,
  active boolean not null default true,
  primary key(entity_key,bank_account,currency,reference),
  foreign key(entity_key,bank_account,currency,reference)
    references public.accounting_bank_statement_lines(entity_key,bank_account,currency,reference),
  foreign key(entity_key,entry_id) references public.accounting_journal_entries(entity_key,id)
);

create unique index accounting_bank_journal_active_entry on public.accounting_bank_journal_matches(entry_id) where active;

create table public.accounting_bank_line_events (
  entity_key text not null,
  bank_account text not null,
  currency text not null,
  reference text not null,
  revision integer not null check(revision>0),
  action text not null check(action in ('correct','exclude','restore','link','unlink')),
  previous_state jsonb not null,
  new_state jsonb not null,
  reason text not null check(char_length(btrim(reason)) between 5 and 500),
  recorded_by uuid not null references public.profiles(id),
  recorded_at timestamptz not null default now(),
  primary key(entity_key,bank_account,currency,reference,revision),
  foreign key(entity_key,bank_account,currency,reference)
    references public.accounting_bank_statement_lines(entity_key,bank_account,currency,reference)
);
alter table public.accounting_bank_journal_matches enable row level security;
alter table public.accounting_bank_line_events enable row level security;
revoke all on public.accounting_bank_journal_matches,public.accounting_bank_line_events from public,anon,authenticated,service_role;
grant select,insert,update(entry_id,active) on public.accounting_bank_journal_matches to service_role;
grant select,insert on public.accounting_bank_line_events to service_role;

create function public.itbmo_bank_line_review(
  p_entity text,p_profile uuid,p_account text,p_currency text,p_reference text,
  p_action text default 'inspect',p_revision integer default null,p_date date default null,p_amount text default null,
  p_entry uuid default null,p_reason text default null
) returns jsonb
language plpgsql security invoker set search_path = '' as $$
declare
  member_edit boolean;
  line public.accounting_bank_statement_lines%rowtype;
  linked uuid;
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
          and l.code='1100' and l.debit-l.credit=line.amount
          and not exists(select 1 from public.accounting_paypal_bank_transfers t where t.deposit_id=e.id)
          and not exists(select 1 from public.accounting_bank_journal_matches m where m.entry_id=e.id and m.active)
        order by e.id limit 20
      ) c;
    end if;
    return jsonb_build_object('status','detail','history',history,'candidates',coalesce(candidates,'[]'::jsonb),
      'revision',line.revision,'date',line.booked_on,'amount',line.amount::text,'excluded',line.excluded,'linked',linked);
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
      if linked is not null or line.excluded or p_entry is null or exists(select 1 from public.accounting_paypal_bank_transfers
        where entity_key=p_entity and bank_account=p_account and bank_reference=p_reference)
        then return jsonb_build_object('status','unavailable'); end if;
      if not exists(
        select 1 from public.accounting_journal_entries e join public.accounting_journal_lines l on l.entity_key=e.entity_key and l.entry_id=e.id
        where e.id=p_entry and e.entity_key=p_entity and e.currency=p_currency and e.entry_date=line.booked_on
          and e.opening_batch_id is null and l.code='1100' and l.debit-l.credit=line.amount
          and not exists(select 1 from public.accounting_paypal_bank_transfers t where t.deposit_id=e.id)
      ) then return jsonb_build_object('status','unavailable'); end if;
      if exists(select 1 from public.accounting_bank_journal_matches where entry_id=p_entry and active)
        then return jsonb_build_object('status','unavailable'); end if;
      insert into public.accounting_bank_journal_matches(entity_key,bank_account,currency,reference,entry_id,active)
        values(p_entity,p_account,p_currency,p_reference,p_entry,true)
        on conflict(entity_key,bank_account,currency,reference)
        do update set entry_id=excluded.entry_id,active=true where not accounting_bank_journal_matches.active;
      if not found then return jsonb_build_object('status','unavailable'); end if;
      new_link:=p_entry;
    when 'unlink' then
      if linked is null then return jsonb_build_object('status','invalid'); end if;
      update public.accounting_bank_journal_matches set active=false where entity_key=p_entity and bank_account=p_account
        and currency=p_currency and reference=p_reference;
      new_link:=null;
  end case;
  revision:=line.revision+1;
  prior:=jsonb_build_object('date',line.booked_on,'amount',line.amount::text,'excluded',line.excluded,'linked',linked);
  next:=jsonb_build_object('date',new_date,'amount',new_amount::numeric(15,2)::text,'excluded',new_excluded,'linked',new_link);
  update public.accounting_bank_statement_lines set booked_on=new_date,amount=new_amount,revision=line.revision+1,excluded=new_excluded
    where entity_key=p_entity and bank_account=p_account and currency=p_currency and reference=p_reference;
  insert into public.accounting_bank_line_events(entity_key,bank_account,currency,reference,revision,action,
    previous_state,new_state,reason,recorded_by)
    values(p_entity,p_account,p_currency,p_reference,revision,p_action,prior,next,btrim(p_reason),p_profile);
  return jsonb_build_object('status','saved');
end;
$$;
revoke all on function public.itbmo_bank_line_review(text,uuid,text,text,text,text,integer,date,text,uuid,text) from public,anon,authenticated;
grant execute on function public.itbmo_bank_line_review(text,uuid,text,text,text,text,integer,date,text,uuid,text) to service_role;

create function public.itbmo_guard_bank_match_source() returns trigger
language plpgsql security invoker set search_path = '' as $$
begin
  perform pg_advisory_xact_lock(hashtextextended(new.entity_key||':paypal-bank',0));
  if exists(select 1 from public.accounting_bank_journal_matches
    where entity_key=new.entity_key and bank_account=new.bank_account and reference=new.bank_reference and active) then
    raise exception using errcode='23514',message='ITBMO_BANK_REFERENCE_LINKED';
  end if;
  return new;
end;
$$;
revoke all on function public.itbmo_guard_bank_match_source() from public,anon,authenticated;
create trigger accounting_paypal_bank_match_source before insert on public.accounting_paypal_bank_transfers
for each row execute function public.itbmo_guard_bank_match_source();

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
      coalesce(t.entry_date,j.entry_date) as entry_date,coalesce(t.bank_amount,jl.debit-jl.credit) as bank_amount,
      coalesce(t.currency,j.currency) as ledger_currency,coalesce(t.deposit_id,j.id) as deposit_id,t.paypal_reference,
      s.amount as statement_amount,s.revision,m.entry_id is not null as manual_match,
      case when s.excluded then 'excluded' when m.entry_id is not null then 'matched'
        when t.deposit_id is null then 'bank_pending'
        when (s.booked_on,s.amount,s.currency)=(t.entry_date,t.bank_amount,t.currency) then 'matched'
        else 'difference' end as state
    from public.accounting_bank_statement_lines s left join transfers t on t.bank_reference=s.reference
    left join public.accounting_bank_journal_matches m on m.entity_key=s.entity_key and m.bank_account=s.bank_account and m.currency=s.currency and m.reference=s.reference and m.active
    left join public.accounting_journal_entries j on j.id=m.entry_id and j.entity_key=s.entity_key
    left join public.accounting_journal_lines jl on jl.entry_id=j.id and jl.entity_key=j.entity_key and jl.code='1100'
    where s.entity_key=p_entity and s.bank_account=p_account and s.currency=p_currency and s.booked_on>=p_month and s.booked_on<month_end
  ), pending_ledger as (
    select t.bank_reference as reference,null::date as booked_on,null::numeric as amount,t.entry_date,t.bank_amount,
      t.currency as ledger_currency,t.deposit_id,t.paypal_reference,null::numeric as statement_amount,
      null::integer as revision,false as manual_match,'ledger_pending' as state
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
      'amount',q.statement_amount::text,'revision',q.revision,'manual_match',q.manual_match,'journal_date',q.entry_date,'journal_amount',q.bank_amount::text,'journal_currency',q.ledger_currency,
      'entry_id',q.deposit_id,'paypal_reference',q.paypal_reference,'state',q.state)
      order by (q.state in ('matched','excluded')),coalesce(q.booked_on,q.entry_date),q.reference,q.state)
      from (select * from page limit 50) q),'[]'::jsonb))
  into result from totals;
  return result;
end;
$$;
