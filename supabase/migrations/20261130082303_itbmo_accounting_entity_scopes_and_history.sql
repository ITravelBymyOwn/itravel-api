alter table public.accounting_entities add column config_version integer not null default 1;
create table public.accounting_entity_memberships (
  entity_key text references public.accounting_entities(entity_key),
  profile_id uuid references public.accounting_members(profile_id),
  can_edit boolean not null default false,
  primary key (entity_key, profile_id)
);
insert into public.accounting_entity_memberships
select 'itbmo-cr', profile_id, true from public.accounting_members where enabled;

create table public.accounting_entity_config_history (
  entity_key text references public.accounting_entities(entity_key),
  version integer not null,
  changed_by uuid not null references public.profiles(id),
  changed_at timestamptz not null default now(),
  previous_name text not null,
  display_name text not null,
  primary key (entity_key, version)
);
alter table public.accounting_entity_memberships enable row level security;
alter table public.accounting_entity_config_history enable row level security;
revoke all on public.accounting_entity_memberships, public.accounting_entity_config_history from public,anon,authenticated;
grant select on public.accounting_entity_memberships,public.accounting_entity_config_history to service_role;

alter table public.accounting_documents add column entity_key text not null default 'itbmo-cr' references public.accounting_entities(entity_key);
create index accounting_documents_entity_period on public.accounting_documents(entity_key,issue_date desc,id) where ready;

create function public.itbmo_rename_accounting_entity(p_profile uuid,p_entity text,p_version integer,p_name text)
returns text language plpgsql set search_path to '' as $fn$
declare entity public.accounting_entities%rowtype;
begin
  if not public.itbmo_accounting_admin(p_profile) or not exists (
    select 1 from public.accounting_entity_memberships where entity_key=p_entity and profile_id=p_profile and can_edit
  ) then return 'forbidden'; end if;
  if coalesce(char_length(btrim(p_name)),0) not between 2 and 100 or p_name ~ '[[:cntrl:]]'
    or p_version is null or p_version < 1 then return 'invalid'; end if;
  select * into entity from public.accounting_entities where entity_key=p_entity for update;
  if not found then return 'forbidden'; end if;
  if entity.config_version <> p_version then return 'conflict'; end if;
  if entity.display_name=btrim(p_name) then return 'unchanged'; end if;
  update public.accounting_entities set display_name=btrim(p_name),config_version=config_version+1 where entity_key=p_entity;
  insert into public.accounting_entity_config_history(entity_key,version,changed_by,previous_name,display_name)
  values (p_entity,p_version+1,p_profile,entity.display_name,btrim(p_name));
  return 'saved';
end;
$fn$;
revoke execute on function public.itbmo_rename_accounting_entity(uuid,text,integer,text) from public,anon,authenticated;
grant execute on function public.itbmo_rename_accounting_entity(uuid,text,integer,text) to service_role;
