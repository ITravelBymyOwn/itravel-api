import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import test from 'node:test';
import {runInNewContext} from 'node:vm';
import locales from '../public/assets/js/itbmo-locale.js';
import documentCopy from '../public/assets/js/itbmo-document-copy.js';

const authSource = await readFile(new URL('../public/assets/js/itbmo-planner-copy.js',import.meta.url),'utf8');
const window = {};
runInNewContext(authSource,{window});
const languages = ['de','fr','pt-BR','it'];

async function render(page, lang) {
  const result = {headers:new Map()};
  const res = {
    setHeader(k,v){ result.headers.set(k,v); },
    status(status){result.status=status;return this;},
    send(html){result.html=html;},
    end(){}
  };
  const {default:publicPage}=await import('../api/_lib/public-page.js?qa-env='+process.env.VERCEL_ENV);
  await publicPage({method:'GET',query:{page,lang}},res);
  return result;
}

test('Planner and confirmation pages accept additional language only in Preview', async () => {
  const current = process.env.VERCEL_ENV;
  try {
    for (const environment of ['production','preview']) {
      process.env.VERCEL_ENV = environment;
      for (const page of ['planner','auth-confirmed']) {
        for (const lang of languages) {
          const result = await render(page,lang);
          assert.equal(result.status,200);
          const draft = environment==='preview';
          assert.equal(result.html.includes('data-preview-planner-language>'),draft);
          assert.equal(result.html.includes('<html lang="'+lang+'"'),draft);
          assert.equal(result.headers.has('X-Robots-Tag'),draft);
        }
      }
    }
  } finally {
    if(current===undefined) delete process.env.VERCEL_ENV;
    else process.env.VERCEL_ENV=current;
  }
});

test('localized account text and document translations are available to their consumers', () => {
  const auth = window.ITBMOPlannerCopy;
  for (const lang of languages) {
    for (const key of ['create','signIn','passwordHint','callback_success','resetSent','guidedHeading','confirmationResend','confirmationChangeEmail']) assert.ok(auth.text(lang,key));
    assert.ok(auth.text(lang,'welcome',['Alex']).includes('Alex'));
    assert.ok(auth.text(lang,'promoTotal',['2.99']).includes('US$2.99'));
    assert.equal(locales.policyLink('refund',lang,{includeDraft:true}).href,'/refund-policy?lang='+lang);
    assert.equal(locales.policyLink('terms',lang,{includeDraft:true}).href,'/terms?lang='+lang);
    assert.equal(locales.policyLink('privacy',lang,{includeDraft:true}).href,'/privacy-cookies?lang='+lang);
    for (const key of ['tagline','departure','day','roundtrip','auroraNote','footer','mailSubject','mailClosing']) assert.ok(documentCopy.text(lang,key));
  }
  assert.equal(auth.text('en','title'),undefined);
  assert.equal(documentCopy.text('pt','day'),documentCopy.text('pt-BR','day'));
});

