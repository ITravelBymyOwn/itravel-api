import fs from 'fs';
import zlib from 'zlib';
import crypto from 'crypto';
import workspaceIdentity from '../../public/assets/js/itbmo-workspace-identity.js';
import { resolveSession, supabaseFetch } from './itbmo-foundation.js';

const SAFE_SLUGS = new Set(['holafly', 'airalo', 'omio', 'viator', 'getyourguide', '12go', 'bookaway', 'discovercars', 'riseandshield']);
const SIGNING_SECRET = String(
  process.env.PARTNER_CLICK_SIGNING_SECRET || process.env.SUPABASE_SECRET_KEY || ''
).trim();
const TOKEN_TTL_MS = 24 * 60 * 60 * 1000;

const VIATOR_PID = 'P00318254';
const VIATOR_MCID = '42383';
const GYG_PARTNER_ID = '3FZWELC';
const TWELVEGO_PARTNER_ID = '17129424';
const BOOKAWAY_AFFILIATE_ID = '4289';
const BOOKAWAY_OFFER_ID = '34';
const DISCOVERCARS_AID = 'itravelbymyown';
const RISE_SHIELD_REF = 'yzyzndg';


// Omio Product Feed is the only authority for route existence and deeplink
// creation. These official Impact feeds are bundled with the deployment from
// the approved ES/EN feed snapshots. No SEO slug or generic redirect may create
// an Omio offer when A→B is absent from the selected feed.
const OMIO_CATALOG_CACHE = new Map();
const OMIO_UNION_CACHE = { value: null };
// Both approved ES/EN snapshots are bundled in the SAME existing partners
// function. V52 treats language as presentation only: route existence is the
// union of both feeds, while the active UI language selects the localized link.
const OMIO_FEED_URLS = Object.freeze({
  es: new URL('../data/omio-es.csv.gz', import.meta.url),
  en: new URL('../data/omio-en.csv.gz', import.meta.url)
});

function parseCsvLine(line = '') {
  const out=[]; let value=''; let quoted=false;
  for(let i=0;i<line.length;i+=1){
    const ch=line[i];
    if(ch==='"'){
      if(quoted&&line[i+1]==='"'){value+='"';i+=1;} else quoted=!quoted;
    }else if(ch===','&&!quoted){out.push(value);value='';} else value+=ch;
  }
  out.push(value); return out;
}

function readOmioFeed(lang='en'){
  const raw=zlib.gunzipSync(fs.readFileSync(OMIO_FEED_URLS[lang])).toString('utf8').replace(/^\uFEFF/,'');
  const lines=raw.split(/\r?\n/).filter(Boolean);
  const headers=parseCsvLine(lines.shift()||'');
  const idx=Object.fromEntries(headers.map((h,i)=>[h,i]));
  return lines.map(line=>{
    const row=parseCsvLine(line);
    return {
      route_id:clean(row[idx.route_id],120),
      origin_position_id:clean(row[idx.origin_position_id],120),
      destination_position_id:clean(row[idx.destination_position_id],120),
      origin:clean(row[idx.origin_name],160), destination:clean(row[idx.destination_name],160),
      target_url:clean(row[idx.link_URL],1400), title:clean(row[idx.title],220),
      description:clean(row[idx.description],600), travel_mode:clean(row[idx.travel_mode],40),
      train_min_duration:clean(row[idx.train_min_duration],30), bus_min_duration:clean(row[idx.bus_min_duration],30),
      flight_min_duration:clean(row[idx.flight_min_duration],30), ferry_min_duration:clean(row[idx.ferry_min_duration],30),
      currency:clean(row[idx.domain_currency],12), train_min_price:clean(row[idx.train_min_price],30),
      bus_min_price:clean(row[idx.bus_min_price],30), flight_min_price:clean(row[idx.flight_min_price],30), ferry_min_price:clean(row[idx.ferry_min_price],30)
    };
  }).filter(row=>row.route_id&&row.origin&&row.destination&&row.target_url&&allowedPartnerUrl('omio',row.target_url));
}

function loadOmioUnion(){
  if(OMIO_UNION_CACHE.value)return OMIO_UNION_CACHE.value;
  try{
    const union={byRouteId:new Map(),byPositionRoute:new Map(),byNameRoute:new Map(),endpointIds:new Map()};
    for(const lang of ['es','en']){
      for(const row of readOmioFeed(lang)){
        let entry=union.byRouteId.get(row.route_id);
        if(!entry){entry={...row,links:{},names:{}};union.byRouteId.set(row.route_id,entry);}
        entry.links[lang]=row.target_url; entry.names[lang]={origin:row.origin,destination:row.destination};
        const nameKey=`${normalizeKey(row.origin)}|${normalizeKey(row.destination)}`;
        if(nameKey!=="|"){if(!union.byNameRoute.has(nameKey))union.byNameRoute.set(nameKey,new Map());union.byNameRoute.get(nameKey).set(row.route_id,entry);}
        const posKey=`${row.origin_position_id}|${row.destination_position_id}`;
        if(row.origin_position_id&&row.destination_position_id&&!union.byPositionRoute.has(posKey))union.byPositionRoute.set(posKey,entry);
        for(const [name,id] of [[row.origin,row.origin_position_id],[row.destination,row.destination_position_id]]){
          const key=normalizeKey(name); if(!key||!id)continue;
          if(!union.endpointIds.has(key))union.endpointIds.set(key,new Set()); union.endpointIds.get(key).add(id);
        }
      }
    }
    OMIO_UNION_CACHE.value=union;
    console.info('[ITBMO OMIO V52 CATALOG]',{routes:union.byRouteId.size,endpoint_aliases:union.endpointIds.size});
    return union;
  }catch(error){console.warn('[ITBMO OMIO V52 CATALOG]',error?.message||error);return {byRouteId:new Map(),byPositionRoute:new Map(),byNameRoute:new Map(),endpointIds:new Map()};}
}

const OMIO_ENDPOINT_EXONYMS=Object.freeze({
  // Route Resolver may retain a locally used city name even when the approved
  // ES/EN feeds use their localized exonym. These aliases only resolve an
  // endpoint position; route existence still MUST be proven by the feed union.
  'bruxelles':'brussels','brussel':'brussels','brugge':'bruges',
  'munchen':'munich','koln':'cologne','firenze':'florence','venezia':'venice',
  'praha':'prague','wien':'vienna','lisboa':'lisbon','sevilla':'seville',
  'milano':'milan','napoli':'naples','torino':'turin','genf':'geneva'
});
function omioEndpointPositionIds(value='',union=loadOmioUnion()){
  let key=normalizeKey(value); if(!key)return [];
  key=OMIO_ENDPOINT_EXONYMS[key]||key;
  const exact=union.endpointIds.get(key); if(exact?.size)return [...exact];
  // Conservative station/city qualifier recovery. Only return a position when
  // all compatible aliases resolve to one unique Omio position id.
  const ids=new Set();
  for(const [alias,values] of union.endpointIds.entries()){
    if(alias.startsWith(`${key} `)||key.startsWith(`${alias} `))for(const id of values)ids.add(id);
  }
  return ids.size===1?[...ids]:[];
}

function omioLocalizedFallbackUrl(trackingUrl='',origin='',destination='',locale='en'){
  try{
    if(!allowedPartnerUrl('omio',trackingUrl))return '';
    const from=normalizeKey(origin).replace(/\s+/g,'-'),to=normalizeKey(destination).replace(/\s+/g,'-');
    if(!from||!to)return '';
    const landing=locale==='es'?`https://www.omio.es/viajes/${from}/${to}`:`https://www.omio.com/travel/${from}/${to}`;
    const url=new URL(trackingUrl); url.searchParams.set('u',landing); return url.toString();
  }catch(_){return '';}
}

function omioCatalogRoute(origin,destination,locale='en'){
  const union=loadOmioUnion(); const lang=locale==='es'?'es':'en';
  const a=normalizeKey(origin),b=normalizeKey(destination); if(!a||!b)return null;
  // V63: the card's visible A→B pair is the commercial authority. Resolve that
  // exact normalized city pair first in the official ES∪EN feed. Position IDs
  // are only a conservative fallback; station multiplicity must never suppress
  // a proven city-to-city route.
  let matches=new Map(union.byNameRoute?.get(`${a}|${b}`)||[]);
  if(!matches.size){
    for(const entry of union.byRouteId.values())for(const names of Object.values(entry.names||{})){
      if(normalizeKey(names?.origin)===a&&normalizeKey(names?.destination)===b)matches.set(entry.route_id,entry);
    }
  }
  if(!matches.size){
    const originIds=omioEndpointPositionIds(origin,union),destinationIds=omioEndpointPositionIds(destination,union);
    for(const x of originIds)for(const y of destinationIds){const entry=union.byPositionRoute.get(`${x}|${y}`);if(entry)matches.set(entry.route_id,entry);}
  }
  if(matches.size!==1)return null;
  const entry=[...matches.values()][0];
  const names=entry.names?.[lang]||entry.names?.[lang==='es'?'en':'es']||{origin,destination};
  let targetUrl=entry.links?.[lang]||'';
  if(!targetUrl){
    const opposite=entry.links?.[lang==='es'?'en':'es']||'';
    targetUrl=omioLocalizedFallbackUrl(opposite,names.origin||origin,names.destination||destination,lang);
  }
  if(!targetUrl||!allowedPartnerUrl('omio',targetUrl)||!targetUrl.includes('/7727455/'))return null;
  return {...entry,target_url:targetUrl,localized_origin:names.origin||origin,localized_destination:names.destination||destination};
}


// Only language capabilities verified for ITBMO's current affiliate integration
// are declared here. They are deliberately separated from URL mutation: if the
// partner does not document a safe locale mechanism for the exact link format
// ITBMO uses, the adapter leaves the provider URL untouched.
const VIATOR_STOREFRONTS = Object.freeze({ en:'', es:'/es-ES', de:'/de-DE', fr:'/fr-FR', it:'/it-IT', pt:'/pt-BR' });
const GYG_STOREFRONTS = Object.freeze({ en:'en-gb', es:'es-es', de:'de-de', fr:'fr-fr', it:'it-it', pt:'pt-br' });
// Exact Impact campaign links tested in Preview against the real landing pages.
// Keep the original tracking path and explicitly carry the original discount
// into the provider URL: opting into a deep link replaces the default landing.
const CONNECTIVITY_TRACKING = Object.freeze({
  airalo: 'https://airalo.pxf.io/c/7727455/2071037/15608',
  holafly: 'https://holafly.sjv.io/ZVz6e0'
});
const CONNECTIVITY_LANDING = Object.freeze({
  airalo: Object.freeze({en:'/',es:'/es-419',de:'/de',fr:'/fr',it:'/it',pt:'/pt-BR'}),
  holafly: Object.freeze({en:'/',es:'/es/',de:'/de/',fr:'/fr/',it:'/it/',pt:'/pt/'})
});
function connectivityLandingUrl(slug, language) {
  if (!Object.hasOwn(CONNECTIVITY_LANDING,slug)) return '';
  const routes = CONNECTIVITY_LANDING[slug];
  const lang = normalizeLanguage(language);
  const path = Object.hasOwn(routes,lang) ? routes[lang] : routes.en;
  const destination = new URL(path,slug==='airalo'?'https://www.airalo.com':'https://esim.holafly.com');
  destination.searchParams.set(slug==='airalo'?'code':'discount_code',slug==='airalo'?'NEWTOAIRALO15':'ITBMO');
  return destination.toString();
}
function localizedConnectivityUrl(slug, rawUrl, language) {
  if (!Object.hasOwn(CONNECTIVITY_TRACKING,slug)) return rawUrl;
  try {
    const tracker = new URL(rawUrl);
    if (tracker.username || tracker.password || tracker.origin+tracker.pathname !== CONNECTIVITY_TRACKING[slug]) return rawUrl;
    // Do not replace an existing campaign-specific landing page.
    if (tracker.searchParams.has('u')) return rawUrl;
    tracker.searchParams.set('u',connectivityLandingUrl(slug,language));
    return tracker.toString();
  } catch (_) { return rawUrl; }
}


function viatorStorefront(language) {
  const lang = normalizeLanguage(language);
  const path = Object.hasOwn(VIATOR_STOREFRONTS, lang) ? VIATOR_STOREFRONTS[lang] : '';
  return 'https://www.viator.com' + path;
}

const PARTNER_LANGUAGE_CAPABILITIES = Object.freeze({
  viator: {
    supported: new Set(Object.keys(VIATOR_STOREFRONTS)),
    applicable: new Set(Object.keys(VIATOR_STOREFRONTS)),
    strategy: 'localized_path'
  },
  getyourguide: {
    supported: new Set(Object.keys(GYG_STOREFRONTS)),
    applicable: new Set(Object.keys(GYG_STOREFRONTS)),
    strategy: 'localized_path'
  },
  airalo: { supported: new Set(Object.keys(CONNECTIVITY_LANDING.airalo)), applicable: new Set(Object.keys(CONNECTIVITY_LANDING.airalo)), strategy: 'verified_impact_deeplink' },
  holafly: { supported: new Set(Object.keys(CONNECTIVITY_LANDING.holafly)), applicable: new Set(Object.keys(CONNECTIVITY_LANDING.holafly)), strategy: 'verified_impact_deeplink' },
  omio: {
    supported: new Set(['en','es','de']),
    applicable: new Set(['en','es']),
    strategy: 'explicit_route'
  }
});

function clean(value, max = 240) {
  return String(value ?? '').trim().replace(/\s+/g, ' ').slice(0, max);
}

function normalizeLanguage(value) {
  const raw = clean(value, 80)
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');

  if (/\b(es|spa|spanish|espanol|castellano)\b/.test(raw)) return 'es';
  if (/\b(pt|por|portuguese|portugues)\b/.test(raw)) return 'pt';
  if (/\b(fr|fre|french|francais)\b/.test(raw)) return 'fr';
  if (/\b(de|ger|german|deutsch|aleman)\b/.test(raw)) return 'de';
  if (/\b(it|ita|italian|italiano)\b/.test(raw)) return 'it';
  if (/\b(ja|japanese|japones)\b/.test(raw)) return 'ja';
  if (/\b(ko|korean|coreano)\b/.test(raw)) return 'ko';
  if (/\b(zh-cn|chinese simplified|chino simplificado)\b/.test(raw)) return 'zh-cn';
  if (/\b(zh-tw|chinese traditional|chino tradicional)\b/.test(raw)) return 'zh-tw';
  if (/\b(en|eng|english|ingles)\b/.test(raw)) return 'en';
  return raw || '';
}

function resolvePartnerLocale(slug, uiLanguage) {
  const capability = PARTNER_LANGUAGE_CAPABILITIES[slug];
  const ui = normalizeLanguage(uiLanguage) || 'en';

  if (!capability) {
    return { locale: ui, applied: false, strategy: 'provider_default' };
  }

  const locale = capability.applicable.has(ui) ? ui : 'en';
  return {
    locale,
    applied: capability.applicable.has(locale),
    strategy: capability.strategy
  };
}

