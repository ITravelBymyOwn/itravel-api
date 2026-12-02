create table public.accounting_opening_payables (
  id uuid primary key default gen_random_uuid(),
  entity_key text not null,
  document_id uuid not null references public.accounting_documents(id),
  document_identity text not null,
  entry_id uuid not null,
  amount numeric(15,2) not null check(amount>0),
  evidence text not null check(char_length(btrim(evidence)) between 5 and 500),
  recorded_by uuid not null references public.profiles(id),
  recorded_at timestamptz not null default now(),
  released_by uuid references public.profiles(id),
  released_at timestamptz,
  release_evidence text,
  check ((released_at is null and released_by is null and release_evidence is null)
    or (released_at is not null and released_by is not null and coalesce(char_length(btrim(release_evidence)) between 5 and 500,false))),
  unique(id,document_id,entity_key),
  foreign key(entity_key,entry_id) references public.accounting_journal_entries(entity_key,id)
);
create unique index accounting_opening_payable_active_document on public.accounting_opening_payables(document_id)
  where released_at is null;
create unique index accounting_opening_payable_active_identity on public.accounting_opening_payables(entity_key,document_identity)
  where released_at is null;
create index accounting_opening_payables_entry on public.accounting_opening_payables(entry_id) where released_at is null;

create table public.accounting_payable_due_events (
  document_id uuid not null references public.accounting_documents(id),
  revision integer not null check(revision>0),
  due_date date check(due_date between date '1900-01-01' and date '2199-12-31'),
  evidence text not null check(char_length(btrim(evidence)) between 5 and 500),
  recorded_by uuid not null references public.profiles(id),
  recorded_at timestamptz not null default now(),
  primary key(document_id,revision)
);
alter table public.accounting_opening_payables enable row level security;
alter table public.accounting_payable_due_events enable row level security;
revoke all on public.accounting_opening_payables,public.accounting_payable_due_events from public,anon,authenticated,service_role;
grant select,insert on public.accounting_opening_payables,public.accounting_payable_due_events to service_role;
grant update(released_by,released_at,release_evidence) on public.accounting_opening_payables to service_role;

alter table public.accounting_expense_movements
  drop constraint accounting_expense_movements_document_id_fkey,
  add column opening_allocation_id uuid,
  add column expense_document_id uuid generated always as (case when opening_allocation_id is null then document_id end) stored,
  add foreign key(expense_document_id) references public.accounting_document_expense_posts(document_id),
  add foreign key(opening_allocation_id,document_id,entity_key) references public.accounting_opening_payables(id,document_id,entity_key);

create function public.itbmo_payable_document(
  p_entity text,p_profile uuid,p_document uuid,p_action text default 'inspect',
  p_amount text default null,p_due date default null,p_evidence text default null,p_revision integer default null,
  p_allocation uuid default null
) returns jsonb language plpgsql volatile security invoker set search_path='' as $$
declare
  doc public.accounting_documents%rowtype;
  allocation public.accounting_opening_payables%rowtype;
  due public.accounting_payable_due_events%rowtype;
  opening_id uuid;
  opening_date date;
  remaining numeric;
  requested numeric;
  identity_key text;
  eligible boolean;
  moved boolean;
  members_edit boolean;
