insert into public.accounting_chart_accounts(entity_key,code,name,account_type,normal_side,parent_code,postable)
values
  ('itbmo-cr','1101','Ajuste de valoración de bancos','asset','debit','1100',true),
  ('itbmo-cr','1111','Ajuste de valoración de PayPal','asset','debit','1110',true),
  ('itbmo-cr','2101','Ajuste de valoración de proveedores','liability','credit','2100',true);

create table public.accounting_fx_year_end (
  entity_key text not null,
  source_code text not null check(source_code in ('1100','1110','2100')),
  close_date date not null,
  rate_revision integer not null,
  original_usd numeric(15,2) not null check(original_usd>0),
  carrying_crc numeric(15,2) not null check(carrying_crc>0),
  closing_crc numeric(15,2) not null check(closing_crc>0 and closing_crc<>carrying_crc),
  evidence text not null check(char_length(btrim(evidence)) between 5 and 500),
  entry_id uuid not null unique,
  reversal_id uuid not null unique check(entry_id<>reversal_id),
  primary key(entity_key,source_code,close_date),
  foreign key(entity_key,entry_id) references public.accounting_journal_entries(entity_key,id),
  foreign key(entity_key,reversal_id) references public.accounting_journal_entries(entity_key,id),
  foreign key(entity_key,close_date,rate_revision) references public.accounting_bccr_sale_rates(entity_key,effective_date,revision),
  foreign key(entity_key,source_code) references public.accounting_chart_accounts(entity_key,code)
);
alter table public.accounting_fx_year_end enable row level security;
revoke all on public.accounting_fx_year_end from public,anon,authenticated,service_role;
grant select,insert on public.accounting_fx_year_end to service_role;

create function public.itbmo_fx_year_end(p_entity text,p_profile uuid,p_date date,p_code text,p_usd text,p_carrying text,p_evidence text,
  p_post boolean default false,p_revision integer default null,p_expected_balance text default null)
returns jsonb language plpgsql set search_path to '' as $$
declare
  open_date date;
  rate public.accounting_bccr_sale_rates%rowtype;
  saved public.accounting_fx_year_end%rowtype;
  balance numeric;
  original_usd numeric;
  carrying numeric;
  closing numeric;
  delta numeric;
  side numeric;
  valuation_code text;
  result_code text;
  proposal jsonb;
  linked_entry uuid;
  linked_reversal uuid;
