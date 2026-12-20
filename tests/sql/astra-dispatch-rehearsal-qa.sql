-- Run in QA only, all temporary records rolled back.
begin;
set local role service_role;
do $$
declare d record; a uuid; v integer; r jsonb; t timestamptz; addr text:='qa-rehearsal-'||gen_random_uuid()||'@example.com';
begin
 select x.plan_id,x.candidate_index,x.locale,x.actor,p.market,coalesce(z.version,0) as version into d
 from public.outreach_astra_message_drafts x
 join public.outreach_astra_campaign_plans p on p.id=x.plan_id
 join public.outreach_campaigns c on p.campaign_id=c.id
 left join lateral (select version,review_state from public.outreach_astra_message_revisions where plan_id=x.plan_id and candidate_index=x.candidate_index and locale=x.locale order by version desc limit 1) z on true
 where x.state='complete' and coalesce(z.review_state,'pending')='pending' and c.state in ('draft','active') and p.market<>'UA'
 and p.brief_revision=c.astra_brief_revision and p.market=c.astra_market and p.locale=c.astra_locale
 and p.id=(select id from public.outreach_astra_campaign_plans where campaign_id=c.id and brief_revision=c.astra_brief_revision order by created_at desc,id desc limit 1)
 and public.itbmo_accounting_admin(x.actor)
 limit 1;
 if not found then raise exception 'QA fixture missing';end if;
 a:=d.actor;
 r:=public.itbmo_astra_message_review(a,d.plan_id,d.candidate_index,d.locale,d.version,'approve',null,null,null,true);
 if r->>'status'<>'ok' then raise exception 'approve: %',r;end if;
 v:=(r->>'version')::int;
 r:=public.itbmo_astra_dispatch_rehearsal(a,'rehearse',d.plan_id,d.candidate_index,d.locale,v,d.market);
 if r->>'state'<>'permission_required' then raise exception 'missing permission: %',r;end if;
 r:=public.itbmo_astra_contact_permission(a,'record',addr,'explicit_request',d.plan_id,d.candidate_index,d.locale,v,'Synthetic QA only, rolled back');
 if r->>'status'<>'ok' then raise exception 'permission: %',r;end if;
 r:=public.itbmo_astra_dispatch_rehearsal(a,'status',d.plan_id,d.candidate_index,d.locale,v,d.market);
 if r->>'state'<>'ready' then raise exception 'ready: %',r;end if;
 r:=public.itbmo_astra_dispatch_rehearsal(a,'rehearse',d.plan_id,d.candidate_index,d.locale,v,d.market);
 if r->>'state'<>'simulated' or r->>'external_send_enabled'<>'false' then raise exception 'rehearse: %',r;end if;
 t:=(r->>'created_at')::timestamptz;
 r:=public.itbmo_astra_dispatch_rehearsal(a,'rehearse',d.plan_id,d.candidate_index,d.locale,v,d.market);
 if r->>'state'<>'simulated' or (r->>'created_at')::timestamptz is distinct from t then raise exception 'idempotency: %',r;end if;
 r:=public.itbmo_astra_contact_permission(a,'block',addr,'opt_out',null,null,null,null,null);
 if r->>'blocked'<>'true' then raise exception 'block: %',r;end if;
 r:=public.itbmo_astra_dispatch_rehearsal(a,'rehearse',d.plan_id,d.candidate_index,d.locale,v,d.market);
 if r->>'state'<>'recipient_blocked' then raise exception 'exclusion: %',r;end if;
 r:=public.itbmo_astra_message_review(a,d.plan_id,d.candidate_index,d.locale,v,'reopen',null,null,'QA rollback',false);
 if r->>'status'<>'ok' then raise exception 'reopen: %',r;end if;
 r:=public.itbmo_astra_dispatch_rehearsal(a,'rehearse',d.plan_id,d.candidate_index,d.locale,v,d.market);
 if r->>'status'<>'not_approved' then raise exception 'obsolete version: %',r;end if;
 r:=public.itbmo_astra_dispatch_rehearsal(gen_random_uuid(),'status',d.plan_id,d.candidate_index,d.locale,v,d.market);
 if r->>'status'<>'forbidden' then raise exception 'authorization: %',r;end if;
end $$;
rollback;
select 'PASS: permission, approval, rehearsal, duplicate, exclusion, stale revision, admin; rollback' as result;
