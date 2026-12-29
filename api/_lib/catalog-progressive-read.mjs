// Read only the service-side, source-backed projection. Do not silently fall
// back to unfiltered candidates if the publication layer is unavailable.
const validPoint=p=>Number.isFinite(p?.lat)&&Number.isFinite(p?.lon)&&Math.abs(p.lat)<=90&&Math.abs(p.lon)<=180&&(p.lat!==0||p.lon!==0);
function coordinateReference(card,cityPayload){
  const matches=Array.isArray(cityPayload?.candidates)?cityPayload.candidates.filter(c=>c?.qid===card.id):[];
  if(!matches.length)return null;
  const points=matches.map(c=>{
    const d=c.cardDraft,m=d?.mobilityEvidence,i=d?.planningDraft?.identity;
    const point=m?.coordinateReference;
    if(c.source!==card.source||i?.qid!==card.id||i.source!==card.source||i.namespace!=="wikidata"||
        i.cityQid!==cityPayload.cityQid||i.countryQid!==cityPayload.countryQid||i.locationStatus!=="source_supported"||
        m?.version!==1||m.identity!==card.id||m.source!==card.source||m.locationState!=="source_supported"||
        m.coordinateReview!=="source_candidate"||m.routingAnchorReview!=="pending"||
        m.automaticPlacementAllowed!==false||m.publicationAuthorized!==false||!validPoint(point)||
        !validPoint(d.coordinates)||d.coordinates.lat!==point.lat||d.coordinates.lon!==point.lon)return null;
    return {lat:point.lat,lon:point.lon};
  });
  const point=points[0];
  return point&&points.every(p=>p&&p.lat===point.lat&&p.lon===point.lon)?point:null;
}
export async function readProgressiveCatalogCards({baseUrl,headers,cityId,cityPayload,sourceUpdatedAt,fetchImpl=fetch}){
  const url=new URL("/rest/v1/smart_catalog_progressive_cards_v1",baseUrl);
  url.searchParams.set("city_id","eq."+cityId);
  url.searchParams.set("select","card,source_updated_at");
  url.searchParams.set("order","source_order.asc");
  // Presentation limit only. All eligible cards exist in the database view.
  url.searchParams.set("limit","30");
  const response=await fetchImpl(url.toString(),{headers,signal:AbortSignal.timeout(1800)});
  if(!response.ok)throw Error("progressive catalog lookup failed");
  const rows=await response.json();
  if(!Array.isArray(rows))throw Error("invalid progressive catalog response");
  return rows.flatMap(row=>{
    const card=row?.card;
    if(card?.status!=="provisional"||!/^Q[1-9][0-9]*$/.test(card.id)||card.source!=="https://www.wikidata.org/wiki/"+card.id)return [];
    // Raw payload and projection are separate requests. Never attach older
    // enrichment to a newer snapshot, and never approve a routing anchor.
    const point=typeof sourceUpdatedAt==="string"&&row.source_updated_at===sourceUpdatedAt?coordinateReference(card,cityPayload):null;
    return [point?{...card,coordinateReference:point,fieldStates:{...card.fieldStates,coordinate:"source_candidate"}}:card];
  });
}