begin
  if not coalesce(p_action in ('inspect','allocate','release','due'),false) then
    return jsonb_build_object('status','invalid'); end if;
  select m.can_edit into members_edit from public.accounting_entity_memberships m
    join public.accounting_members a using (profile_id) join public.profiles p on p.id=m.profile_id
    where m.entity_key=p_entity and m.profile_id=p_profile and a.enabled and p.email_verified and p.account_status='active';
  if p_entity is distinct from 'itbmo-cr' or not found or (p_action<>'inspect' and not members_edit) then
    return jsonb_build_object('status','forbidden');
  end if;
  if p_action in ('allocate','release') then
    perform pg_advisory_xact_lock(hashtextextended(p_entity||':opening-payables',0));
  end if;
  if p_action<>'inspect' then
    perform pg_advisory_xact_lock(hashtextextended(p_entity||':expense-movements:'||p_document,0));
    if coalesce(char_length(btrim(p_evidence)),0) not between 5 and 500 then
      return jsonb_build_object('status','invalid'); end if;
  end if;
  select * into doc from public.accounting_documents where id=p_document and entity_key=p_entity and ready
    and direction='expense' and document_kind in ('invoice','receipt');
  if not found then return jsonb_build_object('status','missing'); end if;
  select * into allocation from public.accounting_opening_payables where document_id=p_document and released_at is null;
  select * into due from public.accounting_payable_due_events where document_id=p_document order by revision desc limit 1;
  if p_action='due' then
    if coalesce(due.revision,0) is distinct from p_revision then return jsonb_build_object('status','conflict'); end if;
    if p_due is not null and (p_due<doc.issue_date or p_due>=date '2200-01-01') then
      return jsonb_build_object('status','invalid'); end if;
    if p_due is null and due.due_date is null then return jsonb_build_object('status','invalid'); end if;
    insert into public.accounting_payable_due_events(document_id,revision,due_date,evidence,recorded_by)
      values(p_document,p_revision+1,p_due,btrim(p_evidence),p_profile);
    return jsonb_build_object('status','saved');
  end if;
  select e.id,e.entry_date,l.credit-l.debit-
    (select coalesce(sum(s.amount),0) from public.accounting_opening_payables s where s.entry_id=e.id and s.released_at is null)
    into opening_id,opening_date,remaining
    from public.accounting_journal_entries e
    join public.accounting_journal_lines l on l.entity_key=e.entity_key and l.entry_id=e.id and l.code='2100'
    where e.entity_key=p_entity and e.opening_batch_id is not null and e.currency=doc.currency and l.credit>l.debit;
  identity_key:=case when doc.document_key is not null then 'key:'||doc.document_key
    when nullif(btrim(doc.document_number),'') is not null then jsonb_build_array(
      lower(coalesce(nullif(btrim(doc.issuer_id),''),btrim(doc.issuer))),lower(btrim(doc.document_number)))::text end;
  if p_action='allocate' and identity_key is not null then
    perform pg_advisory_xact_lock(hashtextextended(p_entity||':expense:'||identity_key,0));
  end if;
  eligible:=opening_id is not null and doc.issue_date<=opening_date and doc.total>0 and identity_key is not null
    and not exists(select 1 from public.accounting_document_expense_posts x where x.entity_key=p_entity and
      (x.document_id=p_document or x.document_identity=identity_key));
  moved:=exists(select 1 from public.accounting_expense_movements where opening_allocation_id=allocation.id);
  if p_action='inspect' then
    return jsonb_build_object('status','detail','can_edit',members_edit,'issue_date',doc.issue_date,'currency',doc.currency,
      'amount',doc.total::text,'due_date',due.due_date,'due_evidence',due.evidence,'revision',coalesce(due.revision,0),
      'opening_date',opening_date,'available',remaining::text,'eligible',eligible,'allocation_id',allocation.id,
      'allocated',allocation.amount::text,'allocation_evidence',allocation.evidence,'can_release',allocation.id is not null and not moved);
  end if;
  if p_action='release' then
    if allocation.id is null or allocation.id is distinct from p_allocation then return jsonb_build_object('status','conflict'); end if;
    if moved then return jsonb_build_object('status','has_movements'); end if;
    update public.accounting_opening_payables set released_at=now(),released_by=p_profile,release_evidence=btrim(p_evidence)
      where id=allocation.id;
    return jsonb_build_object('status','saved');
  end if;
  if eligible is not true then return jsonb_build_object('status','ineligible'); end if;
  if not coalesce(p_amount ~ '^[0-9]{1,13}(\.[0-9]{1,2})?$',false) then return jsonb_build_object('status','invalid'); end if;
  requested:=p_amount::numeric;
  if allocation.id is not null then
    if (allocation.amount,allocation.evidence)=(requested,btrim(p_evidence)) then return jsonb_build_object('status','saved'); end if;
    return jsonb_build_object('status','conflict');
  end if;
  if requested<=0 or requested>remaining or requested>doc.total then return jsonb_build_object('status','over_balance'); end if;
  if exists(select 1 from public.accounting_opening_payables where entity_key=p_entity
    and document_identity=identity_key and released_at is null) then return jsonb_build_object('status','conflict'); end if;
  insert into public.accounting_opening_payables(entity_key,document_id,document_identity,entry_id,amount,evidence,recorded_by)
    values(p_entity,p_document,identity_key,opening_id,requested,btrim(p_evidence),p_profile);
  return jsonb_build_object('status','saved');
