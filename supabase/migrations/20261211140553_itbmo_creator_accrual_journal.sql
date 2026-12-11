begin;
-- Durable source links; monetary truth remains in accounting_journal_lines.
create table public.accounting_creator_journal_links (
 entity_key text not null default 'itbmo-cr' check(entity_key='itbmo-cr'),
 entry_id uuid primary key,
 payment_id uuid not null references public.creator_commissions(payment_id),
 kind text not null check(kind in ('accrual','reversal','bank_payment')),
 recorded_payment_id uuid unique references public.creator_recorded_payments(id),
 related_entry_id uuid,
 bank_account text, bank_currency text, bank_reference text,
 original_cents integer not null check(original_cents>0),
 evidence text not null check(length(btrim(evidence)) between 5 and 500),
 unique(payment_id,kind),
 unique(entity_key,bank_account,bank_currency,bank_reference),
 foreign key(entity_key,bank_account,bank_currency,bank_reference) references public.accounting_bank_statement_lines(entity_key,bank_account,currency,reference),
 foreign key(entity_key,entry_id) references public.accounting_journal_entries(entity_key,id),
 foreign key(entity_key,related_entry_id) references public.accounting_journal_entries(entity_key,id),
 check((kind='bank_payment')=(recorded_payment_id is not null)),
 check((kind='accrual')=(related_entry_id is null)),
 check((kind='bank_payment')=(bank_account is not null and bank_currency is not null and bank_reference is not null))
);
alter table public.accounting_creator_journal_links enable row level security;
revoke all on public.accounting_creator_journal_links from public,anon,authenticated,service_role;
grant select,insert on public.accounting_creator_journal_links to service_role;

-- Only reconciled v2 Sandbox commissions, using the functional currency and
-- the sale's verified original rate. Never create an opening or fiscal evidence.
create function public.itbmo_creator_accrual_journal(p_profile uuid,p_payment uuid,p_post boolean default false)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare c public.creator_commissions%rowtype; sale public.accounting_journal_entries%rowtype;
 cfg public.accounting_opening_settings%rowtype; fx public.accounting_journal_fx%rowtype;
 rate numeric; booked numeric; amount numeric; id uuid; creator uuid; gate text; day date;
