alter table public.accounting_expense_fx_payments add column bank_currency text not null default 'CRC'
  check(bank_currency in ('CRC','USD'));

create view public.accounting_bank_movement_amounts with (security_invoker=true) as
select l.entity_key,l.entry_id,e.entry_date,e.opening_batch_id,
  case when settlement.bank_currency='USD' then 'USD' else e.currency end as currency,
  case when settlement.bank_currency='USD' then
    case when movement.operation='reversal' then settlement.usd_amount else -settlement.usd_amount end
    else l.debit-l.credit end as amount
from public.accounting_journal_lines l
join public.accounting_journal_entries e on e.entity_key=l.entity_key and e.id=l.entry_id
left join public.accounting_expense_movements movement on movement.entity_key=l.entity_key and movement.entry_id=l.entry_id
left join public.accounting_expense_fx_payments settlement on settlement.entry_id=coalesce(movement.reverses_entry_id,movement.entry_id)
where l.code='1100';
revoke all on public.accounting_bank_movement_amounts from public,anon,authenticated,service_role;
grant select on public.accounting_bank_movement_amounts to service_role;

CREATE OR REPLACE FUNCTION public.itbmo_expense_movement_fx_v2(p_entity text, p_profile uuid, p_document uuid, p_action text DEFAULT 'inspect'::text, p_post boolean DEFAULT false, p_date date DEFAULT NULL::date, p_amount text DEFAULT NULL::text, p_reference text DEFAULT NULL::text, p_evidence text DEFAULT NULL::text, p_target uuid DEFAULT NULL::uuid, p_usd_amount text DEFAULT NULL::text, p_expected_carry text DEFAULT NULL::text, p_bank_currency text DEFAULT 'CRC'::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare
  expense public.accounting_document_expense_posts%rowtype;
  allocation public.accounting_opening_payables%rowtype;
  origin_account uuid;
  initial_amount numeric;
  original public.accounting_journal_entries%rowtype;
  target public.accounting_journal_entries%rowtype;
  existing record;
  history jsonb;
  outstanding numeric;
  last_date date;
  reversed boolean;
  entry uuid;
  amount numeric;
  proposal jsonb;
  fx public.accounting_journal_fx%rowtype;
  remaining_usd numeric;
  usd numeric;
  carrying numeric;
  difference numeric;
  fx_rate numeric;
  accounts text[];
begin
  if p_entity is distinct from 'itbmo-cr' or p_post is null or not exists (
    select 1 from public.accounting_entity_memberships m join public.accounting_members a using(profile_id)
    join public.profiles p on p.id=m.profile_id
    where m.entity_key=p_entity and m.profile_id=p_profile and (not p_post or m.can_edit)
      and a.enabled and p.email_verified and p.account_status='active'
  ) then return jsonb_build_object('status','forbidden'); end if;
  if not coalesce(p_action in ('inspect','payment','reversal'),false) or (p_action='inspect' and p_post) then
    return jsonb_build_object('status','invalid');
  end if;
  if p_post then
    perform pg_advisory_xact_lock(hashtextextended(p_entity||':expense-movements:'||p_document,0));
  end if;
  select * into expense from public.accounting_document_expense_posts where entity_key=p_entity and document_id=p_document;
  if found then
    origin_account:=expense.entry_id;
  else
    select * into allocation from public.accounting_opening_payables where entity_key=p_entity and document_id=p_document and released_at is null;
    if not found then return jsonb_build_object('status','missing'); end if;
    origin_account:=allocation.entry_id;
    expense.payment_mode:='payable';
  end if;
  select * into strict original from public.accounting_journal_entries where entity_key=p_entity and id=origin_account;
  initial_amount:=coalesce(allocation.amount,original.total);
  select * into fx from public.accounting_journal_fx where entity_key=p_entity and entry_id=original.id;
  select coalesce(jsonb_agg(jsonb_build_object('entry_id',e.id,'operation',m.operation,'target',m.reverses_entry_id,
    'reference',m.reference,'evidence',m.evidence,'date',e.entry_date,'amount',e.total::text,
    'original_usd',settled.usd_amount::text,'bank_currency',settled.bank_currency,'bank_crc',settled.bank_crc::text,
    'difference_crc',settled.difference_crc::text,'reversed',undo.entry_id is not null,'author',concat_ws(' ',p.first_name,p.last_name)) order by e.entry_date,e.posted_at,e.id),'[]'),
    greatest(original.entry_date+case when allocation.id is null then 0 else 1 end,max(e.entry_date)),
    coalesce(sum(paid.debit) filter (where m.operation='payment' and undo.entry_id is null),0),
    coalesce(bool_or(m.reverses_entry_id=original.id),false)
    into history,last_date,outstanding,reversed
    from public.accounting_expense_movements m
    join public.accounting_journal_entries e on e.entity_key=m.entity_key and e.id=m.entry_id
    join public.profiles p on p.id=e.posted_by
    left join public.accounting_expense_movements undo on undo.reverses_entry_id=m.entry_id
    left join public.accounting_expense_fx_payments settled on settled.entry_id=m.entry_id
    left join public.accounting_journal_lines paid on paid.entry_id=e.id and paid.entity_key=e.entity_key and paid.code='2100'
    where m.entity_key=p_entity and m.document_id=p_document;
  outstanding:=case when reversed or expense.payment_mode='bank' then 0 else initial_amount-outstanding end;

  if fx.entry_id is not null then
    select fx.original_amount-coalesce(sum(p.usd_amount),0) into remaining_usd
    from public.accounting_expense_fx_payments p join public.accounting_expense_movements m using(entry_id)
    where m.entity_key=p_entity and m.document_id=p_document
      and not exists(select 1 from public.accounting_expense_movements undo where undo.reverses_entry_id=m.entry_id);
    if expense.payment_mode='bank' or reversed then remaining_usd:=0; end if;
  end if;

  if p_action='inspect' then
    return jsonb_build_object('status','detail','entry_id',original.id,'currency',original.currency,
      'date',original.entry_date,'last_date',last_date,'total',initial_amount::text,'opening',allocation.id is not null,
      'outstanding_usd',remaining_usd::numeric(15,2)::text,'outstanding',outstanding::numeric(15,2)::text,'reversed',reversed,'mode',expense.payment_mode,'history',history);
  end if;
  if p_date is null or p_date<date '1900-01-01' or p_date>=date '2200-01-01'
    or coalesce(char_length(btrim(p_evidence)),0) not between 5 and 500 then
    return jsonb_build_object('status','invalid');
  end if;

  if p_action='payment' then
    if not coalesce(p_reference ~ '^[A-Z0-9][A-Z0-9/_.-]{2,79}$',false)
      or not coalesce(p_amount ~ '^[0-9]{1,13}(\.[0-9]{1,2})?$',false) then
      return jsonb_build_object('status','invalid');
    end if;
    amount:=p_amount::numeric;
    if not coalesce(p_bank_currency in ('CRC','USD'),false) or (p_bank_currency='USD' and fx.entry_id is null)
      then return jsonb_build_object('status','invalid'); end if;
    if fx.entry_id is not null then
      if not coalesce(p_usd_amount ~ '^[0-9]{1,13}(\.[0-9]{1,2})?$',false) then return jsonb_build_object('status','invalid'); end if;
      usd:=p_usd_amount::numeric;
    elsif p_usd_amount is not null then return jsonb_build_object('status','invalid'); end if;
    select e.id,e.entry_date,coalesce(p.bank_crc,e.total) as total,m.evidence,p.usd_amount,coalesce(p.bank_currency,'CRC') as bank_currency into existing from public.accounting_expense_movements m
      join public.accounting_journal_entries e on e.entity_key=m.entity_key and e.id=m.entry_id
      left join public.accounting_expense_fx_payments p on p.entry_id=m.entry_id
      where m.entity_key=p_entity and m.document_id=p_document and m.reference=p_reference;
    if found then
      if (existing.entry_date,existing.total,existing.evidence)=(p_date,amount,btrim(p_evidence))
        and existing.usd_amount is not distinct from usd and existing.bank_currency=p_bank_currency then
        return jsonb_build_object('status','posted','entry_id',existing.id);
      end if;
      return jsonb_build_object('status','reference_conflict');
    end if;
    if expense.payment_mode<>'payable' or reversed then return jsonb_build_object('status','unavailable'); end if;
    if amount<=0 or (usd is null and amount>outstanding)
      or (usd is not null and (usd<=0 or usd>remaining_usd)) then return jsonb_build_object('status','amount_review'); end if;
    carrying:=amount;
    if usd is not null then
      select rate.crc_per_usd into strict fx_rate from public.accounting_bccr_sale_rates rate
        where rate.entity_key=p_entity and rate.effective_date=fx.rate_date and rate.revision=fx.rate_revision;
      carrying:=case when usd=remaining_usd then outstanding else
        round(remaining_usd*fx_rate,2)-round((remaining_usd-usd)*fx_rate,2) end;
      if carrying<=0 or (usd<remaining_usd and carrying>=outstanding) then return jsonb_build_object('status','amount_review'); end if;
      if p_post and (not coalesce(p_expected_carry ~ '^[0-9]{1,13}(\.[0-9]{1,2})?$',false)
        or p_expected_carry::numeric is distinct from carrying) then return jsonb_build_object('status','fx_payment_changed'); end if;
    end if;
    difference:=amount-carrying;
    accounts:=array['1100','2100'];
    if difference>0 then accounts:=array_append(accounts,'6600'); end if;
    if difference<0 then accounts:=array_append(accounts,'4400'); end if;
    select jsonb_agg(jsonb_build_object('code',a.code,'name',a.name,
      'debit',(case a.code when '2100' then carrying when '6600' then difference else 0 end)::numeric(15,2)::text,
      'credit',(case a.code when '1100' then amount when '4400' then -difference else 0 end)::numeric(15,2)::text)
      order by a.code desc) into proposal from public.accounting_chart_accounts a
      where a.entity_key=p_entity and a.postable and a.code=any(accounts);
    if coalesce(jsonb_array_length(proposal),0)<>cardinality(accounts) then return jsonb_build_object('status','accounts_missing'); end if;
  else
    if p_target=original.id then
      if allocation.id is not null then return jsonb_build_object('status','unavailable'); end if;
      target:=original;
    else
      select e.* into target from public.accounting_expense_movements m join public.accounting_journal_entries e
        on e.entity_key=m.entity_key and e.id=m.entry_id
        where m.entity_key=p_entity and m.document_id=p_document and m.operation='payment' and m.entry_id=p_target;
      if not found then return jsonb_build_object('status','missing'); end if;
    end if;
    select e.id,e.entry_date,m.evidence into existing from public.accounting_expense_movements m
      join public.accounting_journal_entries e on e.entity_key=m.entity_key and e.id=m.entry_id
      where m.reverses_entry_id=target.id;
    if found then
      if (existing.entry_date,existing.evidence)=(p_date,btrim(p_evidence)) then
        return jsonb_build_object('status','posted','entry_id',existing.id);
      end if;
      return jsonb_build_object('status','already_reversed');
    end if;
    if p_target=original.id and expense.payment_mode='payable' and outstanding<>original.total then
      return jsonb_build_object('status','payments_active');
    end if;
    amount:=target.total;
    select jsonb_agg(jsonb_build_object('code',l.code,'name',a.name,'debit',l.credit::text,'credit',l.debit::text)
      order by l.credit desc,l.code) into proposal
      from public.accounting_journal_lines l
      join public.accounting_chart_accounts a on a.entity_key=l.entity_key and a.code=l.code and a.postable
      where l.entity_key=p_entity and l.entry_id=target.id;
    if coalesce(jsonb_array_length(proposal),0)<>target.line_count then
      return jsonb_build_object('status','accounts_missing');
    end if;
  end if;

  if p_date<last_date then return jsonb_build_object('status','date_review'); end if;
  if (select blocked from public.accounting_period_events where entity_key=p_entity
    and period_start=date_trunc('month',p_date::timestamp)::date order by version desc limit 1) then
    return jsonb_build_object('status','period_blocked');
  end if;
  if not p_post then
    return jsonb_build_object('status','preview','date',p_date,'currency',original.currency,'lines',proposal,
      'carrying_crc',carrying::numeric(15,2)::text,'original_usd',usd::numeric(15,2)::text);
  end if;
  insert into public.accounting_journal_entries(entity_key,entry_date,currency,line_count,total,posted_by)
    values(p_entity,p_date,original.currency,jsonb_array_length(proposal),greatest(amount,carrying),p_profile) returning id into entry;
  insert into public.accounting_journal_lines(entity_key,entry_id,code,debit,credit)
    select p_entity,entry,l.code,l.debit,l.credit from jsonb_to_recordset(proposal) as l(code text,debit numeric,credit numeric);
  insert into public.accounting_expense_movements(entity_key,document_id,entry_id,operation,reverses_entry_id,reference,evidence,opening_allocation_id)
    values(p_entity,p_document,entry,p_action,target.id,case when p_action='payment' then p_reference end,btrim(p_evidence),allocation.id);
  if usd is not null then
    insert into public.accounting_expense_fx_payments(entry_id,usd_amount,bank_crc,carrying_crc,bank_currency) values(entry,usd,amount,carrying,p_bank_currency);
  end if;
  return jsonb_build_object('status','posted','entry_id',entry);
end;
$function$
;
revoke all on function public.itbmo_expense_movement_fx_v2(text,uuid,uuid,text,boolean,date,text,text,text,uuid,text,text,text) from public,anon,authenticated;
grant execute on function public.itbmo_expense_movement_fx_v2(text,uuid,uuid,text,boolean,date,text,text,text,uuid,text,text,text) to service_role;
create or replace function public.itbmo_expense_movement_fx(p_entity text, p_profile uuid, p_document uuid, p_action text default 'inspect', p_post boolean default false, p_date date default null, p_amount text default null, p_reference text default null, p_evidence text default null, p_target uuid default null, p_usd_amount text default null, p_expected_carry text default null)
returns jsonb language sql set search_path to '' as $$
  select public.itbmo_expense_movement_fx_v2(p_entity,p_profile,p_document,p_action,p_post,p_date,p_amount,p_reference,p_evidence,p_target,p_usd_amount,p_expected_carry)
$$;
CREATE OR REPLACE FUNCTION public.itbmo_bank_line_review_v2(p_entity text, p_profile uuid, p_account text, p_currency text, p_reference text, p_action text DEFAULT 'inspect'::text, p_revision integer DEFAULT NULL::integer, p_date date DEFAULT NULL::date, p_amount text DEFAULT NULL::text, p_entry uuid DEFAULT NULL::uuid, p_reason text DEFAULT NULL::text, p_entries uuid[] DEFAULT NULL::uuid[])
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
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
        select e.entry_id as id,e.entry_date,e.amount::text as amount
        from public.accounting_bank_movement_amounts e
        where e.entity_key=p_entity and e.currency=p_currency and e.entry_date=line.booked_on and e.opening_batch_id is null
          and sign(e.amount)=sign(line.amount) and abs(e.amount)<=abs(line.amount)
          and not exists(select 1 from public.accounting_paypal_bank_transfers t where t.deposit_id=e.entry_id)
          and not exists(select 1 from public.accounting_bank_journal_matches m where m.entry_id=e.entry_id and m.active)
          and not exists(select 1 from public.accounting_bank_match_members m where m.entry_id=e.entry_id and m.active)
        order by (e.amount=line.amount) desc,e.entry_id limit 50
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
      select count(*),sum(e.amount) into candidate_count,candidate_amount
      from public.accounting_bank_movement_amounts e
      where e.entry_id=any(chosen) and e.entity_key=p_entity and e.currency=p_currency and e.entry_date=line.booked_on
        and e.opening_batch_id is null and sign(e.amount)=sign(line.amount)
        and not exists(select 1 from public.accounting_paypal_bank_transfers t where t.deposit_id=e.entry_id)
        and not exists(select 1 from public.accounting_bank_journal_matches m where m.entry_id=e.entry_id and m.active)
        and not exists(select 1 from public.accounting_bank_match_members m where m.entry_id=e.entry_id and m.active);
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
$function$
;
CREATE OR REPLACE FUNCTION public.itbmo_bank_statement(p_entity text, p_profile uuid, p_account text, p_currency text, p_month date, p_rows jsonb DEFAULT NULL::jsonb, p_opening text DEFAULT NULL::text, p_closing text DEFAULT NULL::text, p_evidence text DEFAULT NULL::text, p_offset integer DEFAULT 0)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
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
      coalesce(t.currency,grouped.currency) as ledger_currency,coalesce(t.deposit_id,j.id) as deposit_id,t.paypal_reference,
      s.amount as statement_amount,s.revision,m.entry_id is not null as manual_match,grouped.entries as matched_entries,
      case when s.excluded then 'excluded' when m.entry_id is not null then 'matched'
        when t.deposit_id is null then 'bank_pending'
        when (s.booked_on,s.amount,s.currency)=(t.entry_date,t.bank_amount,t.currency) then 'matched'
        else 'difference' end as state
    from public.accounting_bank_statement_lines s left join transfers t on t.bank_reference=s.reference
    left join public.accounting_bank_journal_matches m on m.entity_key=s.entity_key and m.bank_account=s.bank_account and m.currency=s.currency and m.reference=s.reference and m.active
    left join public.accounting_journal_entries j on j.id=m.entry_id and j.entity_key=s.entity_key
    left join lateral (
      select sum(l.amount) as amount,min(l.currency) as currency,array_agg(l.entry_id order by l.entry_id) as entries
      from public.accounting_bank_movement_amounts l
      where l.entity_key=s.entity_key and l.currency=s.currency and (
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
$function$
;