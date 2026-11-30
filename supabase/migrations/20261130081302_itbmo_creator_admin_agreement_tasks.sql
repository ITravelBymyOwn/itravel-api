create table public.creator_agreement_tasks (
  creator_id uuid primary key references public.creator_partners(id),
  code text not null unique,
  created_at timestamptz not null default now(),
  resolved_at timestamptz,
  resolved_by uuid references public.profiles(id)
);
create table public.creator_agreement_alerts (
  id uuid primary key default gen_random_uuid(),
  creator_id uuid not null references public.creator_agreement_tasks(creator_id),
  profile_id uuid not null references public.profiles(id),
  attempts integer not null default 0,
  attempted_at timestamptz,
  sent_at timestamptz,
  unique(creator_id,profile_id)
);
alter table public.creator_agreement_tasks enable row level security;
alter table public.creator_agreement_alerts enable row level security;
revoke all on public.creator_agreement_tasks,public.creator_agreement_alerts from public,anon,authenticated;
grant select,insert,update on public.creator_agreement_tasks,public.creator_agreement_alerts to service_role;

create function public.itbmo_creator_agreement_task_trigger() returns trigger
language plpgsql set search_path to '' as $$
begin
  if tg_op = 'INSERT' and new.creator_id is not null and not new.active and
    exists (select 1 from public.creator_partners c where c.id=new.creator_id and c.creator_code=new.code and c.status='draft') then
    insert into public.creator_agreement_tasks(creator_id,code) values(new.creator_id,new.code)
    on conflict (creator_id) do nothing;
    insert into public.creator_agreement_alerts(creator_id,profile_id)
    select new.creator_id, m.profile_id from public.accounting_members m join public.profiles p on p.id=m.profile_id
      where m.enabled and p.account_status='active' and p.email_verified and p.auth_user_id is not null
    on conflict(creator_id,profile_id) do nothing;
  elsif tg_op = 'UPDATE' and new.active and new.metadata ? 'agreement_published_by' then
    update public.creator_agreement_tasks set resolved_at=now(),resolved_by=(new.metadata->>'agreement_published_by')::uuid
    where creator_id=new.creator_id and code=new.code and resolved_at is null;
  end if;
  return new;
end $$;
revoke execute on function public.itbmo_creator_agreement_task_trigger() from public,anon,authenticated;
create trigger itbmo_creator_agreement_task after insert or update of active,metadata on public.promo_codes
for each row execute function public.itbmo_creator_agreement_task_trigger();

create function public.itbmo_claim_creator_agreement_alerts(p_code text)
returns table(delivery_id uuid, recipient text)
language sql set search_path to '' as $$
  update public.creator_agreement_alerts a set attempted_at=now(),attempts=a.attempts+1
  from public.creator_agreement_tasks t,public.profiles p,public.accounting_members m
  where t.code=p_code and t.creator_id=a.creator_id and t.resolved_at is null
    and p.id=a.profile_id and m.profile_id=p.id and m.enabled and p.account_status='active'
    and p.email_verified and p.auth_user_id is not null and a.sent_at is null
    and (a.attempted_at is null or a.attempted_at < now()-interval '1 minute')
  returning a.id,p.email;
$$;
revoke execute on function public.itbmo_claim_creator_agreement_alerts(text) from public,anon,authenticated;
grant execute on function public.itbmo_claim_creator_agreement_alerts(text) to service_role;

create or replace function public.itbmo_publish_creator_deal(
  p_admin uuid, p_code text, p_mode text, p_discount numeric,
  p_commission_mode text, p_commission numeric
) returns jsonb
language plpgsql
set search_path to ''
as $function$
declare
  promo public.promo_codes%rowtype;
  partner public.creator_partners%rowtype;
  buyer_price integer := (public.itbmo_current_offer('preview')->>'base_price_cents')::integer;
  final_cents integer;
  commission_cents integer;
  revision text;
  sent boolean;
  recipient text;
  language text;
