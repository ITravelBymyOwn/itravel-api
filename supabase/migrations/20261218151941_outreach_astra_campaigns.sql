-- Additive-only. Existing campaigns retain their original goals and activity links.
alter table public.outreach_campaigns
  add column astra_market text,
  add column astra_locale text,
  add column astra_brief_revision integer,
  add constraint outreach_campaigns_astra_brief_check check (
    (astra_market is null and astra_locale is null and astra_brief_revision is null)
    or (astra_market is not null and astra_market ~ '^[A-Z]{2}$'
      and astra_locale is not null and astra_locale in ('es','en','de','fr','pt-BR','it')
      and astra_brief_revision is not null and astra_brief_revision > 0 and goal is not null)
  );
create table public.outreach_astra_campaign_plans (
  id uuid primary key default gen_random_uuid(),
  campaign_id uuid not null references public.outreach_campaigns(id) on delete restrict,
  campaign_version integer not null check(campaign_version>0),
  brief_revision integer not null check(brief_revision>0),
  actor uuid not null references public.profiles(id) on delete restrict,
  market text not null check(market ~ '^[A-Z]{2}$'),
  locale text not null check(locale in ('es','en','de','fr','pt-BR','it')),
  goal text not null check(char_length(goal) between 5 and 240),
  strategy jsonb not null check(jsonb_typeof(strategy)='object' and octet_length(strategy::text)<=10000),
  created_at timestamptz not null default now(),
  unique(campaign_id,campaign_version)
);
alter table public.outreach_astra_campaign_plans enable row level security;
revoke all on public.outreach_astra_campaign_plans from public,anon,authenticated,service_role;
grant select,insert on public.outreach_astra_campaign_plans to service_role;
create index outreach_astra_campaign_plans_history_idx on public.outreach_astra_campaign_plans(campaign_id,created_at desc,id desc);
create index outreach_astra_campaign_plans_actor_idx on public.outreach_astra_campaign_plans(actor);

create function public.itbmo_astra_campaign(p_actor uuid,p_action text,p_data jsonb)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare c public.outreach_campaigns%rowtype; saved public.outreach_astra_campaign_plans%rowtype;
begin
  if not public.itbmo_accounting_admin(p_actor) then return jsonb_build_object('status','forbidden'); end if;
  if p_action in ('add','configure') and (
      coalesce(p_data->>'market','') !~ '^[A-Z]{2}$'
      or coalesce(p_data->>'locale','') not in ('es','en','de','fr','pt-BR','it')
      or char_length(coalesce(btrim(p_data->>'goal'),'')) not between 5 and 240
  ) then return jsonb_build_object('status','invalid'); end if;
  if p_action='add' then
    if char_length(coalesce(btrim(p_data->>'name'),'')) not between 2 and 100 then return jsonb_build_object('status','invalid'); end if;
    insert into public.outreach_campaigns(name,goal,changed_by,astra_market,astra_locale,astra_brief_revision)
      values(btrim(p_data->>'name'),btrim(p_data->>'goal'),p_actor,p_data->>'market',p_data->>'locale',1)
      on conflict ((lower(name))) do nothing returning * into c;
    if not found then return jsonb_build_object('status','duplicate'); end if;
    return jsonb_build_object('status','saved','id',c.id,'version',c.version);
  end if;
  if p_action not in ('configure','plan_save') then return jsonb_build_object('status','invalid'); end if;
  select * into c from public.outreach_campaigns
    where id=(p_data->>'id')::uuid and version=(p_data->>'version')::integer and state<>'closed' for update;
  if not found then return jsonb_build_object('status','conflict'); end if;
  if p_action='configure' then
    if c.astra_market is not distinct from (p_data->>'market') and c.astra_locale is not distinct from (p_data->>'locale')
      and c.goal is not distinct from btrim(p_data->>'goal') then return jsonb_build_object('status','saved','id',c.id,'version',c.version); end if;
    update public.outreach_campaigns set goal=btrim(p_data->>'goal'),astra_market=p_data->>'market',
      astra_locale=p_data->>'locale',astra_brief_revision=coalesce(astra_brief_revision,0)+1,
      version=version+1,changed_by=p_actor,updated_at=now() where id=c.id returning * into c;
    return jsonb_build_object('status','saved','id',c.id,'version',c.version);
  end if;
  if c.astra_brief_revision is null then return jsonb_build_object('status','brief_required'); end if;
  if coalesce(jsonb_typeof(p_data->'strategy'),'')<>'object' or octet_length((p_data->'strategy')::text)>10000
    then return jsonb_build_object('status','invalid'); end if;
  update public.outreach_campaigns set version=version+1,changed_by=p_actor,updated_at=now()
    where id=c.id returning * into c;
  insert into public.outreach_astra_campaign_plans(campaign_id,campaign_version,brief_revision,actor,market,locale,goal,strategy)
    values(c.id,c.version,c.astra_brief_revision,p_actor,c.astra_market,c.astra_locale,c.goal,p_data->'strategy') returning * into saved;
  return jsonb_build_object('status','ok','version',c.version,'plan',to_jsonb(saved));
end;
$$;
revoke all on function public.itbmo_astra_campaign(uuid,text,jsonb) from public,anon,authenticated,service_role;
grant execute on function public.itbmo_astra_campaign(uuid,text,jsonb) to service_role;
comment on function public.itbmo_astra_campaign(uuid,text,jsonb) is 'Server-side ASTRA campaign brief and immutable strategy. No external sends, no attribution changes.';
