import {supabaseFetch} from './itbmo-foundation.js';
const uuid=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
const actions=['choices','prospect','members','add','remove','counts'];
function id(value){if(typeof value!=='string'||!uuid.test(value))throw Error('invalid');return value;}
export function membershipInput(body,action){
  const kind=action.slice('astra_membership_'.length);
  if(!actions.includes(kind)||kind==='counts')throw Error('invalid');
  const data={};
  if(['choices','prospect','members'].includes(kind)){
    const offset=Number(body.offset??0);
    if(!Number.isInteger(offset)||offset<0||offset>100000)throw Error('invalid');
    data.offset=offset;
  }
  if(kind==='choices'){
    const search=typeof body.search==='string'?body.search.trim():'';
    if(search.length>100)throw Error('invalid');data.search=search;
  }
  if(['prospect','add','remove'].includes(kind))data.prospect_id=id(body.prospect_id);
  if(['members','add','remove'].includes(kind))data.campaign_id=id(body.campaign_id);
  return data;
}
export function membershipRpc(actor,kind,data,db=supabaseFetch){
  return db('/rpc/itbmo_astra_membership',{method:'POST',body:JSON.stringify({p_actor:actor,p_action:kind,p_data:data})});
}
export async function membershipCounts(actor,rows,db=supabaseFetch){
  if(!rows.length)return rows;
  const result=await membershipRpc(actor,'counts',{ids:rows.map(row=>id(row.id))},db);
  if(result?.status!=='ok'||!result.counts)throw Error('membership_counts');
  return rows.map(row=>({...row,astra_members:result.counts[row.id]??0}));
}