begin
 if p_post is null or not exists(select 1 from public.accounting_entity_memberships m where m.entity_key='itbmo-cr'
   and m.profile_id=p_profile and (not p_post or m.can_edit) and public.itbmo_accounting_admin(m.profile_id))
 then return jsonb_build_object('status','forbidden'); end if;
 select creator_id into creator from public.creator_commissions where payment_id=p_payment;
 if not found then return jsonb_build_object('status','missing'); end if;
 if p_post then
   perform 1 from public.creator_partners where creator_partners.id=creator for update;
   select * into c from public.creator_commissions where payment_id=p_payment for update;
 else select * into c from public.creator_commissions where payment_id=p_payment; end if;
 select entry_id into id from public.accounting_creator_journal_links where payment_id=p_payment and kind='accrual';
 if found then return jsonb_build_object('status','posted','id',id); end if;
 if c.paypal_environment<>'sandbox' or c.currency<>'USD' or c.commercial_evidence->>'version' is distinct from 'NET_COMMERCIAL_V2'
   or (c.commercial_evidence->>'commission_cents')::integer is distinct from c.commission_cents
 then return jsonb_build_object('status','ineligible'); end if;
 if c.settlement_review or c.reversed_cents<>0 or exists(select 1 from public.accounting_paypal_movements r
 where r.parent_reference=c.commercial_evidence->>'capture_reference' and r.event_code='T1107')
 then return jsonb_build_object('status','refund_review'); end if;
 select * into cfg from public.accounting_opening_settings where entity_key='itbmo-cr';
 if not found or not exists(select 1 from public.accounting_journal_entries where entity_key='itbmo-cr' and opening_batch_id is not null)
 then return jsonb_build_object('status','opening_pending'); end if;
 select * into sale from public.accounting_journal_entries where entity_key='itbmo-cr' and billing_payment_id=p_payment;
 if not found then return jsonb_build_object('status','sale_pending'); end if;
 if sale.currency<>cfg.functional_currency or sale.entry_date<=cfg.cutoff_date
 or sale.billing_capture_reference is distinct from c.commercial_evidence->>'capture_reference'
 then return jsonb_build_object('status','source_mismatch'); end if;
 day:=sale.entry_date; amount:=c.commission_cents::numeric/100;
 if p_post then perform pg_advisory_xact_lock(hashtextextended('itbmo-cr:period:'||date_trunc('month',day::timestamp)::date::text,0)); end if;
 if (select blocked from public.accounting_period_events where entity_key='itbmo-cr' and period_start=date_trunc('month',day::timestamp)::date order by version desc limit 1)
 then return jsonb_build_object('status','period_blocked'); end if;
 if cfg.functional_currency='CRC' then
   select * into fx from public.accounting_journal_fx where entry_id=sale.id and entity_key='itbmo-cr';
   if not found or fx.original_amount<>c.sale_cents::numeric/100 or fx.rate_date<>day
   then return jsonb_build_object('status','fx_pending'); end if;
   select crc_per_usd into rate from public.accounting_bccr_sale_rates where entity_key='itbmo-cr' and effective_date=fx.rate_date and revision=fx.rate_revision;
   if rate is null then return jsonb_build_object('status','fx_pending'); end if;
   booked:=round(amount*rate,2);
 elsif cfg.functional_currency='USD' and sale.total=c.sale_cents::numeric/100 then booked:=amount;
 else return jsonb_build_object('status','currency_review'); end if;
 if booked<=0 or booked>=10000000000000 or (select count(*) from public.accounting_chart_accounts where entity_key='itbmo-cr' and postable and code in ('5300','2110'))<>2
 then return jsonb_build_object('status','accounts_missing'); end if;
 if not p_post then return jsonb_build_object('status','preview','date',day,'currency',cfg.functional_currency,'amount',booked,'original_usd',amount,'debit','5300','credit','2110'); end if;
 insert into public.accounting_journal_entries(entity_key,entry_date,currency,line_count,total,posted_by)
 values('itbmo-cr',day,cfg.functional_currency,2,booked,p_profile) returning accounting_journal_entries.id into id;
 insert into public.accounting_journal_lines(entity_key,entry_id,code,debit,credit) values
 ('itbmo-cr',id,'5300',booked,0),('itbmo-cr',id,'2110',0,booked);
 if cfg.functional_currency='CRC' then
 insert into public.accounting_journal_fx(entity_key,entry_id,rate_date,rate_revision,original_amount,evidence)
 values('itbmo-cr',id,fx.rate_date,fx.rate_revision,amount,'Tipo de cambio de venta contabilizada '||sale.id::text);
 end if;
 insert into public.accounting_creator_journal_links(entry_id,payment_id,kind,original_cents,evidence)
 values(id,p_payment,'accrual',c.commission_cents,'Comisión conciliada; venta '||sale.id::text);
 return jsonb_build_object('status','posted','id',id);
end $$;

-- Automatic posting on either ordering: reconciliation first or sale first.
-- Deferred so the complete source journal and its exchange-rate evidence exist.
create function public.itbmo_try_creator_accrual() returns trigger
language plpgsql security invoker set search_path='' as $$
declare payment uuid; profile uuid;
begin
 if tg_table_name='creator_commissions' then
   if new.commercial_evidence->>'version' is distinct from 'NET_COMMERCIAL_V2' then return null; end if;
   payment:=new.payment_id; profile:=(new.commercial_evidence->>'reconciled_by')::uuid;
 else
   payment:=new.billing_payment_id; profile:=new.posted_by;
 end if;
 if payment is not null and profile is not null then
   perform public.itbmo_creator_accrual_journal(profile,payment,true);
 end if;
 return null;
end $$;
create constraint trigger creator_accrual_on_reconciliation after insert on public.creator_commissions
 deferrable initially deferred for each row execute function public.itbmo_try_creator_accrual();
create constraint trigger creator_accrual_on_sale after insert on public.accounting_journal_entries
 deferrable initially deferred for each row when(new.billing_payment_id is not null) execute function public.itbmo_try_creator_accrual();

-- Full cancellation: require actual imported refund AND posted fiscal credit
-- notes covering the original gross. If any payment exists, don't invent recovery.
create function public.itbmo_creator_reversal_journal(p_profile uuid,p_payment uuid,p_post boolean default false)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare c public.creator_commissions%rowtype; accrual public.accounting_journal_entries%rowtype;
 sale public.accounting_journal_entries%rowtype; fx public.accounting_journal_fx%rowtype;
 creator uuid; id uuid; day date; gross numeric; undo numeric;
