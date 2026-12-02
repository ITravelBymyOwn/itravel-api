create table public.accounting_receivable_assignments (
  entity_key text not null,
  entry_id uuid not null,
  code text not null check (code in ('1200','1210')),
  party text not null check (char_length(btrim(party)) between 2 and 150),
  reference text not null check (char_length(btrim(reference)) between 3 and 100),
  due_on date,
  evidence text not null check (char_length(btrim(evidence)) between 5 and 500),
  assigned_by uuid not null references public.profiles(id),
  assigned_at timestamptz not null default now(),
  primary key(entity_key,entry_id,code),
  foreign key(entity_key,entry_id,code) references public.accounting_journal_lines(entity_key,entry_id,code)
);
create table public.accounting_receivable_collections (
  entity_key text not null,
  entry_id uuid primary key,
  origin_id uuid not null,
  code text not null,
  reverses_entry_id uuid unique references public.accounting_receivable_collections(entry_id),
  foreign key(entity_key,entry_id,code) references public.accounting_journal_lines(entity_key,entry_id,code),
  foreign key(entity_key,origin_id,code) references public.accounting_receivable_assignments(entity_key,entry_id,code)
);
alter table public.accounting_receivable_assignments enable row level security;
alter table public.accounting_receivable_collections enable row level security;
revoke all on public.accounting_receivable_assignments,public.accounting_receivable_collections from public,anon,authenticated,service_role;
grant select,insert on public.accounting_receivable_assignments,public.accounting_receivable_collections to service_role;

create function public.itbmo_receivable_item(p_entity text,p_profile uuid,p_origin uuid,p_code text,p_operation text default 'inspect',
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
  if not coalesce(p_operation in ('inspect','assign','collect','reverse'),false) or not coalesce(p_code in ('1200','1210'),false)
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
      'evidence',h.evidence,'reverses',c.reverses_entry_id,'reversed_by',undo.entry_id) order by e.entry_date,e.posted_at,c.entry_id),'[]')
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
revoke all on function public.itbmo_receivable_item(text,uuid,uuid,text,text,boolean,date,text,text,text,text,date,uuid) from public,anon,authenticated;
grant execute on function public.itbmo_receivable_item(text,uuid,uuid,text,text,boolean,date,text,text,text,text,date,uuid) to service_role;

CREATE OR REPLACE FUNCTION public.itbmo_receivables_report(p_entity text, p_profile uuid, p_as_of date, p_currency text, p_code text DEFAULT NULL::text, p_offset integer DEFAULT 0)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE
 SET search_path TO ''
AS $function$
declare
  report jsonb;
begin
  if p_entity is distinct from 'itbmo-cr' or not exists (
    select 1 from public.accounting_entity_memberships m
    join public.accounting_members a using(profile_id)
    join public.profiles p on p.id=m.profile_id
    where m.entity_key=p_entity and m.profile_id=p_profile
      and a.enabled and p.email_verified and p.account_status='active'
  ) then return jsonb_build_object('status','forbidden'); end if;
  if p_as_of is null or p_as_of<date '1900-01-01' or p_as_of>=date '2200-01-01'
    or p_offset is null or p_offset not between 0 and 100000
    or (p_code is not null and p_code not in ('1200','1210'))
    or not exists(select 1 from public.accounting_entity_currencies where entity_key=p_entity and currency=p_currency)
  then return jsonb_build_object('status','invalid'); end if;

  with postings as (
    select l.code,l.debit,l.credit,e.id,e.entry_date,e.opening_batch_id is not null as opening
    from public.accounting_journal_lines l
    join public.accounting_journal_entries e on e.entity_key=l.entity_key and e.id=l.entry_id
    where l.entity_key=p_entity and l.code in ('1200','1210') and e.currency=p_currency and e.entry_date<=p_as_of
  ), linked as (
    select a.entry_id,a.code,a.party,a.reference,a.due_on,o.debit-o.credit+coalesce(col.change,0) as balance
    from public.accounting_receivable_assignments a join postings o on o.id=a.entry_id and o.code=a.code
    left join lateral (
      select sum(m.debit-m.credit) as change from public.accounting_receivable_collections c
      join postings m on m.id=c.entry_id and m.code=c.code
      where c.entity_key=p_entity and c.origin_id=a.entry_id and c.code=a.code
    ) col on true
    where a.entity_key=p_entity
  ), balances as (
    select a.code,a.name,coalesce(sum(p.debit-p.credit) filter(where p.opening),0.00) as opening,
      coalesce(sum(p.debit) filter(where not p.opening),0.00) as debit,
      coalesce(sum(p.credit) filter(where not p.opening),0.00) as credit
    from public.accounting_chart_accounts a left join postings p on p.code=a.code
    where a.entity_key=p_entity and a.code in ('1200','1210')
    group by a.code,a.name
  ), movements as (
    select * from postings where p_code is null or code=p_code
  ), page as (
    select * from movements order by entry_date desc,id,code limit 50 offset p_offset
  )
  select jsonb_build_object(
    'status','ok','count',(select count(*) from movements),
    'total',coalesce((select sum(opening+debit-credit) from balances),0.00)::text,
    'accounts',coalesce((select jsonb_agg(jsonb_build_object(
       'code',code,'name',name,'opening',opening::text,'debit',debit::text,'credit',credit::text,
       'balance',(opening+debit-credit)::text,
       'assigned',coalesce((select sum(k.balance) from linked k where k.code=balances.code),0.00)::text,
       'difference',(opening+debit-credit-coalesce((select sum(k.balance) from linked k where k.code=balances.code),0.00))::text)
       order by code) from balances),'[]'::jsonb),
    'rows',coalesce((select jsonb_agg(jsonb_build_object(
       'entry_id',p.id,'date',p.entry_date,'code',p.code,'debit',p.debit::text,'credit',p.credit::text,'opening',p.opening,
       'party',k.party,'reference',k.reference,'due_on',k.due_on,'item_balance',k.balance::text,
       'assignable',p.debit>p.credit and c.entry_id is null,
       'lines',(select jsonb_agg(jsonb_build_object('code',l.code,'name',a.name,'debit',l.debit::text,'credit',l.credit::text) order by l.code)
         from public.accounting_journal_lines l join public.accounting_chart_accounts a on a.entity_key=l.entity_key and a.code=l.code
         where l.entity_key=p_entity and l.entry_id=p.id)
     ) order by p.entry_date desc,p.id,p.code) from page p
       left join linked k on k.entry_id=p.id and k.code=p.code
       left join public.accounting_receivable_collections c on c.entity_key=p_entity and c.entry_id=p.id),'[]'::jsonb)
  ) into report;
  return report;
end;
$function$
;
