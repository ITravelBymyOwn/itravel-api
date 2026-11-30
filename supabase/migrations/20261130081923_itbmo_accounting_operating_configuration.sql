create table public.accounting_entities (
  entity_key text primary key check (entity_key ~ '^[a-z][a-z0-9_-]{1,39}$'),
  display_name text not null,
  legal_form text not null check (legal_form in ('individual','organization')),
  home_country text not null check (home_country ~ '^[A-Z]{2}$'),
  created_at timestamptz not null default now()
);

create table public.accounting_entity_currencies (
  entity_key text not null references public.accounting_entities(entity_key),
  currency text not null check (currency ~ '^[A-Z]{3}$'),
  usage text not null check (usage in ('reporting_reference','transaction')),
  primary key(entity_key,currency)
);
create unique index accounting_one_reporting_currency
  on public.accounting_entity_currencies(entity_key) where usage='reporting_reference';

create table public.accounting_entity_jurisdictions (
  entity_key text not null references public.accounting_entities(entity_key),
  country text not null check (country ~ '^[A-Z]{2}$'),
  status text not null check (status in ('domestic_pending_verification','under_review','reviewed')),
  primary key(entity_key,country)
);

create table public.accounting_entity_providers (
  entity_key text not null references public.accounting_entities(entity_key),
  provider_key text not null check (provider_key ~ '^[a-z][a-z0-9_-]{1,39}$'),
  display_name text not null,
  category text not null check (category in ('payments','infrastructure','ai','communications','development','domain','tax','marketing','design')),
  tracking_mode text not null check (tracking_mode in ('existing_flow','planned_review')),
  primary key(entity_key,provider_key)
);

alter table public.accounting_entities enable row level security;
alter table public.accounting_entity_currencies enable row level security;
alter table public.accounting_entity_jurisdictions enable row level security;
alter table public.accounting_entity_providers enable row level security;
revoke all on public.accounting_entities,public.accounting_entity_currencies,public.accounting_entity_jurisdictions,
  public.accounting_entity_providers from public,anon,authenticated;
grant select on public.accounting_entities,public.accounting_entity_currencies,public.accounting_entity_jurisdictions,
  public.accounting_entity_providers to service_role;

insert into public.accounting_entities(entity_key,display_name,legal_form,home_country)
values ('itbmo-cr','ITBMO Costa Rica','individual','CR');
insert into public.accounting_entity_currencies(entity_key,currency,usage)
values ('itbmo-cr','CRC','reporting_reference'),('itbmo-cr','USD','transaction');
insert into public.accounting_entity_jurisdictions(entity_key,country,status)
values ('itbmo-cr','CR','domestic_pending_verification');
insert into public.accounting_entity_providers(entity_key,provider_key,display_name,category,tracking_mode)
select 'itbmo-cr',provider_key,display_name,category,tracking_mode from (values
 ('paypal','PayPal','payments','existing_flow'),
 ('supabase','Supabase','infrastructure','existing_flow'),
 ('vercel','Vercel','infrastructure','existing_flow'),
 ('openai','OpenAI','ai','existing_flow'),
 ('brevo','Brevo','communications','existing_flow'),
 ('github','GitHub','development','existing_flow'),
 ('namecheap','Namecheap','domain','planned_review'),
 ('hacienda','Hacienda / OVi','tax','planned_review'),
 ('manychat','Manychat','marketing','planned_review'),
 ('elevenlabs','ElevenLabs','ai','planned_review'),
 ('canva','Canva','design','planned_review')
) providers(provider_key,display_name,category,tracking_mode);