begin
  if p_entity is distinct from 'itbmo-cr' or p_post is null or not exists (
    select 1 from public.accounting_entity_memberships m join public.accounting_members a using(profile_id)
    join public.profiles p on p.id=m.profile_id
    where m.entity_key=p_entity and m.profile_id=p_profile and (not p_post or m.can_edit)
      and a.enabled and p.email_verified and p.account_status='active'
  ) then return jsonb_build_object('status','forbidden'); end if;
  if p_date is null or p_date not between date '1900-12-31' and date '2198-12-31'
    or to_char(p_date,'MM-DD')<>'12-31' or p_date>(now() at time zone 'America/Costa_Rica')::date
    or not coalesce(p_code in ('1100','1110','2100'),false)
    or not coalesce(p_usd ~ '^[0-9]{1,13}(\.[0-9]{1,2})?$',false)
    or not coalesce(p_carrying ~ '^[0-9]{1,13}(\.[0-9]{1,2})?$',false)
    or coalesce(char_length(btrim(p_evidence)),0) not between 5 and 500
    then return jsonb_build_object('status','invalid'); end if;
  original_usd:=p_usd::numeric;
  carrying:=p_carrying::numeric;
  if original_usd<=0 or carrying<=0 then return jsonb_build_object('status','invalid'); end if;

  if p_post then
    perform pg_advisory_xact_lock(hashtextextended(p_entity||':bccr-sale-rate:'||p_date::text,0));
    perform pg_advisory_xact_lock(hashtextextended(p_entity||':period:'||date_trunc('month',p_date::timestamp)::date::text,0));
    perform pg_advisory_xact_lock(hashtextextended(p_entity||':period:'||(p_date+1)::text,0));
  end if;
  select * into saved from public.accounting_fx_year_end where entity_key=p_entity and source_code=p_code and close_date=p_date;
  if found then
    if (saved.original_usd,saved.carrying_crc,saved.evidence)=(original_usd,carrying,btrim(p_evidence))
      then return jsonb_build_object('status','posted','entry_id',saved.entry_id,'reversal_id',saved.reversal_id); end if;
    return jsonb_build_object('status','conflict');
  end if;
  select e.entry_date into open_date from public.accounting_journal_entries e
    where e.entity_key=p_entity and e.currency='CRC' and e.opening_batch_id is not null;
  if open_date is null or p_date<=open_date then return jsonb_build_object('status','opening_pending'); end if;
  if exists (
    select 1 from (select distinct on (period_start) blocked from public.accounting_period_events
      where entity_key=p_entity and period_start in (date_trunc('month',p_date::timestamp)::date,p_date+1)
      order by period_start,version desc) latest where latest.blocked
  ) then return jsonb_build_object('status','period_blocked'); end if;

  side:=case when p_code='2100' then -1 else 1 end;
  select coalesce(sum(side*(l.debit-l.credit)),0) into balance
    from public.accounting_journal_lines l join public.accounting_journal_entries e on e.entity_key=l.entity_key and e.id=l.entry_id
    where l.entity_key=p_entity and l.code=p_code and e.currency='CRC' and e.entry_date<=p_date;
  if carrying>balance then return jsonb_build_object('status','fx_carrying_review','balance',balance::text); end if;
  if p_post and (not coalesce(p_expected_balance ~ '^[0-9]+(\.[0-9]{1,2})?$',false)
    or p_expected_balance::numeric is distinct from balance) then return jsonb_build_object('status','fx_payment_changed'); end if;

  select * into rate from public.accounting_bccr_sale_rates
    where entity_key=p_entity and effective_date=p_date order by revision desc limit 1;
  if not found then return jsonb_build_object('status','fx_rate_missing','date',p_date); end if;
  if p_post and p_revision is distinct from rate.revision then return jsonb_build_object('status','fx_rate_changed'); end if;
  closing:=round(original_usd*rate.crc_per_usd,2);
  if closing<=0 or closing>=10000000000000 then return jsonb_build_object('status','fx_amount_invalid'); end if;
  delta:=(closing-carrying)*side;
  if delta=0 then return jsonb_build_object('status','unchanged'); end if;
  valuation_code:=case p_code when '1100' then '1101' when '1110' then '1111' else '2101' end;
  result_code:=case when delta>0 then '4400' else '6600' end;
  select jsonb_agg(jsonb_build_object('code',a.code,'name',a.name,
      'debit',(case when (a.code=valuation_code)=(delta>0) then abs(delta) else 0 end)::numeric(15,2)::text,
      'credit',(case when (a.code=valuation_code)=(delta<0) then abs(delta) else 0 end)::numeric(15,2)::text)
      order by a.code)
    into proposal from public.accounting_chart_accounts a where a.entity_key=p_entity and a.postable and a.code in (valuation_code,result_code);
  if coalesce(jsonb_array_length(proposal),0)<>2 then return jsonb_build_object('status','accounts_missing'); end if;
  if not p_post then return jsonb_build_object('status','preview','date',p_date,'reversal_date',p_date+1,
    'crc_at_close',closing::text,'balance',balance::text,'lines',proposal,
    'fx',jsonb_build_object('original',original_usd::text,'rate',rate.crc_per_usd::text,'revision',rate.revision,'date',p_date));
  end if;

  insert into public.accounting_journal_entries(entity_key,entry_date,currency,line_count,total,posted_by)
    values(p_entity,p_date,'CRC',2,abs(delta),p_profile) returning id into linked_entry;
  insert into public.accounting_journal_entries(entity_key,entry_date,currency,line_count,total,posted_by)
    values(p_entity,p_date+1,'CRC',2,abs(delta),p_profile) returning id into linked_reversal;
  insert into public.accounting_journal_lines(entity_key,entry_id,code,debit,credit)
    select p_entity,linked_entry,l.code,l.debit,l.credit from jsonb_to_recordset(proposal) l(code text,debit numeric,credit numeric)
    union all
    select p_entity,linked_reversal,l.code,l.credit,l.debit from jsonb_to_recordset(proposal) l(code text,debit numeric,credit numeric);
  insert into public.accounting_fx_year_end(entity_key,source_code,close_date,rate_revision,original_usd,carrying_crc,closing_crc,evidence,entry_id,reversal_id)
    values(p_entity,p_code,p_date,rate.revision,original_usd,carrying,closing,btrim(p_evidence),linked_entry,linked_reversal);
  return jsonb_build_object('status','posted','entry_id',linked_entry,'reversal_id',linked_reversal);