end;
$$;
revoke all on function public.itbmo_payable_document(text,uuid,uuid,text,text,date,text,integer,uuid) from public,anon,authenticated;
grant execute on function public.itbmo_payable_document(text,uuid,uuid,text,text,date,text,integer,uuid) to service_role;

CREATE OR REPLACE FUNCTION public.itbmo_expense_movement(p_entity text, p_profile uuid, p_document uuid, p_action text DEFAULT 'inspect'::text, p_post boolean DEFAULT false, p_date date DEFAULT NULL::date, p_amount text DEFAULT NULL::text, p_reference text DEFAULT NULL::text, p_evidence text DEFAULT NULL::text, p_target uuid DEFAULT NULL::uuid)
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
  select coalesce(jsonb_agg(jsonb_build_object('entry_id',e.id,'operation',m.operation,'target',m.reverses_entry_id,
    'reference',m.reference,'evidence',m.evidence,'date',e.entry_date,'amount',e.total::text,
    'reversed',undo.entry_id is not null,'author',concat_ws(' ',p.first_name,p.last_name)) order by e.entry_date,e.posted_at,e.id),'[]'),
    greatest(original.entry_date+case when allocation.id is null then 0 else 1 end,max(e.entry_date)),
    coalesce(sum(e.total) filter (where m.operation='payment' and undo.entry_id is null),0),
    coalesce(bool_or(m.reverses_entry_id=original.id),false)
    into history,last_date,outstanding,reversed
    from public.accounting_expense_movements m
    join public.accounting_journal_entries e on e.entity_key=m.entity_key and e.id=m.entry_id
    join public.profiles p on p.id=e.posted_by
    left join public.accounting_expense_movements undo on undo.reverses_entry_id=m.entry_id
    where m.entity_key=p_entity and m.document_id=p_document;
  outstanding:=case when reversed or expense.payment_mode='bank' then 0 else initial_amount-outstanding end;

  if p_action='inspect' then
    return jsonb_build_object('status','detail','entry_id',original.id,'currency',original.currency,
      'date',original.entry_date,'last_date',last_date,'total',initial_amount::text,'opening',allocation.id is not null,
      'outstanding',outstanding::numeric(15,2)::text,'reversed',reversed,'mode',expense.payment_mode,'history',history);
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
    select e.id,e.entry_date,e.total,m.evidence into existing from public.accounting_expense_movements m
      join public.accounting_journal_entries e on e.entity_key=m.entity_key and e.id=m.entry_id
      where m.document_id=p_document and m.reference=p_reference;
    if found then
      if (existing.entry_date,existing.total,existing.evidence)=(p_date,amount,btrim(p_evidence)) then
        return jsonb_build_object('status','posted','entry_id',existing.id);
      end if;
      return jsonb_build_object('status','reference_conflict');
    end if;
    if expense.payment_mode<>'payable' or reversed then return jsonb_build_object('status','unavailable'); end if;
    if amount<=0 or amount>outstanding then return jsonb_build_object('status','amount_review'); end if;
    select jsonb_agg(jsonb_build_object('code',a.code,'name',a.name,
      'debit',(case when a.code='2100' then amount else 0 end)::numeric(15,2)::text,
      'credit',(case when a.code='1100' then amount else 0 end)::numeric(15,2)::text) order by a.code desc)
      into proposal from public.accounting_chart_accounts a
      where a.entity_key=p_entity and a.postable and a.code in ('1100','2100');
    if coalesce(jsonb_array_length(proposal),0)<>2 then return jsonb_build_object('status','accounts_missing'); end if;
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
    return jsonb_build_object('status','preview','date',p_date,'currency',original.currency,'lines',proposal);
  end if;
  insert into public.accounting_journal_entries(entity_key,entry_date,currency,line_count,total,posted_by)
    values(p_entity,p_date,original.currency,jsonb_array_length(proposal),amount,p_profile) returning id into entry;
  insert into public.accounting_journal_lines(entity_key,entry_id,code,debit,credit)
    select p_entity,entry,l.code,l.debit,l.credit from jsonb_to_recordset(proposal) as l(code text,debit numeric,credit numeric);
  insert into public.accounting_expense_movements(entity_key,document_id,entry_id,operation,reverses_entry_id,reference,evidence,opening_allocation_id)
    values(p_entity,p_document,entry,p_action,target.id,case when p_action='payment' then p_reference end,btrim(p_evidence),allocation.id);
  return jsonb_build_object('status','posted','entry_id',entry);