function normalizeKey(value) {
  return clean(value, 240)
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function slugify(value) {
  return normalizeKey(value).replace(/\s+/g, '-').replace(/^-+|-+$/g, '');
}

function campaignPart(value) {
  return slugify(value).slice(0, 60) || 'context';
}

function base64urlEncode(value) {
  return Buffer.from(value, 'utf8').toString('base64url');
}

function base64urlDecode(value) {
  return Buffer.from(String(value || ''), 'base64url').toString('utf8');
}

function allowedPartnerUrl(slug, rawUrl) {
  try {
    const url = new URL(String(rawUrl || ''));
    if (url.protocol !== 'https:') return false;
    const host = url.hostname.toLowerCase();
    if (slug === 'viator') return host === 'www.viator.com' || host.endsWith('.viator.com');
    if (slug === 'getyourguide') return host === 'www.getyourguide.com' || host.endsWith('.getyourguide.com') || host === 'www.getyourguide.es' || host.endsWith('.getyourguide.es') || host === 'gyg.me';
    if (slug === 'omio') return host === 'omio.sjv.io' || host === 'www.omio.com' || host === 'www.omio.es';
    if (slug === 'holafly') return host === 'holafly.sjv.io' || host.endsWith('.holafly.com') || host === 'holafly.com';
    if (slug === 'airalo') return host === 'airalo.pxf.io' || host.endsWith('.airalo.com') || host === 'airalo.com';
    if (slug === 'bookaway') return host === 'www.bookaway.com';
    if (slug === '12go') return host === '12go.asia' || host === 'www.12go.asia';
    if (slug === 'discovercars') return host === 'discovercars.com' || host === 'www.discovercars.com';
    if (slug === 'riseandshield') return host === 'riseandshield.com' || host === 'www.riseandshield.com';
    return false;
  } catch (_) {
    return false;
  }
}

function signPayload(payload) {
  if (!SIGNING_SECRET) throw new Error('PARTNER_SIGNING_SECRET_MISSING');
  if (!allowedPartnerUrl(payload?.partner_slug, payload?.url)) throw new Error('PARTNER_TARGET_NOT_ALLOWED');
  const body = base64urlEncode(JSON.stringify(payload));
  const signature = crypto.createHmac('sha256', SIGNING_SECRET).update(body).digest('base64url');
  return `${body}.${signature}`;
}

function verifyPayload(token) {
  if (!SIGNING_SECRET) return null;
  const [body, signature] = String(token || '').split('.');
  if (!body || !signature) return null;
  const expected = crypto.createHmac('sha256', SIGNING_SECRET).update(body).digest('base64url');
  const a = Buffer.from(signature);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  try {
    const payload = JSON.parse(base64urlDecode(body));
    const issuedAt = Number(payload?.iat || 0);
    if (!issuedAt || Date.now() - issuedAt > TOKEN_TTL_MS) return null;
    if (!allowedPartnerUrl(payload?.partner_slug, payload?.url)) return null;
    return payload;
  } catch (_) {
    return null;
  }
}

function appendParams(url, params) {
  const parsed = new URL(url);
  Object.entries(params || {}).forEach(([key, value]) => {
    if (value !== undefined && value !== null && String(value) !== '') {
      parsed.searchParams.set(key, String(value));
    }
  });
  return parsed.toString();
}

function hasRequiredAttribution(slug, rawUrl) {
  try {
    const url = new URL(String(rawUrl || ''));
    if (Object.hasOwn(CONNECTIVITY_TRACKING,slug) && url.origin+url.pathname===CONNECTIVITY_TRACKING[slug] && url.searchParams.has('u')) {
      return !url.username && !url.password && url.searchParams.getAll('u').length===1 && Object.keys(CONNECTIVITY_LANDING[slug]).some(lang=>connectivityLandingUrl(slug,lang)===url.searchParams.get('u'));
    }
    if (slug === 'viator') {
      return url.searchParams.get('pid') === VIATOR_PID &&
        url.searchParams.get('mcid') === VIATOR_MCID &&
        url.searchParams.get('medium') === 'link' &&
        Boolean(url.searchParams.get('campaign'));
    }
    if (slug === 'getyourguide') {
      return url.searchParams.get('partner_id') === GYG_PARTNER_ID &&
        url.searchParams.get('utm_medium') === 'online_publisher' &&
        Boolean(url.searchParams.get('cmp'));
    }
    if (slug === 'bookaway') return url.hostname.toLowerCase() === 'www.bookaway.com' && url.searchParams.get('offer_id') === BOOKAWAY_OFFER_ID && url.searchParams.get('aff_id') === BOOKAWAY_AFFILIATE_ID && (/^\/(?:(?:es|de|fr|it|pt)\/?)?$/.test(url.pathname) || /^\/(?:[a-z]{2}\/)?(?:s|routes)\/[a-z0-9-]+\/[a-z0-9-]+-to-[a-z0-9-]+\/?$/.test(url.pathname));
    if (slug === '12go') return url.searchParams.get('z') === TWELVEGO_PARTNER_ID && url.searchParams.get('sub_id') === 'itbmo';
    if (slug === 'discovercars') return url.searchParams.get('a_aid') === DISCOVERCARS_AID;
    if (slug === 'riseandshield') return url.searchParams.get('ref') === RISE_SHIELD_REF && url.searchParams.get('tm_source') === 'itbmo';
    if (slug === 'omio') {
      if (url.hostname.toLowerCase() !== 'omio.sjv.io') return false;
      if (!/^\/c\/7727455\/\d+\/7385\/?$/.test(url.pathname)) return false;
      const landing = url.searchParams.get('u');
      if (!landing) return false;
      try {
        const destination = new URL(landing);
        const host = destination.hostname.toLowerCase();
        return destination.protocol === 'https:' &&
          (host === 'omio.com' || host === 'www.omio.com' || host === 'omio.es' || host === 'www.omio.es');
      } catch (_) {
        return false;
      }
    }
    return true;
  } catch (_) {
    return false;
  }
}

export async function getPartner(slug) {
  if (!SAFE_SLUGS.has(slug)) return null;
  const rows = await supabaseFetch(
    `/travel_partners?select=id,slug,name,category,status,enabled,metadata&slug=eq.${encodeURIComponent(slug)}&limit=1`
  );
  return Array.isArray(rows) ? rows[0] || null : null;
}

export async function getOffer(slug, placement = '') {
  const partner = await getPartner(slug);
  if (!partner || !partner.enabled || partner.status !== 'approved') return null;
  const q = `/partner_offers?select=id,partner_id,offer_key,need_type,placement,title_es,title_en,description_es,description_en,target_url,confidence,enabled,metadata&partner_id=eq.${partner.id}&enabled=eq.true&limit=50`;
  const rows = await supabaseFetch(q);
  const offer = (Array.isArray(rows) ? rows : []).find(x => !placement || x.placement === placement) || null;
  return offer ? { ...offer, partner: { id: partner.id, slug: partner.slug, name: partner.name } } : null;
}

function getYourGuideSearchUrl(locale, query, campaign) {
  const storefront = Object.hasOwn(GYG_STOREFRONTS, normalizeLanguage(locale)) ? GYG_STOREFRONTS[normalizeLanguage(locale)] : GYG_STOREFRONTS.en;
  return appendParams(`https://www.getyourguide.com/${storefront}/s/`, {
    q: query,
    locale_autoredirect_optout: 'true',
    partner_id: GYG_PARTNER_ID,
    utm_medium: 'online_publisher',
    cmp: campaign
  });
}

const DIRECT_LOCALES = new Set(['en','es','de','fr','it','pt']);
function supportedDirectLocale(language) {
  const lang = normalizeLanguage(language);
  return DIRECT_LOCALES.has(lang) ? lang : 'en';
}
function localizedTransportUrl(provider, rawUrl, language) {
  const url = new URL(rawUrl);
  const lang = supportedDirectLocale(language);
  const routePath = url.pathname.replace(/^\/(?:en|es|de|fr|it|pt)(?=\/|$)/, '');
  const prefix = provider === '12go' || lang !== 'en' ? '/' + lang : '';
  url.pathname = prefix + routePath || '/';
  return url.toString();
}

export async function resolvePublicResourceLink(slug='',language='es'){
  const safeSlug=clean(slug,40).toLowerCase();
  const lang=supportedDirectLocale(language);
  const campaign=`itbmo-resources-${lang}`;
  let target='';
  if(safeSlug==='viator')target=appendParams(viatorStorefront(language)+'/',{pid:VIATOR_PID,mcid:VIATOR_MCID,medium:'link',campaign});
  else if(safeSlug==='getyourguide')target=getYourGuideSearchUrl(language,({es:'tours y actividades',en:'tours and activities',de:'Touren und Aktivitäten',fr:'visites et activités',it:'tour e attività',pt:'passeios e atividades'})[lang],campaign);
  else if(safeSlug==='omio')target=appendParams('https://omio.sjv.io/c/7727455/861892/7385',{u:lang==='es'?'https://www.omio.es/':'https://www.omio.com/'});
  else if(safeSlug==='airalo')target=localizedConnectivityUrl('airalo',CONNECTIVITY_TRACKING.airalo,language);
  else if(safeSlug==='riseandshield')target=appendParams('https://riseandshield.com/',{ref:RISE_SHIELD_REF,tm_source:'itbmo'});
  else if(safeSlug==='discovercars')target=appendParams(discoverCarsUrl(lang),{a_aid:DISCOVERCARS_AID,data1:'itbmo',data2:'resources'});
  else if(safeSlug==='12go')target=appendParams('https://12go.asia/'+lang,{z:TWELVEGO_PARTNER_ID,sub_id:'itbmo'});
  else if(safeSlug==='bookaway')target=appendParams(localizedTransportUrl('bookaway','https://www.bookaway.com/',lang),{offer_id:BOOKAWAY_OFFER_ID,aff_id:BOOKAWAY_AFFILIATE_ID});
  else if(safeSlug==='holafly'){
    const offer=(await getOffer('holafly','trip_connectivity'))||(await getOffer('holafly'));
    target=localizedConnectivityUrl('holafly',clean(offer?.target_url,1400),language);
  }
  if(!target||!allowedPartnerUrl(safeSlug,target)||!hasRequiredAttribution(safeSlug,target))return null;
  return {slug:safeSlug,url:target};
}

async function getContextTemplate(slug) {
  return getOffer(slug, 'city_contextual');
}

async function getOmioTemplate() {
  return (await getOffer('omio', 'city_transport')) ||
    (await getOffer('omio', 'city_transport_contextual')) ||
    (await getOffer('omio'));
}

function omioFeedTemplate(partner, template = null) {
  // The official Omio product feed is the route/deeplink authority. A legacy
  // partner_offers row may enrich presentation, but must never suppress a valid
  // feed route. Keep offer_id null when no legacy template exists so click
  // attribution remains signed and partner-level without inventing a DB offer.
  return template || {
    id: null, partner_id: partner?.id || null, offer_key: 'omio-product-feed',
    need_type: 'intercity_transport', placement: 'city_transport',
    title_es: 'Omio', title_en: 'Omio', description_es: '', description_en: '',
    confidence: 'high', enabled: true, metadata: { source: 'official_product_feed' }
  };
}

function searchQueryForNeed(need, city, language = 'en') {
  const entity = clean(need?.entity_name || need?.source_activity, 180);
  const safeCity = clean(workspaceIdentity.searchLabel(city || need?.city, supportedDirectLocale(language)), 120);
  const type = clean(need?.need_type, 80);
  const active = supportedDirectLocale(language);
  const queryCopy = {
    es:['entrada acceso sin tour','tour guiado experiencia','tours experiencias guiadas','entradas atracciones acceso','tour de la ciudad'],
    en:['entry ticket admission self guided','guided tour experience','guided tours experiences','entry tickets attractions admission','city tour'],
    de:['Eintritt Eintrittskarte ohne Führung','geführte Tour Erlebnis','geführte Touren Erlebnisse','Eintrittskarten Sehenswürdigkeiten','Stadtführung'],
    fr:['billet entrée visite libre','visite guidée expérience','visites guidées expériences','billets attractions entrée','visite de la ville'],
    it:['biglietto ingresso visita libera','visita guidata esperienza','tour guidati esperienze','biglietti attrazioni ingresso','tour della città'],
    pt:['ingresso entrada visita autoguiada','passeio guiado experiência','passeios guiados experiências','ingressos atrações entrada','passeio pela cidade']
  }[active];

  if (entity) {
    if (type === 'guided_tour_optional' && /^(?:city tour en |.+ city tour$)/i.test(entity)) {
      const tourCity = entity.replace(/^city tour en /i, '').replace(/ city tour$/i, '').trim() || safeCity;
      return `${workspaceIdentity.parseLabel(city).scoped?safeCity:tourCity} ${queryCopy[4]}`;
    }
    if (type === 'ticket_required' || type === 'reservation_recommended') {
      const intent = queryCopy[0];
      return [entity, safeCity, intent].filter(Boolean).join(' ');
    }
    if (type === 'guided_tour_optional') {
      const intent = queryCopy[1];
      return [entity, safeCity, intent].filter(Boolean).join(' ');
    }
    return [entity, safeCity].filter(Boolean).join(' ');
  }

  if (!safeCity) return '';
  if (type === 'guided_tour_optional') {
    return `${safeCity} ${queryCopy[2]}`;
  }
  if (type === 'ticket_required' || type === 'reservation_recommended') {
    return `${safeCity} ${queryCopy[3]}`;
  }
  return safeCity;
}

// Marketplace search is intentionally narrower than the traveler-facing title.
// Narrative activity names ("Palace - interior, towers and views") and negative
// qualifiers such as "without a tour" can be interpreted as unrelated tokens by
// provider search engines. Keep the canonical attraction plus its destination.
function canonicalMarketplaceEntity(value, city = '') {
  let entity = clean(value, 180)
    .replace(/\s+[—–]\s+.*/, '')
    .replace(/\s+-\s+(?:visita|visit|recorrido|paseo|interior|exterior|torres?|towers?|entrada|ticket|access|acceso)\b.*/i, '')
    .replace(/\s*\((?:interior|exterior|visita|visit|entrada|ticket|acceso|access)[^)]*\)\s*$/i, '')
    .replace(/\s+/g, ' ')
    .trim();
  const destination = clean(city, 120);
  if (destination && normalizeKey(entity) === normalizeKey(destination)) entity = destination;
  return entity;
}

function trackingCampaign(need, city, uiLanguage, partnerLocale = '') {
  const entityPart = campaignPart(need?.entity_name || need?.source_activity || city);
  const typePart = campaignPart(need?.need_type || 'context');
  const uiPart = campaignPart(normalizeLanguage(uiLanguage) || 'en');
  const localePart = campaignPart(partnerLocale || uiPart);
  return `itbmo-${entityPart}-${typePart}-${uiPart}-${localePart}`.slice(0, 120);
}

function contextualSearchUrl(slug, uiLanguage, partnerLocale, need, city) {
  let query = searchQueryForNeed(need, city, partnerLocale);
  // GYG performs better for admission inventory with a concise positive query.
  // Viator keeps the existing richer query because it already resolves correctly.
  if (slug === 'getyourguide' && ['ticket_required', 'reservation_recommended'].includes(clean(need?.need_type, 80))) {
    const entity = canonicalMarketplaceEntity(need?.entity_name || need?.source_activity, city);
    const destination = clean(workspaceIdentity.searchLabel(city || need?.city, supportedDirectLocale(partnerLocale)), 120);
    const ticketIntent = ({es:'entradas',en:'tickets',de:'Eintrittskarten',fr:'billets',it:'biglietti',pt:'ingressos'})[supportedDirectLocale(partnerLocale)];
    query = [entity, destination && !normalizeKey(entity).includes(normalizeKey(destination)) ? destination : '', ticketIntent]
      .filter(Boolean).join(' ');
  }
  if (!query) return '';
  const campaign = trackingCampaign(need, city, uiLanguage, partnerLocale);

  if (slug === 'viator') {
    // Viator documents localized language/PoS URLs. Keep PID/MCID/medium/campaign
    // untouched so changing the traveler-facing language never breaks attribution.
    const base = viatorStorefront(partnerLocale) + '/searchResults/all';
    return appendParams(base, {
      text: query,
      pid: VIATOR_PID,
      mcid: VIATOR_MCID,
      medium: 'link',
      campaign
    });
  }

  if (slug === 'getyourguide') {
    return getYourGuideSearchUrl(partnerLocale, query, campaign);
  }

  return '';
}