begin
 if p_post is null or not exists(select 1 from public.accounting_entity_memberships m where m.entity_key='itbmo-cr'
 and m.profile_id=p_profile and (not p_post or m.can_edit) and public.itbmo_accounting_admin(m.profile_id))
 then return jsonb_build_object('status','forbidden'); end if;
 select creator_id into creator from public.creator_commissions where payment_id=p_payment;
 if not found then return jsonb_build_object('status','missing'); end if;
 if p_post then perform 1 from public.creator_partners where creator_partners.id=creator for update; end if;
 select * into c from public.creator_commissions where payment_id=p_payment;
 select entry_id into id from public.accounting_creator_journal_links where payment_id=p_payment and kind='reversal';
 if found then return jsonb_build_object('status','posted','id',id); end if;
 select e.* into accrual from public.accounting_creator_journal_links l join public.accounting_journal_entries e on e.id=l.entry_id
 where l.payment_id=p_payment and l.kind='accrual';
 if not found then return jsonb_build_object('status','accrual_pending'); end if;
 if c.paypal_environment<>'sandbox' or c.reversed_cents<>c.commission_cents or not c.settlement_review
 then return jsonb_build_object('status','refund_review'); end if;
 if exists(select 1 from public.creator_recorded_payments where creator_id=creator and paypal_environment='sandbox')
 or exists(select 1 from public.creator_payouts where creator_id=creator and paypal_environment='sandbox' and state not in ('failed','returned'))
 then return jsonb_build_object('status','recovery_review'); end if;
 select * into sale from public.accounting_journal_entries where billing_payment_id=p_payment;
 if not found then return jsonb_build_object('status','sale_pending'); end if;
 select coalesce(sum(-m.gross_amount),0),max(e.entry_date) into gross,day
 from public.accounting_journal_entries e join public.accounting_paypal_movements m on m.reference=e.refund_paypal_reference
 where e.refund_sale_entry_id=sale.id and m.parent_reference=sale.billing_capture_reference and m.event_code='T1107' and m.currency='USD';
 if gross<>c.sale_cents::numeric/100 or day is null or day<accrual.entry_date then return jsonb_build_object('status','refund_evidence_pending'); end if;
 if p_post then perform pg_advisory_xact_lock(hashtextextended('itbmo-cr:period:'||date_trunc('month',day::timestamp)::date::text,0)); end if;
 if (select blocked from public.accounting_period_events where entity_key='itbmo-cr' and period_start=date_trunc('month',day::timestamp)::date order by version desc limit 1)
 then return jsonb_build_object('status','period_blocked'); end if;
 undo:=accrual.total;
 if not p_post then return jsonb_build_object('status','preview','date',day,'currency',accrual.currency,'amount',undo,'debit','2110','credit','5300'); end if;
 insert into public.accounting_journal_entries(entity_key,entry_date,currency,line_count,total,posted_by)
 values('itbmo-cr',day,accrual.currency,2,undo,p_profile) returning accounting_journal_entries.id into id;
 insert into public.accounting_journal_lines(entity_key,entry_id,code,debit,credit) values
 ('itbmo-cr',id,'2110',undo,0),('itbmo-cr',id,'5300',0,undo);
 select * into fx from public.accounting_journal_fx where entry_id=accrual.id;
 if found then insert into public.accounting_journal_fx(entity_key,entry_id,rate_date,rate_revision,original_amount,evidence)
 values('itbmo-cr',id,fx.rate_date,fx.rate_revision,fx.original_amount,'Reversión al valor histórico del devengo '||accrual.id::text); end if;
 insert into public.accounting_creator_journal_links(entry_id,payment_id,kind,related_entry_id,original_cents,evidence)
 values(id,p_payment,'reversal',accrual.id,c.commission_cents,'Reembolso total y notas de crédito contabilizadas; venta '||sale.id::text);
 return jsonb_build_object('status','posted','id',id);
end $$;

-- Narrow verified settlement: a single recorded bank payment pays a single
-- accrued commission in full. Grouped payments, partials, payouts and mixed
-- FX/fees remain explicit exceptions; no provider call or second payment.
create function public.itbmo_creator_bank_payment_journal(p_profile uuid,p_payment uuid,p_recorded uuid,p_account text,p_post boolean default false,p_evidence text default null)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare c public.creator_commissions%rowtype; r public.creator_recorded_payments%rowtype;
 a public.accounting_journal_entries%rowtype; line public.accounting_bank_statement_lines%rowtype;
 rate public.accounting_bccr_sale_rates%rowtype; id uuid; creator uuid; cash numeric; difference numeric; total numeric; n integer; response jsonb;
