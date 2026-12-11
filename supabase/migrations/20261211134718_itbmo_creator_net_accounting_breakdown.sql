begin;
set local search_path=public,pg_catalog;
create or replace view public.accounting_sale_breakdown with (security_invoker=true) as SELECT billed.payment_id,
    billed.provider,
    billed.capture_reference,
    billed.paid_at,
    billed.gross_amount,
    billed.currency,
    billed.processing_environment,
    billed.fiscal_status,
    billed.delivery_status,
    billed.territorial_treatment,
    billed.evidence_reference,
    billed.reviewed_by,
    billed.reviewed_at,
    billed.document_type,
    billed.net_amount,
    billed.vat_amount,
    billed.document_key,
    billed.signed_xml_path,
    billed.hacienda_response_path,
    billed.pdf_path,
    payment.regular_amount,
    payment.promotion_code,
    payment.refund_amount,
    ((COALESCE(commission.commission_cents, 0))::numeric / (100)::numeric) AS creator_commission,
    ((COALESCE(commission.reversed_cents, 0))::numeric / (100)::numeric) AS creator_commission_reversed,
    (billed.gross_amount - ((COALESCE(commission.commission_cents, 0))::numeric / (100)::numeric)) AS itbmo_share,
        CASE
            WHEN ((payment.metadata ->> 'base_amount'::text) ~ '^[0-9]+(\.[0-9]{1,2})?$'::text) THEN GREATEST((0)::numeric, (payment.regular_amount - ((payment.metadata ->> 'base_amount'::text))::numeric))
            WHEN (payment.promotion_code = 'site_promotion'::text) THEN GREATEST((0)::numeric, (payment.regular_amount - billed.gross_amount))
            ELSE NULL::numeric
        END AS web_discount,
        CASE
            WHEN ((payment.promotion_code IS NULL) OR (payment.promotion_code = 'site_promotion'::text)) THEN (0)::numeric
            WHEN ((payment.metadata ->> 'discount_amount'::text) ~ '^[0-9]+(\.[0-9]{1,2})?$'::text) THEN ((payment.metadata ->> 'discount_amount'::text))::numeric
            ELSE NULL::numeric
        END AS code_discount,
    q.review_state AS commercial_state,
    coalesce(q.commercial_evidence, r.creator_net_zero_resolution)->>'version' AS commercial_rule_version,
    ((coalesce(q.commercial_evidence, r.creator_net_zero_resolution)->>'base_cents')::numeric/100) AS commercial_net_base,
    ((coalesce(q.commercial_evidence, r.creator_net_zero_resolution)->>'fee_cents')::numeric/100) AS commercial_processing_fee,
    ((coalesce(q.commercial_evidence, r.creator_net_zero_resolution)->>'remaining_cents')::numeric/100) AS commercial_remaining
   FROM ((accounting_billing_sales billed
     JOIN payments payment ON ((payment.id = billed.payment_id)))
     LEFT JOIN creator_commissions commission ON (((commission.payment_id = billed.payment_id) AND (commission.paypal_environment = 'sandbox'::text)))) LEFT JOIN public.creator_net_review_queue q ON q.payment_id=billed.payment_id
LEFT JOIN public.promo_redemptions r ON r.id=q.redemption_id;
revoke all on public.accounting_sale_breakdown from public,anon,authenticated;
grant select on public.accounting_sale_breakdown to service_role;
commit;
