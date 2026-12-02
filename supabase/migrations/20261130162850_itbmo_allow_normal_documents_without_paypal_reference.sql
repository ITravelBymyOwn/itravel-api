alter table public.accounting_documents
  drop constraint accounting_documents_check,
  add constraint accounting_documents_paypal_reference_check
    check (paypal_reference is null or (affiliate_settlement and paypal_reference ~ '^[A-Z0-9-]{1,64}$'));
