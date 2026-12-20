// Operational research snapshot, not a payment authorization or recipient verification.
import { ASTRA_MARKETS } from './astra-policy.mjs';
export const PAYPAL_PAYOUT_SOURCE='https://developer.paypal.com/payouts/supported-features/';
export const PAYPAL_PAYOUT_CHECKED='2026-12-19';
// Published table (China uses provider code C2). Turkey is deliberately overridden by local PayPal notice.
const table=new Set('AD AR AU AT BS BH BE BM BW BR BG CA KY CL C2 CO CR HR CY CZ DK DO EC SV EE FO FI FR GE DE GI GR GL GT HN HK HU IS IN ID IE IL IT JM JP JO KZ KE KW LV LS LI LT LU MY MT MU MX MD MC MA MZ NL NZ NI NO OM PA PE PH PL PT QA RE RO SM SA SN RS SG SK SI ZA ES SE CH TR AE GB US UY VE VN'.split(' '));
// Companion table explicitly permits USD but these codes are not in the eligibility table.
const usdAdditional=new Set('AI AG AW BB VG FK GD MS VC SR BO GY PY'.split(' '));
const conditions=new Set('BR MY CO MC IN MX'.split(' '));
export function payoutMarket(code){
 if(!ASTRA_MARKETS.includes(code))return 'outside_sales';
 if(code==='TR')return 'alternative_required';
 if(code==='CN'||conditions.has(code)||usdAdditional.has(code))return 'conditional';
 return table.has(code)?'documented':'unverified';
}
const starterLocales=Object.freeze({CR:'es',ES:'es',MX:'es',CO:'es',AR:'es',CL:'es',US:'en',GB:'en',CA:'en',AU:'en',DE:'de',FR:'fr',IT:'it',PT:'pt-BR',BR:'pt-BR'});
export function payoutMarketSnapshot(){
 const groups={documented:[],conditional:[],unverified:[],alternative_required:[]};
 for(const code of ASTRA_MARKETS)groups[payoutMarket(code)].push(code);
 return {groups,starters:Object.entries(starterLocales).filter(([code])=>groups.documented.includes(code)||groups.conditional.includes(code)).map(([code,locale])=>({code,locale})),
  source:PAYPAL_PAYOUT_SOURCE,checked_on:PAYPAL_PAYOUT_CHECKED,account_verified:false};
}
