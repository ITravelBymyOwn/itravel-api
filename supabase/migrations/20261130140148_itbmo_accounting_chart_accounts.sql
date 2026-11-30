create table public.accounting_chart_accounts (
  entity_key text not null references public.accounting_entities(entity_key),
  code text not null check (code ~ '^[1-6][0-9]{3}$'),
  name text not null check (char_length(name) between 2 and 120),
  account_type text not null check (account_type in ('asset','liability','equity','income','cost','expense')),
  normal_side text not null check (normal_side in ('debit','credit')),
  parent_code text,
  postable boolean not null,
  primary key(entity_key,code),
  foreign key (entity_key,parent_code) references public.accounting_chart_accounts(entity_key,code),
  check (parent_code is null or (parent_code < code and left(parent_code,1)=left(code,1))),
  check (left(code,1)=case account_type when 'asset' then '1' when 'liability' then '2' when 'equity' then '3' when 'income' then '4' when 'cost' then '5' when 'expense' then '6' end)
);
alter table public.accounting_chart_accounts enable row level security;
revoke all on public.accounting_chart_accounts from public,anon,authenticated;
grant select on public.accounting_chart_accounts to service_role;

insert into public.accounting_chart_accounts(entity_key,code,name,account_type,normal_side,parent_code,postable)
select 'itbmo-cr',code,name,account_type,normal_side,parent_code,parent_code is not null
from (values
 ('1000','Activos','asset','debit',null),
 ('1100','Bancos','asset','debit','1000'),
 ('1110','Fondos en PayPal','asset','debit','1000'),
 ('1200','Cuentas por cobrar a clientes','asset','debit','1000'),
 ('1210','Comisiones de afiliados por cobrar','asset','debit','1000'),
 ('1300','Créditos fiscales por verificar','asset','debit','1000'),
 ('1500','Equipo de cómputo','asset','debit','1000'),
 ('1590','Depreciación acumulada','asset','credit','1000'),
 ('2000','Pasivos','liability','credit',null),
 ('2100','Proveedores por pagar','liability','credit','2000'),
 ('2110','Comisiones a colaboradores por pagar','liability','credit','2000'),
 ('2200','Tributos por pagar','liability','credit','2000'),
 ('2300','Anticipos de clientes','liability','credit','2000'),
 ('3000','Patrimonio','equity','credit',null),
 ('3100','Aportes del propietario','equity','credit','3000'),
 ('3200','Retiros del propietario','equity','debit','3000'),
 ('3300','Resultados acumulados','equity','credit','3000'),
 ('4000','Ingresos','income','credit',null),
 ('4100','Ventas de itinerarios','income','credit','4000'),
 ('4200','Comisiones de afiliados','income','credit','4000'),
 ('4300','Descuentos y devoluciones sobre ventas','income','debit','4000'),
 ('4400','Ganancia cambiaria','income','credit','4000'),
 ('5000','Costos directos','cost','debit',null),
 ('5100','Procesamiento de pagos','cost','debit','5000'),
 ('5200','IA de generación','cost','debit','5000'),
 ('5300','Comisiones a colaboradores','cost','debit','5000'),
 ('6000','Gastos operativos','expense','debit',null),
 ('6100','Infraestructura y alojamiento','expense','debit','6000'),
 ('6200','Software y suscripciones','expense','debit','6000'),
 ('6300','Marketing y publicidad','expense','debit','6000'),
 ('6400','Servicios profesionales','expense','debit','6000'),
 ('6500','Depreciación','expense','debit','6000'),
 ('6600','Pérdida cambiaria','expense','debit','6000')
) v(code,name,account_type,normal_side,parent_code);
