alter table public.smart_catalog_worker_control
 add column catalog_languages text[] not null default array['es','en','de','fr','pt','it']::text[],
 add constraint smart_catalog_worker_languages_check check (
 cardinality(catalog_languages) between 6 and 30
 and array_position(catalog_languages,null) is null
 and catalog_languages @> array['es','en','de','fr','pt','it']::text[]
 and array_to_string(catalog_languages,',') ~ '^([a-z]{2,3}(-[a-z0-9]{2,8}){0,2})(,[a-z]{2,3}(-[a-z0-9]{2,8}){0,2})*$'
 );