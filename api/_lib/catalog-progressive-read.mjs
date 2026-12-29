// Read only the service-side, source-backed projection. Do not silently fall
// back to unfiltered candidates if the publication layer is unavailable.
export async function readProgressiveCatalogCards({baseUrl,headers,cityId,fetchImpl=fetch}){
  const url=new URL("/rest/v1/smart_catalog_progressive_cards_v1",baseUrl);
  url.searchParams.set("city_id","eq."+cityId);
  url.searchParams.set("select","card");
  url.searchParams.set("order","source_order.asc");
  // Presentation limit only. All eligible cards exist in the database view.
  url.searchParams.set("limit","30");
  const response=await fetchImpl(url.toString(),{headers,signal:AbortSignal.timeout(1800)});
  if(!response.ok)throw Error("progressive catalog lookup failed");
  const rows=await response.json();
  if(!Array.isArray(rows))throw Error("invalid progressive catalog response");
  return rows.map(row=>row?.card).filter(card=>card?.status==="provisional"&&/^Q[1-9][0-9]*$/.test(card.id)&&card.source==="https://www.wikidata.org/wiki/"+card.id);
}
