create table public.accounting_owner_transfers (
  entity_key text not null,
  entry_id uuid primary key,
  direction text not null check (direction in ('contribution','withdrawal')),
  original_currency text not null check (original_currency in ('CRC','USD')),
  original_amount numeric(15,2) not null check (original_amount>0),
  reverses_entry_id uuid unique references public.accounting_owner_transfers(entry_id),
  foreign key(entity_key,entry_id) references public.accounting_journal_entries(entity_key,id)
);
alter table public.accounting_owner_transfers enable row level security;
revoke all on public.accounting_owner_transfers from public,anon,authenticated,service_role;
grant select,insert on public.accounting_owner_transfers to service_role;

create function public.itbmo_owner_transfer(p_entity text,p_profile uuid,p_operation text default 'list',
  p_post boolean default false,p_date date default null,p_currency text default null,p_amount text default null,
  p_book text default null,p_reference text default null,p_evidence text default null,p_target uuid default null,
  p_revision integer default null,p_before date default null)
returns jsonb language plpgsql set search_path to '' as $$
declare
  can_edit boolean; history jsonb;
  prior record; existing record;
  rate public.accounting_bccr_sale_rates%rowtype;
  operation text; denomination text; nominal numeric; carrying numeric; entry uuid;
  concept text; debit_code text; credit_code text; proposal jsonb; journal jsonb; fx jsonb;