end;
$$;
revoke all on function public.itbmo_fx_year_end(text,uuid,date,text,text,text,text,boolean,integer,text) from public,anon,authenticated;
grant execute on function public.itbmo_fx_year_end(text,uuid,date,text,text,text,text,boolean,integer,text) to service_role;

CREATE OR REPLACE FUNCTION public.itbmo_accounting_reports(p_entity text, p_profile uuid, p_month date, p_currency text, p_code text DEFAULT NULL::text, p_offset integer DEFAULT 0)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE
 SET search_path TO ''
AS $function$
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
          when expense.entry_id is not null then 'expense'
          when movement.operation='payment' then 'expense_payment' when movement.operation='reversal' then 'expense_reversal'
          when fx_close.entry_id=page.id then 'fx_year_end' when fx_close.reversal_id=page.id then 'fx_year_end_reversal'
          when historical.entry_id is not null then 'historical'
          when tax.kind='payment' then 'tax_payment' when tax.kind='accrual' then 'tax_accrual' end,
        'source_reference',coalesce(sent.paypal_reference,received.bank_reference,e.refund_paypal_reference,
          e.fee_paypal_reference,e.billing_capture_reference,e.paypal_movement_reference,expense.document_id::text,movement.reference,movement.document_id::text,historical.reference,tax.reference),
        'source_description',coalesce(historical.concept,upper(tax.tax)||' · '||tax.period_start::text,
          case when fx_close.entry_id is not null then fx_close.original_usd::text||' USD · Valor previo '||fx_close.carrying_crc::text||' CRC · Valor de cierre '||fx_close.closing_crc::text||' CRC · '||fx_close.evidence end),
        'fx',case when fx.entry_id is not null then jsonb_build_object('original',fx.original_amount::text,
          'original_tax',fx.original_tax::text,'rate',rate.crc_per_usd::text,'date',fx.rate_date,
          'revision',fx.rate_revision,'evidence',fx.evidence,'rate_evidence',rate.evidence) end,
        'related_id',coalesce(sent.deposit_id,received.departure_id,e.refund_sale_entry_id,e.fee_sale_entry_id,movement.reverses_entry_id,origin.entry_id,allocation.entry_id,case when fx_close.entry_id=page.id then fx_close.reversal_id else fx_close.entry_id end)
        ) order by page.entry_date,page.id) from page
        join public.accounting_journal_entries e on e.entity_key=p_entity and e.id=page.id
        left join public.accounting_paypal_bank_transfers sent on sent.entity_key=p_entity and sent.departure_id=page.id
        left join public.accounting_paypal_bank_transfers received on received.entity_key=p_entity and received.deposit_id=page.id
        left join public.accounting_document_expense_posts expense on expense.entity_key=p_entity and expense.entry_id=page.id
        left join public.accounting_expense_movements movement on movement.entity_key=p_entity and movement.entry_id=page.id
        left join public.accounting_document_expense_posts origin on origin.document_id=movement.expense_document_id
        left join public.accounting_opening_payables allocation on allocation.id=movement.opening_allocation_id
        left join public.accounting_historical_entries historical on historical.entity_key=p_entity and historical.entry_id=page.id
        left join public.accounting_tax_events tax on tax.entity_key=p_entity and tax.entry_id=page.id
        left join public.accounting_fx_year_end fx_close on fx_close.entity_key=p_entity and page.id in (fx_close.entry_id,fx_close.reversal_id)
        left join public.accounting_journal_fx fx on fx.entity_key=p_entity and fx.entry_id=page.id
        left join public.accounting_bccr_sale_rates rate on rate.entity_key=fx.entity_key and rate.effective_date=fx.rate_date
          and rate.revision=fx.rate_revision),'[]'::jsonb))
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
$function$
;
