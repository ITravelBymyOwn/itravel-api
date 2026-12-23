import {extractBargelloHours,extractCapitoliniHours,reviewedRobots} from "./official-facts.mjs";
import {extractOrsanSeptemberNotice,extractOrsanItalianVenue,extractOrsanMinistry} from "./visit-facts.mjs";
export const BINDINGS=Object.freeze([
 {cityId:"IT-florence",cardId:"q860816",operator:"musei_del_bargello",qid:"Q860816",expectedName:"Orsanmichele",website:"https://bargellomusei.it/en/museum/orsanmichele/",sourceUrl:"https://bargellomusei.it/en/museum/orsanmichele/",adapter:"bargello_weekly_hours_v1",extract:extractBargelloHours},
 {cityId:"IT-rome",cardId:"q333906",operator:"roma_capitale_musei",qid:"Q333906",expectedName:"Musei Capitolini",website:"https://museicapitolini.org/",sourceUrl:"https://www.museicapitolini.org/en/informazioni_pratiche/orari_e_indirizzi/musei_capitolini",adapter:"capitolini_hours_v1",extract:extractCapitoliniHours},
 {cityId:"IT-florence",cardId:"q860816",operator:"musei_del_bargello",qid:"Q860816",expectedName:"Orsanmichele",website:"https://bargellomusei.it/en/museum/orsanmichele/",sourceUrl:"https://bargellomusei.it/nuovi-regolamenti-per-la-visita-ai-nostri-musei/",adapter:"bargello_september_notice_v1",extract:extractOrsanSeptemberNotice},
 {cityId:"IT-florence",cardId:"q860816",operator:"musei_del_bargello",qid:"Q860816",expectedName:"Orsanmichele",website:"https://bargellomusei.it/en/museum/orsanmichele/",sourceUrl:"https://bargellomusei.it/musei/orsanmichele/",adapter:"bargello_italian_venue_v1",extract:extractOrsanItalianVenue},
 {cityId:"IT-florence",cardId:"q860816",operator:"musei_del_bargello",qid:"Q860816",expectedName:"Orsanmichele",website:"https://bargellomusei.it/en/museum/orsanmichele/",sourceUrl:"https://cultura.gov.it/luogo/musei-del-bargello-chiesa-e-museo-di-orsanmichele",adapter:"italy_ministry_orsan_v1",extract:extractOrsanMinistry},
].map(Object.freeze));
export function bindingMatches(binding,card){return card?.id===binding.cardId&&card?.planningDraft?.identity?.qid===binding.qid&&card?.planningDraft?.identity?.locationStatus==="source_supported"&&card?.officialWebsite===binding.website;}
export function robotsUrl(binding){return new URL("/robots.txt",binding.sourceUrl).href;}
export function isApprovedUrl(url){return BINDINGS.some(b=>url===b.sourceUrl||url===robotsUrl(b));}
export function isEligibleObservation(old,day,now){return !old.some(x=>x.observed_day===day)&&!(old[0]?.state==="source_evidence"&&Date.parse(old[0].valid_until)>now)&&!(old.length===3&&old.every(x=>x.state!=="source_evidence"));}
export function reviewedSourceRobots(binding,robots){return reviewedRobots(robots,new URL(binding.sourceUrl).pathname);}