begin
 if p_post is null or not exists(select 1 from public.accounting_entity_memberships m where m.entity_key='itbmo-cr'
 and m.profile_id=p_profile and (not p_post or m.can_edit) and public.itbmo_accounting_admin(m.profile_id))
 then return jsonb_build_object('status','forbidden'); end if;
 if p_account is null or p_account !~ '^[A-Z0-9-]{3,40}$' or (p_post and coalesce(length(btrim(p_evidence)),0) not between 5 and 500)
 then return jsonb_build_object('status','invalid'); end if;
 select creator_id into creator from public.creator_commissions where payment_id=p_payment;
 if not found then return jsonb_build_object('status','missing'); end if;
 if p_post then perform 1 from public.creator_partners where creator_partners.id=creator for update; end if;
 select * into c from public.creator_commissions where payment_id=p_payment;
 select entry_id into id from public.accounting_creator_journal_links where payment_id=p_payment and kind='bank_payment' and recorded_payment_id=p_recorded;
 if found then return jsonb_build_object('status','posted','id',id); end if;
 if exists(select 1 from public.accounting_creator_journal_links where (payment_id=p_payment and kind in ('bank_payment','reversal')) or recorded_payment_id=p_recorded)
 then return jsonb_build_object('status','conflict'); end if;
 if c.paypal_environment<>'sandbox' or c.settlement_review or c.reversed_cents<>0
 or exists(select 1 from public.accounting_paypal_movements where parent_reference=c.commercial_evidence->>'capture_reference' and event_code='T1107')
 then return jsonb_build_object('status','refund_review'); end if;
 select e.* into a from public.accounting_creator_journal_links l join public.accounting_journal_entries e on e.id=l.entry_id
 where l.payment_id=p_payment and l.kind='accrual';
 if not found then return jsonb_build_object('status','accrual_pending'); end if;
 select * into r from public.creator_recorded_payments where creator_recorded_payments.id=p_recorded;
 if not found or r.creator_id<>creator or r.paypal_environment<>'sandbox' or r.currency<>'USD'
 or r.method<>'bank' or r.amount_cents<>c.commission_cents or extract(year from r.payment_date)<>extract(year from a.entry_date) or r.payment_date<a.entry_date or r.payment_date<(c.eligible_at at time zone 'America/Costa_Rica')::date
 then return jsonb_build_object('status','allocation_review'); end if;
 if (select count(*) from public.creator_commissions where creator_id=creator and paypal_environment='sandbox')<>1
 or (select count(*) from public.creator_recorded_payments where creator_id=creator and paypal_environment='sandbox')<>1
 or exists(select 1 from public.creator_payouts where creator_id=creator and paypal_environment='sandbox' and state not in ('failed','returned'))
 then return jsonb_build_object('status','allocation_review'); end if;
 if p_post then
 perform pg_advisory_xact_lock(hashtextextended('itbmo-cr:'||p_account||':'||a.currency||':bank-csv',0));
 perform pg_advisory_xact_lock(hashtextextended('itbmo-cr:paypal-bank',0));
 perform pg_advisory_xact_lock(hashtextextended('itbmo-cr:period:'||date_trunc('month',r.payment_date::timestamp)::date::text,0));
 end if;
 if (select blocked from public.accounting_period_events where entity_key='itbmo-cr' and period_start=date_trunc('month',r.payment_date::timestamp)::date order by version desc limit 1)
 then return jsonb_build_object('status','period_blocked'); end if;
 select * into line from public.accounting_bank_statement_lines where entity_key='itbmo-cr' and bank_account=p_account and currency=a.currency and reference=upper(r.reference);
 if not found or line.excluded or line.booked_on<>r.payment_date or line.amount>=0
 then return jsonb_build_object('status','bank_evidence_pending'); end if;
 if exists(select 1 from public.accounting_bank_journal_matches where entity_key='itbmo-cr' and bank_account=p_account and currency=a.currency and reference=line.reference and active)
 or exists(select 1 from public.accounting_paypal_bank_transfers where entity_key='itbmo-cr' and bank_account=p_account and bank_reference=line.reference)
 or exists(select 1 from public.accounting_creator_journal_links l where l.bank_account=p_account and l.bank_currency=a.currency and l.bank_reference=line.reference)
 then return jsonb_build_object('status','conflict'); end if;
 cash:=-line.amount;
 if a.currency='USD' then
   if cash<>r.amount_cents::numeric/100 then return jsonb_build_object('status','bank_mismatch'); end if;
 elsif a.currency='CRC' then
   select * into rate from public.accounting_bccr_sale_rates where entity_key='itbmo-cr' and effective_date=r.payment_date order by revision desc limit 1;
   if not found then return jsonb_build_object('status','fx_pending'); end if;
   if cash<>round(r.amount_cents::numeric/100*rate.crc_per_usd,2) then return jsonb_build_object('status','bank_mismatch'); end if;
 else return jsonb_build_object('status','currency_review'); end if;
 -- Do not post if an identical cash entry already exists (requires review).
 if exists(select 1 from public.accounting_journal_entries e join public.accounting_journal_lines l on l.entry_id=e.id and l.entity_key=e.entity_key
 where e.entity_key='itbmo-cr' and e.entry_date=line.booked_on and e.currency=line.currency and l.code='1100' and l.credit=cash)
 then return jsonb_build_object('status','conflict'); end if;
 difference:=cash-a.total; n:=case when difference=0 then 2 else 3 end; total:=greatest(cash,a.total);
 if (select count(*) from public.accounting_chart_accounts where entity_key='itbmo-cr' and postable and code=any(
 case when difference>0 then array['1100','2110','6600'] when difference<0 then array['1100','2110','4400'] else array['1100','2110'] end))<>n
 then return jsonb_build_object('status','accounts_missing'); end if;
 if not p_post then return jsonb_build_object('status','preview','date',r.payment_date,'currency',a.currency,'cash',cash,'liability',a.total,'fx_difference',difference,'reference',line.reference); end if;
 insert into public.accounting_journal_entries(entity_key,entry_date,currency,line_count,total,posted_by)
 values('itbmo-cr',r.payment_date,a.currency,n,total,p_profile) returning accounting_journal_entries.id into id;
 insert into public.accounting_journal_lines(entity_key,entry_id,code,debit,credit) values
 ('itbmo-cr',id,'2110',a.total,0),('itbmo-cr',id,'1100',0,cash);
 if difference>0 then insert into public.accounting_journal_lines values('itbmo-cr',id,'6600',difference,0);
 elsif difference<0 then insert into public.accounting_journal_lines values('itbmo-cr',id,'4400',0,-difference); end if;
 if a.currency='CRC' then insert into public.accounting_journal_fx(entity_key,entry_id,rate_date,rate_revision,original_amount,evidence)
 values('itbmo-cr',id,rate.effective_date,rate.revision,r.amount_cents::numeric/100,btrim(p_evidence)); end if;
 response:=public.itbmo_bank_line_review_v2('itbmo-cr',p_profile,p_account,a.currency,line.reference,'link',line.revision,null,null,id,btrim(p_evidence),null);
 if response->>'status'<>'saved' then raise exception 'CREATOR_BANK_LINK_CONFLICT'; end if;
 insert into public.accounting_creator_journal_links(entry_id,payment_id,kind,recorded_payment_id,related_entry_id,original_cents,evidence,bank_account,bank_currency,bank_reference)
 values(id,p_payment,'bank_payment',p_recorded,a.id,c.commission_cents,btrim(p_evidence),p_account,a.currency,line.reference);
 return jsonb_build_object('status','posted','id',id);
