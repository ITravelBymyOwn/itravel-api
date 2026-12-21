-- Additive QA-first schema. No scheduling or production enablement in this migration.
create table public.smart_catalog_photo_prepare_control (
 id boolean primary key default true check(id),
 enabled boolean not null default false,
 day_utc date not null default (now() at time zone 'UTC')::date,
 attempts_today integer not null default 0 check(attempts_today>=0),
 max_attempts_day integer not null default 48 check(max_attempts_day between 1 and 96),
 max_storage_bytes bigint not null default 64000000 check(max_storage_bytes between 60000 and 700000000),
 lease_id uuid, lease_until timestamptz,
 check ((lease_id is null)=(lease_until is null))
);
insert into public.smart_catalog_photo_prepare_control(id) values(true);
create table public.smart_catalog_photo_prepared (
 city_id text not null, item_id text not null, subject text not null, source_photo jsonb not null,
 state text not null check(state in ('processing','prepared','failed','review')),
 attempts integer not null check(attempts between 1 and 3),
 lease_id uuid, retry_after timestamptz, updated_at timestamptz not null default now(),
 sha256 text check(sha256 ~ '^[a-f0-9]{64}$'),
 bytes integer check(bytes between 1 and 60000),
 width integer check(width between 1 and 480), height integer check(height between 1 and 480),
 last_error text,
 primary key(city_id,item_id),
 foreign key(city_id,item_id) references public.smart_catalog_photo_queue(city_id,item_id),
 check(state<>'prepared' or (sha256 is not null and bytes is not null and width is not null and height is not null)),
 check(state<>'processing' or lease_id is not null)
);
alter table public.smart_catalog_photo_prepare_control enable row level security;
alter table public.smart_catalog_photo_prepared enable row level security;
revoke all on public.smart_catalog_photo_prepare_control,public.smart_catalog_photo_prepared from public,anon,authenticated;
grant select,insert,update on public.smart_catalog_photo_prepare_control,public.smart_catalog_photo_prepared to service_role;

create function public.smart_catalog_photo_prepare_claim() returns jsonb
language plpgsql security invoker set search_path=pg_catalog,public,storage as $$
declare c public.smart_catalog_photo_prepare_control%rowtype; q public.smart_catalog_photo_queue%rowtype;
 l uuid; n integer; used bigint;
begin
 select * into c from public.smart_catalog_photo_prepare_control where id for update;
 if not found or not c.enabled then return jsonb_build_object('reason','disabled'); end if;
 if c.lease_until>now() then return jsonb_build_object('reason','busy'); end if;
 if c.day_utc<>(now() at time zone 'UTC')::date then
   update public.smart_catalog_photo_prepare_control set day_utc=(now() at time zone 'UTC')::date,attempts_today=0 where id;
   c.attempts_today:=0;
 end if;
 if c.attempts_today>=c.max_attempts_day then return jsonb_build_object('reason','daily_cap'); end if;
 -- Only read the storage metadata; actual storage operations go through Storage API.
 select coalesce(sum((metadata->>'size')::bigint),0) into used from storage.objects;
 if used+60000>c.max_storage_bytes then return jsonb_build_object('reason','storage_cap'); end if;
 update public.smart_catalog_photo_prepared set state='failed',lease_id=null,last_error='lease_expired',updated_at=now()
 where state='processing' and lease_id=c.lease_id;
 update public.smart_catalog_photo_prepare_control set lease_id=null,lease_until=null where id;
 select p.* into q from public.smart_catalog_photo_queue p
 left join public.smart_catalog_photo_prepared a using(city_id,item_id)
 where p.status='ready' and p.evidence->>'status'='ready' and jsonb_typeof(p.evidence->'photo')='object'
 and (a.city_id is null or a.source_photo is distinct from p.evidence->'photo' or a.subject is distinct from p.subject
      or (a.state='failed' and a.attempts<3 and a.retry_after<=now()))
 order by p.city_id,p.item_id limit 1;
 if not found then return jsonb_build_object('reason','no_work'); end if;
 select coalesce((select attempts from public.smart_catalog_photo_prepared where city_id=q.city_id and item_id=q.item_id and subject=q.subject and source_photo=q.evidence->'photo'),0)+1 into n;
 l:=gen_random_uuid();
 insert into public.smart_catalog_photo_prepared(city_id,item_id,subject,source_photo,state,attempts,lease_id,retry_after)
 values(q.city_id,q.item_id,q.subject,q.evidence->'photo','processing',n,l,now()+interval '1 hour')
 on conflict(city_id,item_id) do update set subject=excluded.subject,source_photo=excluded.source_photo,state='processing',
 attempts=excluded.attempts,lease_id=l,retry_after=excluded.retry_after,updated_at=now(),sha256=null,bytes=null,width=null,height=null,last_error=null;
 update public.smart_catalog_photo_prepare_control set attempts_today=attempts_today+1,lease_id=l,lease_until=now()+interval '5 minutes' where id;
 return jsonb_build_object('lease',l,'row',jsonb_build_object('city_id',q.city_id,'item_id',q.item_id,'subject',q.subject,'status',q.status,'evidence',q.evidence));