end;
$function$;

create or replace function public.itbmo_payables_report(
  p_entity text, p_profile uuid, p_as_of date, p_currency text, p_supplier text default '', p_offset integer default 0
) returns jsonb
language plpgsql stable security invoker set search_path='' as $$
declare
  report jsonb;
  search text:=lower(btrim(coalesce(p_supplier,'')));
begin
  if p_entity is distinct from 'itbmo-cr' or not exists (
    select 1 from public.accounting_entity_memberships m
    join public.accounting_members a using(profile_id)
    join public.profiles p on p.id=m.profile_id
    where m.entity_key=p_entity and m.profile_id=p_profile
      and a.enabled and p.email_verified and p.account_status='active'
  ) then return jsonb_build_object('status','forbidden'); end if;

  if p_as_of is null or p_as_of<date '1900-01-01' or p_as_of>=date '2200-01-01'
    or p_offset is null or p_offset not between 0 and 100000 or char_length(search)>100
    or not exists(select 1 from public.accounting_entity_currencies where entity_key=p_entity and currency=p_currency)
  then return jsonb_build_object('status','invalid'); end if;

  with origins as (
    select expense.document_id, origin.id as entry_id, original.credit-original.debit as amount, false as opening
    from public.accounting_document_expense_posts expense
    join public.accounting_journal_entries origin on origin.entity_key=expense.entity_key and origin.id=expense.entry_id
    join public.accounting_journal_lines original on original.entity_key=origin.entity_key and original.entry_id=origin.id and original.code='2100'
    where expense.entity_key=p_entity and expense.payment_mode='payable' and origin.currency=p_currency and origin.entry_date<=p_as_of
    union all
    select allocation.document_id, e.id, allocation.amount, true
    from public.accounting_opening_payables allocation
    join public.accounting_journal_entries e on e.entity_key=allocation.entity_key and e.id=allocation.entry_id
    where allocation.entity_key=p_entity and allocation.released_at is null and e.currency=p_currency and e.entry_date<=p_as_of
  ), tracked as (
    select origin.*, d.issue_date, d.issuer, terms.due_date,
      nullif(btrim(d.issuer_id),'') as issuer_id, coalesce(d.document_number,d.document_key) as reference,
      jsonb_build_array(d.jurisdiction,
        case when nullif(btrim(d.issuer_id),'') is null then 'name' else 'id' end,
        lower(coalesce(nullif(btrim(d.issuer_id),''),btrim(d.issuer)))) as supplier_key
    from origins origin
    join public.accounting_documents d on d.id=origin.document_id and d.entity_key=p_entity
    left join lateral (
      select due_date from public.accounting_payable_due_events where document_id=d.id order by revision desc limit 1
    ) terms on true
  ), changes as (
    select m.document_id, sum(l.credit-l.debit) as balance_change
    from tracked t
    join public.accounting_expense_movements m on m.document_id=t.document_id and m.entity_key=p_entity
    join public.accounting_journal_entries e on e.entity_key=m.entity_key and e.id=m.entry_id
    join public.accounting_journal_lines l on l.entity_key=e.entity_key and l.entry_id=e.id and l.code='2100'
    where e.currency=p_currency and e.entry_date<=p_as_of
    group by m.document_id
  ), balances as (
    select t.*, t.amount + coalesce(c.balance_change,0.00) as outstanding, p_as_of-t.issue_date as age
    from tracked t left join changes c using(document_id)
  ), open_items as (
    select *
    from balances b
    where b.outstanding>0 and (search='' or exists (
      select 1 from tracked alias where alias.supplier_key=b.supplier_key
      and (strpos(lower(alias.issuer),search)>0 or strpos(lower(alias.issuer_id),search)>0)
    ))
  ), page as (
    select open_items.*, sum(outstanding) over(partition by supplier_key) as supplier_balance
    from open_items order by supplier_key,issue_date,document_id limit 50 offset p_offset
  ), aging as (
    select count(*) as items, count(distinct supplier_key) as suppliers, coalesce(sum(outstanding),0.00) as total,
      coalesce(sum(outstanding) filter(where age between 0 and 30),0.00) as days_0_30,
      coalesce(sum(outstanding) filter(where age between 31 and 60),0.00) as days_31_60,
      coalesce(sum(outstanding) filter(where age between 61 and 90),0.00) as days_61_90,
      coalesce(sum(outstanding) filter(where age>90),0.00) as days_over_90,
      coalesce(sum(outstanding) filter(where due_date<p_as_of),0.00) as overdue,
      coalesce(sum(outstanding) filter(where due_date is null),0.00) as without_due_date
    from open_items
  ), control as (
    select coalesce(sum(l.credit-l.debit),0.00) as ledger,
      (select coalesce(sum(outstanding),0.00) from balances) as documented
    from public.accounting_journal_lines l
    join public.accounting_journal_entries e on e.entity_key=l.entity_key and e.id=l.entry_id
    where l.entity_key=p_entity and l.code='2100' and e.currency=p_currency and e.entry_date<=p_as_of
  )
  select jsonb_build_object('status','ok','count',aging.items,'suppliers',aging.suppliers,'total',aging.total::text,
    'aging',jsonb_build_object('days_0_30',aging.days_0_30::text,'days_31_60',aging.days_31_60::text,
      'days_61_90',aging.days_61_90::text,'days_over_90',aging.days_over_90::text),
    'overdue',aging.overdue::text,'without_due_date',aging.without_due_date::text,
    'ledger',control.ledger::text,'documented',control.documented::text,'difference',(control.ledger-control.documented)::text,
    'rows',coalesce((select jsonb_agg(jsonb_build_object(
      'document_id',page.document_id,'entry_id',page.entry_id,'issue_date',page.issue_date,'age',page.age,'due_date',page.due_date,'opening',page.opening,
      'issuer',page.issuer,'issuer_id',page.issuer_id,'reference',page.reference,'supplier_balance',page.supplier_balance::text,
      'amount',page.amount::text,'net_paid',(page.amount-page.outstanding)::text,'outstanding',page.outstanding::text
    ) order by page.supplier_key,page.issue_date,page.document_id) from page),'[]'::jsonb)
  ) into report from aging cross join control;
  return report;
