create table public.outreach_sales_assignments (
 id uuid primary key default gen_random_uuid(),
 campaign_id uuid not null references public.outreach_campaigns(id),
 creator_id uuid not null references public.creator_partners(id),
 assigned_by uuid not null references public.profiles(id),
 starts_at timestamptz not null default clock_timestamp(),
 ends_at timestamptz check(ends_at>=starts_at),
 ended_by uuid references public.profiles(id)
);
create unique index outreach_sales_assignments_one_active on public.outreach_sales_assignments(creator_id) where ends_at is null;
create index outreach_sales_assignments_campaign_idx on public.outreach_sales_assignments(campaign_id,starts_at);
create table public.outreach_campaign_costs (
 id uuid primary key default gen_random_uuid(),
 campaign_id uuid not null references public.outreach_campaigns(id),
 reference text not null check(char_length(reference) between 3 and 100),
 amount_cents integer not null check(amount_cents>0),
 evidence text not null check(char_length(evidence) between 5 and 500),
 created_by uuid not null references public.profiles(id),
 created_at timestamptz not null default now(),
 canceled_by uuid references public.profiles(id),
 canceled_at timestamptz,
 cancel_reason text check(char_length(cancel_reason) between 5 and 500)
);
create unique index outreach_campaign_cost_reference on public.outreach_campaign_costs(campaign_id,lower(reference)) where canceled_at is null;
alter table public.outreach_sales_assignments enable row level security;
alter table public.outreach_campaign_costs enable row level security;
revoke all on public.outreach_sales_assignments,public.outreach_campaign_costs from public,anon,authenticated,service_role;
grant select,insert,update on public.outreach_sales_assignments,public.outreach_campaign_costs to service_role;

create function public.itbmo_outreach_campaign_finance(p_actor uuid,p_action text,p_data jsonb default '{}'::jsonb)
returns jsonb language plpgsql set search_path to '' as $$
declare
 camp public.outreach_campaigns%rowtype;
 assignment public.outreach_sales_assignments%rowtype;
 partner public.creator_partners%rowtype;
 cost public.outreach_campaign_costs%rowtype;
 rows jsonb;
 summary jsonb;
 operating_costs numeric;
