create table public.accounting_period_events (
  entity_key text not null references public.accounting_entities(entity_key),
  period_start date not null check (extract(day from period_start) = 1),
  version integer not null check (version > 0),
  blocked boolean not null,
  reason text not null check (char_length(btrim(reason)) between 5 and 500),
  recorded_by uuid not null references public.profiles(id),
  recorded_at timestamptz not null default now(),
  primary key (entity_key, period_start, version)
);
create index accounting_journal_entries_reporting
  on public.accounting_journal_entries (entity_key, currency, entry_date, id);
create index accounting_journal_lines_by_account
  on public.accounting_journal_lines (entity_key, code, entry_id);

alter table public.accounting_period_events enable row level security;
revoke all on public.accounting_period_events from public, anon, authenticated, service_role;
grant select, insert on public.accounting_period_events to service_role;

create function public.itbmo_guard_accounting_period() returns trigger
language plpgsql security invoker set search_path = '' as $$
declare
  month_start date := date_trunc('month', new.entry_date::timestamp)::date;
begin
  perform pg_advisory_xact_lock(hashtextextended(new.entity_key || ':period:' || month_start::text, 0));
  if (select blocked from public.accounting_period_events
      where entity_key = new.entity_key and period_start = month_start
      order by version desc limit 1) then
    raise exception using errcode = '23514', message = 'ITBMO_ACCOUNTING_PERIOD_BLOCKED';
  end if;
  return new;
end;
$$;
revoke all on function public.itbmo_guard_accounting_period() from public, anon, authenticated;
create trigger accounting_guard_period before insert on public.accounting_journal_entries
for each row execute function public.itbmo_guard_accounting_period();

create function public.itbmo_change_accounting_period(
  p_entity text, p_profile uuid, p_month date, p_version integer, p_blocked boolean, p_reason text
) returns text
language plpgsql security invoker set search_path = '' as $$
declare
  last_event public.accounting_period_events%rowtype;
  reason_text text := btrim(coalesce(p_reason, ''));
begin
  if not exists (
    select 1 from public.accounting_entity_memberships m
    join public.accounting_members a using (profile_id)
    join public.profiles p on p.id = m.profile_id
    where m.entity_key = p_entity and m.profile_id = p_profile and m.can_edit
      and a.enabled and p.email_verified and p.account_status = 'active'
  ) then return 'forbidden'; end if;
  if p_month is null or p_month < date '1900-01-01' or p_month >= date '2200-01-01'
    or extract(day from p_month) <> 1 or p_blocked is null or p_version is null
    or char_length(reason_text) not between 5 and 500 then return 'invalid'; end if;

  perform pg_advisory_xact_lock(hashtextextended(p_entity || ':period:' || p_month::text, 0));
  select * into last_event from public.accounting_period_events
    where entity_key = p_entity and period_start = p_month order by version desc limit 1;
  if p_version <> coalesce(last_event.version, 0) then return 'conflict'; end if;
  if p_blocked = coalesce(last_event.blocked, false) then return 'unchanged'; end if;
  insert into public.accounting_period_events(entity_key,period_start,version,blocked,reason,recorded_by)
    values (p_entity,p_month,p_version+1,p_blocked,reason_text,p_profile);
  return 'changed';
end;
$$;
revoke all on function public.itbmo_change_accounting_period(text,uuid,date,integer,boolean,text) from public, anon, authenticated;
grant execute on function public.itbmo_change_accounting_period(text,uuid,date,integer,boolean,text) to service_role;

create function public.itbmo_accounting_reports(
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
      'rows',coalesce((select jsonb_agg(jsonb_build_object('id',id,'date',entry_date,'opening',opening,
        'debit',debit::text,'credit',credit::text,'balance',balance::text) order by entry_date,id) from page),'[]'::jsonb))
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
revoke all on function public.itbmo_accounting_reports(text,uuid,date,text,text,integer) from public, anon, authenticated;
grant execute on function public.itbmo_accounting_reports(text,uuid,date,text,text,integer) to service_role;
