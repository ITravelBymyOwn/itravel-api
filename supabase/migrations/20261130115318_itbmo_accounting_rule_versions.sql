create table public.accounting_rule_versions (
  id uuid primary key default gen_random_uuid(),
  entity_key text not null,
  country text not null,
  rule_kind text not null check (rule_kind in ('accounting','tax')),
  rule_key text not null check (rule_key ~ '^[a-z][a-z0-9_-]{1,39}$'),
  version integer not null check (version > 0),
  title text not null check (char_length(title) between 2 and 120),
  criterion text not null check (char_length(criterion) between 5 and 2000),
  source_reference text not null check (char_length(source_reference) between 3 and 240),
  source_url text check (source_url ~ '^https://[^[:space:]]+$' and char_length(source_url) <= 600),
  effective_from date not null,
  status text not null default 'draft' check (status in ('draft','approved','rejected')),
  created_by uuid not null references public.profiles(id),
  created_at timestamptz not null default now(),
  reviewed_by uuid references public.profiles(id),
  reviewed_at timestamptz,
  review_note text,
  foreign key (entity_key,country) references public.accounting_entity_jurisdictions(entity_key,country),
  unique(entity_key,country,rule_kind,rule_key,version),
  check ((status='draft' and reviewed_by is null and reviewed_at is null and review_note is null) or
         (status<>'draft' and reviewed_by is not null and reviewed_at is not null and char_length(review_note) between 3 and 500))
);
create unique index accounting_rules_approved_date on public.accounting_rule_versions
  (entity_key,country,rule_kind,rule_key,effective_from) where status='approved';
create index accounting_rules_entity_list on public.accounting_rule_versions(entity_key,created_at desc,id desc);
alter table public.accounting_rule_versions enable row level security;
revoke all on public.accounting_rule_versions from public,anon,authenticated;
grant select, insert, update on public.accounting_rule_versions to service_role;

create function public.itbmo_create_accounting_rule(p_profile uuid,p_entity text,p_country text,
 p_kind text,p_key text,p_title text,p_criterion text,p_source text,p_url text,p_effective date)
returns text language plpgsql set search_path to '' as $fn$
declare next_version integer;
begin
 if not public.itbmo_accounting_admin(p_profile) or not exists (
  select 1 from public.accounting_entity_memberships where entity_key=p_entity and profile_id=p_profile and can_edit
 ) then return 'forbidden'; end if;
 perform 1 from public.accounting_entities where entity_key=p_entity for update;
 if not exists (select 1 from public.accounting_entity_jurisdictions where entity_key=p_entity and country=p_country)
 then return 'invalid'; end if;
 if exists (select 1 from public.accounting_rule_versions where entity_key=p_entity and country=p_country
   and rule_kind=p_kind and rule_key=p_key and status='draft' and effective_from=p_effective
   and title=btrim(p_title) and criterion=btrim(p_criterion) and source_reference=btrim(p_source)
   and source_url is not distinct from p_url)
 then return 'unchanged'; end if;
 select coalesce(max(version),0)+1 into next_version from public.accounting_rule_versions
 where entity_key=p_entity and country=p_country and rule_kind=p_kind and rule_key=p_key;
 insert into public.accounting_rule_versions
  (entity_key,country,rule_kind,rule_key,version,title,criterion,source_reference,source_url,effective_from,created_by)
 values (p_entity,p_country,p_kind,p_key,next_version,btrim(p_title),btrim(p_criterion),btrim(p_source),p_url,p_effective,p_profile);
 return 'saved';
exception when check_violation or not_null_violation then return 'invalid';
end $fn$;

create function public.itbmo_review_accounting_rule(p_profile uuid,p_entity text,p_id uuid,p_decision text,p_note text)
returns text language plpgsql set search_path to '' as $fn$
begin
 if not public.itbmo_accounting_admin(p_profile) or not exists (
  select 1 from public.accounting_entity_memberships where entity_key=p_entity and profile_id=p_profile and can_edit
 ) then return 'forbidden'; end if;
 if p_decision is null or p_decision not in ('approved','rejected') or
  coalesce(char_length(btrim(p_note)),0) not between 3 and 500 then return 'invalid'; end if;
 update public.accounting_rule_versions
 set status=p_decision, reviewed_by=p_profile, reviewed_at=now(), review_note=btrim(p_note)
 where entity_key=p_entity and id=p_id and status='draft';
 if not found then return 'conflict'; end if;
 return 'saved';
exception when unique_violation then return 'effective_conflict';
end $fn$;
revoke execute on function public.itbmo_create_accounting_rule(uuid,text,text,text,text,text,text,text,text,date),
 public.itbmo_review_accounting_rule(uuid,text,uuid,text,text) from public,anon,authenticated;
grant execute on function public.itbmo_create_accounting_rule(uuid,text,text,text,text,text,text,text,text,date),
 public.itbmo_review_accounting_rule(uuid,text,uuid,text,text) to service_role;
