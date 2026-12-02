CREATE OR REPLACE FUNCTION public.itbmo_financial_summary(p_entity text, p_profile uuid, p_from date, p_to date, p_currency text)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE
 SET search_path TO ''
AS $function$
declare
  report jsonb;
begin
  if not exists (
    select 1 from public.accounting_entity_memberships m
    join public.accounting_members a using(profile_id) join public.profiles p on p.id=m.profile_id
    where m.entity_key=p_entity and m.profile_id=p_profile
      and a.enabled and p.email_verified and p.account_status='active'
  ) then return jsonb_build_object('status','forbidden'); end if;
  if p_from is null or p_to is null or p_from<date '1900-01-01' or p_to>=date '2200-01-01' or p_from>p_to
    or not exists(select 1 from public.accounting_entity_currencies where entity_key=p_entity and currency=p_currency)
  then return jsonb_build_object('status','invalid'); end if;

  with entries as (
    select e.id,l.code,l.debit-l.credit as net,e.entry_date,e.opening_batch_id is not null as opening
    from public.accounting_journal_entries e
    join public.accounting_journal_lines l on l.entity_key=e.entity_key and l.entry_id=e.id
    where e.entity_key=p_entity and e.currency=p_currency and e.entry_date<=p_to
  ), ledger as (
    select code,sum(net) as closing,
      coalesce(sum(net) filter(where entry_date<p_from),0.00) as prior,
      coalesce(sum(net) filter(where entry_date>=p_from and opening),0.00) as opening_in_range,
      coalesce(sum(net) filter(where entry_date>=p_from and not opening),0.00) as movement
    from entries group by code
  ), accounts as (
    select a.code,a.name,a.account_type,l.closing,l.movement,l.prior,l.opening_in_range
    from ledger l join public.accounting_chart_accounts a on a.entity_key=p_entity and a.code=l.code
  ), totals as (
    select coalesce(sum(closing) filter(where account_type='asset'),0.00) as assets,
      -coalesce(sum(closing) filter(where account_type='liability'),0.00) as liabilities,
      -coalesce(sum(closing) filter(where account_type='equity'),0.00) as equity,
      -coalesce(sum(closing) filter(where account_type in ('income','cost','expense')),0.00) as accumulated_result,
      -coalesce(sum(movement) filter(where account_type='income'),0.00) as income,
      coalesce(sum(movement) filter(where account_type='cost'),0.00) as costs,
      coalesce(sum(movement) filter(where account_type='expense'),0.00) as expenses,
      coalesce(sum(closing) filter(where account_type not in ('asset','liability','equity','income','cost','expense')),0.00) as other
    from accounts
  ), equity as (
    select -coalesce(sum(prior) filter(where account_type in ('equity','income','cost','expense')),0.00) as initial,
      -coalesce(sum(opening_in_range) filter(where account_type in ('equity','income','cost','expense')),0.00) as opening,
      -coalesce(sum(movement) filter(where account_type='equity' and p_entity='itbmo-cr' and code='3100'),0.00) as contributed,
      -coalesce(sum(movement) filter(where account_type='equity' and p_entity='itbmo-cr' and code='3200'),0.00) as withdrawn,
      -coalesce(sum(movement) filter(where account_type='equity' and (p_entity<>'itbmo-cr' or code not in ('3100','3200'))),0.00) as other
    from accounts
  ), cash_entries as (
    select id,entry_date,opening,sum(net) as net
    from entries where code in ('1100','1110','1120') group by id,entry_date,opening
  ), cash_totals as (
    select coalesce(sum(net) filter(where entry_date<p_from),0.00) as initial,
      coalesce(sum(net) filter(where entry_date>=p_from and opening),0.00) as opening_in_range,
      coalesce(sum(net) filter(where entry_date>=p_from and not opening and net>0),0.00) as inflows,
      -coalesce(sum(net) filter(where entry_date>=p_from and not opening and net<0),0.00) as outflows,
      coalesce(sum(net),0.00) as closing
    from cash_entries
  )
  select jsonb_build_object('status','ok',
    'opening_posted',exists(select 1 from public.accounting_journal_entries where entity_key=p_entity
      and currency=p_currency and opening_batch_id is not null and entry_date<=p_to),
    'position',jsonb_build_object('assets',totals.assets::text,'liabilities',totals.liabilities::text,
      'equity',totals.equity::text,'accumulated_result',totals.accumulated_result::text,
      'difference',(totals.assets-totals.liabilities-totals.equity-totals.accumulated_result)::text,'other_net',totals.other::text,
      'rows',coalesce((select jsonb_agg(jsonb_build_object('code',code,'name',name,'type',account_type,
        'amount',(case when account_type='asset' then closing else -closing end)::text) order by code)
        from accounts where account_type in ('asset','liability','equity') and closing<>0),'[]'::jsonb)),
    'results',jsonb_build_object('income',totals.income::text,'costs',totals.costs::text,'expenses',totals.expenses::text,
      'net',(totals.income-totals.costs-totals.expenses)::text,
      'rows',coalesce((select jsonb_agg(jsonb_build_object('code',code,'name',name,'type',account_type,
        'amount',(case when account_type='income' then -movement else movement end)::text) order by code)
        from accounts where account_type in ('income','cost','expense') and movement<>0),'[]'::jsonb)),
    'equity_changes',jsonb_build_object('initial',equity.initial::text,'opening',equity.opening::text,
      'contributed',equity.contributed::text,'withdrawn',equity.withdrawn::text,'other',equity.other::text,
      'net',(totals.income-totals.costs-totals.expenses)::text,'closing',(totals.equity+totals.accumulated_result)::text,
      'difference',(totals.equity+totals.accumulated_result-equity.initial-equity.opening-equity.contributed-equity.withdrawn-
        equity.other-totals.income+totals.costs+totals.expenses)::text,
      'rows',coalesce((select jsonb_agg(jsonb_build_object('code',code,'name',name,'type',account_type,'amount',(-movement)::text) order by code)
        from accounts where account_type='equity' and movement<>0),'[]'::jsonb)),
    'funds',jsonb_build_object('initial',cash_totals.initial::text,'opening',cash_totals.opening_in_range::text,
      'inflows',cash_totals.inflows::text,'outflows',cash_totals.outflows::text,'closing',cash_totals.closing::text,
      'difference',(cash_totals.closing-cash_totals.initial-cash_totals.opening_in_range-cash_totals.inflows+cash_totals.outflows)::text))
  into report from totals cross join cash_totals cross join equity;
  return report;
end;
$function$
;