test('fixed routes use the itinerary language for resolver requests and deterministic notes', async () => {
  const source = await readFile(new URL('../public/planner.js', import.meta.url), 'utf8');
  const formatter = source.slice(source.indexOf('function _v3TransportLabel_'), source.indexOf('function _v3EnforceHardRouteFacts_'));
  const requester = source.slice(source.indexOf('async function _v71FetchRouteResolver_'), source.indexOf('// V282: Compare day-trip clocks'));
  const server = await readFile(new URL('../api/chat.js', import.meta.url), 'utf8');
  const resolver = server.slice(server.indexOf('if (mode === "route_resolver")'), server.indexOf('/* CITY NORMALIZATION'));
  const languageMap = server.slice(server.indexOf('const travelerLanguages'), server.indexOf('const client ='));
  let request, prompt;
  const transportLabels = {de:'Zug',fr:'Train',pt:'Trem',it:'Treno'};
  const proseLanguages = {de:'German',fr:'French',pt:'Brazilian Portuguese',it:'Italian'};
  for (const [lang, expectedMode] of Object.entries(transportLabels)) {
    const [modeLabel, notes, fetchRoutes] = runInNewContext(
      formatter+requester+'; [_v3TransportLabel_, _localizedFixedTransferNotes_, _v71FetchRouteResolver_]', {
        window:{ITBMODocumentCopy:documentCopy},
        _plannerOutputLang_:()=>lang,
        getLang:()=>'en',
        fetch:async (_, options)=>{
          request=JSON.parse(options.body);
          return {ok:true,json:async()=>({routes:[]})};
        }
      });
    assert.equal(modeLabel('train'), expectedMode);
    const arrival = {arrival:'11:45',destination:'Sintra'};
    assert.match(notes(arrival,'Expected arrival'), /11:45/);
    assert.match(notes(arrival,'Expected arrival'), /Sintra/);
    assert.equal(notes({route_resolution:{summary:'123'}},'Planning estimate'), '123 · '+documentCopy.text(lang,'routeEstimate'));
    const returnNote=notes({direction:'daytrip_return',origin:'Sintra',destination:'Lisboa',departure:'18:00',arrival:'19:15',route_resolution:{summary:'Outbound 08:00 and return 18:00'}},'Planning estimate');
    assert.match(returnNote,/Sintra.*Lisboa.*18:00.*19:15/);
    assert.doesNotMatch(returnNote,/Outbound|08:00|Planning estimate/);
    assert.ok(notes({transit_connection_boundary:true,arrival:'10:00'},'Transit').includes(documentCopy.text(lang,'routeUnconfirmed')));
    await fetchRoutes([{movement_id:'sample'}]);
    assert.equal(request.lang,lang);
    const runResolver = runInNewContext(languageMap+'; async (body, res) => { const {mode,lang}=body; '+resolver+'}',{
      locale:locales,
      PLANNER_MODEL:'test',
      _newUsageCollector_:()=>({}),
      _usagePayload_:()=>({}),
      callStructured:async messages=>{
        prompt=messages[0].content;
        return JSON.stringify({routes:[{movement_id:'sample'}]});
      }
    });
    const result=await runResolver(request,{status:()=>({json:value=>value})});
    assert.equal(result.ok,true);
    assert.match(prompt,new RegExp('alternative summary\\) in '+proseLanguages[lang]+'\\.'));
  }
});

test('checkout promotion errors and assistant entitlement are localized in the live Planner functions', async () => {
  const source=await readFile(new URL('../public/planner.js',import.meta.url),'utf8');
  const copy=source.slice(source.indexOf('function progressiveCheckoutCopy('),source.indexOf('function applyCommerceI18n()'));
  const info=source.slice(source.indexOf('function _infoChatCopy_()'),source.indexOf('function setInfoChatEntitlement('));
  const read=(ui,legacy,progressive=false)=>runInNewContext(copy+info+'; [_commerceCopy_(),_infoChatCopy_()]',{
    plannerUILanguage:()=>ui,
    getLang:()=>legacy,
    _canonicalTripStory_:()=>progressive?{progressiveJourney:{}}:null,
    plannerDraftCopy:(key,...args)=>window.ITBMOPlannerCopy.text(ui,key,args)
  });
  const [en]=read('en','en');
  const [es,esInfo]=read('es','es');
  assert.equal(es.promoErrors.PROMO_EXPIRED,'Este código ya venció.');
  assert.equal(esInfo.remaining(1),'1 consulta disponible');
  const codes=Object.keys(en.promoErrors);
  for(const lang of languages){
    const [checkout,assistant]=read(lang,'en');
    for (const code of codes) {
      assert.equal(checkout.promoErrors[code],window.ITBMOPlannerCopy.text(lang,code));
      assert.notEqual(checkout.promoErrors[code],en.promoErrors[code]);
    }
    assert.ok(assistant.remaining(1).startsWith('1 '));
    assert.ok(assistant.remaining(3).startsWith('3 '));
    assert.notEqual(assistant.locked,'Available after payment');
    const [progressive]=read(lang,'en',true);
    assert.notEqual(progressive.checkoutSub,checkout.checkoutSub);
    assert.notEqual(progressive.inc2,checkout.inc2);
    assert.ok(progressive.inc2.includes('10'));
  }
});

