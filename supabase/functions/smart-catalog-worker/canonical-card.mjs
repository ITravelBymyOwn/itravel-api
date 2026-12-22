// One canonical spot with per-language text only. Pilot representation; not a migration.
const lang=s=>typeof s==="string"&&/^[a-z]{2,3}(?:-[a-z0-9]{2,8}){0,2}$/.test(s);
export function addLanguageText(canonical,language,text){
 if(!canonical?.id||!lang(language)||typeof text?.name!=="string"||!text.name.trim()||typeof text?.description!=="string"||!text.description.trim()||!["source","template","validated_translation"].includes(text.evidence))throw Error("invalid_language_text");
 // Only the allowed localized fields are copied; photo, categories and planning remain shared.
 return {...canonical,translations:{...canonical.translations,[language]:{name:text.name,description:text.description,evidence:text.evidence}}};
}
export function photoObjectKey(sha256){
 if(typeof sha256!=="string"||!(/^[a-f0-9]{64}$/).test(sha256))throw Error("invalid_hash");
 return "catalog/photos/"+sha256+".webp";
}
export function languageCoverage(canonical,enabled){
 if(!Array.isArray(enabled)||enabled.some(x=>!lang(x))||new Set(enabled).size!==enabled.length)throw Error("invalid_registry");
 return enabled.map(language=>{const t=canonical?.translations?.[language];return {language,state:!t?.name||!t?.description?"missing":t.evidence==="validated_translation"?"validated_translation":t.evidence==="source"?"source_unvalidated":"template_unvalidated"};});
}
