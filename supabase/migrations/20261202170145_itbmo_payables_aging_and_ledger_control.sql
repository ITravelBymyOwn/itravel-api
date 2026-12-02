create function public.itbmo_payables_report(
  p_entity text, p_profile uuid, p_as_of date, p_currency text, p_supplier text default '', p_offset integer default 0
) returns jsonb
language plpgsql stable security invoker set search_path='' as $$
declare
  report jsonb;
  search text:=lower(btrim(coalesce(p_supplier,'')));
begin
  if p_entity is distinct from 'itbmo-cr' or not exists (
    select 1 from public.accounting_entity_memberships m
    join public.accounting_members a using(profile_id)
    join public.profiles p on p.id=m.profile_id
    where m.entity_key=p_entity and m.profile_id=p_profile
      and a.enabled and p.email_verified and p.account_status='active'
  ) then return jsonb_build_object('status','forbidden'); end if;

  if p_as_of is null or p_as_of<date '1900-01-01' or p_as_of>=date '2200-01-01'
    or p_offset is null or p_offset not between 0 and 100000 or char_length(search)>100
    or not exists(select 1 from public.accounting_entity_currencies where entity_key=p_entity and currency=p_currency)
  then return jsonb_build_object('status','invalid'); end if;

  with tracked as (
    select expense.document_id, origin.id as entry_id, d.issue_date, d.issuer,
      nullif(btrim(d.issuer_id),'') as issuer_id, coalesce(d.document_number,d.document_key) as reference,
      jsonb_build_array(d.jurisdiction,
        case when nullif(btrim(d.issuer_id),'') is null then 'name' else 'id' end,
        lower(coalesce(nullif(btrim(d.issuer_id),''),btrim(d.issuer)))) as supplier_key,
      original.credit-original.debit as amount
    from public.accounting_document_expense_posts expense
    join public.accounting_documents d on d.id=expense.document_id and d.entity_key=expense.entity_key
    join public.accounting_journal_entries origin on origin.entity_key=expense.entity_key and origin.id=expense.entry_id
    join public.accounting_journal_lines original on original.entity_key=origin.entity_key and original.entry_id=origin.id and original.code='2100'
    where expense.entity_key=p_entity and expense.payment_mode='payable'
      and origin.currency=p_currency and origin.entry_date<=p_as_of
  ), changes as (
    select m.document_id, sum(l.credit-l.debit) as balance_change
    from tracked t
    join public.accounting_expense_movements m on m.document_id=t.document_id and m.entity_key=p_entity
    join public.accounting_journal_entries e on e.entity_key=m.entity_key and e.id=m.entry_id
    join public.accounting_journal_lines l on l.entity_key=e.entity_key and l.entry_id=e.id and l.code='2100'
    where e.currency=p_currency and e.entry_date<=p_as_of
    group by m.document_id
  ), balances as (
    select t.*, t.amount + coalesce(c.balance_change,0.00) as outstanding, p_as_of-t.issue_date as age
    from tracked t left join changes c using(document_id)
  ), open_items as (
    select *
    from balances
    where outstanding>0 and (search='' or strpos(lower(issuer),search)>0 or strpos(lower(issuer_id),search)>0)
  ), page as (
    select open_items.*, sum(outstanding) over(partition by supplier_key) as supplier_balance
    from open_items order by supplier_key,issue_date,document_id limit 50 offset p_offset
  ), aging as (
    select count(*) as items, count(distinct supplier_key) as suppliers, coalesce(sum(outstanding),0.00) as total,
      coalesce(sum(outstanding) filter(where age between 0 and 30),0.00) as days_0_30,
      coalesce(sum(outstanding) filter(where age between 31 and 60),0.00) as days_31_60,
      coalesce(sum(outstanding) filter(where age between 61 and 90),0.00) as days_61_90,
      coalesce(sum(outstanding) filter(where age>90),0.00) as days_over_90
    from open_items
  ), control as (
    select coalesce(sum(l.credit-l.debit),0.00) as ledger,
      (select coalesce(sum(outstanding),0.00) from balances) as documented
    from public.accounting_journal_lines l
    join public.accounting_journal_entries e on e.entity_key=l.entity_key and e.id=l.entry_id
    where l.entity_key=p_entity and l.code='2100' and e.currency=p_currency and e.entry_date<=p_as_of
  )
  select jsonb_build_object('status','ok','count',aging.items,'suppliers',aging.suppliers,'total',aging.total::text,
    'aging',jsonb_build_object('days_0_30',aging.days_0_30::text,'days_31_60',aging.days_31_60::text,
      'days_61_90',aging.days_61_90::text,'days_over_90',aging.days_over_90::text),
    'ledger',control.ledger::text,'documented',control.documented::text,'difference',(control.ledger-control.documented)::text,
    'rows',coalesce((select jsonb_agg(jsonb_build_object(
      'document_id',page.document_id,'entry_id',page.entry_id,'issue_date',page.issue_date,'age',page.age,
      'issuer',page.issuer,'issuer_id',page.issuer_id,'reference',page.reference,'supplier_balance',page.supplier_balance::text,
      'amount',page.amount::text,'net_paid',(page.amount-page.outstanding)::text,'outstanding',page.outstanding::text
    ) order by page.supplier_key,page.issue_date,page.document_id) from page),'[]'::jsonb)
  ) into report from aging cross join control;
  return report;
end;
$$;
revoke all on function public.itbmo_payables_report(text,uuid,date,text,text,integer) from public,anon,authenticated;
grant execute on function public.itbmo_payables_report(text,uuid,date,text,text,integer) to service_role;