test('preferences use the Planner language for a new trip and preserve restored choices', async () => {
  const source=await readFile(new URL('../public/travel-model-v2.js',import.meta.url),'utf8');
  const localWindow={defaultTripLanguage:()=> 'Français'};
  runInNewContext(source,{window:localWindow,document:{documentElement:{lang:'fr'}}});
  const travel=localWindow.ITBMOTravelV2;
  const host={querySelector:()=>null,querySelectorAll:()=>[]};
  travel.renderPreferences(host,[]);
  assert.equal(travel.preferencesPayload().itinerary_language,'Français');
  assert.match(host.innerHTML,/<option selected>Français<\/option>/);
  travel.state.itineraryLanguage='Italiano';
  travel.renderPreferences(host,[]);
  assert.equal(travel.preferencesPayload().itinerary_language,'Italiano');
  assert.match(host.innerHTML,/<option selected>Italiano<\/option>/);
  localWindow.defaultTripLanguage=()=> 'Português (Brasil)';
  travel.state.itineraryLanguage='';
  travel.renderPreferences(host,[]);
  assert.match(host.innerHTML,/<option selected>Português \(Brasil\)<\/option>/);
});

test('Excel export writes localized sheets, headers, status cells and matching dropdowns', async () => {
  const source=await readFile(new URL('../public/planner.js',import.meta.url),'utf8');
  const start=source.indexOf('async function exportItineraryToXLSX(');
  const review=source.slice(source.indexOf('function _corridorExportReviewCopy_('),source.indexOf('function _appendCorridorReviewPdf_('));
  const code=review+source.slice(start,source.indexOf('async function _itbmoPdfLogoDataUrl_',start));
  class Row {
    constructor(values=[]){this.values=values;this.cells=new Map();}
    getCell(col){if(!this.cells.has(col)) this.cells.set(col,{});return this.cells.get(col);}
    eachCell(callback){this.values.forEach((_,index)=>callback(this.getCell(index+1),index+1));}
  }
  class Sheet {
    constructor(name){this.name=name;this.cells=new Map();this.rows=new Map();this.headerFooter={};this.properties={};}
    mergeCells(){}
    getCell(ref){if(!this.cells.has(ref)) this.cells.set(ref,{});return this.cells.get(ref);}
    getRow(i){if(!this.rows.has(i)) this.rows.set(i,new Row());return this.rows.get(i);}
    getColumn(){return {};}
    addRow(values){const row=new Row(values);this.rows.set(8,row);return row;}
  }
  const expected={
    es:['Resumen','Itinerario','Etapa','Estimado','Traslado'],
    en:['Summary','Itinerary','Stage','Estimated','Transfer'],
    de:['Übersicht','Reiseplan','Etappe','Geschätzt','Transfer'],
    fr:['Résumé','Itinéraire','Étape','Estimé','Trajet'],
    pt:['Resumo','Itinerário','Etapa','Estimado','Deslocamento'],
    it:['Riepilogo','Itinerario','Tappa','Stimato','Trasferimento']
  };
  for(const [language,want] of Object.entries(expected)){
    const sheets=[];
    class Workbook {
      xlsx={writeBuffer:async()=>[]};
      addWorksheet(name){const sheet=new Sheet(name);sheets.push(sheet);return sheet;}
    }
    const invoke=runInNewContext(code+';exportItineraryToXLSX',{
      window:{ExcelJS:{Workbook},ITBMODocumentCopy:documentCopy},
      document:{createElement:()=>({getContext:()=>null})},Blob,alert(){},
      itineraries:{},getDayDateLabel:()=>'',
      _exportPhysicalDestinationBlocks_:()=>[{destination:'Reykjavík',days:[{globalDay:1,date:'06/09/2027',rows:[{start:'09:00',end:'09:20',activity:'Test'}]}]}],
      _plannerOutputLang_:()=>language,_itbmoEnsureExcelExport_:async()=>{},_appendReturnJourneyToExportBlocks_:()=>{},
      _exportBlockType_:(_,base)=>base==='es'?'Traslado':'Transfer',
      _exportScheduleStatus_:(_,date,base)=>base==='es'?'Estimado':'Estimated',
      _excelColorForType_:()=>'',_excelItineraryRowHeight_:()=>24,parseDMY:()=>null,
      normalizeCellText:String,_v40VisibleTransportForRow_:()=>'',_v39VisibleDuration_:()=>'',trackITBMOEvent(){},
      _itbmoTripIdentityFilename_:(name,ext)=>name+'.'+ext
    });
    await invoke({download:false});
    assert.deepEqual(sheets.map(sheet=>sheet.name),want.slice(0,2));
    const [header,row]=[sheets[1].getRow(7),sheets[1].getRow(8)];
    assert.equal(header.values.length,15);
    assert.equal(header.values[0],want[2]);
    assert.equal(row.values[8],want[3]);
    assert.equal(row.values[10],want[4]);
    assert.ok(row.getCell(9).dataValidation.formulae[0].includes(want[3]));
  }
});