begin
  select m.can_edit into can_edit from public.accounting_entity_memberships m
    join public.accounting_members a using(profile_id) join public.profiles p on p.id=m.profile_id
    where m.entity_key=p_entity and m.profile_id=p_profile and a.enabled and p.email_verified and p.account_status='active';
  if p_entity is distinct from 'itbmo-cr' or not found or p_post is null or (p_post and not can_edit)
    then return jsonb_build_object('status','forbidden'); end if;
  if p_operation='list' and not p_post then
    select coalesce(jsonb_agg(to_jsonb(item) order by item.date desc,item.reference),'[]') into history from (
      select tr.entry_id,tr.direction,tr.original_currency,tr.original_amount::text as original_amount,tr.reverses_entry_id,
        undo.entry_id as reversal_id,e.entry_date as date,e.total::text as book,h.reference,h.evidence
      from public.accounting_owner_transfers tr
      join public.accounting_journal_entries e on e.entity_key=tr.entity_key and e.id=tr.entry_id
      join public.accounting_historical_entries h on h.entity_key=tr.entity_key and h.entry_id=tr.entry_id
      left join public.accounting_owner_transfers undo on undo.reverses_entry_id=tr.entry_id
      where tr.entity_key=p_entity and e.entry_date >= coalesce(p_before,(now() at time zone 'America/Costa_Rica')::date-89)
      order by e.entry_date desc,h.reference limit 100
    ) item;
    return jsonb_build_object('status','list','rows',history);
  end if;
  if not coalesce(p_operation in ('contribution','withdrawal','reversal'),false)
    or p_date is null or p_date<date '1900-01-01' or p_date>(now() at time zone 'America/Costa_Rica')::date
    or not coalesce(p_reference ~ '^[A-Z0-9][A-Z0-9/_.-]{2,79}$',false)
    or coalesce(char_length(btrim(p_evidence)),0) not between 5 and 500 then
    return jsonb_build_object('status','invalid'); end if;
  -- Share the existing lock and one reference ledger with CSV imports and tax payments.
  if p_post then perform pg_advisory_xact_lock(hashtextextended(p_entity||':historical-journal',0)); end if;

  if p_operation='reversal' then
    select tr.direction,tr.original_currency,tr.original_amount,e.entry_date,e.total
      into prior from public.accounting_owner_transfers tr
      join public.accounting_journal_entries e on e.entity_key=tr.entity_key and e.id=tr.entry_id
      where tr.entity_key=p_entity and tr.entry_id=p_target and tr.reverses_entry_id is null;
    if not found then return jsonb_build_object('status','missing'); end if;
    if p_date<prior.entry_date then return jsonb_build_object('status','invalid'); end if;
    operation:=prior.direction;
    denomination:=prior.original_currency;
    nominal:=prior.original_amount;
    carrying:=prior.total;
  else
    if p_target is not null or not coalesce(p_currency in ('CRC','USD'),false)
      or not coalesce(p_amount ~ '^[0-9]{1,13}(\.[0-9]{1,2})?$',false)
      then return jsonb_build_object('status','invalid'); end if;
    operation:=p_operation;
    denomination:=p_currency;
    nominal:=p_amount::numeric;
    if nominal<=0 then return jsonb_build_object('status','invalid'); end if;
  end if;

  select tr.*,e.entry_date,e.total,h.evidence into existing
    from public.accounting_historical_entries h join public.accounting_journal_entries e on e.id=h.entry_id and e.entity_key=h.entity_key
    join public.accounting_owner_transfers tr on tr.entry_id=e.id and tr.entity_key=e.entity_key
    where h.entity_key=p_entity and h.reference=p_reference;
  if found then
    if (existing.direction,existing.original_currency,existing.original_amount,existing.entry_date,existing.evidence)
       =(operation,denomination,nominal,p_date,btrim(p_evidence))
      and existing.reverses_entry_id is not distinct from p_target
      and (p_operation<>'withdrawal' or denomination<>'USD' or existing.total::text=case
        when coalesce(p_book ~ '^[0-9]{1,13}(\.[0-9]{1,2})?$',false) then (p_book::numeric(15,2))::text end)
      then return jsonb_build_object('status','posted','entry_id',existing.entry_id); end if;
    return jsonb_build_object('status','reference_conflict');
  end if;
  if p_target is not null and exists(select 1 from public.accounting_owner_transfers where reverses_entry_id=p_target)
    then return jsonb_build_object('status','already_reversed'); end if;

  if p_operation<>'reversal' then
    if denomination='CRC' then carrying:=nominal;
    elsif p_operation='withdrawal' then
      if not coalesce(p_book ~ '^[0-9]{1,13}(\.[0-9]{1,2})?$',false) then return jsonb_build_object('status','invalid'); end if;
      carrying:=p_book::numeric;
    else
      if p_post then perform pg_advisory_xact_lock(hashtextextended(p_entity||':bccr-sale-rate:'||p_date::text,0)); end if;
      select * into rate from public.accounting_bccr_sale_rates where entity_key=p_entity and effective_date=p_date order by revision desc limit 1;
      if not found then return jsonb_build_object('status','fx_rate_missing','date',p_date); end if;
      if p_post and p_revision is distinct from rate.revision then return jsonb_build_object('status','fx_rate_changed'); end if;
      carrying:=round(nominal*rate.crc_per_usd,2);
      fx:=jsonb_build_object('original',nominal::text,'rate',rate.crc_per_usd::text,'date',p_date,'revision',rate.revision);
    end if;
  end if;
  if carrying<=0 or carrying>=10000000000000 then return jsonb_build_object('status','invalid'); end if;
  concept:=case when operation='contribution' then 'Aporte del propietario' else 'Retiro del propietario' end;
  debit_code:=case when operation='contribution' then '1100' else '3200' end;
  credit_code:=case when operation='contribution' then '3100' else '1100' end;
  if p_operation='reversal' then
    concept:='Reversión · '||concept;
    select credit_code,debit_code into debit_code,credit_code;
  end if;
  proposal:=jsonb_build_array(
    jsonb_build_object('code',debit_code,'debit',carrying::numeric(15,2)::text,'credit','0.00'),
    jsonb_build_object('code',credit_code,'debit','0.00','credit',carrying::numeric(15,2)::text));
  journal:=public.itbmo_historical_journal(p_entity,p_profile,jsonb_build_array(jsonb_build_object(
    'reference',p_reference,'entry_date',p_date::text,'currency','CRC','concept',concept,'lines',proposal)),p_evidence,p_post);
  if journal->>'status' not in ('preview','posted') then return journal; end if;
  if journal#>>'{entries,0,state}'='existing' then return jsonb_build_object('status','reference_conflict'); end if;
  if not p_post then
    select jsonb_agg(l||jsonb_build_object('name',a.name) order by l->>'debit'='0.00') into proposal
    from jsonb_array_elements(proposal) l join public.accounting_chart_accounts a on a.entity_key=p_entity and a.code=l->>'code';
    return jsonb_build_object('status','preview','lines',proposal,'date',p_date,'fx',fx,'book',carrying::numeric(15,2)::text,
      'original_currency',denomination,'original_amount',nominal::numeric(15,2)::text,'concept',concept);
  end if;
  entry:=(journal#>>'{entries,0,entry_id}')::uuid;
  insert into public.accounting_owner_transfers(entity_key,entry_id,direction,original_currency,original_amount,reverses_entry_id)
    values(p_entity,entry,operation,denomination,nominal,p_target);
  if fx is not null then
    insert into public.accounting_journal_fx(entity_key,entry_id,rate_date,rate_revision,original_amount,evidence)
      values(p_entity,entry,p_date,rate.revision,nominal,btrim(p_evidence));
  end if;
  return jsonb_build_object('status','posted','entry_id',entry);
end;
$$;
revoke all on function public.itbmo_owner_transfer(text,uuid,text,boolean,date,text,text,text,text,text,uuid,integer,date) from public,anon,authenticated;
grant execute on function public.itbmo_owner_transfer(text,uuid,text,boolean,date,text,text,text,text,text,uuid,integer,date) to service_role;

create or replace view public.accounting_bank_movement_amounts with (security_invoker=true) as
 SELECT l.entity_key,
    l.entry_id,
    e.entry_date,
    e.opening_batch_id,
        CASE
            WHEN owner.entry_id is not null THEN owner.original_currency
            WHEN (settlement.bank_currency = 'USD'::text) THEN 'USD'::text
            ELSE e.currency
        END AS currency,
        CASE
            WHEN owner.entry_id is not null THEN sign(l.debit-l.credit)*owner.original_amount
            WHEN (settlement.bank_currency = 'USD'::text) THEN
            CASE
                WHEN (movement.operation = 'reversal'::text) THEN settlement.usd_amount
                ELSE (- settlement.usd_amount)
            END
            ELSE (l.debit - l.credit)
        END AS amount
   FROM (((public.accounting_journal_lines l
     JOIN public.accounting_journal_entries e ON (((e.entity_key = l.entity_key) AND (e.id = l.entry_id))))
     LEFT JOIN public.accounting_expense_movements movement ON (((movement.entity_key = l.entity_key) AND (movement.entry_id = l.entry_id))))
     LEFT JOIN public.accounting_expense_fx_payments settlement ON ((settlement.entry_id = COALESCE(movement.reverses_entry_id, movement.entry_id))))
     LEFT JOIN public.accounting_owner_transfers owner ON owner.entity_key=l.entity_key AND owner.entry_id=l.entry_id
  WHERE (l.code = '1100'::text);