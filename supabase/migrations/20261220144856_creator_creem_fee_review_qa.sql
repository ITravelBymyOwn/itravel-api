-- Record actual provider statement evidence in QA without posting a commission.
create table public.creator_creem_fee_reviews (
 id uuid primary key default gen_random_uuid(),
 payment_id uuid not null references public.payments(id),
 fingerprint text not null check(fingerprint ~ '^[0-9a-f]{64}$'),
 fee_cents int not null check(fee_cents>=0),
 statement_reference text not null check(length(statement_reference) between 5 and 160),
 commission_cents int not null check(commission_cents>=0),
 actor uuid not null references public.profiles(id),
 created_at timestamptz not null default now(),
 unique(payment_id,fingerprint)
);
alter table public.creator_creem_fee_reviews enable row level security;
revoke all on public.creator_creem_fee_reviews from public,anon,authenticated,service_role;
grant select,insert on public.creator_creem_fee_reviews to service_role;
create function public.itbmo_creator_creem_fee_review_qa(p_actor uuid,p_action text,p_payment uuid,p_fee integer,p_reference text,p_confirm boolean)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare p public.payments%rowtype; r public.promo_redemptions%rowtype; terms jsonb; g int; tax int; base int; commission int; fp text; v public.creator_creem_fee_reviews%rowtype; list jsonb;
begin
 if public.itbmo_accounting_admin(p_actor) is distinct from true then return jsonb_build_object('status','forbidden');end if;
 if p_action='list' then
  select coalesce(jsonb_agg(to_jsonb(x)),'[]'::jsonb) into list from (
   select pay.id,pay.paid_at,pay.status,pay.provider_status,pay.amount,pay.metadata->>'gross_cents' gross_cents,pay.metadata->>'tax_cents' tax_cents,
    pay.metadata->>'creator_settlement' settlement,(select count(*) from public.creator_creem_fee_reviews e where e.payment_id=pay.id) evidence_count
   from public.payments pay where pay.provider='creem' and pay.metadata->>'provider_environment'='sandbox' and pay.metadata->>'promo_redemption_id' is not null
   order by pay.paid_at desc nulls last,pay.id limit 50) x;
  return jsonb_build_object('status','ok','rows',list);
 end if;
 if p_action is null or p_action not in ('preview','record') or p_payment is null or p_fee is null or p_fee<0 or p_reference is null or length(trim(p_reference)) not between 5 and 160 or (p_action='record' and p_confirm is distinct from true) then return jsonb_build_object('status','invalid');end if;
 select * into p from public.payments where id=p_payment for update;
 if not found or p.provider is distinct from 'creem' or p.metadata->>'provider_environment' is distinct from 'sandbox' or p.metadata->>'seller' is distinct from 'creem' or p.currency is distinct from 'USD' or p.paid_at is null or p.status is distinct from 'paid' or p.provider_status is distinct from 'paid'
 or coalesce(p.refund_amount,0)<>0 or p.refunded_at is not null or coalesce(p.provider_transaction_id,'') !~ '^tran_[A-Za-z0-9]{1,100}$'
 or coalesce(p.metadata->>'gross_cents','') !~ '^[0-9]{1,8}$' or coalesce(p.metadata->>'tax_cents','') !~ '^[0-9]{1,8}$' then return jsonb_build_object('status','payment_review');end if;
 g:=(p.metadata->>'gross_cents')::int;tax:=(p.metadata->>'tax_cents')::int;
 if g<>round(p.amount*100) or g<=0 or tax>=g or p_fee>g-tax then return jsonb_build_object('status','fee_mismatch');end if;
 select * into r from public.promo_redemptions where id::text=p.metadata->>'promo_redemption_id';
 if not found or r.status<>'consumed' or r.trip_id<>p.trip_id or r.user_id<>p.user_id or r.final_amount<>p.amount or r.currency<>'USD' or r.promo_code_id::text is distinct from p.metadata->>'promo_code_id' or r.creator_net_terms->>'version' is distinct from 'NET_COMMERCIAL_V2' then return jsonb_build_object('status','agreement_not_verified');end if;
 terms:=r.creator_net_terms;base:=g-tax-p_fee;
 if coalesce(terms->>'value','') !~ '^[0-9]{1,8}([.][0-9]{1,4})?$' then return jsonb_build_object('status','agreement_not_verified');end if;
 if terms->>'mode'='percentage' and (terms->>'value')::numeric between 0 and 40 then commission:=round(base*(terms->>'value')::numeric/100);
 elsif terms->>'mode'='fixed' and (terms->>'value')::numeric between 0 and base::numeric/100 then commission:=round((terms->>'value')::numeric*100);
 else return jsonb_build_object('status','agreement_not_verified');end if;
 fp:=encode(sha256(convert_to(jsonb_build_array(p.id,p.provider_transaction_id,p.paid_at,p.provider_status,p.refund_amount,g,tax,p_fee,trim(p_reference),terms)::text,'UTF8')),'hex');
 if p_action='record' then
  insert into public.creator_creem_fee_reviews(payment_id,fingerprint,fee_cents,statement_reference,commission_cents,actor)
  values(p.id,fp,p_fee,trim(p_reference),commission,p_actor) on conflict(payment_id,fingerprint) do nothing;
 end if;
 select * into v from public.creator_creem_fee_reviews where payment_id=p.id and fingerprint=fp;
 return jsonb_build_object('status','ok','state',case when v.id is null then 'preview' else 'recorded_qa' end,'gross_cents',g,'tax_cents',tax,'fee_cents',p_fee,'base_cents',base,'commission_cents',commission,'payment_enabled',false,'ledger_posted',false);
end $$;
revoke all on function public.itbmo_creator_creem_fee_review_qa(uuid,text,uuid,integer,text,boolean) from public,anon,authenticated,service_role;
grant execute on function public.itbmo_creator_creem_fee_review_qa(uuid,text,uuid,integer,text,boolean) to service_role;
