alter table public.accounting_opening_batches
  drop constraint accounting_opening_batches_status_check,
  add constraint accounting_opening_batches_status_check
    check (status in ('draft','approved','discarded','posted')),
  add constraint accounting_opening_posted_requires_approval
    check (status <> 'posted' or approved_at is not null),
  add unique (entity_key, id);

create table public.accounting_opening_settings (
  entity_key text primary key,
  functional_currency text not null,
  cutoff_date date not null check (cutoff_date >= date '1900-01-01' and cutoff_date < date '2200-01-01'),
  confirmed_by uuid not null references public.profiles(id),
  confirmed_at timestamptz not null default now(),
  confirmation_reference text not null check (char_length(btrim(confirmation_reference)) between 5 and 500),
  foreign key (entity_key, functional_currency) references public.accounting_entity_currencies(entity_key, currency)
);

create table public.accounting_journal_entries (
  id uuid primary key default gen_random_uuid(),
  entity_key text not null,
  entry_date date not null,
  currency text not null,
  opening_batch_id uuid unique,
  line_count integer not null check (line_count between 2 and 250),
  total numeric(18,2) not null check (total > 0 and total <> 'NaN'::numeric),
  posted_by uuid not null references public.profiles(id),
  posted_at timestamptz not null default now(),
  unique (entity_key, id),
  foreign key (entity_key, currency) references public.accounting_entity_currencies(entity_key, currency),
  foreign key (entity_key, opening_batch_id) references public.accounting_opening_batches(entity_key,id)
);
create unique index accounting_journal_one_opening_per_entity
  on public.accounting_journal_entries (entity_key) where opening_batch_id is not null;

create table public.accounting_journal_lines (
  entity_key text not null,
  entry_id uuid not null,
  code text not null,
  debit numeric(15,2) not null,
  credit numeric(15,2) not null,
  primary key (entity_key, entry_id, code),
  foreign key (entity_key, entry_id) references public.accounting_journal_entries(entity_key,id),
  foreign key (entity_key, code) references public.accounting_chart_accounts(entity_key,code),
  check (debit >= 0 and credit >= 0 and (debit > 0) <> (credit > 0)),
  check (debit <> 'NaN'::numeric and credit <> 'NaN'::numeric)
);

alter table public.accounting_opening_settings enable row level security;
alter table public.accounting_journal_entries enable row level security;
alter table public.accounting_journal_lines enable row level security;
revoke all on public.accounting_opening_settings, public.accounting_journal_entries,
  public.accounting_journal_lines from public, anon, authenticated, service_role;
grant select on public.accounting_opening_settings to service_role;
grant select, insert on public.accounting_journal_entries, public.accounting_journal_lines to service_role;

create function public.itbmo_check_journal_balance() returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
declare
  target_id uuid;
  expected public.accounting_journal_entries%rowtype;
  row_count integer;
  debit_sum numeric;
  credit_sum numeric;
begin
  if tg_table_name = 'accounting_journal_entries' then
    target_id := new.id;
  else
    target_id := new.entry_id;
  end if;
  select * into strict expected from public.accounting_journal_entries
  where entity_key = new.entity_key and id = target_id;
  select count(*), sum(debit), sum(credit) into row_count, debit_sum, credit_sum
  from public.accounting_journal_lines where entity_key = expected.entity_key and entry_id = target_id;
  if row_count <> expected.line_count or
     debit_sum is distinct from expected.total or credit_sum is distinct from expected.total then
    raise exception using errcode = '23514', message = 'Unbalanced or incomplete journal entry';
  end if;
  return null;
end;
$$;
revoke all on function public.itbmo_check_journal_balance() from public, anon, authenticated;

create constraint trigger accounting_journal_check_entry
after insert on public.accounting_journal_entries
deferrable initially deferred for each row execute function public.itbmo_check_journal_balance();
create constraint trigger accounting_journal_check_lines
after insert on public.accounting_journal_lines
deferrable initially deferred for each row execute function public.itbmo_check_journal_balance();

create function public.itbmo_post_accounting_opening(p_entity text, p_profile uuid, p_batch uuid)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  batch public.accounting_opening_batches%rowtype;
  settings public.accounting_opening_settings%rowtype;
  entry_id_value uuid;
  expected_count integer;
  inserted_count integer;
begin
  if not exists (
    select 1 from public.accounting_entity_memberships m
    join public.accounting_members a using (profile_id)
    join public.profiles p on p.id = m.profile_id
    where m.entity_key = p_entity and m.profile_id = p_profile and m.can_edit
      and a.enabled and p.email_verified and p.account_status = 'active'
  ) then
    return jsonb_build_object('status','forbidden');
  end if;
  select * into batch from public.accounting_opening_batches
    where entity_key = p_entity and id = p_batch for update;
  if not found then
    return jsonb_build_object('status','missing');
  end if;
  if batch.status = 'posted' then
    select id into strict entry_id_value from public.accounting_journal_entries
      where entity_key = p_entity and opening_batch_id = p_batch;
    return jsonb_build_object('status','unchanged','id',entry_id_value);
  end if;
  if batch.status <> 'approved' then
    return jsonb_build_object('status','not_approved');
  end if;

  select * into settings from public.accounting_opening_settings where entity_key = p_entity;
  if not found then
    return jsonb_build_object('status','configuration_pending');
  end if;
  if batch.opening_date <> settings.cutoff_date or batch.currency <> settings.functional_currency then
    return jsonb_build_object('status','configuration_mismatch');
  end if;
  expected_count := jsonb_array_length(batch.lines);
  if expected_count <> (
    select count(*) from jsonb_to_recordset(batch.lines) as line(code text)
    join public.accounting_chart_accounts account on
      account.entity_key = p_entity and account.code = line.code and account.postable
  ) then
    return jsonb_build_object('status','invalid_account');
  end if;

  insert into public.accounting_journal_entries
    (entity_key, entry_date, currency, opening_batch_id, line_count, total, posted_by)
  values (p_entity, batch.opening_date, batch.currency, batch.id, expected_count, batch.total, p_profile)
  on conflict (entity_key) where opening_batch_id is not null do nothing
  returning id into entry_id_value;
  if not found then
    return jsonb_build_object('status','already_opened');
  end if;

  insert into public.accounting_journal_lines (entity_key, entry_id, code, debit, credit)
  select p_entity, entry_id_value, line.code, line.debit, line.credit
  from jsonb_to_recordset(batch.lines) as line(code text, debit numeric, credit numeric)
  join public.accounting_chart_accounts account on
    account.entity_key = p_entity and account.code = line.code and account.postable;
  get diagnostics inserted_count = row_count;
  if inserted_count <> expected_count then
    raise exception using errcode = '23514', message = 'Opening account is no longer postable';
  end if;

  update public.accounting_opening_batches set status = 'posted'
    where id = batch.id and entity_key = p_entity;
  return jsonb_build_object('status','posted','id',entry_id_value);
end;
$$;
revoke all on function public.itbmo_post_accounting_opening(text,uuid,uuid) from public, anon, authenticated;
grant execute on function public.itbmo_post_accounting_opening(text,uuid,uuid) to service_role;