end $$;
revoke all on function public.itbmo_creator_bank_payment_journal(uuid,uuid,uuid,text,boolean,text) from public,anon,authenticated;
grant execute on function public.itbmo_creator_bank_payment_journal(uuid,uuid,uuid,text,boolean,text) to service_role;

create view public.accounting_creator_accrual_queue with(security_invoker=true) as
select c.payment_id,p.creator_code,c.commission_cents,c.reversed_cents,c.settlement_review,c.created_at,
 sale.entry_date as sale_date,a.entry_id as accrual_id,r.entry_id as reversal_id,k.entry_id as bank_payment_entry_id,
 c.commercial_evidence->>'capture_reference' as capture_reference
from public.creator_commissions c join public.creator_partners p on p.id=c.creator_id
left join public.accounting_journal_entries sale on sale.billing_payment_id=c.payment_id and sale.entity_key='itbmo-cr'
left join public.accounting_creator_journal_links a on a.payment_id=c.payment_id and a.kind='accrual'
left join public.accounting_creator_journal_links r on r.payment_id=c.payment_id and r.kind='reversal'
left join public.accounting_creator_journal_links k on k.payment_id=c.payment_id and k.kind='bank_payment'
where c.paypal_environment='sandbox' and c.commercial_evidence->>'version'='NET_COMMERCIAL_V2';
revoke all on public.accounting_creator_accrual_queue from public,anon,authenticated;
grant select on public.accounting_creator_accrual_queue to service_role;
revoke all on function public.itbmo_creator_accrual_journal(uuid,uuid,boolean),public.itbmo_creator_reversal_journal(uuid,uuid,boolean),public.itbmo_try_creator_accrual() from public,anon,authenticated;
grant execute on function public.itbmo_creator_accrual_journal(uuid,uuid,boolean),public.itbmo_creator_reversal_journal(uuid,uuid,boolean),public.itbmo_try_creator_accrual() to service_role;
commit;