begin
  if not public.itbmo_accounting_admin(p_admin) then
    return jsonb_build_object('outcome','forbidden');
  end if;
  if p_code is null or p_code !~ '^[A-Z0-9][A-Z0-9_-]{2,39}$'
    or p_mode is null or p_mode not in ('fixed','percentage')
    or p_commission_mode is null or p_commission_mode not in ('fixed','percentage')
    or p_discount is null or p_discount <= 0 or p_discount > 999999.99 or p_discount <> round(p_discount,2)
    or p_commission is null or p_commission < 0 or p_commission > 999999.99 or p_commission <> round(p_commission,2)
    or (p_mode = 'percentage' and p_discount >= 100)
    or (p_commission_mode = 'percentage' and p_commission >= 100)
    or buyer_price is null then
    return jsonb_build_object('outcome','invalid');
  end if;
  final_cents := buyer_price - case p_mode when 'percentage' then round(buyer_price * p_discount / 100)
    else round(p_discount * 100) end;
  commission_cents := case p_commission_mode when 'percentage' then round(final_cents * p_commission / 100)
    else round(p_commission * 100) end;
  if final_cents >= buyer_price or final_cents <= commission_cents or final_cents <= 0 then
    return jsonb_build_object('outcome','invalid');
  end if;

  -- Lock the same promotion row checkout locks before it snapshots the agreement.
  select pc.* into promo from public.promo_codes pc
  join public.creator_partners cp on cp.id = pc.creator_id and cp.creator_code = pc.code
  where pc.code = p_code and pc.currency = 'USD' and pc.promo_type in ('fixed','percentage')
  for update of pc;
  if not found then return jsonb_build_object('outcome','not_found'); end if;
  select * into partner from public.creator_partners where id = promo.creator_id for update;
  if partner.status not in ('draft','active') then return jsonb_build_object('outcome','unavailable'); end if;
  select p.email, p.preferred_language into recipient,language
  from public.profiles p where p.id = partner.profile_id and p.account_status = 'active' and p.email_verified
    and p.auth_user_id is not null;
  if not found then return jsonb_build_object('outcome','account_required'); end if;

  revision := promo.metadata->>'agreement_revision';
  sent := coalesce((promo.metadata->>'agreement_notified')::boolean,false);
  if revision is null or not promo.active or partner.status = 'draft'
    or promo.promo_type is distinct from p_mode or promo.discount_value is distinct from p_discount
    or partner.commission_type is distinct from p_commission_mode or partner.commission_value is distinct from p_commission then
    revision := gen_random_uuid()::text;
    sent := false;
    update public.promo_codes set promo_type = p_mode, discount_value = p_discount, active = true,
      metadata = coalesce(metadata,'{}'::jsonb) || jsonb_build_object('agreement_revision',revision,'agreement_notified',false,'agreement_published_by',p_admin)
      where id = promo.id;
    update public.creator_partners set commission_type = p_commission_mode, commission_value = p_commission, status = 'active'
      where id = partner.id;
  end if;
  return jsonb_build_object('outcome','saved','code',p_code,'base_cents',buyer_price,'final_cents',final_cents,
    'commission_cents',commission_cents,'revision',revision,'notified',sent,'recipient',recipient,
    'language',language,'name',partner.display_name);
end
$function$;


insert into public.creator_agreement_tasks(creator_id,code)
select c.id,c.creator_code from public.creator_partners c join public.promo_codes pc
  on pc.creator_id=c.id and pc.code=c.creator_code
where c.status='draft' and not pc.active
on conflict (creator_id) do nothing;
insert into public.creator_agreement_alerts(creator_id,profile_id)
select t.creator_id,m.profile_id from public.creator_agreement_tasks t cross join public.accounting_members m
join public.profiles p on p.id=m.profile_id
where m.enabled and p.account_status='active' and p.email_verified and p.auth_user_id is not null
on conflict(creator_id,profile_id) do nothing;