test('guided route headings and route options follow the Preview language without changing submitted values', async () => {
  const source=await readFile(new URL('../public/planner.js',import.meta.url),'utf8');
  const routeHelper=source.slice(source.indexOf('function routeCopy('),source.indexOf('function defaultTripLanguage('));
  const options=source.slice(source.indexOf('function _tripStoryTransportOptions_('),source.indexOf('function _tripStoryCurrent_('));
  const build=source.slice(source.indexOf('function openTripStoryBuilder('),source.indexOf('function _routeResolvedPrincipalMode_('));
  const englishKeys=[...build.matchAll(/routeCopy\('(?:\\.|[^'\\])*','((?:\\.|[^'\\])*)'\)/g)].map(m=>m[1]);
  assert.ok(new Set(englishKeys).size>115);
  const expected={
    es:['¿Quiénes viajan?','Selecciona una hora','Tren'],
    en:['Who is traveling?','Select a time','Train'],
    de:['Wer reist mit?','Uhrzeit wählen','Zug'],
    fr:['Qui voyage ?','Sélectionnez une heure','Train'],
    'pt-BR':['Quem vai viajar?','Selecione um horário','Trem'],
    it:['Chi viaggia?','Seleziona un orario','Treno']
  };
  for(const [language,[heading,prompt,train]] of Object.entries(expected)){
    const result=runInNewContext(routeHelper+options+`
      [routeCopy('¿Quiénes viajan?','Who is traveling?'),_tripStoryRequiredTimeOptions_('09:00'),_tripStoryTransportOptions_('train')]`,{
      window,plannerUILanguage:()=>language,getLang:()=>language==='es'?'es':'en'
    });
    assert.equal(result[0],heading);
    assert.ok(result[1].includes(prompt));
    assert.match(result[1],/<option value="09:00" selected>09:00<\/option>/);
    assert.ok(result[2].includes(`<option value="train" selected>${train}</option>`));
  }
  for(const lang of languages){
    for(const key of englishKeys) assert.ok(window.ITBMOPlannerCopy.routeText(lang,key),`${lang}: ${key}`);
    const name='Reykjavík';
    const rendered=window.ITBMOPlannerCopy.routeText(lang,'Time to start exploring {0}',[name]);
    assert.ok(rendered.includes(name));
    assert.ok(!rendered.includes('{0}'));
  }
});

test('guided route validation preserves language-independent navigation to the affected field', async () => {
  const code=await readFile(new URL('../public/planner.js',import.meta.url),'utf8');
  const helper=code.slice(code.indexOf('function routeCopy('),code.indexOf('function defaultTripLanguage('));
  const validation=code.slice(code.indexOf('function _tripStoryDurationChangeCheck_('),code.indexOf('function _tripStoryShowIssues_('));
  const countries=[
    ['es','Selecciona un país válido de la lista.','Indica a partir de qué hora puedes salir.'],
    ['en','Select a valid country from the list.','Tell us from what time you can leave.'],
    ['de','Wähle ein gültiges Land aus der Liste.','Gib an, ab wann du aufbrechen kannst.'],
    ['fr','Sélectionnez un pays valide dans la liste.','Indiquez à partir de quelle heure vous pouvez partir.'],
    ['it','Seleziona un Paese valido dall’elenco.','Indica da quale ora puoi partire.'],
    ['pt-BR','Selecione um país válido na lista.','Informe a partir de que horário pode sair.']
  ];
  for(const [language,countryMessage,timePrefix] of countries){
    const [validate,target]=runInNewContext(helper+validation+';[_tripStoryValidate_,_v277IssueTarget_]',{
      window,plannerUILanguage:()=>language,getLang:()=>language==='es'?'es':'en',
      _tripStoryEffectiveDates_:()=>new Set(['2027-09-06','2027-09-07']),
      _tripStoryStayEnd_:stay=>stay.startDate,_tripStoryAddDays_:()=> '2027-09-07',
      _tripStoryDMY_:date=>date,MAX_TRIP_STORY_DAYS:30
    });
    const issues=validate({ended:true,stays:[
      {countryCode:'',place:'Reykjavík',startDate:'2027-09-06',perDay:[{start:'18:00',end:'09:00'}],dayTrips:[]},
      {countryCode:'IS',place:'Vík',startDate:'2027-09-07',perDay:[],dayTrips:[]}
    ]});
    assert.equal(issues.find(issue=>issue.code==='COUNTRY').message,countryMessage);
    assert.equal(issues.filter(issue=>issue.code==='MOVE_TIME_REQUIRED').length,1);
    const time=issues.find(issue=>issue.code==='MOVE_TIME_REQUIRED');
    const date=issues.find(issue=>issue.code==='MOVE_DATE_REQUIRED');
    assert.ok(time.message.startsWith(timePrefix));
    assert.equal(target(time).selector,'[data-move="departureTime"]');
    assert.equal(target(date).selector,'[data-move="departureDate"]');
    assert.equal(target(time).index,1);
    assert.match(issues.find(issue=>issue.code==='DAY_HOURS').message,/18:00.*09:00/);
    assert.ok(issues.every(issue=>!issue.message.includes('{0}')));
  }
});

test('signed-in trip labels and saved preferences follow the interface locale', async () => {
  const planner = await readFile(new URL('../public/planner.js', import.meta.url), 'utf8');
  const model = await readFile(new URL('../public/travel-model-v2.js', import.meta.url), 'utf8');
  const journey = planner.slice(planner.indexOf('function _journeyPendingCopy_('), planner.indexOf('function _journeyApplyCopy_()'));
  const expected = {
    es:['Mis viajes','Naturaleza','Guardar preferencias'],
    en:['My trips','Nature','Save preferences'],
    de:['Meine Reisen','Natur','Vorlieben speichern'],
    fr:['Mes voyages','Nature','Enregistrer les préférences'],
    'pt-BR':['Minhas viagens','Natureza','Salvar preferências'],
    it:['I miei viaggi','Natura','Salva le preferenze']
  };
  for(const [lang,[myTrips,interest,save]] of Object.entries(expected)){
    const routeMessage=(es,en,...args)=>window.ITBMOPlannerCopy.routeText(lang,en,args)
      ?? (lang==='es'?es:en).replace(/\{(\d+)\}/g,(_,index)=>args[index]);
    const copy=runInNewContext(journey+'; _journeyCopy_()', {routeCopy:routeMessage,routeMessage,plannerUILanguage:()=>lang});
    assert.equal(copy.myTrips,myTrips);
    assert.ok(copy.copy.length>20);
    if(lang!=='en')assert.notEqual(copy.copy,'Resume pending trips or open and download your generated itineraries.');
    assert.match(copy.tripCount(2), /2/);
    assert.equal(routeMessage('Guardar preferencias','Save preferences'),save);
    const modelWindow={ITBMOPlannerCopy:window.ITBMOPlannerCopy};
    runInNewContext(model,{window:modelWindow,document:{documentElement:{lang}}});
    const engine=modelWindow.ITBMOTravelV2;
    const host={querySelector:()=>null,querySelectorAll:()=>[]};
    const destinations=[{city:'Reykjavík',country:'Iceland',days:3}];
    engine.renderPreferences(host,destinations);
    engine.state.preferences.places.reykjavík.interests=['Naturaleza'];
    engine.renderPreferences(host,destinations);
    assert.ok(host.innerHTML.includes('♡ '+interest));
    assert.equal(engine.preferencesPayload().places.reykjavík.interests[0],'Naturaleza');
  }
});

test('Info Chat sends the interface language and localizes rejected requests without decrementing quota', async () => {
  const planner = await readFile(new URL('../public/planner.js', import.meta.url), 'utf8');
  const start = planner.indexOf('async function callInfoAgent(');
  const info = planner.slice(start,planner.indexOf('\n}',start)+2);
  const headings = {
    es:'Esta consulta está fuera de tu viaje',
    en:'This question is outside your trip',
    de:'Diese Frage liegt außerhalb deiner Reise',
    fr:'Cette question sort du cadre de votre voyage',
    'pt-BR':'Esta pergunta foge do roteiro da viagem',
    it:'Questa domanda esula dal tuo viaggio'
  };
  for(const [lang,title] of Object.entries(headings)){
    const routeMessage=(es,en,...args)=>window.ITBMOPlannerCopy.routeText(lang,en,args)
      ?? (lang==='es'?es:en).replace(/\{(\d+)\}/g,(_,index)=>args[index]);
    const result=await runInNewContext(info+'; callInfoAgent("Tokyo?")',{
      AbortController,setTimeout,clearTimeout,
      infoSession:[],infoChatQueriesRemaining:7,infoChatRequestInFlight:false,
      currentTripId:'test-trip',MODEL:'test-model',API_URL:'/api/chat',
      setInfoChatBusy(){},getStoredSessionToken:()=> 'test-session',buildIntake:()=> '',
      plannerUILanguage:()=>lang,routeCopy:routeMessage,routeMessage,_infoCityListText_:cities=>cities.join(', '),
      fetch:async (_url,options)=>{
        assert.equal(JSON.parse(options.body).language,lang);
        return {json:async()=>({code:'INFO_CHAT_OUT_OF_SCOPE',allowed_cities:['Reykjavík'],out_of_scope_locations:['Tokyo'],info_chat_remaining:7})};
      }
    });
    assert.equal(result.notice.title,title);
    assert.match(result.notice.message,/Reykjavík/);
    assert.match(result.notice.message,/Tokyo/);
    assert.equal(result.remaining,7);
  }
});

test('workspace preserves the selected language through entry and refresh', async () => {
  const source=await readFile(new URL('../public/trip-workspace.js',import.meta.url),'utf8');
  const workspace=source.slice(source.indexOf('const copy={'),source.indexOf('function normalizeTripLanguage'));
  const names={es:'Todas las ciudades',en:'All cities',de:'Alle Städte',fr:'Toutes les villes','pt-BR':'Todas as cidades',it:'Tutte le città'};
  for(const [requestedLang,name] of Object.entries(names)){
    const result=runInNewContext(workspace+`;setWorkspaceLanguage('en');setWorkspaceLanguage('es'); [uiLang,t.all,Object.keys(copy.en).filter(key=>!t[key])]`,{requestedLang});
    assert.equal(result[0],requestedLang);
    assert.equal(result[1],name);
    assert.equal(result[2].length,0);
  }
});

test('Info Chat groups reply sections and escapes markup supplied by messages', async () => {
  const planner = await readFile(new URL('../public/planner.js', import.meta.url), 'utf8');
  const start = planner.indexOf('function renderInfoChatAnswer(');
  const end = planner.indexOf('function infoChatMsg(',start);
  const escapeStart=planner.indexOf('function _tripStoryEsc_(');
  const escapeEnd=planner.indexOf('\n',escapeStart);
  const render=runInNewContext(planner.slice(escapeStart,escapeEnd)+planner.slice(start,end)+'; renderInfoChatAnswer');
  const html=render('Commencez à **Reykjavík**.\n\n### Parcours\n1. Port\n2. Centre\n\n- À pied\n- En bus\n\n<script>alert(1)</script>');
  assert.equal(html,'<p>Commencez à <strong>Reykjavík</strong>.</p><h4>Parcours</h4><ol><li>Port</li><li>Centre</li></ol><ul><li>À pied</li><li>En bus</li></ul><p>&lt;script&gt;alert(1)&lt;/script&gt;</p>');
  assert.equal(render('Réponse courte.'),'<p>Réponse courte.</p>');
  assert.equal(render('1. Terrazza\n\n2. Cortili\n\n3. Croce Alta'),'<ol><li>Terrazza</li><li>Cortili</li><li>Croce Alta</li></ol>');
});

test('Workspace keeps transport dates machine-readable while formatting dates for travelers',async ()=>{
  const source=await readFile(new URL('../public/trip-workspace.js',import.meta.url),'utf8');
  const render=source.slice(source.indexOf('function routeDate('),source.indexOf('// V204: presentation-only'));
  const [machine,display]=runInNewContext(render+'; [routeDate(new Date(2027,8,6)),fmt(new Date(2027,8,6))]',{uiLang:'fr'});
  assert.equal(machine,'2027-09-06');
  assert.match(display,/6 sept/);
  assert.doesNotMatch(source,/travel_date:[^\n,]+fmt\(/);
});

test('completion and download screens have complete locale copy, including asynchronous receipt status',async ()=>{
  const source=await readFile(new URL('../public/planner.js',import.meta.url),'utf8');
  const screen=source.slice(source.indexOf('function showPostDownloadWorkspaceGuide('),source.indexOf('function bindExportListeners('));
  const keys=Array.from(screen.matchAll(/routeCopy\('[^']*','([^']*)'\)/g),match=>match[1]);
  assert.ok(keys.includes('Your itinerary is ready and saved.'));
  assert.ok(keys.includes('Receipt unavailable'));
  for(const locale of ['de','fr','it','pt-BR']){
    for(const key of keys) assert.ok(window.ITBMOPlannerCopy.routeText(locale,key),locale+': '+key);
  }
  const transport=source.slice(source.indexOf('function _fixedTransferActivityLabel_('),source.indexOf('function _plannerOutputLang_('));
  const title=(output)=>runInNewContext(transport+'; _fixedTransferActivityLabel_("Nara","Kyoto")',{
    window,_plannerOutputLang_:()=>output
  });
  assert.equal(title('de'),'Transfer von Nara nach Kyoto');
  assert.equal(title('pt'),'Traslado de Nara a Kyoto');
});

test('personalization keeps the Info Chat invitation in the selected language', async () => {
  const source=await readFile(new URL('../public/planner-v298.js',import.meta.url),'utf8');
  const code=source.slice(source.indexOf('function enhanceChat'),source.indexOf('const nativeFetch'));
  const auth=window.ITBMOPlannerCopy;
  for (const lang of languages) {
    const labels=['kicker','title','subtitle','action'];
    const elements=Object.fromEntries(labels.map(label=>[label,{textContent:''}]));
    const button={
      dataset:{},
      querySelector:selector=>elements[selector.replace('.v277-chat-','')],
      prepend:kicker=>{elements.kicker=kicker;}
    };
    runInNewContext(code+'; enhanceChat();',{
      document:{querySelector:()=>button,createElement:()=>({})},
      routeCopy:(_,english)=>auth.routeText(lang,english)??english
    });
    const english=['✦ INCLUDED WITH YOUR TRIP','Info Chat is ready','Ask about areas, transport, weather, food or any useful information before personalizing your journey.','Ask now →'];
    for (const [i,label] of labels.entries()) {
      assert.equal(elements[label].textContent,auth.routeText(lang,english[i]));
      assert.notEqual(elements[label].textContent,english[i]);
    }
  }
});

test('Planner support and email controls, labels and delivery feedback follow the selected language', async () => {
  const source=await readFile(new URL('../public/planner.js',import.meta.url),'utf8');
  const functions=[
    ['function progressiveCheckoutCopy(','function openSupportModal()'],
    ['function renderDomesticTaxNote()','function renderCheckoutProvider()'],
    ['const emailSendCopy=','function setEmailDeliveryStatus(']
  ].map(([start,end])=>source.slice(source.indexOf(start),source.indexOf(end))).join('\n');
  for(const lang of languages){
    const nodes=new Map();
    const qs=selector=>{
      if(!nodes.has(selector))nodes.set(selector,{style:{},setAttribute(name,value){this[name]=value;}});
      return nodes.get(selector);
    };
    const options=['itinerary','payment','account','other'].map(value=>({value}));
    const feedback=runInNewContext(functions+'; applyCommerceI18n(); emailSendCopy();',{
      qs,getLang:()=> 'en',plannerUILanguage:()=>lang,_canonicalTripStory_:()=>null,
      plannerDraftCopy:(key,...args)=>window.ITBMOPlannerCopy.text(lang,key,args),
      routeCopy:(_,english)=>window.ITBMOPlannerCopy.routeText(lang,english,[]) ?? english,
      ITBMO_COMMERCE_CONFIG:{support:{enabled:true},tilopay:{enabled:false},paypal:{enabled:false}},
      commerceServerConfig:null,activePromoReservation:null,window:{},$supportCategory:{options},
      $itineraryEmailClose:qs('#itinerary-email-close'),
      ...Object.fromEntries(['checkoutPromoLabel','checkoutPromoInput','checkoutPromoApply','checkoutPromoSummary','needHelp','checkoutPreviewContinue','checkoutTilopay','checkoutPayPalFallback'].map(key=>['$'+key,null]))
    });
    const translated=original=>window.ITBMOPlannerCopy.routeText(lang,original,[]);
    for(const [selector,original] of [
      ['#support-category-label','Help topic'],
      ['#itinerary-email-title','Email my trip'],
      ['#itinerary-email-receipt','✓ PDF · Receipt']
    ]){
      assert.ok(translated(original));
      assert.equal(qs(selector).textContent,translated(original));
    }
    assert.deepEqual(options.map(option=>option.textContent),['Itinerary generation issues','Payments and refunds','Account assistance','Other'].map(translated));
    assert.equal(qs('#itinerary-email-close')['aria-label'],translated('Close'));
    for(const [key,english] of [['preparing','Preparing your three files…'],['sent','✓ Email sent. Please also check spam or promotions.']]){
      assert.ok(translated(english));
      assert.equal(feedback[key],translated(english));
    }
  }
});

test('Info Chat welcomes travelers using the city names shown in their route', async () => {
  const source=await readFile(new URL('../public/planner.js',import.meta.url),'utf8');
  const display=source.slice(source.indexOf('function _infoCityListText_('),source.indexOf('function applyInfoChatLanguage('));
  const options={
    _infoAllowedCities_:()=>['Lisbon','Lisbona','Sintra'],
    _canonicalTripStory_:()=>({stays:[{place:'Lisbona',dayTrips:[{place:'Sintra'}]}]}),
    plannerUILanguage:()=> 'it'
  };
  assert.equal(runInNewContext(display+'; _infoCityListText_()',options),'Lisbona e Sintra');
  assert.equal(runInNewContext(display+"; _infoCityListText_(['Porto'])",options),'Porto');
});

test('Resolver keeps canonical transport codes even when a localized model names its modes', async () => {
  const source=await readFile(new URL('../public/planner.js',import.meta.url),'utf8');
  const fn=source.slice(source.indexOf('function _routeResolvedPrincipalMode_('),source.indexOf('/* =========================================================',source.indexOf('function _routeResolvedPrincipalMode_(')));
  const principal=runInNewContext(fn+'; _routeResolvedPrincipalMode_', {});
  for(const mode of ['train','trem de alta velocidade','Zug','treno','tren']){
    assert.equal(principal([{direction:'return',mode,commerce_eligible:true,estimated_minutes:40}], 'return'),'train');
  }
  assert.equal(principal([{direction:'outbound',mode:'ônibus',commerce_eligible:true}], 'outbound'),'bus');
  assert.equal(principal([], 'return','Flugzeug'),'plane');
  assert.equal(principal([], 'return','traghetto'),'ferry');
});

