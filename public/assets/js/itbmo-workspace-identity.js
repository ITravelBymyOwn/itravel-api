/* Country-aware physical workspace identity. Shared by Planner, recovery and Context. */
(function(root){
  'use strict';
  const norm=v=>String(v||'').trim().normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim();
  const code=v=>/^[A-Z]{2}$/.test(String(v||'').toUpperCase())?String(v).toUpperCase():'';
  const countryOf=s=>code(s?.countryCode||s?.country_code);
  function parseLabel(value){
    const label=String(value||'').trim(),match=label.match(/^(.*?)\s*\(([A-Z]{2}|\?)\)$/);
    return {place:match?match[1].trim():label,countryCode:match&&match[2]!=='?'?match[2]:'',scoped:Boolean(match)};
  }
  function sameLabel(a,b){
    const x=parseLabel(a),y=parseLabel(b);
    return norm(x.place)===norm(y.place)&&x.scoped===y.scoped&&x.countryCode===y.countryCode;
  }
  function searchLabel(value,locale='en'){
    const parsed=parseLabel(value);
    if(!parsed.scoped)return parsed.place;
    if(!parsed.countryCode)return '';
    let country=parsed.countryCode;
    try{country=new Intl.DisplayNames([locale],{type:'region'}).of(parsed.countryCode)||country;}catch(_){}
    return parsed.place+' '+country;
  }
  // A resolver can store the entire excursion on BOTH directional movements.
  // Project only the legs owned by the physical movement; preserve the canonical
  // resolver object and the original segment indices for cached offers.
  function scopeRoute(route, movement={}){
    if(!route||!Array.isArray(route.legs))return route;
    const legs=route.legs.filter(l=>l&&l.origin&&l.destination);
    const direction=v=>({outbound:'outbound',daytrip_out:'outbound',return:'return',daytrip_return:'return'}[String(v||'').toLowerCase()]||'');
    const id=String(movement.transfer_id||'');
    const explicit=direction(movement.direction)||(/^story-daytrip-.+-out$/.test(id)?'outbound':/^story-daytrip-.+-return$/.test(id)?'return':'');
    const groups=new Map(['outbound','return'].map(d=>[d,legs.filter(l=>direction(l.direction)===d)]));
    const both=[...groups.values()].every(g=>g.length>0);
    if(!explicit&&!both)return route;
    let selected=explicit;
    const from=norm(movement.origin||route.parent?.origin),to=norm(movement.destination||route.parent?.destination);
    // Legitimate circular route has no directional row and must stay intact.
    if(!selected&&from&&from===to)return route;
    if(!selected&&from&&to){
      const matches=[...groups].filter(([,g])=>{
        if(!g.length)return false;
        const origin=l=>[l.origin,l.commercial_origin,l.commercial_origin_es,l.commercial_origin_en].map(norm);
        const destination=l=>[l.destination,l.commercial_destination,l.commercial_destination_es,l.commercial_destination_en].map(norm);
        return (origin(g[0]).includes(from)&&destination(g.at(-1)).includes(to))||
          g.some(l=>origin(l).includes(from)&&destination(l).includes(to));
      });
      if(matches.length===1)selected=matches[0][0];
    }
    const scoped=selected?groups.get(selected):[];
    // No proven direction means no candidate legs. Never guess the reverse.
    if(!scoped?.length)return {...route,summary:'',legs:[]};
    return scoped.length===legs.length?route:{...route,summary:'',legs:scoped};
  }
  // The guided journey is the source of truth for tourism scope. Do not
  // reconstruct it from transfers (airports, home and transit-only stops).
  function infoScope(story,{qualified=false}={}){
    if(!story?.progressiveJourney)return null;
    const places=new Map(),add=(place,country)=>{
      const name=String(place||'').trim(),key=norm(name),cc=code(country);
      if(!key)return;
      if(!places.has(key))places.set(key,new Map());
      if(!places.get(key).has(cc))places.get(key).set(cc,name);
    };
    for(const st of Array.isArray(story.stays)?story.stays:[]){
      if(!st||st.transitOnly||st.purpose==='transit')continue;
      add(st.place,countryOf(st));
      for(const dt of Array.isArray(st.dayTrips)?st.dayTrips:[]){if(dt&&!dt.transitOnly)add(dt.place,countryOf(dt)||countryOf(st));}
    }
    const result=[];
    for(const variants of places.values())for(const [cc,name] of variants){
      if(!cc&&variants.size>1)continue; // Unknown homonym cannot grant broader scope.
      result.push((qualified&&cc)||variants.size>1?`${name} (${cc})`:name);
    }
    return result;
  }
  function infoDisplayLabel(value,locale='en'){
    const label=parseLabel(value);if(!label.scoped||!label.countryCode)return label.place;
    let country=label.countryCode;try{country=new Intl.DisplayNames([locale],{type:'region'}).of(country)||country;}catch(_){}
    return `${label.place} (${country})`;
  }
  function identity(story){
    const stays=Array.isArray(story?.stays)?story.stays:[], places=new Map();
    const add=(place,countryCode,country)=>{const k=norm(place),cc=code(countryCode);if(!k||!cc)return;if(!places.has(k))places.set(k,new Map());places.get(k).set(cc,{place,countryCode:cc,country:country||''});};
    for(const st of stays){add(st.place,countryOf(st),st.country);for(const dt of st.dayTrips||[])add(dt.place,countryOf(dt)||countryOf(st),dt.country||st.country);}
    const inventory=place=>places.get(norm(place))||new Map();
    const ambiguous=place=>inventory(place).size>1;
    function rowCountry(place,row={}){
      const cc=row.commerce_context||{};
      const explicit=code(row.physical_country_code||cc.physical_country_code||cc.origin_country_code);
      if(explicit)return explicit;
      const unit=String(row.stay_unit_id||cc.stay_unit_id||''),transfer=String(cc.transfer_id||'');
      const owners=stays.filter(st=>st.id&&(unit===String(st.id)||unit.startsWith(String(st.id)+'-')));
      if(owners.length===1){const st=owners[0],matches=[...new Set([...(norm(st.place)===norm(place)?[countryOf(st)]:[]),...(st.dayTrips||[]).filter(dt=>norm(dt.place)===norm(place)).map(dt=>countryOf(dt)||countryOf(st))].filter(Boolean))];if(matches.length===1)return matches[0];}
      if(transfer){for(let i=0;i<stays.length;i++){const st=stays[i];if(i>0&&transfer==='story-main-'+st.id&&norm(stays[i-1].place)===norm(place))return countryOf(stays[i-1]);for(const dt of st.dayTrips||[]){if(transfer==='story-daytrip-'+dt.id+'-out')return countryOf(st);if(transfer==='story-daytrip-'+dt.id+'-return')return countryOf(dt)||countryOf(st);if(transfer==='booked-tour-'+dt.id)return countryOf(st);}}}
      const known=inventory(place);return known.size===1?[...known.keys()][0]:'';
    }
    function resolve(place,row={}){
      const name=String(place||'').trim(),cc=rowCountry(name,row),known=inventory(name),collision=known.size>1;
      // Unknown identity never silently joins one of the known countries.
      const label=collision?`${name} (${cc||'?'})`:name;
      return {city:label,key:norm(name)+(collision?'|'+(cc||'?'):''),physical_city:name,countryCode:cc,country:known.get(cc)?.country||'',ambiguous:collision};
    }
    return {resolve,ambiguous,forStay:st=>resolve(st?.place,{physical_country_code:countryOf(st)})};
  }
  const api=Object.freeze({identity,normalize:norm,countryCode:code,parseLabel,sameLabel,searchLabel,scopeRoute,infoScope,infoDisplayLabel});
  if(typeof module==='object'&&module.exports)module.exports=api;
  root.ITBMOWorkspaceIdentity=api;
})(typeof globalThis!=='undefined'?globalThis:this);
