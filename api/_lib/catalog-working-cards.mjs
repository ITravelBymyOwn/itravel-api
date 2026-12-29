// Progressive discovery: display the available source-backed identity immediately.
// This is not an approved operational recommendation. Missing photos, hours,
// descriptions or translations do not prevent display. Known conflicts do.
export function workingCatalogCards(payload){
  const qid=value=>typeof value==='string'&&/^Q[1-9][0-9]*$/.test(value);
  const clean=value=>typeof value==='string'?value.replace(/[\u0000-\u001f\u007f]+/g,' ').replace(/\s+/g,' ').trim().slice(0,240):'';
  const localized=values=>Object.fromEntries(Object.entries(values&&typeof values==='object'&&!Array.isArray(values)?values:{}).filter(([lang,value])=>/^[a-z]{2,3}(-[a-z0-9]{2,8}){0,2}$/i.test(lang)&&clean(value)).slice(0,30).map(([lang,value])=>[lang.toLowerCase(),clean(value)]));
  if(!qid(payload?.cityQid)||!qid(payload?.countryQid)||!Array.isArray(payload?.candidates))return [];
  const out=[],seen=new Set(),blocked=new Set();
  const rejected=candidate=>{
    const id=candidate?.qid,draft=candidate?.cardDraft,identity=draft?.planningDraft?.identity;
    const source='https://www.wikidata.org/wiki/'+id;
    if(!qid(id)||candidate.source!==source||identity?.qid!==id||identity.source!==source||identity.namespace!=='wikidata'||identity.cityQid!==payload.cityQid||identity.countryQid!==payload.countryQid||identity.locationStatus!=='source_supported')return true;
    const planning=draft.planningDraft,quality=draft.quality,op=draft.operationalEvidence;
    // A conflicting duplicate vetoes discovery for the entire QID.
    // Unknown operational fields are fine; explicit exclusions are not.
    return Boolean(planning.routeEligibility==='exclude_or_review'||
      (planning.exclusionReasons!=null&&(!Array.isArray(planning.exclusionReasons)||planning.exclusionReasons.length))||
      quality?.location==='country_conflict'||
      (quality?.hardBlockers!=null&&(!Array.isArray(quality.hardBlockers)||quality.hardBlockers.some(x=>['identity_name','location','non_visit_type'].includes(x))))||
      op?.availability==='closure_evidence_requires_review'||
      (op?.fields?.dissolutionOrDemolition?.claims!=null&&(!Array.isArray(op.fields.dissolutionOrDemolition.claims)||op.fields.dissolutionOrDemolition.claims.length)));
  };
  for(const candidate of payload.candidates)if(qid(candidate?.qid)&&rejected(candidate))blocked.add(candidate.qid);
  for(const candidate of payload.candidates){
    const id=candidate?.qid,draft=candidate?.cardDraft,source='https://www.wikidata.org/wiki/'+id;
    if(!qid(id)||seen.has(id)||blocked.has(id))continue;
    const labels=localized(candidate.labels),descriptions=localized(candidate.descriptions);
    const name=labels.en||labels.es||Object.values(labels)[0];
    const categories=Array.isArray(draft.categories)?draft.categories.filter(k=>typeof k==='string'&&/^[a-z_]{1,40}$/.test(k)).slice(0,12):[];
    if(!name||!categories.length)continue;
    seen.add(id);out.push({id,name:name.slice(0,120),labels,descriptions,categories,source,status:'provisional',fieldStates:{identity:'source_supported',location:'source_supported',category:'source_type_hint',availability:'unverified',hours:'unverified',duration:'unverified',photo:'pending'}});
    if(out.length>=30)break;
  }
  return out;
}