function contextualTitle(need, language) {
  const entity = clean(need?.entity_name || need?.source_activity || '', 180);
  const isTicket = ['ticket_required', 'reservation_recommended'].includes(need?.need_type);
  if (language === 'en') {
    if (isTicket) return entity ? `Tickets for ${entity}` : 'Tickets for this visit';
    return entity ? `Experiences for ${entity}` : 'Experiences for this plan';
  }
  if (isTicket) return entity ? `Entradas para ${entity}` : 'Entradas para esta visita';
  return entity ? `Experiencias para ${entity}` : 'Experiencias para este plan';
}

function contextualDescription(slug, language) {
  const provider = slug === 'viator' ? 'Viator' : 'GetYourGuide';
  if (language === 'en') {
    return `Explore ${provider} using the exact place and destination detected in your itinerary.`;
  }
  return `Explora ${provider} usando exactamente el lugar y destino detectados en tu itinerario.`;
}

function signResolvedOffer({ template, partner, targetUrl, placement, need, city, resolutionType, travelDate = '', partnerLocale = '' }) {
  if (!hasRequiredAttribution(partner?.slug, targetUrl)) {
    throw new Error('PARTNER_ATTRIBUTION_PARAMS_MISSING');
  }
  const payload = {
    iat: Date.now(),
    offer_id: template?.id || null,
    partner_id: partner.id,
    partner_slug: partner.slug,
    partner_name: partner.name,
    url: targetUrl,
    placement,
    need_id: clean(need?.id, 120),
    need_type: clean(need?.need_type, 80),
    entity_name: clean(need?.entity_name || need?.source_activity, 180),
    city: clean(city || need?.city, 160),
    travel_date: clean(travelDate || need?.travel_date || need?.date, 40),
    resolution_type: clean(resolutionType, 40),
    partner_locale: clean(partnerLocale, 20)
  };
  return signPayload(payload);
}

async function resolveExperiencePartner(slug, needs, city, uiLanguage, tripLanguage) {
  const partner = await getPartner(slug);
  if (!partner || !partner.enabled || partner.status !== 'approved') return [];
  const template = await getContextTemplate(slug);
  if (!template) return [];

  const offers = [];
  const seen = new Set();
  const localeResolution = resolvePartnerLocale(slug, uiLanguage);

  for (const need of needs) {
    if (!['ticket_required', 'reservation_recommended', 'guided_tour_optional'].includes(need?.need_type)) continue;

    const targetUrl = contextualSearchUrl(slug, uiLanguage, localeResolution.locale, need, city);
    if (!targetUrl || !allowedPartnerUrl(slug, targetUrl)) continue;

    const isTour = need?.need_type === 'guided_tour_optional';
    const placement = isTour ? 'city_experiences' : 'city_tickets';
    const resolutionType = isTour ? 'context_search_experience' : 'context_search_admission';
    const dedupeKey = `${slug}|${clean(need?.id,120)}|${targetUrl}`;
    if (seen.has(dedupeKey)) continue;
    seen.add(dedupeKey);

    offers.push({
      ...template,
      placement,
      title_es: contextualTitle(need, 'es'),
      title_en: contextualTitle(need, 'en'),
      description_es: contextualDescription(slug, 'es'),
      description_en: contextualDescription(slug, 'en'),
      target_url: undefined,
      confidence: 'medium',
      need_id: clean(need?.id, 120),
      need_type: clean(need?.need_type, 80),
      entity_name: clean(need?.entity_name || need?.source_activity, 180),
      city: clean(city || need?.city, 160),
      resolution_type: resolutionType,
      provider_entity_type: isTour ? 'search_experience' : 'search_admission',
      partner_locale: localeResolution.locale,
      locale_applied: localeResolution.applied,
      provider_entity_id: null,
      partner: { id: partner.id, slug: partner.slug, name: partner.name },
      offer_token: signResolvedOffer({
        template,
        partner,
        targetUrl,
        placement,
        need,
        city,
        resolutionType,
        partnerLocale: localeResolution.locale
      })
    });
  }

  return offers;
}

const OMIO_EUROPE_COUNTRY_CODES = new Set(`AD AL AT AX BA BE BG BY CH CY CZ DE DK EE ES FI FO FR GB GR HR HU IE IS IT LI LT LU LV MC MD ME MK MT NL NO PL PT RO RS SE SI SK SM TR UA VA XK`.split(/\s+/));
const OMIO_EUROPE_COUNTRY_ALIASES = new Map(Object.entries({
  andorra:'AD', albania:'AL', austria:'AT', 'aland islands':'AX', 'islas aland':'AX',
  'bosnia and herzegovina':'BA', 'bosnia y herzegovina':'BA', belarus:'BY', bielorrusia:'BY',
  belgium:'BE', belgica:'BE', bulgaria:'BG', switzerland:'CH', suiza:'CH', cyprus:'CY', chipre:'CY',
  czechia:'CZ', 'czech republic':'CZ', chequia:'CZ', 'republica checa':'CZ', germany:'DE', alemania:'DE',
  denmark:'DK', dinamarca:'DK', estonia:'EE', spain:'ES', espana:'ES', finland:'FI', finlandia:'FI',
  'faroe islands':'FO', 'islas feroe':'FO', france:'FR', francia:'FR', 'united kingdom':'GB',
  'reino unido':'GB', uk:'GB', 'great britain':'GB', greece:'GR', grecia:'GR', croatia:'HR', croacia:'HR',
  hungary:'HU', hungria:'HU', ireland:'IE', irlanda:'IE', iceland:'IS', islandia:'IS', italy:'IT', italia:'IT',
  liechtenstein:'LI', lithuania:'LT', lituania:'LT', luxembourg:'LU', luxemburgo:'LU', latvia:'LV', letonia:'LV',
  monaco:'MC', moldova:'MD', moldavia:'MD', montenegro:'ME', 'north macedonia':'MK', 'macedonia del norte':'MK',
  malta:'MT', netherlands:'NL', 'paises bajos':'NL', norway:'NO', noruega:'NO', poland:'PL', polonia:'PL',
  portugal:'PT', romania:'RO', rumania:'RO', serbia:'RS', sweden:'SE', suecia:'SE', slovenia:'SI', eslovenia:'SI',
  slovakia:'SK', eslovaquia:'SK', 'san marino':'SM', turkey:'TR', turquia:'TR', ukraine:'UA', ucrania:'UA',
  'vatican city':'VA', 'ciudad del vaticano':'VA', kosovo:'XK'
}));

function normalizeCountryKey(value) {
  return clean(value, 120).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
}

function destinationCountryCode(item) {
  const explicit = clean(item?.country_code || item?.countryCode, 8).toUpperCase();
  if (explicit) return explicit;
  return OMIO_EUROPE_COUNTRY_ALIASES.get(normalizeCountryKey(item?.country)) || '';
}

function omioRouteEligible(route) {
  return OMIO_EUROPE_COUNTRY_CODES.has(route?.origin_country_code) &&
    OMIO_EUROPE_COUNTRY_CODES.has(route?.destination_country_code);
}

async function getOwnedTripRoutes(tripId, userId) {
  if (!tripId || !userId) return [];
  const rows = await supabaseFetch(
    `/trips?select=id,user_id,destinations&` +
    `id=eq.${encodeURIComponent(tripId)}&` +
    `user_id=eq.${encodeURIComponent(userId)}&limit=1`
  );
  const trip = Array.isArray(rows) ? rows[0] || null : null;
  const destinations = (Array.isArray(trip?.destinations) ? trip.destinations : [])
    .map((item, index) => ({
      index,
      city: clean(item?.city, 160),
      country: clean(item?.country, 120),
      country_code: destinationCountryCode(item),
      baseDate: clean(item?.base_date || item?.baseDate, 40)
    }))
    .filter(item => item.city);

  return destinations.slice(0, -1).map((from, index) => {
    const to = destinations[index + 1];
    return {
      id: `route:${index}:${from.city}:${to.city}`,
      origin: from.city,
      destination: to.city,
      origin_country_code: from.country_code,
      destination_country_code: to.country_code,
      travel_date: to.baseDate || ''
    };
  });
}

async function resolveOmioTripRoutes(tripId, userId, city, uiLanguage, needs=[]) {
  const partner = await getPartner('omio');
  const legacyTemplate = await getOmioTemplate();
  if (!partner || !partner.enabled || partner.status !== 'approved') return [];
  const template = omioFeedTemplate(partner, legacyTemplate);

  const localeResolution = resolvePartnerLocale('omio', uiLanguage);
  const routes = await getOwnedTripRoutes(tripId, userId);
  const cityKey = normalizeKey(clean(city, 160));
  const eligible = routes.filter(route => normalizeKey(route.origin) === cityKey && omioRouteEligible(route));
  const result = [];

  for (const route of eligible) {
    const catalog = omioCatalogRoute(route.origin, route.destination, localeResolution.locale);
    const targetUrl = clean(catalog?.target_url, 1400);
    if (!targetUrl || !hasRequiredAttribution('omio', targetUrl)) continue;
    const routeLabel = `${route.origin} → ${route.destination}`;
    const matchedNeed=(Array.isArray(needs)?needs:[]).find(item=>{
      if(!item || (item.need_type!=='intercity_transport' && item.need_type!=='transport_arrangement')) return false;
      const payload=parseResolvedRoutePayload(item.source_route);
      const parentOrigin=payload?.parent?.origin||String(item.origin||'').trim();
      const parentDestination=payload?.parent?.destination||String(item.destination||'').trim();
      if(parentOrigin&&parentDestination) return normalizeKey(parentOrigin)===normalizeKey(route.origin)&&normalizeKey(parentDestination)===normalizeKey(route.destination);
      return normalizeKey(item.entity_name||item.source_activity||'')===normalizeKey(routeLabel);
    })||null;
    const need = matchedNeed || {
      id: route.id, need_type: 'intercity_transport', entity_name: routeLabel,
      source_activity: routeLabel, city: route.origin, travel_date: route.travel_date, derived_by: 'trip_sequence'
    };
    result.push({
      ...template, id: template?.id || `omio-feed:${catalog.route_id}:${normalizeKey(route.origin)}:${normalizeKey(route.destination)}`, placement: 'city_transport', title_es: routeLabel, title_en: routeLabel,
      description_es: 'Compara opciones de tren, bus y otras conexiones entre tus destinos principales.',
      description_en: 'Compare train, bus and other connections between your main trip destinations.',
      target_url: undefined, confidence: 'high', need_id: need.id || route.id, need_type: need.need_type || 'intercity_transport',
      entity_name: routeLabel, city: route.origin, travel_date: route.travel_date || null,
      resolution_type: 'trip_sequence_route', partner_locale: localeResolution.locale, locale_applied: localeResolution.applied,
      // Trip-sequence fallback offers must carry the same canonical segment metadata
      // as Context-resolved offers. The Workspace binds offers to movement cards by
      // commercial A→B, not by a Context need id that this fallback may not own.
      route_segment: { index: 1, mode: catalog?.travel_mode || '', commercial_origin: route.origin, commercial_destination: route.destination, parent_origin: route.origin, parent_destination: route.destination },
      partner: { id: partner.id, slug: partner.slug, name: partner.name },
      offer_token: signResolvedOffer({template, partner, targetUrl, placement:'city_transport', need, city:route.origin, resolutionType:'trip_sequence_route', travelDate:route.travel_date, partnerLocale:localeResolution.locale})
    });
  }
  return result;
}


function parseResolvedRoutePayload(value){
  const text=clean(value,6000);
  if(!text.startsWith('ITBMO_ROUTE_V1|')) return null;
  try{const parsed=JSON.parse(decodeURIComponent(text.slice('ITBMO_ROUTE_V1|'.length)));return parsed&&Array.isArray(parsed.legs)?workspaceIdentity.scopeRoute(parsed):null;}catch(_){return null;}
}
function omioCommercialEndpoint(value){
  // Safety net for historical/resolver payloads that predate commercial_*.
  // Omio SEO routes are city-to-city; station/airport slugs frequently 404.
  return clean(value,120)
    .replace(/\b(?:central|centre|center)\b/ig,' ')
    .replace(/\b(?:railway|train|bus)\s+station\b/ig,' ')
    .replace(/\b(?:station|estaci[oó]n|gare|terminal|airport|aeropuerto)\b/ig,' ')
    .replace(/\b(?:chamart[ií]n|atocha|barajas|orly|charles de gaulle|cdg|fiumicino|ciampino|midi|zuid|guillemins)\b/ig,' ')
    .replace(/^[\s-]*(?:de|del|des|du|of|di|da)\s+/i,' ')
    .replace(/[,\-–—]+/g,' ')
    .replace(/\s+/g,' ').trim();
}
function omioCommercialMode(value){
  const key=normalizeKey(value);
  if(/\b(train|rail|tren|ferrocarril|rer)\b/.test(key)) return 'train';
  if(/\b(bus|coach|autobus|autocar)\b/.test(key)) return 'bus';
  if(/\b(plane|flight|air|avion|vuelo)\b/.test(key)) return 'plane';
  if(/\b(ferry|ferri|ferris)\b/.test(key)) return 'ferry';
  return '';
}
function commercialOmioSegments(need){
  const payload=parseResolvedRoutePayload(need?.source_route);
  if(!payload)return [];
  return payload.legs.filter(leg=>leg?.commerce_eligible && leg?.origin && leg?.destination && omioCommercialMode(leg?.mode)).map((leg,index)=>({...leg,commercial_mode:omioCommercialMode(leg?.mode),segment_index:Number(leg.index||index+1),commercial_origin:omioCommercialEndpoint(clean(leg.commercial_origin,120)||leg.origin),commercial_destination:omioCommercialEndpoint(clean(leg.commercial_destination,120)||leg.destination),commercial_origin_es:omioCommercialEndpoint(clean(leg.commercial_origin_es,120)),commercial_destination_es:omioCommercialEndpoint(clean(leg.commercial_destination_es,120)),commercial_origin_en:omioCommercialEndpoint(clean(leg.commercial_origin_en,120)),commercial_destination_en:omioCommercialEndpoint(clean(leg.commercial_destination_en,120)),parent_origin:payload.parent?.origin||'',parent_destination:payload.parent?.destination||'',parent_summary:payload.summary||''}));
}

async function getOwnedTripDestinations(tripId, userId) {
  if (!tripId || !userId) return [];
  const rows = await supabaseFetch(
    `/trips?select=destinations&id=eq.${encodeURIComponent(tripId)}&user_id=eq.${encodeURIComponent(userId)}&limit=1`
  );
  const trip = Array.isArray(rows) ? rows[0] || null : null;
  return (Array.isArray(trip?.destinations) ? trip.destinations : []).filter(item => clean(item?.city,160));
}

