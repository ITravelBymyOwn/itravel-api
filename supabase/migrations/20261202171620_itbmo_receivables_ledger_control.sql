create function public.itbmo_receivables_report(
  p_entity text,p_profile uuid,p_as_of date,p_currency text,p_code text default null,p_offset integer default 0
) returns jsonb
language plpgsql stable security invoker set search_path='' as $$
declare
  report jsonb;
begin
  if p_entity is distinct from 'itbmo-cr' or not exists (
    select 1 from public.accounting_entity_memberships m
    join public.accounting_members a using(profile_id)
    join public.profiles p on p.id=m.profile_id
    where m.entity_key=p_entity and m.profile_id=p_profile
      and a.enabled and p.email_verified and p.account_status='active'
  ) then return jsonb_build_object('status','forbidden'); end if;
  if p_as_of is null or p_as_of<date '1900-01-01' or p_as_of>=date '2200-01-01'
    or p_offset is null or p_offset not between 0 and 100000
    or (p_code is not null and p_code not in ('1200','1210'))
    or not exists(select 1 from public.accounting_entity_currencies where entity_key=p_entity and currency=p_currency)
  then return jsonb_build_object('status','invalid'); end if;

  with postings as (
    select l.code,l.debit,l.credit,e.id,e.entry_date,e.opening_batch_id is not null as opening
    from public.accounting_journal_lines l
    join public.accounting_journal_entries e on e.entity_key=l.entity_key and e.id=l.entry_id
    where l.entity_key=p_entity and l.code in ('1200','1210') and e.currency=p_currency and e.entry_date<=p_as_of
  ), balances as (
    select a.code,a.name,coalesce(sum(p.debit-p.credit) filter(where p.opening),0.00) as opening,
      coalesce(sum(p.debit) filter(where not p.opening),0.00) as debit,
      coalesce(sum(p.credit) filter(where not p.opening),0.00) as credit
    from public.accounting_chart_accounts a left join postings p on p.code=a.code
    where a.entity_key=p_entity and a.code in ('1200','1210')
    group by a.code,a.name
  ), movements as (
    select * from postings where p_code is null or code=p_code
  ), page as (
    select * from movements order by entry_date desc,id,code limit 50 offset p_offset
  )
  select jsonb_build_object(
    'status','ok','count',(select count(*) from movements),
    'total',coalesce((select sum(opening+debit-credit) from balances),0.00)::text,
    'accounts',coalesce((select jsonb_agg(jsonb_build_object(
       'code',code,'name',name,'opening',opening::text,'debit',debit::text,'credit',credit::text,
       'balance',(opening+debit-credit)::text) order by code) from balances),'[]'::jsonb),
    'rows',coalesce((select jsonb_agg(jsonb_build_object(
       'entry_id',p.id,'date',p.entry_date,'code',p.code,'debit',p.debit::text,'credit',p.credit::text,'opening',p.opening,
       'lines',(select jsonb_agg(jsonb_build_object('code',l.code,'name',a.name,'debit',l.debit::text,'credit',l.credit::text) order by l.code)
         from public.accounting_journal_lines l join public.accounting_chart_accounts a on a.entity_key=l.entity_key and a.code=l.code
         where l.entity_key=p_entity and l.entry_id=p.id)
     ) order by p.entry_date desc,p.id,p.code) from page p),'[]'::jsonb)
  ) into report;
  return report;
end;
$$;
revoke all on function public.itbmo_receivables_report(text,uuid,date,text,text,integer) from public,anon,authenticated;
grant execute on function public.itbmo_receivables_report(text,uuid,date,text,text,integer) to service_role;
