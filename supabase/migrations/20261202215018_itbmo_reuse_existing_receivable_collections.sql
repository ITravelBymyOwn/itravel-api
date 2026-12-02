alter table public.accounting_receivable_collections add column link_evidence text
  check (link_evidence is null or char_length(btrim(link_evidence)) between 5 and 500);
create or replace function public.itbmo_receivable_item(p_entity text,p_profile uuid,p_origin uuid,p_code text,p_operation text default 'inspect',
  p_post boolean default false,p_date date default null,p_amount text default null,p_reference text default null,p_evidence text default null,
  p_party text default null,p_due date default null,p_target uuid default null)
returns jsonb language plpgsql set search_path to '' as $$
declare
  can_edit boolean; origin record; item public.accounting_receivable_assignments%rowtype;
  existing record; target record; balance numeric; proposal jsonb; journal jsonb; id uuid; nominal numeric; concept text;
  movements jsonb; latest_date date;
begin
  select m.can_edit into can_edit from public.accounting_entity_memberships m
  join public.accounting_members a using(profile_id) join public.profiles p on p.id=m.profile_id
  where m.entity_key=p_entity and m.profile_id=p_profile and a.enabled and p.email_verified and p.account_status='active';
  if p_entity is distinct from 'itbmo-cr' or not found or p_post is null or (p_post and not can_edit)
    then return jsonb_build_object('status','forbidden'); end if;
  if not coalesce(p_operation in ('inspect','assign','collect','reverse','link'),false) or not coalesce(p_code in ('1200','1210'),false)
    or (p_operation='inspect' and p_post) then return jsonb_build_object('status','invalid'); end if;
  if p_post then
    perform pg_advisory_xact_lock(hashtextextended(p_entity||':historical-journal',0));
  end if;

  select e.entry_date,e.currency,l.debit-l.credit as amount,e.opening_batch_id is not null as opening into origin
    from public.accounting_journal_entries e join public.accounting_journal_lines l on l.entity_key=e.entity_key and l.entry_id=e.id
    where e.entity_key=p_entity and e.id=p_origin and l.code=p_code and l.debit>l.credit
      and not exists(select 1 from public.accounting_receivable_collections c where c.entry_id=e.id);
  if not found then return jsonb_build_object('status','missing'); end if;
  select * into item from public.accounting_receivable_assignments where entity_key=p_entity and entry_id=p_origin and code=p_code;
  select origin.amount+coalesce(sum(l.debit-l.credit),0),coalesce(max(e.entry_date),origin.entry_date),
    coalesce(jsonb_agg(jsonb_build_object('id',c.entry_id,'date',e.entry_date,'amount',e.total::text,'reference',h.reference,
      'evidence',coalesce(c.link_evidence,h.evidence),'reverses',c.reverses_entry_id,'reversed_by',undo.entry_id) order by e.entry_date,e.posted_at,c.entry_id),'[]')
  into balance,latest_date,movements
  from public.accounting_receivable_collections c
  join public.accounting_journal_entries e on e.entity_key=c.entity_key and e.id=c.entry_id
  join public.accounting_journal_lines l on l.entity_key=c.entity_key and l.entry_id=c.entry_id and l.code=c.code
  join public.accounting_historical_entries h on h.entity_key=c.entity_key and h.entry_id=c.entry_id
  left join public.accounting_receivable_collections undo on undo.reverses_entry_id=c.entry_id
  where c.entity_key=p_entity and c.origin_id=p_origin and c.code=p_code;

  if p_operation='inspect' then return jsonb_build_object('status','detail','party',item.party,'reference',item.reference,
    'due_on',item.due_on,'evidence',item.evidence,'date',origin.entry_date,'currency',origin.currency,'total',origin.amount::text,
    'balance',balance::text,'history',movements);
  end if;
  if coalesce(char_length(btrim(p_evidence)),0) not between 5 and 500 then return jsonb_build_object('status','invalid'); end if;
  if p_operation='assign' then
    if not p_post or coalesce(char_length(btrim(p_party)),0) not between 2 and 150
      or coalesce(char_length(btrim(p_reference)),0) not between 3 and 100
      or (p_due is not null and p_due not between date '1900-01-01' and date '2199-12-31')
      then return jsonb_build_object('status','invalid'); end if;
    if item.entry_id is not null then
      if (item.party,item.reference,item.evidence)=(btrim(p_party),btrim(p_reference),btrim(p_evidence))
        and item.due_on is not distinct from p_due then return jsonb_build_object('status','assigned'); end if;
      return jsonb_build_object('status','assigned_conflict');
    end if;
    insert into public.accounting_receivable_assignments(entity_key,entry_id,code,party,reference,due_on,evidence,assigned_by)
      values(p_entity,p_origin,p_code,btrim(p_party),btrim(p_reference),p_due,btrim(p_evidence),p_profile);
    return jsonb_build_object('status','assigned');
  end if;
  if item.entry_id is null then return jsonb_build_object('status','assignment_required'); end if;
  if p_operation='link' then
    select e.id,e.entry_date,e.total into target from public.accounting_journal_entries e
      join public.accounting_historical_entries h on h.entity_key=e.entity_key and h.entry_id=e.id
      join public.accounting_journal_lines receivable on receivable.entity_key=e.entity_key and receivable.entry_id=e.id and receivable.code=p_code
      join public.accounting_journal_lines bank on bank.entity_key=e.entity_key and bank.entry_id=e.id and bank.code='1100'
      where e.entity_key=p_entity and e.id=p_target and e.currency=origin.currency and e.line_count=2
        and receivable.credit=e.total and bank.debit=e.total;
    if not found then return jsonb_build_object('status','unavailable'); end if;
    select * into existing from public.accounting_receivable_collections c where c.entry_id=p_target;
    if found then
      if (existing.origin_id,existing.code,existing.link_evidence)=(p_origin,p_code,btrim(p_evidence)) then
        return jsonb_build_object('status','posted','entry_id',p_target);
      end if;
      return jsonb_build_object('status','reference_conflict');
    end if;
    if target.entry_date<latest_date or (origin.opening and target.entry_date<=origin.entry_date) then
      return jsonb_build_object('status','date_review');
    end if;
    if target.total>balance then return jsonb_build_object('status','balance_review'); end if;
    if not p_post then
      select jsonb_agg(jsonb_build_object('code',l.code,'name',a.name,'debit',l.debit::text,'credit',l.credit::text) order by l.debit desc)
      into proposal from public.accounting_journal_lines l join public.accounting_chart_accounts a on a.entity_key=l.entity_key and a.code=l.code
      where l.entity_key=p_entity and l.entry_id=p_target;
      return jsonb_build_object('status','preview','lines',proposal,'currency',origin.currency,'remaining',(balance-target.total)::text);
    end if;
    insert into public.accounting_receivable_collections(entity_key,entry_id,origin_id,code,link_evidence)
      values(p_entity,p_target,p_origin,p_code,btrim(p_evidence));
    return jsonb_build_object('status','posted','entry_id',p_target);
  end if;
  if p_date is null or p_date>(now() at time zone 'America/Costa_Rica')::date
    or not coalesce(p_reference ~ '^[A-Z0-9][A-Z0-9/_.-]{2,79}$',false) then return jsonb_build_object('status','invalid'); end if;

  if p_operation='reverse' then
    select c.entry_id,e.total into target from public.accounting_receivable_collections c
      join public.accounting_journal_entries e on e.entity_key=c.entity_key and e.id=c.entry_id
      where c.entity_key=p_entity and c.origin_id=p_origin and c.code=p_code and c.entry_id=p_target and c.reverses_entry_id is null;
    if not found then return jsonb_build_object('status','missing'); end if;
    nominal:=target.total;
  else
    if p_target is not null or not coalesce(p_amount ~ '^[0-9]{1,13}(\.[0-9]{1,2})?$',false)
      then return jsonb_build_object('status','invalid'); end if;
    nominal:=p_amount::numeric;
  end if;
  select c.*,e.entry_date,e.total,h.evidence into existing from public.accounting_historical_entries h
    join public.accounting_receivable_collections c on c.entry_id=h.entry_id and c.entity_key=h.entity_key
    join public.accounting_journal_entries e on e.id=c.entry_id and e.entity_key=c.entity_key
    where h.entity_key=p_entity and h.reference=p_reference;
  if found then
    if (existing.origin_id,existing.code,existing.entry_date,existing.total,existing.evidence)=(p_origin,p_code,p_date,nominal,btrim(p_evidence))
      and existing.reverses_entry_id is not distinct from p_target then return jsonb_build_object('status','posted','entry_id',existing.entry_id); end if;
    return jsonb_build_object('status','reference_conflict');
  end if;
  if p_date<latest_date or (origin.opening and p_date<=origin.entry_date) then return jsonb_build_object('status','date_review'); end if;
  if p_operation='collect' and (nominal<=0 or nominal>balance) then return jsonb_build_object('status','balance_review'); end if;
  if p_operation='collect' and exists (
    select 1 from public.accounting_journal_lines l join public.accounting_journal_entries e on e.entity_key=l.entity_key and e.id=l.entry_id
    where l.entity_key=p_entity and l.code=p_code and e.currency=origin.currency and l.credit>l.debit and e.entry_date<=p_date
      and not exists(select 1 from public.accounting_receivable_collections c where c.entry_id=e.id)
  ) then return jsonb_build_object('status','unassigned_credit'); end if;
  if p_target is not null and exists(select 1 from public.accounting_receivable_collections where reverses_entry_id=p_target)
    then return jsonb_build_object('status','already_reversed'); end if;
  concept:=case when p_operation='collect' then 'Cobro bancario · Cuentas por cobrar' else 'Reversión de cobro · Cuentas por cobrar' end;
  proposal:=jsonb_build_array(
    jsonb_build_object('code',case when p_operation='collect' then '1100' else p_code end,'debit',nominal::numeric(15,2)::text,'credit','0.00'),
    jsonb_build_object('code',case when p_operation='collect' then p_code else '1100' end,'debit','0.00','credit',nominal::numeric(15,2)::text));
  journal:=public.itbmo_historical_journal(p_entity,p_profile,jsonb_build_array(jsonb_build_object(
    'reference',p_reference,'entry_date',p_date::text,'currency',origin.currency,'concept',concept,'lines',proposal)),p_evidence,p_post);
  if journal->>'status' not in ('preview','posted') then return journal; end if;
  if journal#>>'{entries,0,state}'='existing' then return jsonb_build_object('status','reference_conflict'); end if;
  if not p_post then
    select jsonb_agg(l||jsonb_build_object('name',a.name) order by l->>'debit'='0.00') into proposal
      from jsonb_array_elements(proposal) l join public.accounting_chart_accounts a on a.entity_key=p_entity and a.code=l->>'code';
    return jsonb_build_object('status','preview','lines',proposal,'currency',origin.currency,
      'remaining',(balance+case when p_operation='collect' then -nominal else nominal end)::text);
  end if;
  id:=(journal#>>'{entries,0,entry_id}')::uuid;
  insert into public.accounting_receivable_collections(entity_key,entry_id,origin_id,code,reverses_entry_id)
    values(p_entity,id,p_origin,p_code,p_target);
  return jsonb_build_object('status','posted','entry_id',id);
end;
$$;
