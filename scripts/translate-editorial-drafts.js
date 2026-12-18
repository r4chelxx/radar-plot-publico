#!/usr/bin/env node
'use strict';
// Translate public prose only. Source evidence, names, links and machine checks
// remain untouched. Failed translations leave the original draft intact.
const fs=require('node:fs'),crypto=require('node:crypto');
const digest=value=>crypto.createHash('sha256').update(String(value)).digest('hex');
const prose={opportunities:['summary','desc','scope','deadlineStatus'],datasets:['description','coverage','limitations'],tools:['desc']};
const protectedTokens=value=>[...String(value).matchAll(/https?:\/\/[^\s]+|\b\d+(?:[.,:/-]\d+)*(?:st|nd|rd|th)?\b/gi)].map(m=>/^https?:/i.test(m[0])?'url:'+m[0]:'number:'+m[0].replace(/(?:st|nd|rd|th)$/i,'')).sort();
// Permit changes to the thousands separator for explicitly marked US dollar
// amounts when translating English to Portuguese. Keep the currency and value.
function normalizeUsdGroups(value,separator){
 const grouping=separator==='.'?'\\.':',';
 const currency=String.raw`(?<![A-Z])(?:US\$|\$|\bUSD)\s*`;
 return String(value).replace(new RegExp(currency+`(\\d{1,3}(?:${grouping}\\d{3})+)\\b(?![.,]\\d)`,'gi'),
  (_,amount)=>'USD '+amount.split(separator).join(''));
}
function factsPreserved(source,translation,detected){
 const same=(a,b,includeCurrency=false)=>{
  const tokens=value=>includeCurrency?[
   ...protectedTokens(value),
   ...Array.from(String(value).matchAll(/(?<![A-Z])(?:US\$|\$|\bUSD)\s*(\d+(?:[.,]\d+)*)/gi),match=>'usd:'+match[1]).sort(),
  ]:protectedTokens(value);
  return JSON.stringify(tokens(a))===JSON.stringify(tokens(b));
 };
 if(same(source,translation,true))return true;
 return /^en(?:-|$)/.test(detected)&&same(normalizeUsdGroups(source,','),normalizeUsdGroups(translation,'.'),true);
}
function explicitlyPortuguese(value){
 const text=String(value||'');
 const markers=text.match(/\b(?:uma|um|dos|das|pelo|pela|para|dados|ferramenta|mapas|p[uú]blicos?|jornalistas|brasil|permite|oferece|est[aá]|at[eé]|inscri[cç][oõ]es|projetos|reportagem|reportagens|produ[cç][aã]o|jornal[ií]stic[oa]s?|reda[cç][oõ]es|qualquer|conforme|prazo|cobertura|licen[cç]a|an[aá]lise|pesquisa|ou|com|entre)\b/giu)||[];
 const foreign=/\b(?:the|and|with|until|available|journalists|fellowship|deadline|application|enables|allows|les|une|avec|del|los|convocatoria|inscripciones|solicitud|personas|periodistas|pueden)\b/i;
 return !foreign.test(text)&&(new Set(markers.map(word=>word.toLowerCase())).size>=3||
  /^(?:prazo oficial|inscri[cç][oõ]es at[eé]|prazo at[eé]|prazo confirmado na fonte consultada|fluxo cont[ií]nuo confirmado na chamada)(?:[\s;.]|$)/i.test(text));
}

function needsService(draft, publishedIds, now) {
 if(draft.record&&draft.review?.reviewPolicyVersion!=='radar-evidence-v1')return false;
 const id=String(draft.category||'')+':'+String(draft.record?.id||draft.recordDraft?.id||draft.id||'');
 const checkedAt=Date.parse(draft.review?.checkedAt||draft.source?.checkedAt||'');
 const age=now.valueOf()-checkedAt;
 return !publishedIds.has(id)||(Number.isFinite(age)&&age>=0&&age<=86400000);
}

