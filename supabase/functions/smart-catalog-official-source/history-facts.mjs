// Fact-only source-specific adapters. Do not retain source prose or infer chronology.
// These rules are intentionally narrow; new venue structures require reviewed bindings.
const bindings = {
  'https://bargellomusei.it/musei/orsanmichele/': ['Q860816','Orsanmichele | Musei del Bargello','it'],
  'https://bargellomusei.it/en/museum/orsanmichele/': ['Q860816','Orsanmichele | Musei del Bargello','en'],
  'https://cultura.gov.it/luogo/musei-del-bargello-chiesa-e-museo-di-orsanmichele': ['Q860816','Chiesa e Museo di Orsanmichele - Ministero della cultura','min']
};
const text = s => s.replace(/<[^>]*>/g,' ').replace(/&nbsp;|&#160;/gi,' ').replace(/&rsquo;|&#8217;/gi,'’').replace(/\s+/g,' ').trim();
function blocks(html) {
  const clean=html.replace(/<(script|style|nav|footer|aside)\b[^>]*>[\s\S]*?<\/\1\s*>/gi,' ');
  return [...clean.matchAll(/<p\b[^>]*>([\s\S]{1,6000}?)<\/p\s*>/gi)].map(x=>text(x[1]));
}
const matches=(ps,patterns)=>ps.some(p=>patterns.every(re=>re.test(p)));
export function extractHistoryFacts(html,binding) {
  if(typeof html!=='string'||!html.length||html.length>1_000_000)return {};
  const contract=bindings[binding?.sourceUrl];
  if(!contract||binding.qid!==contract[0]||text(html.match(/<title\b[^>]*>([\s\S]*?)<\/title>/i)?.[1]||'')!==contract[1])return {};
  const ps=blocks(html),fields={};
  if(contract[2]==='it'){
    if(matches(ps,[/\b(?:fu (?:poi )?trasformato in chiesa|frutto della trasformazione dell[’']originaria loggia)\b/i,/mercato (?:e il deposito )?del grano/i])&&!matches(ps,[/non fu (?:poi )?trasformato in chiesa/i]))fields.formerGrainMarket=true;
    if(matches(ps,[/opere originali[^.]{0,180}museo/i,/scultura[^.]{0,140}Rinascimento/i]))fields.renaissanceSculptureMuseum=true;
    const absentAccess=matches(ps,[/non è dotato di dispositivi[^.]{0,100}disabilità motorie/i]);
    const positiveAccess=matches(ps,[/(?<!non )(?:è dotato di dispositivi|dispone di dispositivi)[^.]{0,100}disabilità motorie/i]);
    if(absentAccess&&!positiveAccess)fields.mobilityAccessFacilities=false;
    const absentRestrooms=matches(ps,[/non è provvisto di servizi igienici/i]);
    const positiveRestrooms=matches(ps,[/(?<!non )(?:è provvisto di|dispone di) servizi igienici/i]);
    if(absentRestrooms&&!positiveRestrooms)fields.restrooms=false;
  }else if(contract[2]==='en'){
    if(matches(ps,[/oratory/i,/original loggia of the grain market/i]))fields.formerGrainMarket=true;
    if(matches(ps,[/original works[^.]{0,150}museum/i,/Renaissance sculpture/i]))fields.renaissanceSculptureMuseum=true;
    if(matches(ps,[/museum does not have facilities for disabled access/i])&&!matches(ps,[/museum (?:has|is equipped with) facilities for disabled access/i]))fields.mobilityAccessFacilities=false;
    if(matches(ps,[/museum does not have restrooms/i])&&!matches(ps,[/museum (?:has|is equipped with) restrooms/i]))fields.restrooms=false;
  }else if(contract[2]==='min'){
    if(matches(ps,[/statue originali esposte nel Museo/i,/scultori del Rinascimento fiorentino/i]))fields.renaissanceSculptureMuseum=true;
  }
  return fields;
}
