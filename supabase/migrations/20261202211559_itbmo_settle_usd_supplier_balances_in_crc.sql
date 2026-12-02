create table public.accounting_expense_fx_payments (
  entry_id uuid primary key references public.accounting_expense_movements(entry_id),
  usd_amount numeric(15,2) not null check(usd_amount>0),
  bank_crc numeric(15,2) not null check(bank_crc>0),
  carrying_crc numeric(15,2) not null check(carrying_crc>0),
  difference_crc numeric(15,2) generated always as (bank_crc-carrying_crc) stored
);
alter table public.accounting_expense_fx_payments enable row level security;
revoke all on public.accounting_expense_fx_payments from public,anon,authenticated,service_role;
grant select,insert on public.accounting_expense_fx_payments to service_role;

CREATE OR REPLACE FUNCTION public.itbmo_document_expense_fx(p_entity text, p_profile uuid, p_document uuid, p_post boolean DEFAULT false, p_account text DEFAULT NULL::text, p_mode text DEFAULT NULL::text, p_evidence text DEFAULT NULL::text, p_fx_revision integer DEFAULT NULL)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare
  doc public.accounting_documents%rowtype;
  settings public.accounting_opening_settings%rowtype;
  entry uuid;
  source_identity text;
  allowed_accounts jsonb;
  contra text;
  book_total numeric;
  currency text;
  rate public.accounting_bccr_sale_rates%rowtype;
  fx jsonb;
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
  if exists(select 1 from public.accounting_opening_payables where entity_key=p_entity
    and document_identity=source_identity and released_at is null) then
    return jsonb_build_object('status','conflict');
  end if;
  select entry_id into entry from public.accounting_document_expense_posts where entity_key=p_entity and document_identity=source_identity;
  if found then
    if exists(select 1 from public.accounting_document_expense_posts where entity_key=p_entity and document_id=p_document)
      then return jsonb_build_object('status','posted','entry_id',entry); end if;
    return jsonb_build_object('status','conflict');
  end if;

  select * into settings from public.accounting_opening_settings where entity_key=p_entity;
  if not found or not exists(select 1 from public.accounting_journal_entries where entity_key=p_entity and opening_batch_id is not null)
    then gate:='opening_pending';
  elsif (doc.currency<>settings.functional_currency and not(doc.currency='USD' and settings.functional_currency='CRC')) or doc.issue_date<=settings.cutoff_date
    then gate:='basis_pending';
  elsif (select blocked from public.accounting_period_events where entity_key=p_entity
    and period_start=date_trunc('month',doc.issue_date::timestamp)::date order by version desc limit 1)
    then gate:='period_blocked';
  end if;
  book_total:=doc.total;
  currency:=doc.currency;
  if gate='ready' and doc.currency='USD' and settings.functional_currency='CRC' then
    if p_post then perform pg_advisory_xact_lock(hashtextextended(p_entity||':bccr-sale-rate:'||doc.issue_date::text,0)); end if;
    select * into rate from public.accounting_bccr_sale_rates where entity_key=p_entity and effective_date=doc.issue_date
      order by revision desc limit 1;
    if not found then return jsonb_build_object('status','fx_rate_missing','date',doc.issue_date); end if;
    if p_post and p_fx_revision is distinct from rate.revision then return jsonb_build_object('status','fx_rate_changed'); end if;
    book_total:=round(doc.total*rate.crc_per_usd,2);
    if book_total<=0 or book_total>=10000000000000 then return jsonb_build_object('status','fx_amount_invalid'); end if;
    currency:='CRC';
    fx:=jsonb_build_object('original',doc.total::text,'rate',rate.crc_per_usd::text,'revision',rate.revision,'date',doc.issue_date);
  end if;
  if p_account is null and not p_post then
    select coalesce(jsonb_agg(jsonb_build_object('code',code,'name',name) order by code),'[]'::jsonb) into allowed_accounts
    from public.accounting_chart_accounts where entity_key=p_entity and postable and account_type in ('expense','cost')
    and code not in ('5100','5300','6500','6600','6700');
    return jsonb_build_object('status','select','accounts',allowed_accounts,'date',doc.issue_date,
      'currency',currency,'total',book_total::numeric(15,2)::text,'posting_status',gate,'fx',fx);
  end if;
  if p_account is null or not coalesce(p_mode in ('bank','payable'),false)
    or coalesce(char_length(btrim(p_evidence)),0) not between 5 and 500 then return jsonb_build_object('status','invalid'); end if;
  if gate<>'ready' then return jsonb_build_object('status',gate); end if;
  if not exists(select 1 from public.accounting_chart_accounts where entity_key=p_entity and code=p_account
    and postable and account_type in ('expense','cost') and code not in ('5100','5300','6500','6600','6700'))
    then return jsonb_build_object('status','invalid'); end if;
  contra:=case when p_mode='bank' then '1100' else '2100' end;
  select jsonb_agg(jsonb_build_object('code',code,'name',name,
    'debit',(case when code=p_account then book_total else 0 end)::numeric(15,2)::text,
    'credit',(case when code=contra then book_total else 0 end)::numeric(15,2)::text) order by code) into proposal
    from public.accounting_chart_accounts where entity_key=p_entity and postable and code in (p_account,contra);
  if coalesce(jsonb_array_length(proposal),0)<>2 then return jsonb_build_object('status','accounts_missing'); end if;
  if not p_post then return jsonb_build_object('status','preview','date',doc.issue_date,'currency',currency,'lines',proposal,'fx',fx); end if;
  insert into public.accounting_journal_entries(entity_key,entry_date,currency,line_count,total,posted_by)
    values(p_entity,doc.issue_date,currency,2,book_total,p_profile) returning id into entry;
  insert into public.accounting_journal_lines(entity_key,entry_id,code,debit,credit)
    select p_entity,entry,l.code,l.debit,l.credit from jsonb_to_recordset(proposal) as l(code text,debit numeric,credit numeric);
  insert into public.accounting_document_expense_posts(entity_key,document_id,document_identity,entry_id,payment_mode,evidence)
    values(p_entity,p_document,source_identity,entry,p_mode,btrim(p_evidence));
  if fx is not null then
    insert into public.accounting_journal_fx(entity_key,entry_id,rate_date,rate_revision,original_amount,original_tax,evidence)
      values(p_entity,entry,doc.issue_date,rate.revision,doc.total,doc.tax,btrim(p_evidence));
  end if;
  return jsonb_build_object('status','posted','entry_id',entry);
