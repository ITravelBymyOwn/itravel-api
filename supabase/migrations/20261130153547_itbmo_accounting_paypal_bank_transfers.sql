insert into public.accounting_chart_accounts(entity_key,code,name,account_type,normal_side,parent_code,postable)
  values('itbmo-cr','1120','Transferencias en tránsito','asset','debit','1000',true);

create table public.accounting_paypal_bank_transfers (
  entity_key text not null references public.accounting_entities(entity_key),
  paypal_reference text primary key references public.accounting_paypal_movements(reference),
  bank_account text not null check (bank_account ~ '^[A-Z0-9-]{3,40}$'),
  bank_reference text not null check (bank_reference ~ '^[A-Z0-9/_-]{3,80}$'),
  departure_id uuid not null unique,
  deposit_id uuid not null unique,
  source_currency text not null check (source_currency ~ '^[A-Z]{3}$'),
  source_gross numeric(15,2) not null check (source_gross > 0),
  booked_gross numeric(15,2) not null check (booked_gross > 0),
  booked_fee numeric(15,2) not null check (booked_fee >= 0 and booked_fee < booked_gross),
  bank_amount numeric(15,2) not null check (bank_amount > 0),
  source_evidence text,
  bank_evidence text not null check (char_length(btrim(bank_evidence)) between 5 and 500),
  unique(entity_key,bank_account,bank_reference),
  foreign key(entity_key,departure_id) references public.accounting_journal_entries(entity_key,id),
  foreign key(entity_key,deposit_id) references public.accounting_journal_entries(entity_key,id),
  check(departure_id<>deposit_id)
);
alter table public.accounting_paypal_bank_transfers enable row level security;
revoke all on public.accounting_paypal_bank_transfers from public,anon,authenticated,service_role;
grant select,insert on public.accounting_paypal_bank_transfers to service_role;

create function public.itbmo_paypal_bank_transfer(
  p_entity text,p_profile uuid,p_reference text default null,p_post boolean default false,
  p_bank_date date default null,p_bank_currency text default null,p_bank_amount numeric default null,
  p_bank_account text default null,p_bank_reference text default null,p_bank_evidence text default null,
  p_book_gross numeric default null,p_book_evidence text default null
) returns jsonb
language plpgsql security invoker set search_path = '' as $$
declare
  movement public.accounting_paypal_movements%rowtype;
  settings public.accounting_opening_settings%rowtype;
  transfer public.accounting_paypal_bank_transfers%rowtype;
  gross numeric;
  fee numeric;
  book numeric;
  book_fee numeric;
  transit numeric;
  difference numeric;
  accounts text[];
  proposal jsonb;
  recent jsonb;
  departure uuid;
  deposit uuid;
  gate text := 'ready';