async function getOwnedTripDestination(tripId, userId, city) {
  if (!tripId || !userId || !city) return null;
  const rows = await supabaseFetch(
    `/trips?select=destinations&id=eq.${encodeURIComponent(tripId)}&user_id=eq.${encodeURIComponent(userId)}&limit=1`
  );
  const trip = Array.isArray(rows) ? rows[0] || null : null;
  return (Array.isArray(trip?.destinations) ? trip.destinations : []).find(item =>
    clean(item?.city,160).toLowerCase() === clean(city,160).toLowerCase()
  ) || null;
}

async function resolveOmioContextRoutes(tripId, userId, city, uiLanguage, needs=[]) {
  const transportNeeds=(Array.isArray(needs)?needs:[]).filter(item=>item && (item.need_type==='intercity_transport' || item.need_type==='transport_arrangement'));
  if(!transportNeeds.length) return [];
  const [partner,legacyTemplate,ownedDestinations,mainDestination]=await Promise.all([getPartner('omio'),getOmioTemplate(),getOwnedTripDestinations(tripId,userId),getOwnedTripDestination(tripId,userId,city)]);
  if(!partner || !partner.enabled || partner.status!=='approved') return [];
  const template=omioFeedTemplate(partner,legacyTemplate);
  // Day-trip workspaces (e.g. Segovia/Versailles) are physical destinations but
  // are not top-level trip destinations. Do not suppress their already-resolved
  // Omio segments merely because `city` is absent from trips.destinations.
  // Eligibility is anchored to either the current top-level destination or a
  // top-level route endpoint that matches the resolved parent journey.
  const ownedEndpoints=new Map();
  (ownedDestinations||[]).forEach(d=>{
    if(d?.city)ownedEndpoints.set(normalizeKey(d.city),destinationCountryCode(d));
  });
  if(mainDestination) ownedEndpoints.set(normalizeKey(mainDestination.city),destinationCountryCode(mainDestination));
  const localeResolution=resolvePartnerLocale('omio',uiLanguage);
  const out=[]; const seen=new Set();
  for(const need of transportNeeds){
    const payload=parseResolvedRoutePayload(need?.source_route);
    const resolvedSegments=commercialOmioSegments(need);
    const anchorCandidates=[city,payload?.parent?.origin,payload?.parent?.destination].map(normalizeKey).filter(Boolean);
    const anchorCountry=anchorCandidates.map(k=>ownedEndpoints.get(k)).find(Boolean)||'';
    // Guided Journey can intentionally persist a compatibility destination row
    // while the canonical Route Resolver payload carries the full movement. If
    // country metadata is present, enforce Europe-only eligibility. If it is not
    // present, only a resolver-authored commercial segment may proceed; the
    // official feed must still contain the exact A→B route below.
    if(anchorCountry && !OMIO_EUROPE_COUNTRY_CODES.has(anchorCountry)) continue;
    if(!anchorCountry && !resolvedSegments.length) continue;
    const fallbackRoute=null; // fail closed: never manufacture an Omio URL from an unresolved A→B label
    const routes=resolvedSegments.length?resolvedSegments.map(seg=>{
      const es=localeResolution.locale==='es';
      const localizedOrigin=es?(seg.commercial_origin_es||seg.commercial_origin):(seg.commercial_origin_en||seg.commercial_origin);
      const localizedDestination=es?(seg.commercial_destination_es||seg.commercial_destination):(seg.commercial_destination_en||seg.commercial_destination);
      if(!localizedOrigin||!localizedDestination)return null;
      return {origin:localizedOrigin,destination:localizedDestination,display_origin:seg.origin,display_destination:seg.destination,mode:seg.mode,segment_index:seg.segment_index,parent_origin:seg.parent_origin,parent_destination:seg.parent_destination,parent_summary:seg.parent_summary};
    }).filter(Boolean).filter(route=>normalizeKey(route.origin)!==normalizeKey(route.destination)):fallbackRoute?[fallbackRoute]:[];
    for(const route of routes){
      const key=`${normalizeKey(route.origin)}|${normalizeKey(route.destination)}|${normalizeKey(route.mode||'')}`;
      if(seen.has(key))continue;seen.add(key);
      const catalog=omioCatalogRoute(route.origin,route.destination,localeResolution.locale);
      const targetUrl=clean(catalog?.target_url,1400);
      if(!targetUrl || !hasRequiredAttribution('omio',targetUrl))continue;
      const routeLabel=`${route.origin} → ${route.destination}`;
      out.push({...template,id:template?.id||`omio-feed:${catalog.route_id}:${normalizeKey(route.origin)}:${normalizeKey(route.destination)}`,placement:'city_transport',title_es:routeLabel,title_en:routeLabel,
        description_es:'Compara opciones disponibles para este tramo del traslado.',description_en:'Compare available options for this leg of the journey.',target_url:undefined,confidence:resolvedSegments.length?'high':'medium',need_id:need.id,need_type:need.need_type,entity_name:routeLabel,city,travel_date:need.travel_date||null,resolution_type:resolvedSegments.length?'context_resolved_route_segment':'context_intercity_route',partner_locale:localeResolution.locale,locale_applied:localeResolution.applied,
        route_segment:{index:route.segment_index||1,mode:route.mode||'',commercial_origin:route.origin||'',commercial_destination:route.destination||'',parent_origin:route.parent_origin||'',parent_destination:route.parent_destination||'',parent_summary:route.parent_summary||''},
        partner:{id:partner.id,slug:partner.slug,name:partner.name},offer_token:signResolvedOffer({template,partner,targetUrl,placement:'city_transport',need:{...need,entity_name:routeLabel},city,resolutionType:resolvedSegments.length?'context_resolved_route_segment':'context_intercity_route',travelDate:need.travel_date||'',partnerLocale:localeResolution.locale})});
    }
  }
  return out;
}


async function resolveOmioExplicitRoutes(tripId,userId,city,uiLanguage,needs=[],transportRoutes=[],debug=[]){
  // V53: official ES+EN Product Feed union remains the ONLY authority for route
  // existence. The active UI language only selects the localized attributed URL.
  // Diagnostics are returned to the browser so every failure stage is visible.
  if(!Array.isArray(transportRoutes)||!transportRoutes.length)return [];
  const partner={id:null,slug:'omio',name:'Omio'};
  const template=omioFeedTemplate(partner,null);
  const localeResolution=resolvePartnerLocale('omio',uiLanguage);
  const needById=new Map((Array.isArray(needs)?needs:[]).filter(Boolean).map(n=>[clean(n?.id,120),n]));
  const out=[];const seen=new Set();
  for(const raw of transportRoutes.slice(0,32)){
    const originRaw=clean(raw?.origin,120),destinationRaw=clean(raw?.destination,120);
    const origin=omioCommercialEndpoint(originRaw),destination=omioCommercialEndpoint(destinationRaw);
    const row={stage:'feed_lookup',index:Number(raw?.index||1),need_id:clean(raw?.need_id,120),origin_raw:originRaw,destination_raw:destinationRaw,origin,destination,locale:localeResolution.locale,match:false,route_id:'',reason:''};
    if(!origin||!destination){row.reason='EMPTY_ENDPOINT_AFTER_NORMALIZATION';debug.push(row);continue;}
    if(normalizeKey(origin)===normalizeKey(destination)){row.reason='SAME_ENDPOINT';debug.push(row);continue;}
    const union=loadOmioUnion();
    row.origin_position_ids=omioEndpointPositionIds(origin,union).join('|');
    row.destination_position_ids=omioEndpointPositionIds(destination,union).join('|');
    const catalog=omioCatalogRoute(origin,destination,localeResolution.locale);
    if(!catalog){row.reason=!row.origin_position_ids?'ORIGIN_NOT_IN_FEED':!row.destination_position_ids?'DESTINATION_NOT_IN_FEED':'NO_UNIQUE_FEED_ROUTE';debug.push(row);continue;}
    const targetUrl=clean(catalog.target_url,1400);
    if(!targetUrl){row.reason='MATCH_WITHOUT_URL';debug.push(row);continue;}
    if(!allowedPartnerUrl('omio',targetUrl)){row.reason='URL_NOT_ALLOWED';debug.push(row);continue;}
    row.match=true;row.route_id=clean(catalog.route_id,120);row.reason='MATCH';row.has_attribution=targetUrl.includes('/7727455/');debug.push(row);
    const needId=clean(raw?.need_id,120);
    const need=needById.get(needId)||{id:needId||`workspace-route:${normalizeKey(origin)}:${normalizeKey(destination)}`,need_type:'intercity_transport',entity_name:`${origin} → ${destination}`,source_activity:`${origin} → ${destination}`,city,travel_date:clean(raw?.travel_date,40),derived_by:'workspace_canonical_route'};
    const key=`${needId}|${normalizeKey(origin)}|${normalizeKey(destination)}|${Number(raw?.index||1)}`;
    if(seen.has(key)){debug.push({...row,stage:'dedupe',reason:'DUPLICATE_SUPPRESSED'});continue;}seen.add(key);
    const routeOrigin=clean(catalog.localized_origin||origin,120);
    const routeDestination=clean(catalog.localized_destination||destination,120);
    const routeLabel=`${routeOrigin} → ${routeDestination}`;
    out.push({...template,id:`omio-feed:${catalog.route_id}:${normalizeKey(origin)}:${normalizeKey(destination)}`,placement:'city_transport',title_es:routeLabel,title_en:routeLabel,
      description_es:'Compara horarios y opciones disponibles en Omio.',description_en:'Compare schedules and available options on Omio.',target_url:undefined,confidence:'high',need_id:need.id,need_type:need.need_type||'intercity_transport',entity_name:routeLabel,city,travel_date:clean(raw?.travel_date||need?.travel_date,40)||null,resolution_type:'workspace_feed_route',partner_locale:localeResolution.locale,locale_applied:localeResolution.applied,
      // IMPORTANT: keep the REQUEST endpoints/index here. These are the exact
      // coordinates of the inner Workspace card. Localized feed names are only
      // presentation metadata and must not break inner-card binding.
      route_segment:{index:Number(raw?.index||1),mode:clean(raw?.mode,40),commercial_origin:origin,commercial_destination:destination,parent_origin:clean(raw?.parent_origin,120),parent_destination:clean(raw?.parent_destination,120)},
      partner,direct_url:targetUrl,offer_token:''});
  }
  console.info('[ITBMO OMIO V55 FEED CTA]',{city,locale:localeResolution.locale,canonical_routes:transportRoutes.length,feed_matches:out.length,debug});
  return out;
}

async function resolveOmioTransportOffers(tripId,userId,city,uiLanguage,needs=[],transportRoutes=[]){
  // V48: one deterministic path only. Feed match => CTA. No match => silence.
  return resolveOmioExplicitRoutes(tripId,userId,city,uiLanguage,needs,transportRoutes);
}