function recordFields(draft) {
 const record=draft.recordDraft||draft.record||{};
 return (prose[draft.category]||[]).filter(field=>typeof record[field]==='string'&&record[field].trim());
}
function alreadyTranslated(draft,field,value) {
 const prior=draft.translation;
 return prior?.status==='translated'&&prior.target==='pt'&&prior.outputHashes?.[field]===digest(value)&&prior.sourceHashes?.[field];
}
function requiringTranslation(input,publishedIds=new Set(),now=new Date()) {
 return (input.drafts||input.approved||[]).some(draft=>{
  if(!needsService(draft,publishedIds,now))return false;
  const record=draft.recordDraft||draft.record||{};
  return recordFields(draft).some(field=>!alreadyTranslated(draft,field,record[field])&&!explicitlyPortuguese(record[field]));
 });
}
async function translateDrafts(input,{endpoint,apiKey='',request=fetch,timeout=12000,publishedIds=new Set(),now=new Date(),deferWhenUnavailable=false}={}){
 const drafts=structuredClone(input),summary={translated:0,unchanged:0,failed:0,unconfigured:!endpoint,skippedPublished:0,failures:[]};
 if(!endpoint&&!deferWhenUnavailable)return {drafts,summary};
 const base=endpoint?new URL(endpoint):null;
 if(base&&base.protocol!=='https:' && !(base.protocol==='http:'&&['localhost','127.0.0.1','::1','[::1]'].includes(base.hostname)))throw Error('Translation endpoint must use HTTPS or local HTTP');
 const target=base?new URL('translate',base.href.endsWith('/')?base.href:base.href+'/'):null;
 const items=Array.isArray(drafts.drafts)?drafts.drafts:Array.isArray(drafts.approved)?drafts.approved:[];
 for(const draft of items){
  if(draft.record && draft.review?.reviewPolicyVersion!=='radar-evidence-v1')continue;
  if(!needsService(draft,publishedIds,now)){summary.skippedPublished++;continue;}
  const original=draft.recordDraft||draft.record||{}, proposed={...original},sourceHashes={},outputHashes={};let changed=false,activeField='';
  try{
   for(const field of recordFields(draft)){
    activeField=field;
    const value=original[field];if(typeof value!=='string'||!value.trim())continue;
    const prior=draft.translation;
    if(alreadyTranslated(draft,field,value)){sourceHashes[field]=prior.sourceHashes[field];outputHashes[field]=prior.outputHashes[field];continue;}
    if(explicitlyPortuguese(value))continue;
    if(!target)throw Error('translation service unavailable; public language needs verification');
    const res=await request(target,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({q:value,source:'auto',target:'pt',format:'text',...(apiKey?{api_key:apiKey}:{})}),signal:AbortSignal.timeout(timeout)});
    if(!res.ok)throw Error('translation HTTP '+res.status);
    const json=await res.json(),translation=json.translatedText,detected=String(json.detectedLanguage?.language||'').toLowerCase();
    if(typeof translation!=='string'||!translation.trim())throw Error('empty translation');
    if(!detected)throw Error('source language not detected');
    if(Number.isFinite(json.detectedLanguage?.confidence)&&json.detectedLanguage.confidence<70)throw Error('source language detection confidence too low');
    if(/^pt(?:-|$)/.test(detected))continue;
    if(detected&&!/^pt(?:-|$)/.test(detected)&&translation.trim()===value.trim())throw Error('foreign text returned unchanged');
    if(!factsPreserved(value,translation,detected))throw Error('numbers or URLs changed');
    proposed[field]=translation;sourceHashes[field]=digest(value);outputHashes[field]=digest(translation);changed ||= translation!==value;
   }
   if(draft.recordDraft)draft.recordDraft=proposed;else draft.record=proposed;
   draft.translation={status:changed||Object.keys(outputHashes).length?'translated':'unchanged',target:'pt',provider:'configured LibreTranslate-compatible endpoint',sourceHashes,outputHashes};
   summary[changed?'translated':'unchanged']++;
  }catch(error){
   draft.translation={status:'needs_review',target:'pt',field:activeField,reason:String(error.message||error).slice(0,160)};
   summary.failed++;summary.failures.push({id:draft.record?.id||draft.recordDraft?.id||draft.id,category:draft.category,field:activeField,reason:draft.translation.reason});
  }
 }
 return {drafts,summary};
}
function publishedCatalogIds(){
 const vm=require('node:vm'),context={window:{RADAR_PARTS:{}}},ids=new Set();vm.createContext(context);
 for(const category of ['opportunities','datasets','tools']){const path=category==='opportunities'&&fs.existsSync('data/public-opportunities.js')?'data/public-opportunities.js':'data/'+category+'.js';if(!fs.existsSync(path))continue;
  vm.runInContext(fs.readFileSync(path,'utf8'),context,{filename:path});
  for(const record of context.window.RADAR_PARTS[category]||[])if(record.id)ids.add(category+':'+record.id);
 }
 return ids;
}
if(require.main===module){
 const [file,mode]=process.argv.slice(2);
 if(!file)throw Error('Usage: translate-editorial-drafts.js DRAFTS [--plan|--defer-without-service]');
 const input=JSON.parse(fs.readFileSync(file,'utf8'));
 const publishedIds=publishedCatalogIds();
 if(mode==='--plan'){
  const required=requiringTranslation(input,publishedIds);
  if(process.env.GITHUB_OUTPUT)fs.appendFileSync(process.env.GITHUB_OUTPUT,'required='+required+'\n');
  console.log(JSON.stringify({required}));
 }else{
  translateDrafts(input,{endpoint:process.env.RADAR_TRANSLATION_URL,apiKey:process.env.RADAR_TRANSLATION_API_KEY||'',publishedIds,deferWhenUnavailable:mode==='--defer-without-service'})
   .then(({drafts,summary})=>{fs.writeFileSync(file,JSON.stringify(drafts,null,2)+'\n');console.log(JSON.stringify(summary));})
   .catch(err=>{console.error(err.message);process.exitCode=1});
 }
}
module.exports={translateDrafts,requiringTranslation,protectedTokens,publishedCatalogIds};
