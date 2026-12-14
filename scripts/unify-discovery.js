#!/usr/bin/env node
// Unified, non-publishing intake for independently collected web, Gmail and LinkedIn leads.
// Input files must be supplied by authorized collectors; no credentials or private mail are committed.
const fs=require('node:fs');
const path=require('node:path');
const {identity,isStaticEditorialAsset}=require('./lead-identity');
const {loadCatalogIndex,findCatalogMatch,urlKey}=require('./public-catalog-index');
const catalog=loadCatalogIndex();
const allowed=new Set(['web','gmail','linkedin']);
const categories=new Set(['opportunities','datasets','tools','uncategorized']);
const inputs=process.argv.slice(2);
if(!inputs.length){console.error('Usage: node scripts/unify-discovery.js <web.json> <gmail.json> <linkedin.json>');process.exit(2)}
const merged=new Map(),errors=[],sources={web:0,gmail:0,linkedin:0},sourceHealth={web:{files:0,leads:0},gmail:{files:0,leads:0},linkedin:{files:0,leads:0}};
let skippedStaticAssets=0;
for(const file of inputs){
 let parsed;
 try{parsed=JSON.parse(fs.readFileSync(file,'utf8'))}catch(e){errors.push({file,error:'Unreadable JSON'});continue}
 if(!allowed.has(parsed.source)||!Array.isArray(parsed.leads)){errors.push({file,error:'Expected {source:web|gmail|linkedin,leads:[]}'});continue}
 sourceHealth[parsed.source].files++;
 for(const item of parsed.leads){
  try{
   if(!item||typeof item.url!=='string')throw Error('Missing URL');
   const key=identity(item.url);
   if(isStaticEditorialAsset(key.url)){skippedStaticAssets++;continue;}
   const category=categories.has(item.category)?item.category:'uncategorized';
   const title=String(item.title||'Untitled candidate').slice(0,220);
   const incomingLinks=Array.isArray(item.resourceLinks)?item.resourceLinks.filter(x=>x&&typeof x.url==='string').slice(0,20):[];
   const incomingEvidence=String(item.sourceEvidence||'').slice(0,1200);
   const entry=merged.get(key.id)||{id:key.id,url:key.url,title,category,origins:[],classification:'needs-editorial-review',publicationReady:false,resourceLinks:[],sourceEvidence:'',verificationStatus:null};
   // Replace navigation placeholders when another source provides a useful title for the same URL.
   const genericTitle=/^(?:untitled candidate|dataset candidate|home|about|read more|learn more|view details|details|apply|more)$/i;
   if(genericTitle.test(entry.title.trim())&&!genericTitle.test(title.trim())&&title.trim())entry.title=title;
   const match=findCatalogMatch(catalog,item);
   if(match?.editionNeedsReview){
    entry.title=title;
    entry.catalogRenewalHint=true;
   }
   if(item.catalogUrlAmbiguous===true||urlKey(item.url)!==urlKey(key.url))entry.catalogUrlAmbiguous=true;
   if(entry.category==='uncategorized'&&category!=='uncategorized')entry.category=category;
   for(const link of incomingLinks){if(!entry.resourceLinks.some(x=>x.url===link.url))entry.resourceLinks.push({url:link.url,label:String(link.label||'Official resource').slice(0,160)});}
   if(incomingEvidence&&!entry.sourceEvidence)entry.sourceEvidence=incomingEvidence;
   if(item.verificationStatus&&!entry.verificationStatus)entry.verificationStatus=String(item.verificationStatus).slice(0,80);
   if(!entry.origins.includes(parsed.source))entry.origins.push(parsed.source);
   const provider=String(item.sourceName||'').slice(0,100);
   if(provider){entry.providers=entry.providers||[];if(!entry.providers.includes(provider))entry.providers.push(provider);}
   merged.set(key.id,entry);sources[parsed.source]++;sourceHealth[parsed.source].leads++;
  }catch(e){errors.push({file,error:String(e.message||e)})}
 }
}
const output={generatedAt:new Date().toISOString(),policy:'Discovery only. Primary-source verification, deadline, duplicate review and editorial approval required before publication.',sources,sourceHealth,skippedStaticAssets,candidates:[...merged.values()].sort((a,b)=>a.id.localeCompare(b.id)),errors};
fs.mkdirSync('intake',{recursive:true});
fs.writeFileSync('intake/unified-discovery.json',JSON.stringify(output,null,2)+'\n');
console.log(JSON.stringify({candidates:output.candidates.length,sources,skippedStaticAssets,errors:errors.length}));
if(errors.length)process.exitCode=1;