end;
$$;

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
          when movement.operation='payment' then 'expense_payment' when movement.operation='reversal' then 'expense_reversal' end,
        'source_reference',coalesce(sent.paypal_reference,received.bank_reference,e.refund_paypal_reference,
          e.fee_paypal_reference,e.billing_capture_reference,e.paypal_movement_reference,expense.document_id::text,movement.reference,movement.document_id::text),
        'related_id',coalesce(sent.deposit_id,received.departure_id,e.refund_sale_entry_id,e.fee_sale_entry_id,movement.reverses_entry_id,origin.entry_id,allocation.entry_id)
        ) order by page.entry_date,page.id) from page
        join public.accounting_journal_entries e on e.entity_key=p_entity and e.id=page.id
        left join public.accounting_paypal_bank_transfers sent on sent.entity_key=p_entity and sent.departure_id=page.id
        left join public.accounting_paypal_bank_transfers received on received.entity_key=p_entity and received.deposit_id=page.id
        left join public.accounting_document_expense_posts expense on expense.entity_key=p_entity and expense.entry_id=page.id
        left join public.accounting_expense_movements movement on movement.entity_key=p_entity and movement.entry_id=page.id
        left join public.accounting_document_expense_posts origin on origin.document_id=movement.expense_document_id
        left join public.accounting_opening_payables allocation on allocation.id=movement.opening_allocation_id),'[]'::jsonb))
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
$function$;