function virtualPartner(slug,name,category=''){
  return {id:null,slug,name,category,status:'approved',enabled:true,metadata:{source:'itbmo_verified_affiliate'}};
}
function syntheticOfferId(slug,key='context'){ return `virtual:${slug}:${campaignPart(key)}`; }
function signedVirtualOffer({partner,targetUrl,placement,need={},city='',resolutionType='verified_affiliate',titleEs='',titleEn='',descriptionEs='',descriptionEn='',confidence='high',travelDate='',routeSegment=null}){
  if(!allowedPartnerUrl(partner.slug,targetUrl)||!hasRequiredAttribution(partner.slug,targetUrl))return null;
  return {
    id:syntheticOfferId(partner.slug,`${placement}-${need?.id||city||'trip'}-${routeSegment?.index||0}-${routeSegment?.commercial_origin||''}-${routeSegment?.commercial_destination||''}`),
    partner_id:null,offer_key:`${partner.slug}-${placement}`,need_type:clean(need?.need_type,80),placement,
    title_es:titleEs,title_en:titleEn,description_es:descriptionEs,description_en:descriptionEn,
    confidence,enabled:true,metadata:{source:'verified_affiliate_adapter'},target_url:undefined,
    need_id:clean(need?.id,120),entity_name:clean(need?.entity_name||need?.source_activity,180),city:clean(city||need?.city,160),
    travel_date:clean(travelDate||need?.travel_date||need?.date,40)||null,resolution_type:resolutionType,
    route_segment:routeSegment||undefined,
    partner:{id:null,slug:partner.slug,name:partner.name},
    offer_token:signResolvedOffer({template:null,partner,targetUrl,placement,need,city,resolutionType,travelDate:travelDate||need?.travel_date||'',partnerLocale:''})
  };
}
function twelveGoSlug(value=''){
  return clean(value,120).normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^A-Za-z0-9]+/g,'-').replace(/^-+|-+$/g,'');
}
function twelveGoCommercialMode(value=''){
  const key=normalizeKey(value);
  if(/\b(train|rail|tren|ferrocarril)\b/.test(key))return 'train';
  if(/\b(bus|coach|autobus|autocar)\b/.test(key))return 'bus';
  if(/\b(ferry|ferri|ferris|boat|barco)\b/.test(key))return 'ferry';
  if(/\b(van|minivan|shuttle|transfer|furgoneta)\b/.test(key))return 'van';
  if(/\b(taxi|cab)\b/.test(key))return 'taxi';
  if(/\b(plane|flight|air|avion|vuelo)\b/.test(key))return 'flight';
  return '';
}
function twelveGoEndpointSane(value=''){
  const text=clean(value,120).trim();
  if(text.length<2)return false;
  const key=normalizeKey(text);
  if(!key||/^(area|zona|region|centro|center|downtown|hotel|parking|station|estacion|terminal|airport|aeropuerto)$/.test(key))return false;
  return true;
}
function twelveGoAbstractAccessNode(value=''){
  const key=normalizeKey(clean(value,160));
  if(!key)return false;
  // Generic connection/access labels are useful to humans but are not stable
  // commercial markets. They may be collapsed only when a contiguous ITBMO
  // transport need provides a concrete trip base and a concrete opposite end.
  const access=/(access|acceso|connection|conexion|enlace|transfer point|punto de embarque|boarding point)/.test(key);
  const transport=/(rail|railway|ferrovi|train|tren|bus|coach|ferry|ferri|boat|port|puerto|airport|aeropuerto|terminal|station|estacion|shuttle)/.test(key);
  return access&&transport;
}
function twelveGoResolvedMarket({leg,city,need,index=0}){
  const mode=twelveGoCommercialMode(leg?.mode); if(!mode)return null;
  let origin=clean(leg?.commercial_origin_es||leg?.commercial_origin||leg?.origin,120);
  let destination=clean(leg?.commercial_destination_es||leg?.commercial_destination||leg?.destination,120);
  const originAbstract=twelveGoAbstractAccessNode(origin),destinationAbstract=twelveGoAbstractAccessNode(destination);
  const base=clean(city||need?.city,120);
  let resolution='sealed_leg';
  // Preserve the strict sealed-leg rule for ordinary A→B markets. The only
  // compatibility bridge for older sealed trips is an abstract access node:
  // BASE → ACCESS_NODE → DESTINATION (or reverse). In that case collapse the
  // access node to the trip base; never manufacture a market from free text.
  if(!leg?.commerce_eligible){
    if(originAbstract&&!destinationAbstract&&twelveGoEndpointSane(base)&&normalizeKey(base)!==normalizeKey(destination)){
      origin=base; resolution='collapsed_access_chain';
    }else if(destinationAbstract&&!originAbstract&&twelveGoEndpointSane(base)&&normalizeKey(origin)!==normalizeKey(base)){
      destination=base; resolution='collapsed_access_chain';
    }else return null;
  }else{
    // Even on a commerce-eligible leg, never send an abstract access label to
    // 12Go. Collapse it only when the opposite endpoint and trip base are sane.
    if(originAbstract&&!destinationAbstract&&twelveGoEndpointSane(base)&&normalizeKey(base)!==normalizeKey(destination)){
      origin=base; resolution='collapsed_access_chain';
    }else if(destinationAbstract&&!originAbstract&&twelveGoEndpointSane(base)&&normalizeKey(origin)!==normalizeKey(base)){
      destination=base; resolution='collapsed_access_chain';
    }else if(originAbstract||destinationAbstract)return null;
  }
  if(!twelveGoEndpointSane(origin)||!twelveGoEndpointSane(destination)||normalizeKey(origin)===normalizeKey(destination))return null;
  return {origin,destination,date:need?.travel_date||'',index:Number(leg?.index||index+1),mode,resolution};
}
function twelveGoLegacyRouteMarket(need={},city=''){
  // Compatibility for pre-ITBMO_ROUTE_V1 travel needs. Historical trips stored
  // source_route as human-readable A→B text, so the structured parser correctly
  // returns null. Parse ONLY an explicit route separator; never infer A/B from a
  // title or narrative sentence. Unicode/ASCII arrow variants are accepted so a
  // typography character cannot silently suppress a valid provider candidate.
  const raw=clean(need?.source_route,1000).trim();
  if(!raw||raw.startsWith('ITBMO_ROUTE_V1|'))return null;
  const parts=raw.split(/\s*(?:→|⇒|⟶|->|–>|—>)\s*/).map(v=>clean(v,160).trim()).filter(Boolean);
  if(parts.length!==2)return null;
  const mode=twelveGoCommercialMode(need?.transport||need?.entity_name||need?.source_activity||'')||(need?._workspace_physical?'alternative':'');
  if(!mode)return null;
  let [origin,destination]=parts;
  const originAbstract=twelveGoAbstractAccessNode(origin),destinationAbstract=twelveGoAbstractAccessNode(destination);
  const base=clean(city||need?.city,120);
  let resolution='legacy_explicit_route';
  if(originAbstract&&!destinationAbstract&&twelveGoEndpointSane(base)&&normalizeKey(base)!==normalizeKey(destination)){
    origin=base; resolution='legacy_collapsed_access_chain';
  }else if(destinationAbstract&&!originAbstract&&twelveGoEndpointSane(base)&&normalizeKey(origin)!==normalizeKey(base)){
    destination=base; resolution='legacy_collapsed_access_chain';
  }else if(originAbstract||destinationAbstract){
    return null;
  }
  if(!twelveGoEndpointSane(origin)||!twelveGoEndpointSane(destination)||normalizeKey(origin)===normalizeKey(destination))return null;
  return {origin,destination,date:need?.travel_date||'',index:1,mode,resolution};
}
// V185: small audited publisher route inventory. This is DATA, not a global
// rule that guesses coverage. Expand through authorized provider feeds or the
// ITBMO_*_VERIFIED_ROUTES JSON environment catalogs. Dates/seat availability
// are NOT verified by these landing-page references.
const PUBLISHED_TRANSPORT_ROUTE_URLS = Object.freeze({
  '12go': Object.freeze({
    'ollantaytambo|cusco':'https://12go.asia/es/travel/ollantaytambo/cusco',
    'cusco|ollantaytambo':'https://12go.asia/es/travel/cusco/ollantaytambo',
    'ollantaytambo|machu picchu':'https://12go.asia/es/travel/ollantaytambo/machu-picchu',
    'machu picchu|ollantaytambo':'https://12go.asia/es/travel/machu-picchu/ollantaytambo',
    // V196: both directions confirmed on the publisher's live route pages.
    'cusco|machu picchu':'https://12go.asia/es/travel/cusco/machu-picchu',
    'machu picchu|cusco':'https://12go.asia/es/travel/machu-picchu/cusco'
  }),
  bookaway: Object.freeze({
    // V205: official publisher pages verified independently. Route pages do
    // not imply availability on the itinerary date; preserve signed affiliate
    // links and independent route/date matching in the existing resolver.
    'barcelona|madrid':'https://www.bookaway.com/routes/spain/barcelona-to-madrid',
    'madrid|paris':'https://www.bookaway.com/routes/france/madrid-to-paris',
    'paris|barcelona':'https://www.bookaway.com/routes/spain/paris-to-barcelona',
    'ollantaytambo|cusco':'https://www.bookaway.com/es/routes/peru/ollantaytambo-to-cusco',
    'cusco|ollantaytambo':'https://www.bookaway.com/es/routes/peru/cusco-to-ollantaytambo',
    'ollantaytambo|machu picchu':'https://www.bookaway.com/es/routes/peru/ollantaytambo-to-machu-picchu',
    'cusco|machu picchu':'https://www.bookaway.com/es/routes/peru/cusco-to-machu-picchu',
    'machu picchu|ollantaytambo':'https://www.bookaway.com/es/routes/peru/machu-picchu-to-ollantaytambo',
    'machu picchu|cusco':'https://www.bookaway.com/routes/peru/machu-picchu-to-cusco'
  })
});
// Match explicit city-center pickup labels to their actual base city ONLY
// when that base is supplied by the current itinerary. Never translate an
// arbitrary narrative destination into a commercial city or station.
function publisherEndpoint(value,baseCity=''){
  const raw=clean(value,160).trim();
  const base=clean(baseCity,120).trim();
  if(!base)return raw;
  const key=normalizeKey(raw),cityKey=normalizeKey(base);
  if(key===cityKey)return base;
  if(/^(centro historico|historic center|city center|downtown|centro de|centre ville)\b/.test(key) &&
     (key.endsWith(` de ${cityKey}`)||key.endsWith(` of ${cityKey}`)||key.endsWith(` ${cityKey}`)))return base;
  return raw;
}
function publishedMarketKey(route,city=''){
  const a=publisherEndpoint(route.origin,city),b=publisherEndpoint(route.destination,city);
  return `${normalizeKey(a)}|${normalizeKey(b)}`;
}
// V179: Only publisher-confirmed URLs may be represented as route-specific links.
// Configure provider route catalogues through server-side JSON environment vars:
// ITBMO_12GO_VERIFIED_ROUTES / ITBMO_BOOKAWAY_VERIFIED_ROUTES.
// Each maps normalized "origin|destination" to an OFFICIALLY CONFIRMED URL.
function verifiedTransportUrl(provider,route,city=''){
  const envName=provider==='12go'?'ITBMO_12GO_VERIFIED_ROUTES':'ITBMO_BOOKAWAY_VERIFIED_ROUTES';
  let catalog={};
  try{catalog=JSON.parse(process.env[envName]||'{}');}catch(_){catalog={};}
  if(!catalog||typeof catalog!=='object'||Array.isArray(catalog))catalog={};
  const literalKey=`${normalizeKey(route.origin)}|${normalizeKey(route.destination)}`;
  const canonicalKey=publishedMarketKey(route,city);
  // Explicit partner overrides take precedence. No fuzzy matching or URL
  // generation from itinerary prose: a route is specific only if listed.
  const candidate=clean(catalog[literalKey]||catalog[canonicalKey]||
    PUBLISHED_TRANSPORT_ROUTE_URLS[provider]?.[canonicalKey]||'',1500);
  if(!candidate)return '';
  try{
    const url=new URL(candidate),hostname=url.hostname.toLowerCase();
    if(url.protocol!=='https:' || (provider==='12go'
      ? !['12go.asia','www.12go.asia'].includes(hostname)
      : !['bookaway.com','www.bookaway.com'].includes(hostname)))return '';
    if(provider==='12go'&&!/^\/(?:es|en|de|fr|it|pt)\/travel\/[^/]+\/[^/]+\/?$/.test(url.pathname))return '';
    if(provider==='bookaway'&&!/^\/(?:[a-z]{2}\/)?routes\/[a-z0-9-]+\/[a-z0-9-]+-to-[a-z0-9-]+\/?$/.test(url.pathname))return '';
    return url.toString();
  }catch(_){return '';}
}

