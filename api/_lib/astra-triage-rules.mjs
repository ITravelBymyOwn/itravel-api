export const TRIAGE_VERSION='astra-prelim-1';
export const TRIAGE_BATCH_SIZE=5;
export const TRIAGE_CRITERIA=['editorial_fit','integration_fit'];
export const triageSchema={results:{type:'array',items:{type:'object',properties:{
  index:{type:'integer'},editorial_fit:{type:['integer','null'],enum:[0,1,2,3,null]},integration_fit:{type:['integer','null'],enum:[0,1,2,3,null]},
  reason:{type:'string'},suggestion:{type:'string'}
},required:['index','editorial_fit','integration_fit','reason','suggestion'],additionalProperties:false}}};
const text=(v,max)=>typeof v==='string'&&v.trim().length>=5&&v.trim().length<=max&&!/https?:\/\/|[\w.+-]+@[\w.-]+\.[a-z]{2,}/i.test(v)?v.trim():null;
export function validateTriage(value,count){
 if(!Number.isInteger(count)||count<1||count>5||!Array.isArray(value?.results)||value.results.length!==count)return null;
 const found=new Map();
 for(const row of value.results){
  if(!Number.isInteger(row?.index)||row.index<0||row.index>=count||found.has(row.index))return null;
  if(!TRIAGE_CRITERIA.every(k=>row[k]===null||Number.isInteger(row[k])&&row[k]>=0&&row[k]<=3))return null;
  const reason=text(row.reason,200),suggestion=text(row.suggestion,180);
  if(!reason||!suggestion)return null;
  found.set(row.index,{index:row.index,editorial_fit:row.editorial_fit,integration_fit:row.integration_fit,reason,suggestion});
 }
 return {results:[...found.values()].sort((a,b)=>a.index-b.index)};
}
export function priority(row){
 if(row.editorial_fit===null||row.integration_fit===null)return 'research_more';
 return row.editorial_fit>=2&&row.integration_fit>=2?'explore_first':'review_fit';
}
export function mergeTriage(candidates,batches){
 const index=new Map();
 for(const batch of batches)if(batch.state==='complete')for(const row of batch.results??[])index.set(row.source_url,row);
 const rank={explore_first:0,research_more:1,review_fit:2};
 return candidates.map(c=>({...c,triage:index.get(c.source_url)??null})).sort((a,b)=>(rank[a.triage?.priority]??3)-(rank[b.triage?.priority]??3));
}
