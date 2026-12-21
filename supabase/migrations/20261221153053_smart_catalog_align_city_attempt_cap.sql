alter table public.smart_catalog_worker_control
  drop constraint smart_catalog_worker_control_attempts_today_check,
  add constraint smart_catalog_worker_control_attempts_today_check check (attempts_today between 0 and 96);