end $$;

create function public.smart_catalog_photo_prepare_finish(p_lease uuid,p_result jsonb,p_error text) returns jsonb
language plpgsql security invoker set search_path=pg_catalog,public,storage as $$
declare c public.smart_catalog_photo_prepare_control%rowtype; a public.smart_catalog_photo_prepared%rowtype;
 s text; h text; b integer; w integer; ht integer;
begin
 select * into c from public.smart_catalog_photo_prepare_control where id for update;
 if c.lease_id is distinct from p_lease or c.lease_until<=now() then return jsonb_build_object('reason','stale_lease'); end if;
 select * into a from public.smart_catalog_photo_prepared where lease_id=p_lease and state='processing' for update;
 if not found then return jsonb_build_object('reason','unknown_lease'); end if;
 if not exists(select 1 from public.smart_catalog_photo_queue q where q.city_id=a.city_id and q.item_id=a.item_id and q.subject=a.subject and q.status='ready' and q.evidence->>'status'='ready' and q.evidence->'photo'=a.source_photo) then
 s:='review';p_error:='source_changed';
 elsif p_result is null then s:='failed';
 else
  h:=p_result->>'sha256'; b:=(p_result->>'bytes')::int; w:=(p_result->>'width')::int; ht:=(p_result->>'height')::int;
  if h is null or h !~ '^[a-f0-9]{64}$' or b is null or b not between 1 and 60000 or w is null or w not between 1 and 480 or ht is null or ht not between 1 and 480
     or not exists(select 1 from storage.objects o where o.bucket_id='itbmo-smart-catalog-photo-qa' and o.name='sha256/'||h||'.webp' and o.metadata->>'mimetype'='image/webp' and (o.metadata->>'size')::int=b) then
    s:='failed';p_error:='invalid_storage_reference';
  else s:='prepared';p_error:=null;
  end if;
 end if;
 update public.smart_catalog_photo_prepared set state=s,lease_id=null,updated_at=now(),last_error=left(p_error,80),
 sha256=case when s='prepared' then h end,bytes=case when s='prepared' then b end,width=case when s='prepared' then w end,height=case when s='prepared' then ht end
 where city_id=a.city_id and item_id=a.item_id;
 update public.smart_catalog_photo_prepare_control set lease_id=null,lease_until=null where id;
 return jsonb_build_object('state',s,'city',a.city_id,'item',a.item_id);
end $$;
revoke all on function public.smart_catalog_photo_prepare_claim() from public,anon,authenticated;
revoke all on function public.smart_catalog_photo_prepare_finish(uuid,jsonb,text) from public,anon,authenticated;
grant execute on function public.smart_catalog_photo_prepare_claim() to service_role;
grant execute on function public.smart_catalog_photo_prepare_finish(uuid,jsonb,text) to service_role;
