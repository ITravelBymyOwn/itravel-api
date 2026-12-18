import { CREEM_SUPPORTED_MARKETS } from './creem-checkout.mjs';

// Buyer coverage shared with checkout. Costa Rica is processed by PayPal, but is an eligible Creem buyer market.
// Ukraine requires finer territory-level verification before contact. No assumption about collaborator payout eligibility.
export const ASTRA_MARKETS = Object.freeze([...new Set([...CREEM_SUPPORTED_MARKETS,'CR'])].sort());
export const ASTRA_MARKET_SOURCE = 'https://docs.creem.io/merchant-of-record/supported-countries';
export const ASTRA_MARKET_VERSION = '2026-12-18';
export function eligibleMarket(value) {
  return typeof value === 'string' && ASTRA_MARKETS.includes(value.trim().toUpperCase());
}
export function requireMarket(value) {
  if (!eligibleMarket(value)) throw new Error('market_blocked');
  return value.trim().toUpperCase();
}
export function astraPreview(env=process.env) {
  return env.VERCEL_ENV==='preview' && env.VERCEL_GIT_COMMIT_REF==='preview/astra' &&
    env.ITBMO_ASTRA_ENABLED==='1' &&
    env.SUPABASE_URL?.replace(/\/$/,'')==='https://gpfoqnnznncqisunmrlc.supabase.co' &&
    env.PAYPAL_ENV==='sandbox' && env.ITBMO_PREVIEW_PAYMENT_BYPASS==='false' &&
    env.ITBMO_ADMIN_TEST_BYPASS!=='true' && env.ITBMO_CAMPAIGN_SHARED_DATABASE!=='true' &&
    !env.ITBMO_CREEM_LIVE_ENABLED?.match(/^true$/i);
}
export function targetCampaign({market,language,goal}) {
  const code=requireMarket(market);
  if (!['es','en','de','fr','pt-BR','it'].includes(language)) throw new Error('invalid');
  const text=typeof goal==='string'?goal.trim():'';
  if (!text || text.length>240) throw new Error('invalid');
  return '[Mercado: '+code+' · Idioma: '+language+'] '+text;
}