// V187: publisher-evidenced route graph. Edges are confirmed publisher pages,
// never guessed slugs. This registry is DATA, not a Cusco-specific algorithm.
// Additional edges can be supplied through ITBMO_*_VERIFIED_ROUTES JSON.
function v187RouteRegistry(provider){
  const envName=provider==='12go'?'ITBMO_12GO_VERIFIED_ROUTES':'ITBMO_BOOKAWAY_VERIFIED_ROUTES';
  let configured={};try{configured=JSON.parse(process.env[envName]||'{}');}catch(_){configured={};}
  const entries={...(PUBLISHED_TRANSPORT_ROUTE_URLS[provider]||{}),...(configured&&typeof configured==='object'&&!Array.isArray(configured)?configured:{})};
  const edges=[];
  for(const [key,url] of Object.entries(entries)){
    const parts=key.split('|');if(parts.length!==2||!parts[0]||!parts[1])continue;
    const route={origin:parts[0],destination:parts[1]};
    // URL must pass existing host/path checks before becoming an edge.
    if(!verifiedTransportUrl(provider,route))continue;
    edges.push({origin:parts[0],destination:parts[1],url:verifiedTransportUrl(provider,route)});
  }
  return edges;
}
function v187RouteKey(value,city=''){
  const raw=publisherEndpoint(value,city);
  return normalizeKey(raw).replace(/^(?:ciudadela de|santuario historico de|historical sanctuary of|historic sanctuary of)\s+/,'').replace(/\b(pueblo|town)\b/g,' ').replace(/\s+/g,' ').trim();
}
function v187VerifiedPaths(provider,origin,destination,city=''){
  const start=v187RouteKey(origin,city),goal=v187RouteKey(destination,city);
  if(!start||!goal||start===goal)return [];
  const edges=v187RouteRegistry(provider);
  const adjacency=new Map();
  for(const edge of edges){const key=v187RouteKey(edge.origin);if(!adjacency.has(key))adjacency.set(key,[]);adjacency.get(key).push(edge);}
  const queue=[{node:start,path:[],visited:new Set([start])}];const found=[];
  while(queue.length&&found.length<2){
    const state=queue.shift();if(state.path.length>=3)continue;
    for(const edge of adjacency.get(state.node)||[]){
      const next=v187RouteKey(edge.destination);if(state.visited.has(next))continue;
      const path=[...state.path,edge];
      if(next===goal){found.push(path);continue;}
      queue.push({node:next,path,visited:new Set([...state.visited,next])});
    }
  }
  return found.sort((a,b)=>a.length-b.length);
}
// Verified path is evidence of route publication, NOT date-specific inventory.
function v187CommercialCandidates(provider,need,city){
  const payload=parseResolvedRoutePayload(need?.source_route);
  const pairs=[];
  if(payload?.parent?.origin&&payload?.parent?.destination)pairs.push({origin:payload.parent.origin,destination:payload.parent.destination});
  if(payload?.legs?.length)for(const leg of payload.legs){
    const origin=clean(leg?.commercial_origin_es||leg?.commercial_origin||leg?.origin,120);
    const destination=clean(leg?.commercial_destination_es||leg?.commercial_destination||leg?.destination,120);
    if(origin&&destination)pairs.push({origin,destination});
  }
  if(!payload){
    const parts=clean(need?.source_route,1000).split(/\s*(?:→|⇒|⟶|->|–>|—>)\s*/).filter(Boolean);
    if(parts.length===2)pairs.push({origin:parts[0],destination:parts[1]});
  }
  const out=[];const seen=new Set();
  for(const pair of pairs){
    const origin=publisherEndpoint(pair.origin,city),destination=publisherEndpoint(pair.destination,city);
    if(!twelveGoEndpointSane(origin)||!twelveGoEndpointSane(destination)||v187RouteKey(origin)===v187RouteKey(destination))continue;
    // Only expand paths for independently verified publisher edges.
    const paths=v187VerifiedPaths(provider,origin,destination,city);
    if(!paths.length)continue;
    const path=paths[0];
    for(const [i,edge] of path.entries()){
      const key=`${v187RouteKey(edge.origin)}|${v187RouteKey(edge.destination)}`;
      if(seen.has(key))continue;seen.add(key);
      out.push({origin:edge.origin,destination:edge.destination,index:i+1,date:need?.travel_date||'',mode:'alternative',resolution:'v187_publisher_graph',verified_url:edge.url,journey_origin:origin,journey_destination:destination,connection_count:path.length});
    }
  }
  return out;
}
function localTransportMarket(route,need){
  const values=[route.origin,route.destination];
  // V183: A city-center pickup is not proof of local travel; regional legs often start there.
  // Local walking/taxi-only journeys remain filtered by the mode rule below.
  const label=normalizeKey(`${need?.transport||''} ${need?.source_activity||''}`);
  return /\b(walk|walking|caminar|caminata|a pie|taxi local|local taxi)\b/.test(label) && need?.need_type!=='intercity_transport';
}
// V181: recover regional physical-leg visibility without treating a private-car
// recommendation as evidence that a provider operates a scheduled service.
function regionalPhysicalMarket({leg,need,index=0}){
  const origin=clean(leg?.commercial_origin_es||leg?.commercial_origin||leg?.origin,120);
  const destination=clean(leg?.commercial_destination_es||leg?.commercial_destination||leg?.destination,120);
  if(!twelveGoEndpointSane(origin)||!twelveGoEndpointSane(destination)||normalizeKey(origin)===normalizeKey(destination))return null;
  if(twelveGoAbstractAccessNode(origin)||twelveGoAbstractAccessNode(destination))return null;
  if(localTransportMarket({origin,destination},need))return null;
  return {origin,destination,date:need?.travel_date||'',index:Number(leg?.index||index+1),mode:'alternative',resolution:'physical_leg_unverified'};
}
// V182: Workspace sends the exact displayed physical legs separately as
// transport_routes. Prior versions only consumed source_route on needs, which
// may be absent or non-commerce-sealed for private/regionally planned legs.
// This bridge preserves need_id so the UI can attach each partner CTA.
function partnerWorkspaceRouteNeeds(needs=[],transportRoutes=[],city=''){
  const base=Array.isArray(needs)?needs.filter(Boolean):[];
  const byId=new Map(base.map(n=>[clean(n?.id,120),n]));
  const extra=[];
  for(const [i,raw] of (Array.isArray(transportRoutes)?transportRoutes:[]).slice(0,48).entries()){
    const origin=clean(raw?.origin,120),destination=clean(raw?.destination,120);
    const needId=clean(raw?.need_id,120);
    if(!origin||!destination||normalizeKey(origin)===normalizeKey(destination))continue;
    const original=byId.get(needId);
    const needType=clean(original?.need_type||raw?.need_type,80)||'intercity_transport';
    const mode=normalizeKey(`${original?.transport||''} ${raw?.mode||''}`);
    if(needType==='transport_arrangement' && /\b(walk|walking|caminar|a pie|taxi local|local taxi)\b/.test(mode))continue;
    const route={origin,destination};
    if(localTransportMarket(route,{...original,need_type:needType}))continue;
    const id=needId||`workspace-route:${i+1}`;
    extra.push({...(original||{}),id,need_type:needType,city:clean(original?.city||city,160),travel_date:clean(raw?.travel_date||original?.travel_date,40),source_route:`${origin} → ${destination}`,transport:clean(raw?.mode||original?.transport,100),_workspace_physical:true});
  }
  return [...base,...extra];
}
// V225: offline eligibility is NOT route publication. Never show a provider-home
// affiliate link as a route-specific result. Flight-only and airport legs are
// excluded, including the explicit outbound and return journey boundaries.
// V226: station access is not a commercial intercity market. Keep station
// names in real sealed legs, but reject local access/shuttle/taxi legs.
function v226StationAccess(need,route){
  const text=normalizeKey(`${need?.entity_name||''} ${need?.source_activity||''} ${need?.transport||''}`);
  const mode=normalizeKey(`${need?.transport||''} ${route?.mode||''}`);
  const station=/\b(station|estacion|estacoes|gare|bahnhof|terminal|platform|and[eé]n|atocha|chamartin|hbf)\b/;
  const local=/\b(taxi|uber|walk|walking|caminar|a pie|metro|subway|underground|local bus|bus local|shuttle|transfer|traslado|acceso|access|llegar a|reach|hacia la estacion|to the station)\b/;
  if(station.test(text)&&local.test(text))return true;
  if(station.test(normalizeKey(`${route?.origin||''} ${route?.destination||''}`))&&local.test(mode))return true;
  return false;
}
// V269: a station named "City–Station" and "City centre" are the same
// local market. This check is endpoint-based and provider-neutral; it does not
// classify a station in one city to a station in another as local.
function v269LocalStationCentre(origin='',destination=''){
  const a=normalizeKey(origin),b=normalizeKey(destination);
  const station=/\b(station|estacion|stazione|estacao|gare|bahnhof|hbf|terminal|railway|train station)\b/;
  const centre=/\b(centro|center|centre|downtown|historico|historic|old town|casco antiguo)\b/;
  const stationCity=v=>{
    if(!station.test(v))return '';
    const prefix=v.match(/^(.+?)\s+(?:station|estacion|stazione|estacao|gare|bahnhof|hbf|terminal)\b/);
    const suffix=v.match(/^(?:station|estacion|stazione|estacao|gare|bahnhof|hbf|terminal)\s+(?:de|del|of|at)?\s*(.+)$/);
    const candidate=(prefix?.[1]||suffix?.[1]||'').replace(/\b(?:de|del|of|the)\b/g,' ').trim();
    return candidate.split(' ').filter(Boolean)[0]||'';
  };
  const centreCity=v=>{
    if(!centre.test(v))return '';
    return v.replace(/\b(?:centro|center|centre|downtown|historico|historic|old|town|casco|antiguo|city|de|del|of|the)\b/g,' ').trim().split(' ').filter(Boolean)[0]||'';
  };
  const matches=(st,ct)=>Boolean(station.test(st)&&centre.test(ct)&&stationCity(st)&&centreCity(ct)&&stationCity(st)===centreCity(ct));
  // A named terminal may omit the word 'station' (e.g. City–Guiomar).
  // Only treat a hyphenated place as access when the other endpoint explicitly
  // identifies the same city's centre; never classify two terminals this way.
  const hyphenCity=v=>v.match(/^([^–—-]+)[–—-][^–—-]+$/)?.[1]||'';
  const implicit=(raw,ct)=>{
    const city=normalizeKey(hyphenCity(String(raw||'')));
    return Boolean(city&&centre.test(ct)&&centreCity(ct)===city);
  };
  return matches(a,b)||matches(b,a)||implicit(origin,b)||implicit(destination,a);
}
function v225GroundTransportNeed(need,route){
  const mode=twelveGoCommercialMode(`${need?.transport||''} ${need?.transport_mode||''} ${route?.mode==='alternative'?'':route?.mode||''}`);
  if(mode==='flight')return false;
  if(v226StationAccess(need,route)||v269LocalStationCentre(route?.origin,route?.destination))return false;
  // V268: a station-to-its-own-city-center access is local, even when a
  // generic 'train' label hides the taxi/walk mode. Do not reject two stations
  // in different cities or intercity journeys originating at a station.
  const cleanStationCity=v=>normalizeKey(v).replace(/\b(estacion|station|stazione|estacao|gare|bahnhof|hbf|terminal|centro|center|centre|city|downtown|historico|historic|de|del|of|the)\b/g,' ').replace(/\s+/g,' ').trim();
  const oa=normalizeKey(route?.origin||''),ob=normalizeKey(route?.destination||'');
  const station=/\b(estacion|station|stazione|estacao|gare|bahnhof|hbf|terminal)\b/;
  const center=/\b(centro|center|centre|downtown|historico|historic)\b/;
  if(((station.test(oa)&&center.test(ob))||(station.test(ob)&&center.test(oa))) &&
     cleanStationCity(oa)&&cleanStationCity(oa)===cleanStationCity(ob))return false;
  const raw=normalizeKey(`${need?.transport||''} ${need?.source_activity||''}`);
  if(/\b(plane|flight|airplane|aircraft|avion|vuelo|aereo|aeropuerto|airport)\b/.test(raw))return false;
  const a=normalizeKey(route?.origin||''),b=normalizeKey(route?.destination||'');
  if(/\b(airport|aeropuerto)\b/.test(`${a} ${b}`))return false;
  return Boolean(a&&b&&a!==b);
}
// V225: a country must come from the trip's own destination metadata, not a
// guessed place name. The link is an *unverified route search*, not inventory.
function v225PublisherSearchCandidate(provider,route,need,city,destinations=[]){
  if(!v225GroundTransportNeed(need,route))return '';
  const country=bookawayCountryForRoute(route,need,city,destinations);
  if(!country)return '';
  const from=twelveGoSlug(route.origin).toLowerCase(),to=twelveGoSlug(route.destination).toLowerCase();
  if(!from||!to||from===to)return '';
  if(provider==='bookaway')return `https://www.bookaway.com/routes/${country}/${from}-to-${to}`;
  // 12Go publisher uses /travel/{origin}/{destination} irrespective of country;
  // a route URL can be attempted but must be labelled unverified.
  if(provider==='12go')return `https://12go.asia/es/travel/${from}/${to}`;
  return '';
}
function resolve12GoTransportOffers(city,uiLanguage,needs=[],destinations=[]){
  const partner=virtualPartner('12go','12Go','transport'); const out=[]; const seen=new Set();
  for(const need of (Array.isArray(needs)?needs:[])){
    if(!['intercity_transport','transport_arrangement'].includes(need?.need_type))continue;
    // V187: the chosen/recommended vehicle does not veto alternative providers.
    const payload=parseResolvedRoutePayload(need?.source_route);
    const candidates=v187CommercialCandidates('12go',need,city);
    // Prefer the same physical commercial A→B legs rendered by Workspace.
    // A parent label such as “Cusco → Machu Picchu area → Cusco” is editorial,
    // not necessarily a bookable market. Resolve each real intercity leg first.
    if(payload?.legs?.length){
      payload.legs.forEach((leg,index)=>{
        // 12Go stays independent from Omio. Ordinary legs still require the
        // Route Resolver commerce seal. Older structured trips get one narrow
        // bridge for abstract access nodes.
        const market=twelveGoResolvedMarket({leg,city,need,index});
        if(market)candidates.push(market);
        else if(need?.need_type==='intercity_transport'){
          const physical=regionalPhysicalMarket({leg,need,index});
          if(physical)candidates.push(physical);
        }
      });
    }else{
      // Pre-V1 persisted needs have no encoded legs. Accept only a literal A→B
      // source_route and apply the same abstract-access safety gate. This is what
      // lets previously generated trips benefit from a newly added provider.
      const legacy=twelveGoLegacyRouteMarket(need,city);
      if(legacy)candidates.push(legacy);
    }
    // Never synthesize a 12Go market from editorial parent labels or narrative
    // free text. Structured legs or an explicit legacy A→B source are required.
    for(const route of candidates){
      if(v269LocalStationCentre(route.origin,route.destination))continue;
      if(!route.verified_url&&localTransportMarket(route,need))continue;
      const a=twelveGoSlug(route.origin),b=twelveGoSlug(route.destination); if(!a||!b||normalizeKey(a)===normalizeKey(b))continue;
      const key=`${clean(need?.id,120)}|${v187RouteKey(route.origin,city)}|${v187RouteKey(route.destination,city)}`; if(seen.has(key))continue;
      const verified=route.verified_url||verifiedTransportUrl('12go',route,city);
      // No fabricated deep links for unverified private-car/regional markets.
      // A generic affiliate landing page is explicitly a MANUAL search.
      // V184: A slug is NOT evidence of a published 12Go route.
      // Never turn editorial place names into /travel/A/B/ (404).
      // V188: never emit a generic landing-page CTA as evidence of route existence.
      if(!v225GroundTransportNeed(need,route))continue;
      const inferred=verified?'':v225PublisherSearchCandidate('12go',route,need,city,destinations);
      if(!verified&&!inferred)continue;
      seen.add(key);
      const direct=Boolean(verified);
      const targetUrl=appendParams(localizedTransportUrl('12go',verified||inferred,uiLanguage),{z:TWELVEGO_PARTNER_ID,sub_id:'itbmo'});
      const label=`${clean(route.origin,120)} → ${clean(route.destination,120)}`;
      const offer=signedVirtualOffer({partner,targetUrl,placement:'city_transport',need:{...need,entity_name:label},city,resolutionType:verified?'provider_verified_route':'unverified_route_search',travelDate:route.date||'',routeSegment:{index:Number(route.index||1),commercial_origin:clean(route.origin,120),commercial_destination:clean(route.destination,120),mode:clean(route.mode,80),market_resolution:clean(route.resolution||'sealed_leg',60),journey_origin:clean(route.journey_origin||'',120),journey_destination:clean(route.journey_destination||'',120)},titleEs:label,titleEn:label,descriptionEs:direct?'Busca opciones para este tramo en 12Go. Confirma disponibilidad con el proveedor.':`Buscar manualmente ${label} en 12Go. Ruta y disponibilidad NO verificadas.`,descriptionEn:direct?'Search this leg on 12Go; confirm availability with the provider.':`Manually search ${label} on 12Go. Route and availability NOT verified.`,confidence:direct?'medium':'low'});
      if(offer)out.push(offer);
    }
  }
  return out;
}
// V174: Bookaway uses exactly the same sealed physical A→B markets as 12Go.
// Bookaway's documented /s/{country}/{origin}-to-{destination}/ path needs
// an actual destination-country context. No country => affiliate home fallback,
// NEVER a fabricated country or a demo route. Search availability is unverified.
const BOOKAWAY_COUNTRY_CODES_BY_NAME = {"isla de la ascension":"AC","andorra":"AD","emiratos arabes unidos":"AE","afganistan":"AF","antigua y barbuda":"AG","anguila":"AI","albania":"AL","armenia":"AM","angola":"AO","antartida":"AQ","argentina":"AR","samoa americana":"AS","austria":"AT","australia":"AU","aruba":"AW","islas aland":"AX","azerbaiyan":"AZ","bosnia y herzegovina":"BA","barbados":"BB","banglades":"BD","belgica":"BE","burkina faso":"BF","bulgaria":"BG","barein":"BH","burundi":"BI","benin":"BJ","san bartolome":"BL","bermudas":"BM","brunei":"BN","bolivia":"BO","caribe neerlandes":"BQ","brasil":"BR","bahamas":"BS","butan":"BT","isla bouvet":"BV","botsuana":"BW","bielorrusia":"BY","belice":"BZ","canada":"CA","islas cocos":"CC","republica democratica del congo":"CD","republica centroafricana":"CF","congo":"CG","suiza":"CH","cote divoire":"CI","islas cook":"CK","chile":"CL","camerun":"CM","china":"CN","colombia":"CO","isla clipperton":"CP","costa rica":"CR","cuba":"CU","cabo verde":"CV","curazao":"CW","isla de navidad":"CX","chipre":"CY","chequia":"CZ","alemania":"DE","diego garcia":"DG","yibuti":"DJ","dinamarca":"DK","dominica":"DM","republica dominicana":"DO","argelia":"DZ","ceuta y melilla":"EA","ecuador":"EC","estonia":"EE","egipto":"EG","sahara occidental":"EH","eritrea":"ER","espana":"ES","etiopia":"ET","union europea":"EU","zona del euro":"EZ","finlandia":"FI","fiyi":"FJ","islas malvinas":"FK","micronesia":"FM","islas feroe":"FO","francia":"FR","gabon":"GA","reino unido":"GB","granada":"GD","georgia":"GE","guayana francesa":"GF","guernesey":"GG","ghana":"GH","gibraltar":"GI","groenlandia":"GL","gambia":"GM","guinea":"GN","guadalupe":"GP","guinea ecuatorial":"GQ","grecia":"GR","islas georgia del sur y sandwich del sur":"GS","guatemala":"GT","guam":"GU","guinea-bisau":"GW","guyana":"GY","rae de hong kong (china)":"HK","islas heard y mcdonald":"HM","honduras":"HN","croacia":"HR","haiti":"HT","hungria":"HU","canarias":"IC","indonesia":"ID","irlanda":"IE","israel":"IL","isla de man":"IM","india":"IN","territorio britanico del oceano indico":"IO","irak":"IQ","iran":"IR","islandia":"IS","italia":"IT","jersey":"JE","jamaica":"JM","jordania":"JO","japon":"JP","kenia":"KE","kirguistan":"KG","camboya":"KH","kiribati":"KI","comoras":"KM","san cristobal y nieves":"KN","corea del norte":"KP","corea del sur":"KR","kuwait":"KW","islas caiman":"KY","kazajistan":"KZ","laos":"LA","libano":"LB","santa lucia":"LC","liechtenstein":"LI","sri lanka":"LK","liberia":"LR","lesoto":"LS","lituania":"LT","luxemburgo":"LU","letonia":"LV","libia":"LY","marruecos":"MA","monaco":"MC","moldavia":"MD","montenegro":"ME","san martin":"MF","madagascar":"MG","islas marshall":"MH","macedonia del norte":"MK","mali":"ML","myanmar (birmania)":"MM","mongolia":"MN","rae de macao (china)":"MO","islas marianas del norte":"MP","martinica":"MQ","mauritania":"MR","montserrat":"MS","malta":"MT","mauricio":"MU","maldivas":"MV","malaui":"MW","mexico":"MX","malasia":"MY","mozambique":"MZ","namibia":"NA","nueva caledonia":"NC","niger":"NE","isla norfolk":"NF","nigeria":"NG","nicaragua":"NI","paises bajos":"NL","noruega":"NO","nepal":"NP","nauru":"NR","niue":"NU","nueva zelanda":"NZ","oman":"OM","panama":"PA","peru":"PE","polinesia francesa":"PF","papua nueva guinea":"PG","filipinas":"PH","pakistan":"PK","polonia":"PL","san pedro y miquelon":"PM","islas pitcairn":"PN","puerto rico":"PR","territorios palestinos":"PS","portugal":"PT","palaos":"PW","paraguay":"PY","catar":"QA","territorios alejados de oceania":"QO","reunion":"RE","rumania":"RO","serbia":"RS","rusia":"RU","ruanda":"RW","arabia saudi":"SA","islas salomon":"SB","seychelles":"SC","sudan":"SD","suecia":"SE","singapur":"SG","santa elena":"SH","eslovenia":"SI","svalbard y jan mayen":"SJ","eslovaquia":"SK","sierra leona":"SL","san marino":"SM","senegal":"SN","somalia":"SO","surinam":"SR","sudan del sur":"SS","santo tome y principe":"ST","el salvador":"SV","sint maarten":"SX","siria":"SY","esuatini":"SZ","tristan de acuna":"TA","islas turcas y caicos":"TC","chad":"TD","territorios australes franceses":"TF","togo":"TG","tailandia":"TH","tayikistan":"TJ","tokelau":"TK","timor-leste":"TL","turkmenistan":"TM","tunez":"TN","tonga":"TO","turquia":"TR","trinidad y tobago":"TT","tuvalu":"TV","taiwan":"TW","tanzania":"TZ","ucrania":"UA","uganda":"UG","islas menores alejadas de ee. uu.":"UM","naciones unidas":"UN","estados unidos":"US","uruguay":"UY","uzbekistan":"UZ","ciudad del vaticano":"VA","san vicente y las granadinas":"VC","venezuela":"VE","islas virgenes britanicas":"VG","islas virgenes de ee. uu.":"VI","vietnam":"VN","vanuatu":"VU","wallis y futuna":"WF","samoa":"WS","pseudoacentos":"XA","pseudobidi":"XB","kosovo":"XK","yemen":"YE","mayotte":"YT","sudafrica":"ZA","zambia":"ZM","zimbabue":"ZW","region desconocida":"ZZ","ascension island":"AC","united arab emirates":"AE","afghanistan":"AF","antigua & barbuda":"AG","anguilla":"AI","antarctica":"AQ","american samoa":"AS","aland islands":"AX","azerbaijan":"AZ","bosnia & herzegovina":"BA","bangladesh":"BD","belgium":"BE","bahrain":"BH","st. barthelemy":"BL","bermuda":"BM","caribbean netherlands":"BQ","brazil":"BR","bhutan":"BT","bouvet island":"BV","botswana":"BW","belarus":"BY","belize":"BZ","cocos (keeling) islands":"CC","congo - kinshasa":"CD","central african republic":"CF","congo - brazzaville":"CG","switzerland":"CH","cook islands":"CK","cameroon":"CM","clipperton island":"CP","sark":"CQ","cape verde":"CV","curacao":"CW","christmas island":"CX","cyprus":"CY","czechia":"CZ","germany":"DE","djibouti":"DJ","denmark":"DK","dominican republic":"DO","algeria":"DZ","ceuta & melilla":"EA","egypt":"EG","western sahara":"EH","spain":"ES","ethiopia":"ET","european union":"EU","eurozone":"EZ","finland":"FI","fiji":"FJ","falkland islands":"FK","faroe islands":"FO","france":"FR","united kingdom":"GB","grenada":"GD","french guiana":"GF","guernsey":"GG","greenland":"GL","guadeloupe":"GP","equatorial guinea":"GQ","greece":"GR","south georgia & south sandwich islands":"GS","guinea-bissau":"GW","hong kong sar china":"HK","heard & mcdonald islands":"HM","croatia":"HR","hungary":"HU","canary islands":"IC","ireland":"IE","isle of man":"IM","british indian ocean territory":"IO","iraq":"IQ","iceland":"IS","italy":"IT","jordan":"JO","japan":"JP","kenya":"KE","kyrgyzstan":"KG","cambodia":"KH","comoros":"KM","st. kitts & nevis":"KN","north korea":"KP","south korea":"KR","cayman islands":"KY","kazakhstan":"KZ","lebanon":"LB","st. lucia":"LC","lesotho":"LS","lithuania":"LT","luxembourg":"LU","latvia":"LV","libya":"LY","morocco":"MA","moldova":"MD","st. martin":"MF","marshall islands":"MH","north macedonia":"MK","myanmar (burma)":"MM","macao sar china":"MO","northern mariana islands":"MP","martinique":"MQ","mauritius":"MU","maldives":"MV","malawi":"MW","malaysia":"MY","new caledonia":"NC","norfolk island":"NF","netherlands":"NL","norway":"NO","new zealand":"NZ","french polynesia":"PF","papua new guinea":"PG","philippines":"PH","poland":"PL","st. pierre & miquelon":"PM","pitcairn islands":"PN","palestinian territories":"PS","palau":"PW","qatar":"QA","outlying oceania":"QO","romania":"RO","russia":"RU","rwanda":"RW","saudi arabia":"SA","solomon islands":"SB","sweden":"SE","singapore":"SG","st. helena":"SH","slovenia":"SI","svalbard & jan mayen":"SJ","slovakia":"SK","sierra leone":"SL","suriname":"SR","south sudan":"SS","sao tome & principe":"ST","syria":"SY","eswatini":"SZ","tristan da cunha":"TA","turks & caicos islands":"TC","french southern territories":"TF","thailand":"TH","tajikistan":"TJ","tunisia":"TN","turkiye":"TR","trinidad & tobago":"TT","ukraine":"UA","u.s. outlying islands":"UM","united nations":"UN","united states":"US","vatican city":"VA","st. vincent & grenadines":"VC","british virgin islands":"VG","u.s. virgin islands":"VI","wallis & futuna":"WF","pseudo-accents":"XA","pseudo-bidi":"XB","south africa":"ZA","zimbabwe":"ZW","unknown region":"ZZ"};
function bookawayCountrySlug(countryCode='',countryName=''){
  const nameKey=normalizeCountryKey(countryName);
  const code=(clean(countryCode,8)||BOOKAWAY_COUNTRY_CODES_BY_NAME[nameKey]||'').toUpperCase();
  const aliases={GB:'united-kingdom',US:'united-states',AE:'united-arab-emirates',KR:'south-korea',KP:'north-korea',CZ:'czech-republic',CI:'ivory-coast',CD:'democratic-republic-of-the-congo',CG:'republic-of-the-congo',TW:'taiwan',VN:'vietnam',TR:'turkey',LA:'laos',BO:'bolivia',TZ:'tanzania',RU:'russia'};
  if(aliases[code])return aliases[code];
  if(/^[A-Z]{2}$/.test(code)){
    try{const name=new Intl.DisplayNames(['en'],{type:'region'}).of(code);
      if(name&&name!==code)return twelveGoSlug(name).toLowerCase();
    }catch(_){}
  }
  // Country strings are accepted only when already an English canonical name;
  // a Spanish label such as "Croacia" must not silently become a false slug.
  const name=clean(countryName,100);
  if(/^[a-z -]+$/i.test(name)&&normalizeKey(name)===normalizeKey('peru'))return 'peru';
  return '';
}
function bookawayCountryForRoute(route,need,city,destinations=[]){
  const originKey=normalizeKey(route.origin),destKey=normalizeKey(route.destination),baseKey=normalizeKey(city);
  const known=(Array.isArray(destinations)?destinations:[]).filter(Boolean);
  const countrySlug=d=>bookawayCountrySlug(destinationCountryCode(d),d?.country);
  const matchFor=key=>{const hits=known.filter(d=>normalizeKey(d.city)===key);
    const codes=new Set(hits.map(countrySlug).filter(Boolean));return codes.size===1?hits.find(countrySlug) : null;};
  const originHits=known.filter(d=>normalizeKey(d.city)===originKey);
  const originCodes=new Set(originHits.map(countrySlug).filter(Boolean));
  const explicit=workspaceIdentity.countryCode(route.origin_country_code||need?.origin_country_code||need?.country_code||need?.countryCode);
  if(explicit)return bookawayCountrySlug(explicit);
  if(originCodes.size>1)return '';
  const match=matchFor(originKey)||matchFor(destKey)||matchFor(baseKey);
  // Explicit trip ownership metadata takes priority. Never infer geography
  // from the text of a destination name or a made-up country lookup.
  return bookawayCountrySlug(match?.country_code||need?.country_code||need?.countryCode||'',match?.country||need?.country||'');
}
// V178: Bookaway's geographic candidate is independent of the 12Go
// commercial-mode classifier. This extracts ONLY explicit physical markets;
// it never asserts that Bookaway actually sells a ticket on that route.
function bookawayPhysicalMarket({leg,city,need,index=0}){
  let origin=clean(leg?.commercial_origin_es||leg?.commercial_origin||leg?.origin,120);
  let destination=clean(leg?.commercial_destination_es||leg?.commercial_destination||leg?.destination,120);
  const base=clean(city||need?.city,120);
  const abstractOrigin=twelveGoAbstractAccessNode(origin);
  const abstractDestination=twelveGoAbstractAccessNode(destination);
  if(!leg?.commerce_eligible && !abstractOrigin && !abstractDestination)return null;
  if(abstractOrigin && !abstractDestination && twelveGoEndpointSane(base) && normalizeKey(base)!==normalizeKey(destination))origin=base;
  else if(abstractDestination && !abstractOrigin && twelveGoEndpointSane(base) && normalizeKey(origin)!==normalizeKey(base))destination=base;
  else if(abstractOrigin||abstractDestination)return null;
  if(!twelveGoEndpointSane(origin)||!twelveGoEndpointSane(destination)||normalizeKey(origin)===normalizeKey(destination))return null;
  return {origin,destination,date:need?.travel_date||'',index:Number(leg?.index||index+1),mode:twelveGoCommercialMode(leg?.mode)||'alternative',resolution:'bookaway_physical_market'};
}
function bookawayLegacyMarket(need={}){
  // Only explicitly intercity historic A→B needs; never local taxis.
  if(need?.need_type!=='intercity_transport' && !need?._workspace_physical)return null;
  const raw=clean(need?.source_route,1000).trim();
  if(!raw||raw.startsWith('ITBMO_ROUTE_V1|'))return null;
  const parts=raw.split(/\s*(?:→|⇒|⟶|->|–>|—>)\s*/).map(v=>clean(v,160).trim()).filter(Boolean);
  if(parts.length!==2||parts.some(t=>!twelveGoEndpointSane(t)||twelveGoAbstractAccessNode(t)))return null;
  if(normalizeKey(parts[0])===normalizeKey(parts[1]))return null;
  return {origin:parts[0],destination:parts[1],date:need?.travel_date||'',index:1,mode:'alternative',resolution:'bookaway_legacy_intercity'};
}
function resolveBookawayTransportOffers(city,uiLanguage,needs=[],destinations=[]){
  const partner=virtualPartner('bookaway','Bookaway','transport');const out=[];const seen=new Set();
  for(const need of (Array.isArray(needs)?needs:[])){
    if(!['intercity_transport','transport_arrangement'].includes(need?.need_type))continue;
    // V187: the chosen/recommended vehicle does not veto alternative providers.
    const payload=parseResolvedRoutePayload(need?.source_route);const candidates=v187CommercialCandidates('bookaway',need,city);
    if(payload?.legs?.length)payload.legs.forEach((leg,index)=>{
      const route=bookawayPhysicalMarket({leg,city,need,index})||
        regionalPhysicalMarket({leg,need,index});
      if(route)candidates.push(route);
    });
    else{const route=bookawayLegacyMarket(need);if(route)candidates.push(route);}
    for(const route of candidates){
      if(v269LocalStationCentre(route.origin,route.destination))continue;
      if(!route.verified_url&&localTransportMarket(route,need))continue;
      const key=`${clean(need?.id,120)}|${v187RouteKey(route.origin,city)}|${v187RouteKey(route.destination,city)}`;
      if(seen.has(key))continue;
      // Bookaway's documented deep-link scheme requires an EXISTING Bookaway
      // route page. Country + slug alone does not establish route existence.
      const verified=route.verified_url||verifiedTransportUrl('bookaway',route,city);
      // V188: verified publisher routes only; generic home searches are not commercial matches.
      if(!v225GroundTransportNeed(need,route))continue;
      // V270: Until Bookaway provides a route feed/API, mirror 12Go's
      // explicitly unverified route-search behavior. Country must be grounded
      // in the trip metadata; physical legs and station/local gates above stay
      // mandatory. Never imply inventory or confirmed route publication.
      const inferred=verified?'':v225PublisherSearchCandidate('bookaway',route,need,city,destinations);
      if(!verified&&!inferred)continue;
      seen.add(key);
      const targetUrl=appendParams(localizedTransportUrl('bookaway',verified||inferred,uiLanguage),{offer_id:BOOKAWAY_OFFER_ID,aff_id:BOOKAWAY_AFFILIATE_ID});
      const label=`${clean(route.origin,120)} → ${clean(route.destination,120)}`;
      const offer=signedVirtualOffer({partner,targetUrl,placement:'city_transport',need:{...need,entity_name:label},city,
        resolutionType:verified?'provider_verified_route':'unverified_route_search',confidence:verified?'high':'low',travelDate:route.date||'',
        routeSegment:{index:Number(route.index||1),mode:route.mode,commercial_origin:route.origin,commercial_destination:route.destination,market_resolution:clean(route.resolution||'',60),journey_origin:clean(route.journey_origin||'',120),journey_destination:clean(route.journey_destination||'',120)},
        titleEs:`Bookaway · ${label}`,titleEn:`Bookaway · ${label}`,
        descriptionEs:verified?'Consulta este trayecto en Bookaway; confirma horarios y disponibilidad.':`Buscar manualmente ${label} en Bookaway. Ruta y disponibilidad NO verificadas.`,
        descriptionEn:verified?'Check this route on Bookaway; confirm schedules and availability.':`Manually search ${label} on Bookaway. Route and availability NOT verified.`});
      if(offer)out.push(offer);
    }
  }
  return out;
}
// V177: This adapter consumes an explicit, date-scoped rental decision from
// Workspace. It does NOT infer a rental from arbitrary intercity transfers.
function discoverCarsUrl(language) {
  const lang=supportedDirectLocale(language);
  return 'https://www.discovercars.com/'+(lang==='en'?'':lang);
}
function resolveDiscoverCarsOffers(city,uiLanguage,needs=[]){
  const partner=virtualPartner('discovercars','DiscoverCars','car_rental');const out=[];
  for(const need of (Array.isArray(needs)?needs:[])){
    const rental=need?.derived_by==='workspace_rental_plan' ||
      (need?.need_type==='transport_arrangement'&&/rental car|car rental|vehiculo rentado|vehículo alquilado|coche de alquiler|auto de alquiler|carro de alquiler/i.test(`${need?.entity_name||''} ${need?.source_activity||''} ${need?.transport||''}`));
    if(!rental)continue;
    const selected=Boolean(need?.rental_user_selected);
    const days=Array.isArray(need?.rental_scope_days)?need.rental_scope_days.filter(x=>Number.isInteger(x)&&x>0):[];
    const scope=days.length?` · ${days.join(', ')}`:'';
    // DiscoverCars search-field parameters have NOT been verified for this
    // affiliate account. Preserve attribution; do not fabricate pickup dates.
    const targetUrl=appendParams(discoverCarsUrl(uiLanguage),{a_aid:DISCOVERCARS_AID,data1:'itbmo',data2:campaignPart(city||'workspace')});
    const offer=signedVirtualOffer({partner,targetUrl,placement:'city_car_rental',need,city,
      resolutionType:'affiliate_rental_comparison',confidence:selected?'high':'medium',
      travelDate:need?.rental_pickup_date||'',
      titleEs:`Comparar vehículos en ${city}${scope}`,titleEn:`Compare rental cars in ${city}${scope}`,
      descriptionEs:selected?'Compara vehículos para los días que elegiste. Completa fechas, recogida y devolución en el proveedor.':'Compara alquiler para los días regionales indicados; revisa conducción, seguros y devolución. Fechas y disponibilidad se confirman con el proveedor.',
      descriptionEn:selected?'Compare vehicles for your selected days. Enter dates, pickup and return with the provider.':'Compare rentals for the indicated regional days; check driving conditions, insurance and return logistics. Confirm dates and availability with the provider.'});
    if(offer)out.push(offer);
  }
  return out;
}
function resolveRiseShieldTripOffer(){
  const partner=virtualPartner('riseandshield','Rise & Shield','travel_insurance');
  const targetUrl=appendParams('https://riseandshield.com/',{ref:RISE_SHIELD_REF,tm_source:'itbmo'});
  return signedVirtualOffer({partner,targetUrl,placement:'trip_insurance',need:{id:'trip-insurance',need_type:'travel_insurance',entity_name:'Travel insurance'},resolutionType:'verified_trip_insurance',titleEs:'Seguro para tu viaje',titleEn:'Travel insurance for your trip',descriptionEs:'Explora una opción de protección para todo el viaje. Cobertura, elegibilidad y precio final se confirman directamente con el proveedor.',descriptionEn:'Explore a protection option for your whole trip. Coverage, eligibility and final price are confirmed directly with the provider.',confidence:'high'});
}