create or replace function public.itbmo_document_expense(
  p_entity text,p_profile uuid,p_document uuid,p_post boolean default false,
  p_account text default null,p_mode text default null,p_evidence text default null
) returns jsonb
language plpgsql security invoker set search_path = '' as $$
declare
  doc public.accounting_documents%rowtype;
  settings public.accounting_opening_settings%rowtype;
  entry uuid;
  source_identity text;
  allowed_accounts jsonb;
  contra text;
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
  elsif doc.currency<>settings.functional_currency or doc.issue_date<=settings.cutoff_date
    then gate:='basis_pending';
  elsif (select blocked from public.accounting_period_events where entity_key=p_entity
    and period_start=date_trunc('month',doc.issue_date::timestamp)::date order by version desc limit 1)
    then gate:='period_blocked';
  end if;
  if p_account is null and not p_post then
    select coalesce(jsonb_agg(jsonb_build_object('code',code,'name',name) order by code),'[]'::jsonb) into allowed_accounts
    from public.accounting_chart_accounts where entity_key=p_entity and postable and account_type in ('expense','cost')
    and code not in ('5100','5300','6500','6600');
    return jsonb_build_object('status','select','accounts',allowed_accounts,'date',doc.issue_date,
      'currency',doc.currency,'total',doc.total::numeric(15,2)::text,'posting_status',gate);
  end if;
  if p_account is null or not coalesce(p_mode in ('bank','payable'),false)
    or coalesce(char_length(btrim(p_evidence)),0) not between 5 and 500 then return jsonb_build_object('status','invalid'); end if;
  if gate<>'ready' then return jsonb_build_object('status',gate); end if;
  if not exists(select 1 from public.accounting_chart_accounts where entity_key=p_entity and code=p_account
    and postable and account_type in ('expense','cost') and code not in ('5100','5300','6500','6600'))
    then return jsonb_build_object('status','invalid'); end if;
  contra:=case when p_mode='bank' then '1100' else '2100' end;
  select jsonb_agg(jsonb_build_object('code',code,'name',name,
    'debit',(case when code=p_account then doc.total else 0 end)::numeric(15,2)::text,
    'credit',(case when code=contra then doc.total else 0 end)::numeric(15,2)::text) order by code) into proposal
    from public.accounting_chart_accounts where entity_key=p_entity and postable and code in (p_account,contra);
  if coalesce(jsonb_array_length(proposal),0)<>2 then return jsonb_build_object('status','accounts_missing'); end if;
  if not p_post then return jsonb_build_object('status','preview','date',doc.issue_date,'currency',doc.currency,'lines',proposal); end if;
  insert into public.accounting_journal_entries(entity_key,entry_date,currency,line_count,total,posted_by)
    values(p_entity,doc.issue_date,doc.currency,2,doc.total,p_profile) returning id into entry;
  insert into public.accounting_journal_lines(entity_key,entry_id,code,debit,credit)
    select p_entity,entry,l.code,l.debit,l.credit from jsonb_to_recordset(proposal) as l(code text,debit numeric,credit numeric);
  insert into public.accounting_document_expense_posts(entity_key,document_id,document_identity,entry_id,payment_mode,evidence)
    values(p_entity,p_document,source_identity,entry,p_mode,btrim(p_evidence));
  return jsonb_build_object('status','posted','entry_id',entry);
end;
$$;