begin
 if not public.itbmo_accounting_admin(p_actor) then return jsonb_build_object('status','forbidden'); end if;
 select * into camp from public.outreach_campaigns where id=(p_data->>'id')::uuid;
 if not found then return jsonb_build_object('status','missing'); end if;
 if p_action in ('match','assign') then
   select cp.* into partner from public.creator_partners cp
      join public.outreach_conversions c on c.creator_id=cp.id and c.revoked_at is null
      join public.outreach_prospects a on a.id=c.prospect_id
      where upper(cp.creator_code)=p_data->>'code' and cp.profile_id is not null
        and exists(select 1 from public.outreach_activity ac join public.outreach_prospects ap on ap.id=ac.prospect_id
          where coalesce(ap.merged_into,ap.id)=coalesce(a.merged_into,a.id) and lower(ac.campaign)=lower(camp.name));
   if not found then return jsonb_build_object('status','partner_missing'); end if;
   if p_action='match' then return jsonb_build_object('status','preview','code',partner.creator_code,'name',partner.display_name); end if;
   if camp.state<>'active' then return jsonb_build_object('status','inactive_campaign'); end if;
   insert into public.outreach_sales_assignments(campaign_id,creator_id,assigned_by)
   values(camp.id,partner.id,p_actor) on conflict do nothing returning * into assignment;
   if not found then
      if exists(select 1 from public.outreach_sales_assignments where creator_id=partner.id and campaign_id=camp.id and ends_at is null)
      then return jsonb_build_object('status','saved'); end if;
      return jsonb_build_object('status','already_attributed');
   end if;
   return jsonb_build_object('status','saved');
 elsif p_action='end' then
   update public.outreach_sales_assignments set ends_at=clock_timestamp(),ended_by=p_actor
     where id=(p_data->>'assignment_id')::uuid and campaign_id=camp.id and ends_at is null;
   if not found then return jsonb_build_object('status','conflict'); end if;
   return jsonb_build_object('status','saved');
 elsif p_action='cost_add' then
   insert into public.outreach_campaign_costs(campaign_id,reference,amount_cents,evidence,created_by)
   values(camp.id,btrim(p_data->>'reference'),(p_data->>'amount_cents')::integer,btrim(p_data->>'evidence'),p_actor)
   on conflict do nothing returning * into cost;
   if not found then return jsonb_build_object('status','duplicate'); end if;
   return jsonb_build_object('status','saved');
 elsif p_action='cost_cancel' then
   update public.outreach_campaign_costs set canceled_at=now(),canceled_by=p_actor,cancel_reason=btrim(p_data->>'evidence')
     where id=(p_data->>'cost_id')::uuid and campaign_id=camp.id and canceled_at is null;
   if not found then return jsonb_build_object('status','conflict'); end if;
   return jsonb_build_object('status','saved');
 elsif p_action<>'report' or p_action is null then return jsonb_build_object('status','invalid'); end if;
 select coalesce(sum(amount_cents),0)::numeric/100 into operating_costs from public.outreach_campaign_costs
 where campaign_id=camp.id and canceled_at is null;

 with sales as (
   select p.id,p.amount,coalesce(p.refund_amount,0) as refund,
      (c.commission_cents-c.reversed_cents)::numeric/100 as commission,
      case when b.fiscal_status='accepted' and b.vat_amount is not null and
        (coalesce(p.refund_amount,0)=0 or b.vat_amount=0) then b.vat_amount end as applied_vat,
      case when capture.reference is not null and coalesce(refunds.gross,0)=coalesce(p.refund_amount,0)
        then -capture.fee_amount-coalesce(refunds.recovered,0) end as provider_fee
   from public.outreach_sales_assignments a
   join public.creator_commissions c on c.creator_id=a.creator_id and c.paypal_environment='sandbox'
   join public.payments p on p.id=c.payment_id and p.currency='USD' and p.provider='paypal'
     and p.paid_at>=a.starts_at and (a.ends_at is null or p.paid_at<a.ends_at)
     and p.status in ('paid','refunded','partially_refunded')
   left join public.accounting_billing_sales b on b.payment_id=p.id and b.processing_environment='sandbox'
   left join public.accounting_paypal_movements capture on capture.reference=p.provider_transaction_id
      and capture.currency=p.currency and capture.gross_amount=p.amount and capture.fee_amount<=0
      and capture.net_amount=capture.gross_amount+capture.fee_amount
   left join lateral (
     select sum(-m.gross_amount) gross,sum(m.fee_amount) recovered
     from public.accounting_paypal_movements m where m.parent_reference=capture.reference
       and m.event_code='T1107' and m.currency=p.currency and m.gross_amount<0 and m.fee_amount>=0
       and m.net_amount=m.gross_amount+m.fee_amount
   ) refunds on true
   where a.campaign_id=camp.id
 ), totals as (
   select count(*) n,coalesce(sum(amount),0) gross,coalesce(sum(refund),0) refund,coalesce(sum(commission),0) commission,
      coalesce(sum(applied_vat),0) vat, coalesce(sum(provider_fee),0) fees,
      count(*) filter(where applied_vat is null) tax_pending,count(*) filter(where provider_fee is null) fee_pending
   from sales
 )
 select jsonb_build_object('sales',n,'gross',gross,'refunds',refund,'commission',commission,'known_tax',vat,'known_fees',fees,
   'tax_pending',tax_pending,'fee_pending',fee_pending,'campaign_costs',operating_costs,
   'margin',case when tax_pending=0 and fee_pending=0 then gross-refund-commission-vat-fees-operating_costs end)
 into summary from totals;

 select coalesce(jsonb_agg(to_jsonb(t) order by t.starts_at desc,t.id),'[]'::jsonb) into rows from (
   select a.id,a.starts_at,a.ends_at,cp.creator_code,cp.display_name from public.outreach_sales_assignments a join public.creator_partners cp on cp.id=a.creator_id
   where a.campaign_id=camp.id order by (a.ends_at is not null),a.starts_at desc,a.id limit 100
 ) t;
 return jsonb_build_object('status','ok','summary',summary,'assignments',rows,
   'costs',coalesce((select jsonb_agg(to_jsonb(t) order by t.created_at desc,t.id) from (
       select c.id,c.reference,c.amount_cents,c.evidence,c.created_at,c.canceled_at,c.cancel_reason from public.outreach_campaign_costs c
       where c.campaign_id=camp.id order by (c.canceled_at is not null),c.created_at desc,c.id limit 100
   ) t),'[]'::jsonb));
end;
$$;
revoke all on function public.itbmo_outreach_campaign_finance(uuid,text,jsonb) from public,anon,authenticated;
grant execute on function public.itbmo_outreach_campaign_finance(uuid,text,jsonb) to service_role;
