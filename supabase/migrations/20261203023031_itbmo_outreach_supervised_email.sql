create table public.outreach_dispatch (
 draft_id uuid primary key references public.outreach_activity(id),
 actor uuid not null references public.profiles(id),
 recipient text not null,
 subject text not null check(char_length(subject) between 3 and 160),
 state text not null default 'pending' check(state in ('pending','accepted','uncertain')),
 provider_id text unique,
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now()
);
create table public.outreach_inbound_receipts (
 message_id text primary key,
 draft_id uuid not null references public.outreach_dispatch(draft_id),
 received_at timestamptz not null default now()
);
alter table public.outreach_dispatch enable row level security;
alter table public.outreach_inbound_receipts enable row level security;
revoke all on public.outreach_dispatch,public.outreach_inbound_receipts from public,anon,authenticated,service_role;
grant select,insert,update on public.outreach_dispatch to service_role;
grant select,insert on public.outreach_inbound_receipts to service_role;

create function public.itbmo_outreach_mail(p_actor uuid,p_action text,p_data jsonb)
returns jsonb language plpgsql set search_path to '' as $$
declare
 a public.outreach_activity%rowtype;
 tracked public.outreach_dispatch%rowtype;
 ident text;
begin
 if p_action='receive' then
   select * into tracked from public.outreach_dispatch
    where provider_id=p_data->>'reply_to' and recipient=p_data->>'sender' and state='accepted';
   if not found then return jsonb_build_object('status','unmatched'); end if;
   ident:=p_data->>'message_id';
   if not coalesce(char_length(ident) between 3 and 300,false)
     or not coalesce(char_length(p_data->>'body') between 3 and 4000,false) then return jsonb_build_object('status','invalid'); end if;
   insert into public.outreach_inbound_receipts(message_id,draft_id) values(ident,tracked.draft_id) on conflict do nothing;
   if not found then return jsonb_build_object('status','duplicate'); end if;
   select * into strict a from public.outreach_activity where id=tracked.draft_id;
   insert into public.outreach_activity(prospect_id,actor,campaign,kind,medium,locale,body)
      values(a.prospect_id,tracked.actor,a.campaign,'reply','email',a.locale,p_data->>'body');
   return jsonb_build_object('status','saved');
 end if;

 if not public.itbmo_accounting_admin(p_actor) then return jsonb_build_object('status','forbidden'); end if;
 select d.* into a from public.outreach_activity d
   join public.outreach_draft_approvals ap on ap.activity_id=d.id
   where d.id=(p_data->>'id')::uuid and d.kind='draft' and d.medium='email';
 if not found then return jsonb_build_object('status','not_approved'); end if;
 if p_action='read' then
   select * into tracked from public.outreach_dispatch where draft_id=a.id;
   return jsonb_build_object('status','ok','state',tracked.state,'recipient',tracked.recipient,'sent_at',tracked.updated_at);
 end if;
 if p_action='claim' then
   if exists(select 1 from public.outreach_prospects where id=a.prospect_id and merged_into is not null)
     or (a.campaign is not null and not exists(select 1 from public.outreach_campaigns
        where lower(name)=lower(a.campaign) and state='active'))
     then return jsonb_build_object('status','campaign_blocked'); end if;
   insert into public.outreach_dispatch(draft_id,actor,recipient,subject)
     values(a.id,p_actor,p_data->>'recipient',p_data->>'subject') on conflict do nothing returning * into tracked;
   if not found then return jsonb_build_object('status','already_dispatched'); end if;
   return jsonb_build_object('status','claimed','body',a.body);
 elsif p_action in ('accepted','uncertain') then
   ident:=p_data->>'provider_id';
   if p_action='accepted' and not coalesce(char_length(ident) between 3 and 300,false)
      then return jsonb_build_object('status','invalid'); end if;
   update public.outreach_dispatch set state=p_action,provider_id=ident,updated_at=now()
     where draft_id=a.id and actor=p_actor and state='pending' returning * into tracked;
   if not found then return jsonb_build_object('status','already_dispatched'); end if;
   if p_action='accepted' then
     insert into public.outreach_activity(prospect_id,actor,campaign,kind,medium,locale,body)
       values(a.prospect_id,p_actor,a.campaign,'sent','email',a.locale,left('Aceptado por Brevo · '||tracked.subject||E'\n\n'||a.body,4000));
   end if;
   return jsonb_build_object('status','saved');
 end if;
 return jsonb_build_object('status','invalid');
end;
$$;
revoke all on function public.itbmo_outreach_mail(uuid,text,jsonb) from public,anon,authenticated;
grant execute on function public.itbmo_outreach_mail(uuid,text,jsonb) to service_role;
