// Research logic moved to the scheduled QA worker. Do not claim jobs via the legacy CLI.
export * from '../supabase/functions/smart-catalog-worker/research.mjs';
