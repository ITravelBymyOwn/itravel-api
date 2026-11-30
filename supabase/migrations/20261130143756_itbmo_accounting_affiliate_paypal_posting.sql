alter table public.accounting_journal_entries
  add column affiliate_document_id uuid unique references public.accounting_documents(id),
  add column paypal_movement_reference text unique references public.accounting_paypal_movements(reference),
  add column source_rule text,
  add column source_evidence text,
  add constraint accounting_journal_affiliate_origin check (
    (affiliate_document_id is null and paypal_movement_reference is null and source_rule is null and source_evidence is null)
    or (opening_batch_id is null and affiliate_document_id is not null and paypal_movement_reference is not null
      and source_rule is not null and source_evidence is not null
      and char_length(btrim(source_evidence)) between 5 and 500)
  );

create function public.itbmo_paypal_affiliate_journal(
  p_entity text, p_profile uuid, p_reference text, p_post boolean default false, p_evidence text default null
) returns jsonb
language plpgsql security invoker set search_path = '' as $$
declare
  doc public.accounting_documents%rowtype;
  movement public.accounting_paypal_movements%rowtype;
  settings public.accounting_opening_settings%rowtype;
  entry uuid;
  evidence_text text := btrim(coalesce(p_evidence,''));
  rule_name constant text := 'paypal_affiliate_settlement_v1';
  accounts text[];
  fee numeric;
  proposal jsonb;
  posting_status text := 'ready';
begin
  if p_entity is distinct from 'itbmo-cr' or p_post is null or not exists (
    select 1 from public.accounting_entity_memberships m
    join public.accounting_members a using (profile_id)
    join public.profiles p on p.id=m.profile_id
    where m.entity_key=p_entity and m.profile_id=p_profile and (not p_post or m.can_edit)
      and a.enabled and p.email_verified and p.account_status='active'
  ) then return jsonb_build_object('status','forbidden'); end if;
  if p_reference is null or p_reference !~ '^[A-Z0-9-]{1,64}$'
    or (p_post and char_length(evidence_text) not between 5 and 500)
    then return jsonb_build_object('status','invalid'); end if;

  select id into entry from public.accounting_journal_entries
    where entity_key=p_entity and paypal_movement_reference=p_reference;
  if found then return jsonb_build_object('status','posted','id',entry); end if;

  select * into doc from public.accounting_documents
    where entity_key=p_entity and ready and affiliate_settlement and direction='income' and paypal_reference=p_reference;
  if not found then return jsonb_build_object('status','document_missing'); end if;
  select * into movement from public.accounting_paypal_movements where reference=p_reference;
  if not found then return jsonb_build_object('status','movement_missing'); end if;
  if movement.event_code not in ('T0000','T0001','T0015','T0023') or movement.net_amount<=0 or movement.fee_amount>0
    or exists (select 1 from public.accounting_billing_sales
      where provider='paypal' and upper(capture_reference)=p_reference)
    then return jsonb_build_object('status','ineligible'); end if;
  if doc.currency <> movement.currency or doc.issue_date <> movement.movement_date or doc.total <> movement.gross_amount
    or movement.gross_amount + movement.fee_amount <> movement.net_amount
    or movement.gross_amount <> trunc(movement.gross_amount,2) or movement.net_amount <> trunc(movement.net_amount,2)
    or movement.fee_amount <> trunc(movement.fee_amount,2)
    or movement.gross_amount >= 10000000000000
    then return jsonb_build_object('status','mismatch'); end if;

  fee := -movement.fee_amount;
  accounts := case when fee > 0 then array['1110','5100','4200'] else array['1110','4200'] end;
  select jsonb_agg(jsonb_build_object('code',code,'name',name,
    'debit', (case code when '1110' then movement.net_amount when '5100' then fee else 0 end)::numeric(15,2)::text,
    'credit',(case code when '4200' then movement.gross_amount else 0 end)::numeric(15,2)::text) order by code)
  into proposal from public.accounting_chart_accounts where entity_key=p_entity and code=any(accounts) and postable;
  if coalesce(jsonb_array_length(proposal),0) <> cardinality(accounts)
    then return jsonb_build_object('status','accounts_missing'); end if;

  select * into settings from public.accounting_opening_settings where entity_key=p_entity;
  if not found or not exists (
    select 1 from public.accounting_journal_entries where entity_key=p_entity and opening_batch_id is not null
  ) then
    posting_status := 'opening_pending';
  elsif movement.currency <> settings.functional_currency or movement.movement_date <= settings.cutoff_date then
    posting_status := 'outside_opening';
  elsif (select blocked from public.accounting_period_events
         where entity_key=p_entity and period_start=date_trunc('month',movement.movement_date::timestamp)::date
         order by version desc limit 1) then
    posting_status := 'period_blocked';
  end if;
  if not p_post then
    return jsonb_build_object('status','preview','date',movement.movement_date,'currency',movement.currency,
      'issuer',doc.issuer,'document',doc.document_number,'reference',p_reference,'lines',proposal,'posting_status',posting_status);
  end if;
  if posting_status <> 'ready' then return jsonb_build_object('status',posting_status); end if;

  insert into public.accounting_journal_entries
    (entity_key,entry_date,currency,line_count,total,posted_by,affiliate_document_id,paypal_movement_reference,source_rule,source_evidence)
  values (p_entity,movement.movement_date,movement.currency,cardinality(accounts),movement.gross_amount,p_profile,
    doc.id,movement.reference,rule_name,evidence_text)
  on conflict do nothing returning id into entry;
  if not found then
    select id into entry from public.accounting_journal_entries
      where entity_key=p_entity and affiliate_document_id=doc.id and paypal_movement_reference=movement.reference;
    if not found then return jsonb_build_object('status','conflict'); end if;
    return jsonb_build_object('status','posted','id',entry);
  end if;
  insert into public.accounting_journal_lines(entity_key,entry_id,code,debit,credit)
    select p_entity,entry,l.code,l.debit,l.credit
    from jsonb_to_recordset(proposal) as l(code text,debit numeric,credit numeric);
  return jsonb_build_object('status','posted','id',entry);
end;
$$;
revoke all on function public.itbmo_paypal_affiliate_journal(text,uuid,text,boolean,text) from public, anon, authenticated;
grant execute on function public.itbmo_paypal_affiliate_journal(text,uuid,text,boolean,text) to service_role;
