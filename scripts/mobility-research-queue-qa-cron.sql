-- QA ONLY. Run in itbmo-campaigns-qa, NOT production or migration automation.
select cron.schedule('itbmo-mobility-research-queue-qa','26 * * * *','select public.mobility_refresh_research_queue();');
