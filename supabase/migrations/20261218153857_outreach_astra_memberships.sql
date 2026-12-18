-- ASTRA membership is independent of outreach activities and financial attribution.
create table public.outreach_astra_memberships (
  id uuid primary key default gen_random_uuid(),
  campaign_id uuid not null references public.outreach_campaigns(id) on delete restrict,
  prospect_id uuid not null references public.outreach_prospects(id) on delete restrict,
  added_by uuid not null references public.profiles(id) on delete restrict,
  added_at timestamptz not null default now(),
  removed_by uuid references public.profiles(id) on delete restrict,
  removed_at timestamptz,
  constraint outreach_astra_membership_removal check ((removed_at is null)=(removed_by is null))
);
create unique index outreach_astra_memberships_active_pair on public.outreach_astra_memberships(campaign_id,prospect_id) where removed_at is null;
create index outreach_astra_memberships_prospect on public.outreach_astra_memberships(prospect_id,campaign_id);
alter table public.outreach_astra_memberships enable row level security;
revoke all on public.outreach_astra_memberships from public,anon,authenticated,service_role;
grant select,insert on public.outreach_astra_memberships to service_role;
grant update(removed_at,removed_by) on public.outreach_astra_memberships to service_role;

create function public.itbmo_astra_membership(p_actor uuid,p_action text,p_data jsonb)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare c public.outreach_campaigns%rowtype; p public.outreach_prospects%rowtype;
  cid uuid; pid uuid; result jsonb; total bigint; n integer;
  page_offset integer := coalesce((p_data->>'offset')::integer,0);
begin
  if not public.itbmo_accounting_admin(p_actor) then return jsonb_build_object('status','forbidden'); end if;
  if page_offset not between 0 and 100000 then return jsonb_build_object('status','invalid'); end if;
  if p_action='choices' then
    select coalesce(jsonb_agg(to_jsonb(q) order by q.name,q.id),'[]'::jsonb) into result
    from (select id,name,state,astra_market,astra_locale from public.outreach_campaigns
      where state in ('draft','active','paused') and astra_brief_revision is not null
      and (coalesce(p_data->>'search','')='' or strpos(lower(name),lower(p_data->>'search'))>0)
      order by name,id limit 51 offset page_offset) q;
    return jsonb_build_object('status','ok','rows',result);
  end if;
  if p_action='counts' then
    select coalesce(jsonb_object_agg(q.campaign_id,q.total),'{}'::jsonb) into result
    from (select m.campaign_id,count(distinct coalesce(child.merged_into,child.id)) total
      from public.outreach_astra_memberships m join public.outreach_prospects child on child.id=m.prospect_id
      where m.removed_at is null and m.campaign_id in (select value::uuid from jsonb_array_elements_text(p_data->'ids'))
      group by m.campaign_id) q;
    return jsonb_build_object('status','ok','counts',result);
  end if;
  if p_action in ('prospect','add','remove') then
    pid=(p_data->>'prospect_id')::uuid;
    select * into p from public.outreach_prospects where id=pid;
    if not found then return jsonb_build_object('status','missing'); end if;
    if p.merged_into is not null then return jsonb_build_object('status','conflict'); end if;
  end if;
  if p_action='prospect' then
    select coalesce(jsonb_agg(to_jsonb(q) order by q.name,q.id),'[]'::jsonb) into result
    from (select distinct c.id,c.name,c.state,c.astra_market,c.astra_locale
      from public.outreach_astra_memberships m join public.outreach_prospects child on child.id=m.prospect_id
      join public.outreach_campaigns c on c.id=m.campaign_id
      where m.removed_at is null and coalesce(child.merged_into,child.id)=pid
      order by c.name,c.id limit 51 offset page_offset) q;
    return jsonb_build_object('status','ok','rows',result);
  end if;
  if p_action not in ('members','add','remove') then return jsonb_build_object('status','invalid'); end if;
  cid=(p_data->>'campaign_id')::uuid;
  if p_action='members' then
    if not exists(select 1 from public.outreach_campaigns where id=cid) then return jsonb_build_object('status','missing'); end if;
    with members as (
      select coalesce(child.merged_into,child.id) root_id,min(m.added_at) added_at
      from public.outreach_astra_memberships m join public.outreach_prospects child on child.id=m.prospect_id
      where m.campaign_id=cid and m.removed_at is null group by coalesce(child.merged_into,child.id)
    ), page as (
      select root.id,root.name,root.channel,root.country,root.language,root.stage,root.source_url,m.added_at
      from members m join public.outreach_prospects root on root.id=m.root_id
      order by m.added_at desc,root.id limit 31 offset page_offset
    )
    select (select count(*) from members),coalesce((select jsonb_agg(to_jsonb(page) order by page.added_at desc,page.id) from page),'[]'::jsonb) into total,result;
    return jsonb_build_object('status','ok','total',total,'rows',result);
  end if;
  -- Serialize writes within a campaign, and reject stale/merged prospect identity.
  select * into c from public.outreach_campaigns where id=cid for update;
  if not found then return jsonb_build_object('status','missing'); end if;
  if c.state='closed' then return jsonb_build_object('status','campaign_closed'); end if;
  select * into p from public.outreach_prospects where id=pid and merged_into is null for update;
  if not found then return jsonb_build_object('status','conflict'); end if;
  if p_action='add' then
    if c.astra_brief_revision is null then return jsonb_build_object('status','brief_required'); end if;
    if p.stage='archived' then return jsonb_build_object('status','prospect_archived'); end if;
    if exists(select 1 from public.outreach_astra_memberships m join public.outreach_prospects child on child.id=m.prospect_id
      where m.campaign_id=cid and m.removed_at is null and coalesce(child.merged_into,child.id)=pid) then
      return jsonb_build_object('status','saved','changed',false); end if;
    insert into public.outreach_astra_memberships(campaign_id,prospect_id,added_by) values(cid,pid,p_actor);
    return jsonb_build_object('status','saved','changed',true);
  end if;
  update public.outreach_astra_memberships m set removed_at=now(),removed_by=p_actor
    from public.outreach_prospects child where child.id=m.prospect_id and coalesce(child.merged_into,child.id)=pid
    and m.campaign_id=cid and m.removed_at is null;
  get diagnostics n=row_count;
  return jsonb_build_object('status','saved','changed',n>0);
end;
$$;
revoke all on function public.itbmo_astra_membership(uuid,text,jsonb) from public,anon,authenticated,service_role;
grant execute on function public.itbmo_astra_membership(uuid,text,jsonb) to service_role;