end;
$function$;

CREATE OR REPLACE FUNCTION public.itbmo_expense_movement_fx(p_entity text, p_profile uuid, p_document uuid, p_action text DEFAULT 'inspect'::text, p_post boolean DEFAULT false, p_date date DEFAULT NULL::date, p_amount text DEFAULT NULL::text, p_reference text DEFAULT NULL::text, p_evidence text DEFAULT NULL::text, p_target uuid DEFAULT NULL::uuid, p_usd_amount text DEFAULT NULL::text, p_expected_carry text DEFAULT NULL::text)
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
    'original_usd',settled.usd_amount::text,'bank_crc',settled.bank_crc::text,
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
    if fx.entry_id is not null then
      if not coalesce(p_usd_amount ~ '^[0-9]{1,13}(\.[0-9]{1,2})?$',false) then return jsonb_build_object('status','invalid'); end if;
      usd:=p_usd_amount::numeric;
    elsif p_usd_amount is not null then return jsonb_build_object('status','invalid'); end if;
    select e.id,e.entry_date,coalesce(p.bank_crc,e.total) as total,m.evidence,p.usd_amount into existing from public.accounting_expense_movements m
      join public.accounting_journal_entries e on e.entity_key=m.entity_key and e.id=m.entry_id
      left join public.accounting_expense_fx_payments p on p.entry_id=m.entry_id
      where m.entity_key=p_entity and m.document_id=p_document and m.reference=p_reference;
    if found then
      if (existing.entry_date,existing.total,existing.evidence)=(p_date,amount,btrim(p_evidence))
        and existing.usd_amount is not distinct from usd then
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
    insert into public.accounting_expense_fx_payments(entry_id,usd_amount,bank_crc,carrying_crc) values(entry,usd,amount,carrying);
  end if;
  return jsonb_build_object('status','posted','entry_id',entry);
end;
$function$
;
revoke all on function public.itbmo_expense_movement_fx(text,uuid,uuid,text,boolean,date,text,text,text,uuid,text,text) from public,anon,authenticated;
grant execute on function public.itbmo_expense_movement_fx(text,uuid,uuid,text,boolean,date,text,text,text,uuid,text,text) to service_role;

create or replace function public.itbmo_expense_movement(p_entity text, p_profile uuid, p_document uuid, p_action text default 'inspect', p_post boolean default false, p_date date default null, p_amount text default null, p_reference text default null, p_evidence text default null, p_target uuid default null)
returns jsonb language sql set search_path to '' as $$
  select public.itbmo_expense_movement_fx(p_entity,p_profile,p_document,p_action,p_post,p_date,p_amount,p_reference,p_evidence,p_target)
$$;