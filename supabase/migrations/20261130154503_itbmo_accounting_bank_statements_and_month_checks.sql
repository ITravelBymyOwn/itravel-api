create table public.accounting_bank_statement_lines (
  entity_key text not null,
  bank_account text not null check (bank_account ~ '^[A-Z0-9-]{3,40}$'),
  currency text not null,
  reference text not null check (reference ~ '^[A-Z0-9/_-]{3,80}$'),
  booked_on date not null,
  amount numeric(15,2) not null check (amount <> 0 and amount <> 'NaN'::numeric),
  imported_by uuid not null references public.profiles(id),
  imported_at timestamptz not null default now(),
  primary key(entity_key,bank_account,currency,reference),
  foreign key(entity_key,currency) references public.accounting_entity_currencies(entity_key,currency)
);
create index accounting_bank_statement_month on public.accounting_bank_statement_lines(entity_key,bank_account,currency,booked_on,reference);

create table public.accounting_bank_month_checks (
  entity_key text not null,
  bank_account text not null check (bank_account ~ '^[A-Z0-9-]{3,40}$'),
  currency text not null,
  period_start date not null check (extract(day from period_start)=1),
  revision integer not null check (revision>0),
  opening_balance numeric(15,2) not null,
  closing_balance numeric(15,2) not null,
  evidence text not null check (char_length(btrim(evidence)) between 5 and 500),
  reviewed_by uuid not null references public.profiles(id),
  reviewed_at timestamptz not null default now(),
  primary key(entity_key,bank_account,currency,period_start,revision),
  foreign key(entity_key,currency) references public.accounting_entity_currencies(entity_key,currency)
);

alter table public.accounting_bank_statement_lines enable row level security;
alter table public.accounting_bank_month_checks enable row level security;
revoke all on public.accounting_bank_statement_lines,public.accounting_bank_month_checks from public,anon,authenticated,service_role;
grant select,insert on public.accounting_bank_statement_lines,public.accounting_bank_month_checks to service_role;

create function public.itbmo_bank_statement(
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
    select s.reference,s.booked_on,s.amount,t.entry_date,t.bank_amount,t.currency as ledger_currency,t.deposit_id,t.paypal_reference,
      case when t.deposit_id is null then 'bank_pending'
        when (s.booked_on,s.amount,s.currency)=(t.entry_date,t.bank_amount,t.currency) then 'matched'
        else 'difference' end as state
    from public.accounting_bank_statement_lines s left join transfers t on t.bank_reference=s.reference
    where s.entity_key=p_entity and s.bank_account=p_account and s.currency=p_currency and s.booked_on>=p_month and s.booked_on<month_end
  ), pending_ledger as (
    select t.bank_reference as reference,null::date as booked_on,null::numeric as amount,t.entry_date,t.bank_amount,
      t.currency as ledger_currency,t.deposit_id,t.paypal_reference,'ledger_pending' as state
    from transfers t where t.currency=p_currency and t.entry_date>=p_month and t.entry_date<month_end
      and not exists(select 1 from bank b where b.reference=t.bank_reference)
  ), all_items as (
    select * from bank union all select * from pending_ledger
  ), page as (
    select * from all_items order by (state='matched'),coalesce(booked_on,entry_date),reference limit 51 offset p_offset
  ), totals as (
    select count(*) filter(where state='matched') as matched,count(*) filter(where state='difference') as differences,
      count(*) filter(where state='bank_pending') as bank_pending,count(*) filter(where state='ledger_pending') as ledger_pending,
      coalesce(sum(amount),0.00) as net from all_items
  )
  select jsonb_build_object('status','report','matched',matched,'differences',differences,'bank_pending',bank_pending,
    'ledger_pending',ledger_pending,'statement_net',net::text,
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
      'amount',q.amount::text,'journal_date',q.entry_date,'journal_amount',q.bank_amount::text,'journal_currency',q.ledger_currency,
      'entry_id',q.deposit_id,'paypal_reference',q.paypal_reference,'state',q.state)
      order by (q.state='matched'),coalesce(q.booked_on,q.entry_date),q.reference)
      from (select * from page limit 50) q),'[]'::jsonb))
  into result from totals;
  return result;
end;
$$;
revoke all on function public.itbmo_bank_statement(text,uuid,text,text,date,jsonb,text,text,text,integer) from public,anon,authenticated;
grant execute on function public.itbmo_bank_statement(text,uuid,text,text,date,jsonb,text,text,text,integer) to service_role;
