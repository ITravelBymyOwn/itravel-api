import { requireMarket } from './astra-policy.mjs';

export const ASSESSMENT_VERSION='astra-1';
export const CRITERIA=Object.freeze({
  travel_fit:25, audience_quality:20, conversion_potential:20, content_quality:15, market_fit:10, reliability:10
});
export const ASSESSMENT_KEYS=Object.freeze(Object.keys(CRITERIA));
export const assessmentSchema=Object.freeze({
  ...Object.fromEntries(ASSESSMENT_KEYS.map(key=>[key,{type:'object',properties:{rating:{type:['integer','null'],enum:[0,1,2,3,null]},reason:{type:'string'}},required:['rating','reason'],additionalProperties:false}])),
  next_step:{type:'string'}
});
const excludedDomains=['youtube.com','youtu.be','googlevideo.com','instagram.com','facebook.com','tiktok.com','linkedin.com','x.com','twitter.com'];
const clean=(v,max,min=1)=>typeof v==='string'&&v.trim().length>=min&&v.trim().length<=max?v.trim():null;

export function assessmentInput(body) {
  const market=requireMarket(body.market);
  const locale=['es','en','de','fr','pt-BR','it'].includes(body.locale)?body.locale:null;
  const evidence=clean(body.evidence,2400,20);
  if (!locale||!evidence||!Array.isArray(body.sources)||body.sources.length<1||body.sources.length>5||body.sources_confirmed!==true)throw Error('invalid');
  const sources=[...new Set(body.sources.map(value=>{
    if(typeof value!=='string'||value.length>500)throw Error('invalid');
    const url=new URL(value);
    if(url.protocol!=='https:'||url.username||url.password||url.port||!url.hostname.includes('.')||/^[\d.]+$/.test(url.hostname)||/\.(local|internal|test|localhost)$/i.test(url.hostname))throw Error('invalid');
    if(excludedDomains.some(domain=>url.hostname===domain||url.hostname.endsWith('.'+domain)))throw Error('invalid');
    url.hash='';return url.href;
  }))];
  return {market,locale,evidence,sources};
}
export function validateAssessment(value) {
  if (!value||typeof value!=='object'||Array.isArray(value))return null;
  const next_step=clean(value.next_step,450);
  if(!next_step)return null;
  const criteria={};
  for(const key of ASSESSMENT_KEYS){
    const entry=value[key];
    const reason=clean(entry?.reason,350);
    if(!reason||!(entry.rating===null||Number.isInteger(entry.rating)&&entry.rating>=0&&entry.rating<=3))return null;
    criteria[key]={rating:entry.rating,reason};
  }
  return {...criteria,next_step};
}
export function summarizeAssessment(value) {
  const assessment=validateAssessment(value);
  if(!assessment)throw Error('invalid_assessment');
  let coverage=0,weighted=0;
  for(const key of ASSESSMENT_KEYS){
    const rating=assessment[key].rating;
    if(rating===null)continue;
    coverage+=CRITERIA[key];weighted+=CRITERIA[key]*rating;
  }
  const observed=coverage?Math.round(weighted/(coverage*3)*100):null;
  const comparable=coverage>=70&&assessment.market_fit.rating!==null&&assessment.audience_quality.rating!==null;
  const recommendation=!comparable?'research':observed>=75?'priority_review':observed>=45?'review':'low_fit_review';
  return {version:ASSESSMENT_VERSION,coverage,observed,comparable,recommendation};
}