begin
  if p_entity is distinct from 'itbmo-cr' or p_post is null or not exists (
    select 1 from public.accounting_entity_memberships m join public.accounting_members a using(profile_id)
    join public.profiles p on p.id=m.profile_id
    where m.entity_key=p_entity and m.profile_id=p_profile and (not p_post or m.can_edit)
      and a.enabled and p.email_verified and p.account_status='active'
  ) then return jsonb_build_object('status','forbidden'); end if;
  if p_reference is null and not p_post then
    select coalesce(jsonb_agg(to_jsonb(r) order by r.bank_date desc,r.paypal_reference),'[]'::jsonb) into recent from (
      select t.paypal_reference,t.bank_account,t.bank_reference,t.departure_id,t.deposit_id,
        d.entry_date as paypal_date,b.entry_date as bank_date,b.currency,t.source_currency,
        t.source_gross::text as source_gross,t.bank_amount::text as bank_amount,
        (t.bank_amount-t.booked_gross+t.booked_fee)::text as difference
      from public.accounting_paypal_bank_transfers t join public.accounting_journal_entries b on b.id=t.deposit_id
      join public.accounting_journal_entries d on d.id=t.departure_id where t.entity_key=p_entity
      order by b.entry_date desc,t.paypal_reference limit 20
    ) r;
    return jsonb_build_object('status','history','rows',recent);
  end if;
  if p_reference is null or p_reference !~ '^[A-Za-z0-9-]{1,64}$' then return jsonb_build_object('status','invalid'); end if;
  if p_post then
    perform pg_advisory_xact_lock(hashtextextended(p_entity||':paypal-bank',0));
  end if;
  select * into transfer from public.accounting_paypal_bank_transfers where entity_key=p_entity and paypal_reference=p_reference;
  if found then
    return jsonb_build_object('status','posted','departure_id',transfer.departure_id,'deposit_id',transfer.deposit_id,
      'bank_account',transfer.bank_account,'bank_reference',transfer.bank_reference,'bank_evidence',transfer.bank_evidence,
      'source_evidence',transfer.source_evidence,'booked_gross',transfer.booked_gross::text,
      'booked_fee',transfer.booked_fee::text,'bank_amount',transfer.bank_amount::text,
      'difference',(transfer.bank_amount-transfer.booked_gross+transfer.booked_fee)::text);
  end if;
  select * into movement from public.accounting_paypal_movements where reference=p_reference;
  if not found then return jsonb_build_object('status','movement_missing'); end if;
  if movement.event_code not in ('T0400','T0401','T0403') or movement.gross_amount>=0 or movement.fee_amount>0
    or movement.net_amount<>movement.gross_amount+movement.fee_amount
    or movement.gross_amount<>trunc(movement.gross_amount,2) or movement.fee_amount<>trunc(movement.fee_amount,2)
    or -movement.net_amount>=10000000000000
    then return jsonb_build_object('status','transfer_mismatch'); end if;

  select * into settings from public.accounting_opening_settings where entity_key=p_entity;
  if not found or not exists(
    select 1 from public.accounting_journal_entries where entity_key=p_entity and opening_batch_id is not null
  ) then gate := 'opening_pending'; end if;
  gross := -movement.gross_amount;
  fee := -movement.fee_amount;
  if p_bank_date is null and not p_post then
    return jsonb_build_object('status','transfer_evidence_needed','date',movement.movement_date,'currency',movement.currency,
      'gross',gross::numeric(15,2)::text,'fee',fee::numeric(15,2)::text,'net',(-movement.net_amount)::numeric(15,2)::text,
      'functional_currency',settings.functional_currency,'posting_status',gate);
  end if;
  if p_bank_date is null or p_bank_date<movement.movement_date or p_bank_date>=date '2200-01-01'
    or p_bank_currency is null or p_bank_currency !~ '^[A-Z]{3}$'
    or p_bank_amount is null or p_bank_amount<=0 or p_bank_amount>=10000000000000 or p_bank_amount<>trunc(p_bank_amount,2)
    or p_bank_account is null or p_bank_account !~ '^[A-Z0-9-]{3,40}$'
    or p_bank_reference is null or p_bank_reference !~ '^[A-Z0-9/_-]{3,80}$'
    or coalesce(char_length(btrim(p_bank_evidence)),0) not between 5 and 500
    then return jsonb_build_object('status','invalid'); end if;
  if settings.functional_currency is null or gate='opening_pending'
    then return jsonb_build_object('status','opening_pending'); end if;
  if p_bank_currency<>settings.functional_currency or movement.movement_date<=settings.cutoff_date
    then return jsonb_build_object('status','transfer_basis'); end if;

  if movement.currency=p_bank_currency then
    if p_bank_amount<>-movement.net_amount then return jsonb_build_object('status','transfer_mismatch'); end if;
    book:=gross+fee;
    book_fee:=fee;
  else
    if date_trunc('month',movement.movement_date::timestamp)<>date_trunc('month',p_bank_date::timestamp)
      then return jsonb_build_object('status','fx_month'); end if;
    if p_book_gross is null or p_book_gross<=0 or p_book_gross>=10000000000000 or p_book_gross<>trunc(p_book_gross,2)
      or coalesce(char_length(btrim(p_book_evidence)),0) not between 5 and 500
      then return jsonb_build_object('status','fx_evidence'); end if;
    book:=p_book_gross;
    book_fee:=round(book*fee/(gross+fee),2);
  end if;
  transit:=book-book_fee;
  difference:=p_bank_amount-transit;
  if transit<=0 then return jsonb_build_object('status','transfer_mismatch'); end if;

  if exists(select 1 from public.accounting_paypal_bank_transfers
    where entity_key=p_entity and bank_account=p_bank_account and bank_reference=p_bank_reference)
    then return jsonb_build_object('status','conflict'); end if;

  accounts:=array['1100','1110','1120'];
  if book_fee>0 then accounts:=array_append(accounts,'5100'); end if;
  if difference>0 then accounts:=array_append(accounts,'4400'); end if;
  if difference<0 then accounts:=array_append(accounts,'6600'); end if;
  if (select count(*) from public.accounting_chart_accounts where entity_key=p_entity and postable and code=any(accounts))<>cardinality(accounts)
    then return jsonb_build_object('status','accounts_missing'); end if;

  if exists(
    select 1 from (select distinct date_trunc('month',d::timestamp)::date as month
      from unnest(array[movement.movement_date,p_bank_date]) d) months
    cross join lateral (select blocked from public.accounting_period_events where entity_key=p_entity
      and period_start=months.month order by version desc limit 1) latest
    where latest.blocked
  ) then gate:='period_blocked'; end if;
  with lines(leg,code,debit,credit) as (values
    ('departure','1110',0::numeric,book),('departure','1120',transit,0),('departure','5100',book_fee,0),
    ('deposit','1100',p_bank_amount,0),('deposit','1120',0,transit),
    ('deposit','4400',0,greatest(difference,0)),('deposit','6600',greatest(-difference,0),0)
  )
  select jsonb_agg(jsonb_build_object('leg',l.leg,'code',l.code,'name',a.name,'debit',l.debit::numeric(15,2)::text,
    'credit',l.credit::numeric(15,2)::text) order by l.leg desc,l.code)
  into proposal from lines l join public.accounting_chart_accounts a on a.entity_key=p_entity and a.code=l.code
  where l.debit>0 or l.credit>0;
  if not p_post then
    return jsonb_build_object('status','preview','posting_status',gate,'paypal_date',movement.movement_date,
      'bank_date',p_bank_date,'currency',p_bank_currency,'difference',difference::numeric(15,2)::text,'lines',proposal);
  end if;
  if gate<>'ready' then return jsonb_build_object('status',gate); end if;
  insert into public.accounting_journal_entries(entity_key,entry_date,currency,line_count,total,posted_by)
    values(p_entity,movement.movement_date,p_bank_currency,case when book_fee>0 then 3 else 2 end,book,p_profile)
    returning id into departure;
  insert into public.accounting_journal_entries(entity_key,entry_date,currency,line_count,total,posted_by)
    values(p_entity,p_bank_date,p_bank_currency,case when difference<>0 then 3 else 2 end,greatest(transit,p_bank_amount),p_profile)
    returning id into deposit;
  insert into public.accounting_journal_lines(entity_key,entry_id,code,debit,credit)
    select p_entity,case when l.leg='departure' then departure else deposit end,l.code,l.debit,l.credit
    from jsonb_to_recordset(proposal) as l(leg text,code text,debit numeric,credit numeric);
  insert into public.accounting_paypal_bank_transfers(entity_key,paypal_reference,bank_account,bank_reference,departure_id,
    deposit_id,source_currency,source_gross,booked_gross,booked_fee,bank_amount,source_evidence,bank_evidence)
    values(p_entity,p_reference,p_bank_account,p_bank_reference,departure,deposit,movement.currency,gross,
      book,book_fee,p_bank_amount,case when movement.currency<>p_bank_currency then btrim(p_book_evidence) end,btrim(p_bank_evidence));
  return jsonb_build_object('status','posted','departure_id',departure,'deposit_id',deposit);
end;
$$;
revoke all on function public.itbmo_paypal_bank_transfer(text,uuid,text,boolean,date,text,numeric,text,text,text,numeric,text) from public,anon,authenticated;
grant execute on function public.itbmo_paypal_bank_transfer(text,uuid,text,boolean,date,text,numeric,text,text,text,numeric,text) to service_role;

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
          when e.billing_payment_id is not null then 'sale' when e.affiliate_document_id is not null then 'affiliate' end,
        'source_reference',coalesce(sent.paypal_reference,received.bank_reference,e.refund_paypal_reference,
          e.fee_paypal_reference,e.billing_capture_reference,e.paypal_movement_reference),
        'related_id',coalesce(sent.deposit_id,received.departure_id,e.refund_sale_entry_id,e.fee_sale_entry_id)
        ) order by page.entry_date,page.id) from page
        join public.accounting_journal_entries e on e.entity_key=p_entity and e.id=page.id
        left join public.accounting_paypal_bank_transfers sent on sent.entity_key=p_entity and sent.departure_id=page.id
        left join public.accounting_paypal_bank_transfers received on received.entity_key=p_entity and received.deposit_id=page.id),'[]'::jsonb))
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