function rankOffers(offers) {
  const resolution = { workspace_feed_route: 43, workspace_canonical_route: 42, context_resolved_route_segment: 41, trip_sequence_route: 40, context_intercity_route: 39, context_route_search: 37, context_search_admission: 38, context_search_experience: 35, context_search: 35, static: 10 };
  const confidence = { high: 3, medium: 2, low: 1 };
  return [...offers].sort((a, b) => {
    const ra = resolution[a?.resolution_type] || 0;
    const rb = resolution[b?.resolution_type] || 0;
    const ca = confidence[a?.confidence] || 0;
    const cb = confidence[b?.confidence] || 0;
    if (rb !== ra) return rb - ra;
    if (cb !== ca) return cb - ca;
    return String(a?.partner?.slug || '').localeCompare(String(b?.partner?.slug || ''));
  });
}


export async function lookupOmioFeedRoutes({ city = '', language = 'es', ui_language = '', transport_routes = [] }) {
  // V56: stateless deterministic Workspace lookup. The rendered A→B legs are
  // already authoritative for presentation; Omio only answers one question:
  // does this exact route exist in the approved ES∪EN Product Feed? If yes,
  // return the feed's already-attributed URL. No session, Context admission,
  // trip ownership, offer template, signing, ranking, or click resolver is
  // allowed to sit between a proven feed match and the CTA.
  const safeCity = clean(city, 160);
  const safeUiLanguage = supportedDirectLocale(ui_language || language);
  const localeResolution = resolvePartnerLocale('omio', safeUiLanguage);
  const routes = workspaceIdentity.parseLabel(safeCity).scoped?[]:(Array.isArray(transport_routes) ? transport_routes.filter(r=>!r?.country_scope_required).slice(0, 32) : []);
  const matches=[]; const debug=[]; const seen=new Set();
  for (const raw of routes) {
    const originRaw=clean(raw?.origin,120), destinationRaw=clean(raw?.destination,120);
    const origin=omioCommercialEndpoint(originRaw), destination=omioCommercialEndpoint(destinationRaw);
    const row={index:Number(raw?.index||1),need_id:clean(raw?.need_id,120),origin_raw:originRaw,destination_raw:destinationRaw,origin,destination,locale:localeResolution.locale,match:false,route_id:'',reason:''};
    if(!origin||!destination){row.reason='EMPTY_ENDPOINT_AFTER_NORMALIZATION';debug.push(row);continue;}
    if(normalizeKey(origin)===normalizeKey(destination)){row.reason='SAME_ENDPOINT';debug.push(row);continue;}
    const catalog=omioCatalogRoute(origin,destination,localeResolution.locale);
    if(!catalog){row.reason='NOT_IN_FEED_UNION';debug.push(row);continue;}
    const directUrl=clean(catalog.target_url,1400);
    if(!directUrl||!allowedPartnerUrl('omio',directUrl)||!directUrl.includes('/7727455/')){row.reason='INVALID_ATTRIBUTED_URL';debug.push(row);continue;}
    const key=`${clean(raw?.need_id,120)}|${Number(raw?.index||1)}|${normalizeKey(origin)}|${normalizeKey(destination)}`;
    if(seen.has(key)){row.reason='DUPLICATE_SUPPRESSED';debug.push(row);continue;} seen.add(key);
    row.match=true; row.route_id=clean(catalog.route_id,120); row.reason='MATCH'; debug.push(row);
    matches.push({
      id:`omio-direct:${row.route_id}:${Number(raw?.index||1)}`,
      placement:'city_transport', partner:{id:null,slug:'omio',name:'Omio'},
      need_id:clean(raw?.need_id,120), need_type:clean(raw?.need_type,80)||'intercity_transport',
      entity_name:`${clean(catalog.localized_origin||origin,120)} → ${clean(catalog.localized_destination||destination,120)}`,
      city:safeCity, travel_date:clean(raw?.travel_date,40)||null,
      route_segment:{index:Number(raw?.index||1),mode:clean(raw?.mode,40),commercial_origin:originRaw||origin,commercial_destination:destinationRaw||destination,parent_origin:clean(raw?.parent_origin,120),parent_destination:clean(raw?.parent_destination,120)},
      direct_url:directUrl, offer_token:'', resolution_type:'workspace_direct_feed_lookup'
    });
  }
  return { offers: matches, omio_debug: debug };
}

