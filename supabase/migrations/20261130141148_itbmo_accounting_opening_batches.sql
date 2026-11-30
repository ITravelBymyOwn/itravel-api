create table public.accounting_opening_batches (
  id uuid primary key default gen_random_uuid(),
  entity_key text not null,
  opening_date date not null,
  currency text not null,
  status text not null default 'draft' check (status in ('draft', 'approved', 'discarded')),
  lines jsonb not null check (jsonb_typeof(lines) = 'array' and jsonb_array_length(lines) between 2 and 250),
  total numeric(18,2) not null check (total > 0),
  created_by uuid not null references public.profiles(id),
  created_at timestamptz not null default now(),
  approved_by uuid references public.profiles(id),
  approved_at timestamptz,
  approval_note text,
  discarded_by uuid references public.profiles(id),
  discarded_at timestamptz,
  discard_note text,
  foreign key (entity_key, currency) references public.accounting_entity_currencies(entity_key, currency),
  check ((approved_at is null) = (approved_by is null) and (approved_at is null) = (approval_note is null)),
  check ((discarded_at is null) = (discarded_by is null) and (discarded_at is null) = (discard_note is null)),
  check (status <> 'approved' or approved_at is not null),
  check (status <> 'draft' or approved_at is null),
  check ((status = 'discarded') = (discarded_at is not null))
);

create unique index accounting_opening_active_date
  on public.accounting_opening_batches (entity_key, opening_date) where status <> 'discarded';
create index accounting_opening_batch_list on public.accounting_opening_batches (entity_key, created_at desc, id desc);

alter table public.accounting_opening_batches enable row level security;
revoke all on public.accounting_opening_batches from public, anon, authenticated, service_role;
grant select, insert, update on public.accounting_opening_batches to service_role;

create function public.itbmo_opening_batch(
  p_entity text, p_profile uuid, p_action text, p_id uuid default null,
  p_date date default null, p_currency text default null, p_lines jsonb default null,
  p_expected text default null, p_note text default null
) returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  batch public.accounting_opening_batches%rowtype;
  canonical jsonb;
  debit_total numeric;
  credit_total numeric;
  valid_count integer;
  distinct_count integer;
  note text := btrim(coalesce(p_note, ''));
begin
  if not exists (
    select 1 from public.accounting_entity_memberships m
    join public.accounting_members a using (profile_id)
    join public.profiles p on p.id = m.profile_id
    where m.entity_key = p_entity and m.profile_id = p_profile and m.can_edit
      and a.enabled and p.email_verified and p.account_status = 'active'
  ) then
    return jsonb_build_object('status', 'forbidden');
  end if;

  if p_action = 'save' then
    if p_date is null or p_date < date '1900-01-01' or p_date >= date '2200-01-01'
       or jsonb_typeof(p_lines) is distinct from 'array' then
      return jsonb_build_object('status', 'invalid');
    end if;
    if jsonb_array_length(p_lines) not between 2 and 250 or not exists (
      select 1 from public.accounting_entity_currencies where entity_key = p_entity and currency = p_currency
    ) then
      return jsonb_build_object('status', 'invalid');
    end if;

    with parsed as (
      select item->>'code' as code,
        case when item->>'debit' ~ '^[0-9]{1,13}[.][0-9]{2}$' then (item->>'debit')::numeric(15,2) end as debit,
        case when item->>'credit' ~ '^[0-9]{1,13}[.][0-9]{2}$' then (item->>'credit')::numeric(15,2) end as credit
      from jsonb_array_elements(p_lines) as row(item)
    )
    select jsonb_agg(jsonb_build_object('code', r.code, 'name', c.name, 'debit', r.debit::text, 'credit', r.credit::text)
                     order by r.code),
      sum(r.debit), sum(r.credit), count(*), count(distinct r.code)
    into canonical, debit_total, credit_total, valid_count, distinct_count
    from parsed r join public.accounting_chart_accounts c
      on c.entity_key = p_entity and c.code = r.code and c.postable
    where r.debit is not null and r.credit is not null and (r.debit > 0) <> (r.credit > 0);

    if valid_count <> jsonb_array_length(p_lines) or distinct_count <> valid_count
       or debit_total is distinct from credit_total then
      return jsonb_build_object('status', 'invalid');
    end if;

    insert into public.accounting_opening_batches (entity_key, opening_date, currency, lines, total, created_by)
    values (p_entity, p_date, p_currency, canonical, debit_total, p_profile)
    on conflict (entity_key, opening_date) where status <> 'discarded' do nothing
    returning * into batch;
    if found then
      return jsonb_build_object('status', 'saved', 'id', batch.id);
    end if;

    select * into batch from public.accounting_opening_batches
    where entity_key = p_entity and opening_date = p_date and status <> 'discarded';
    if found and batch.currency = p_currency and batch.lines = canonical then
      return jsonb_build_object('status', 'unchanged', 'id', batch.id);
    end if;
    return jsonb_build_object('status', 'conflict');
  end if;

  if char_length(note) not between 5 and 500 or p_id is null then
    return jsonb_build_object('status', 'invalid');
  end if;
  if p_action = 'approve' and p_expected = 'draft' then
    update public.accounting_opening_batches b
    set status = 'approved', approved_by = p_profile, approved_at = now(), approval_note = note
    where b.id = p_id and b.entity_key = p_entity and b.status = 'draft'
      and not exists (
        select 1 from jsonb_array_elements(b.lines) as row(item)
        where not exists (
          select 1 from public.accounting_chart_accounts c
          where c.entity_key = b.entity_key and c.code = item->>'code' and c.postable
        )
      );
  elsif p_action = 'discard' and p_expected in ('draft', 'approved') then
    update public.accounting_opening_batches
    set status = 'discarded', discarded_by = p_profile, discarded_at = now(), discard_note = note
    where id = p_id and entity_key = p_entity and status = p_expected;
  else
    return jsonb_build_object('status', 'invalid');
  end if;
  if found then
    return jsonb_build_object('status', 'saved', 'id', p_id);
  end if;
  return jsonb_build_object('status', 'conflict');
end;
$$;

revoke all on function public.itbmo_opening_batch(text,uuid,text,uuid,date,text,jsonb,text,text) from public, anon, authenticated;
grant execute on function public.itbmo_opening_batch(text,uuid,text,uuid,date,text,jsonb,text,text) to service_role;