export async function resolveOmioWorkspaceRoutes({ session_token, trip_id, city = '', language = 'es', ui_language = '', transport_routes = [] }) {
  const session = await resolveSession(session_token).catch(() => null);
  if (!session) return { session: null, offers: [] };
  const safeCity = clean(city, 160);
  const safeUiLanguage = supportedDirectLocale(ui_language || language);
  const routes = workspaceIdentity.parseLabel(safeCity).scoped?[]:(Array.isArray(transport_routes) ? transport_routes.filter(r=>!r?.country_scope_required) : []);
  // V51: dedicated deterministic bridge for Workspace mobility. Omio is resolved
  // independently from Viator/GYG and independently from Context need admission.
  // The selected official feed is the sole authority: match => exact feed URL;
  // no match => no offer. No model call, DB template, signing or URL construction.
  const syntheticNeeds = routes.map((route, index) => ({
    id: clean(route?.need_id, 120) || `workspace-route:${index + 1}`,
    need_type: clean(route?.need_type, 80) || 'intercity_transport',
    city: safeCity,
    travel_date: clean(route?.travel_date, 40)
  }));
  const omio_debug=[];
  const offers = await resolveOmioExplicitRoutes(trip_id, session.user_id, safeCity, safeUiLanguage, syntheticNeeds, routes, omio_debug);
  return { session, offers: rankOffers(offers), omio_debug };
}

function localizedTripConnectivityOffer(offer, language) {
  if (!offer) return null;
  const slug = offer.partner?.slug;
  const targetUrl = localizedConnectivityUrl(slug,offer.target_url,language);
  if (!targetUrl || targetUrl===offer.target_url) return offer;
  try {
    const locale = resolvePartnerLocale(slug,language).locale;
    return {...offer,target_url:targetUrl,offer_token:signResolvedOffer({
      template:offer,partner:offer.partner,targetUrl,placement:offer.placement,
      need:{need_type:offer.need_type},resolutionType:'localized_trip_connectivity',partnerLocale:locale
    })};
  } catch (error) {
    // Never suppress an approved existing offer because localization failed.
    console.warn('[ITBMO CONNECTIVITY LOCALE]',slug,error?.message||error);
    return offer;
  }
}

export async function resolveTripOffers({ session_token, trip_id, language = 'es', ui_language = '' }) {
  const session = await resolveSession(session_token).catch(() => null);
  const offers = [];
  const [holafly, airalo] = await Promise.all([
    getOffer('holafly', 'trip_connectivity'),
    getOffer('airalo', 'trip_connectivity')
  ]);
  if (holafly) offers.push(localizedTripConnectivityOffer(holafly,ui_language||language));
  if (airalo) offers.push(localizedTripConnectivityOffer(airalo,ui_language||language));
  const insurance=resolveRiseShieldTripOffer();
  if(insurance) offers.push(insurance);
  return { session, offers: rankOffers(offers) };
}

export async function resolveCityOffers({
  session_token,
  trip_id,
  city = '',
  language = 'es',
  ui_language = '',
  trip_language = '',
  needs = [],
  transport_routes = []
}) {
  const session = await resolveSession(session_token);
  if (!session) return { session: null, offers: [] };

  const safeNeeds = Array.isArray(needs) ? needs : [];
  const safeCity = clean(city || safeNeeds.find(Boolean)?.city, 160);
  const safeUiLanguage = supportedDirectLocale(ui_language || language);
  const safeTripLanguage = normalizeLanguage(trip_language);
  const cityScope=workspaceIdentity.parseLabel(safeCity);
  if(cityScope.scoped&&!cityScope.countryCode)return {session,offers:[]};
  // Existing owned-trip data source (Supabase), not a live Bookaway request.
  // Failure isolates to Bookaway country resolution; other partners are untouched.
  let bookawayDestinations=[],journeyIdentity=workspaceIdentity.identity(null);
  try{
    if(trip_id&&session.user_id){
      const rows=await supabaseFetch(`/trips?select=destinations,itinerary_data&id=eq.${encodeURIComponent(trip_id)}&user_id=eq.${encodeURIComponent(session.user_id)}&limit=1`);
      const checkpoint=rows?.[0]?.itinerary_data||{},model=checkpoint.planner_state?.travelModelV2||checkpoint.planner_state?.travel_model_v2;
      journeyIdentity=workspaceIdentity.identity(checkpoint.journey_story||model?.trip_story||model?.tripStory||{stays:(rows?.[0]?.destinations||[]).map(d=>({place:d.city,countryCode:destinationCountryCode(d),country:d.country}))});
      bookawayDestinations=(Array.isArray(rows?.[0]?.destinations)?rows[0].destinations:[]).map(d=>({city:clean(d?.city,160),country:clean(d?.country,120),country_code:destinationCountryCode(d)}));
    }
  }catch(err){console.warn('[ITBMO BOOKAWAY COUNTRY CONTEXT]',err?.message||err);}


  const ambiguousEndpoint=p=>journeyIdentity.ambiguous(workspaceIdentity.parseLabel(p).place);
  const transportSafe=route=>!cityScope.scoped&&!route?.country_scope_required&&!([route?.origin,route?.destination,route?.parent_origin,route?.parent_destination].some(ambiguousEndpoint));
  const mobilityNeeds=safeNeeds.filter(n=>{
    if(!['intercity_transport','transport_arrangement'].includes(n?.need_type))return false;
    const route=parseResolvedRoutePayload(n?.source_route);
    return transportSafe(n)&&![route?.parent?.origin,route?.parent?.destination,...(route?.legs||[]).flatMap(l=>[l.origin,l.destination,l.commercial_origin,l.commercial_destination]),...String(n?.source_route||'').split('→')].some(ambiguousEndpoint);
  });
  const mobilityRoutes=(Array.isArray(transport_routes)?transport_routes:[]).filter(transportSafe);
  // Partner adapters are isolated. One provider failure must not blank valid
  // offers from another provider; especially, experience-partner errors cannot
  // suppress deterministic Omio transport cards.
  const resolved = await Promise.allSettled([
    resolveExperiencePartner('viator', safeNeeds, safeCity, ui_language || language, safeTripLanguage),
    resolveExperiencePartner('getyourguide', safeNeeds, safeCity, ui_language || language, safeTripLanguage),
    resolveOmioTransportOffers(trip_id, session.user_id, safeCity, safeUiLanguage, mobilityNeeds, mobilityRoutes),
    Promise.resolve(resolve12GoTransportOffers(safeCity,safeUiLanguage,partnerWorkspaceRouteNeeds(mobilityNeeds,mobilityRoutes,safeCity),bookawayDestinations)),
    Promise.resolve(resolveBookawayTransportOffers(safeCity,safeUiLanguage,partnerWorkspaceRouteNeeds(mobilityNeeds,mobilityRoutes,safeCity),bookawayDestinations)),
    Promise.resolve(resolveDiscoverCarsOffers(safeCity,safeUiLanguage,safeNeeds))
  ]);
  const labels=['viator','getyourguide','omio','12go','bookaway','discovercars'];
  const buckets=resolved.map((result,index)=>{
    if(result.status==='fulfilled')return Array.isArray(result.value)?result.value:[];
    console.warn(`[ITBMO PARTNER ISOLATION] ${labels[index]}`,result.reason?.message||result.reason);
    return [];
  });
  console.info('[ITBMO V187 PROVIDER ROUTES]',{city:safeCity,needs:safeNeeds.length,transport_routes:Array.isArray(transport_routes)?transport_routes.length:0,providers:Object.fromEntries(labels.map((label,index)=>[label,buckets[index].length]))});
  return { session, offers: rankOffers(buckets.flat()) };
}

export async function registerPartnerClick({ session_token, trip_id, offer_id, offer_token, placement }) {
  const session = await resolveSession(session_token).catch(() => null);
  let resolved = verifyPayload(offer_token);

  if (!resolved && offer_id) {
    const rows = await supabaseFetch(
      `/partner_offers?select=id,partner_id,target_url,enabled&${`id=eq.${encodeURIComponent(offer_id)}`}`
    );
    const offer = Array.isArray(rows) ? rows[0] || null : null;
    if (!offer?.enabled || !/^https:\/\//i.test(String(offer.target_url || ''))) {
      return { ok: false, code: 'OFFER_NOT_AVAILABLE' };
    }
    resolved = {
      offer_id: offer.id,
      partner_id: offer.partner_id,
      partner_slug: '',
      partner_name: '',
      url: offer.target_url,
      placement: clean(placement, 80),
      city: '',
      need_type: '',
      entity_name: '',
      travel_date: '',
      resolution_type: 'static',
      partner_locale: ''
    };
  }

  if (!resolved) return { ok: false, code: 'OFFER_NOT_AVAILABLE' };
  if (resolved.partner_slug && !hasRequiredAttribution(resolved.partner_slug, resolved.url)) {
    console.error('ITBMO partner attribution blocked before navigation', { partner: resolved.partner_slug });
    return { ok: false, code: 'PARTNER_ATTRIBUTION_INVALID' };
  }

  const clickId = crypto.randomUUID();
  // V158: click telemetry must never block a verified affiliate navigation.
  // Virtual adapters (Rise & Shield / 12Go / DiscoverCars) intentionally do not
  // require a travel_partners DB row, so partner_id/offer_id can be null. Older
  // partner_clicks schemas may reject those null FKs. The signed URL and required
  // attribution have already been verified above; therefore logging is best-effort.
  try {
    await supabaseFetch('/partner_clicks', {
      method: 'POST',
      body: JSON.stringify({
        click_id: clickId,
        partner_id: resolved.partner_id,
        offer_id: resolved.offer_id,
        user_id: session?.user_id || null,
        session_id: session?.id || null,
        trip_id: trip_id || null,
        placement: clean(resolved.placement || placement, 80),
        city: clean(resolved.city, 160) || null,
        need_type: clean(resolved.need_type, 80) || null,
        entity_name: clean(resolved.entity_name, 180) || null,
        travel_date: clean(resolved.travel_date, 40) || null,
        target_url: clean(resolved.url, 1500),
        resolution_type: clean(resolved.resolution_type, 40) || null
      })
    });
  } catch (error) {
    console.error('ITBMO partner click telemetry failed; navigation preserved', {
      partner: resolved.partner_slug || '',
      placement: clean(resolved.placement || placement, 80),
      code: error?.message || 'PARTNER_CLICK_TELEMETRY_FAILED'
    });
  }

  return {
    ok: true,
    click_id: clickId,
    url: resolved.url,
    partner_slug: resolved.partner_slug || null,
    partner_name: resolved.partner_name || null,
    need_type: resolved.need_type || null,
    entity_name: resolved.entity_name || null,
    travel_date: resolved.travel_date || null,
    partner_locale: resolved.partner_locale || null
  };
}
