#!/usr/bin/env node
const fs=require('node:fs');
function canonicalUrl(value){
 try{
  const url=new URL(String(value||''));
  url.hash='';
  url.hostname=url.hostname.toLowerCase().replace(/^www\./,'');
  return url.toString().replace(/\/$/,'');
 }catch{return ''}
}
function entryUrls(entry){
 const record=entry.record||{},review=entry.review||{};
 return [...new Set([record.url,record.rules,record.apply,review.officialUrl].map(canonicalUrl).filter(Boolean))];
}
function mergeApprovedManifests(current,incoming){
 const merged={...current,approved:[...(current.approved||[])]};
 const byKey=new Map(merged.approved.map(x=>[(x.category||'')+':'+(x.record?.id||x.review?.officialUrl||''),x]));
 const byOfficial=new Map();
 const byUrl=new Map();
 for(const item of merged.approved){
  for(const url of entryUrls(item))byUrl.set((item.category||'')+':'+url,item);
  if(item.review?.officialUrl)byOfficial.set((item.category||'')+':'+canonicalUrl(item.review.officialUrl),item);
 }
 for(const entry of incoming.approved||[]){
  const key=(entry.category||'')+':'+(entry.record?.id||entry.review?.officialUrl||'');
  const existing=byKey.get(key)||byOfficial.get((entry.category||'')+':'+canonicalUrl(entry.review?.officialUrl));
  const urlDuplicate=entryUrls(entry).map(url=>byUrl.get((entry.category||'')+':'+url)).find(Boolean);
  // Different IDs that point to the same category-specific official page are aliases.
  // Preserve strict conflict detection when the approval identity itself matches.
  if(urlDuplicate&&!existing)continue;
  if(existing){
   if(JSON.stringify(existing)!==JSON.stringify(entry)){
    const facts=item=>{const record={...item.record};delete record.name;delete record.title;return {...item,record};};
    // An older snapshot must not undo a verified display-name correction.
    // Identity, source, evidence/hash and every other field must still match.
    if(JSON.stringify(facts(existing))!==JSON.stringify(facts(entry)))throw Error('Conflicting approved publication entry: '+key);
   }
   continue;
  }
  merged.approved.push(entry);byKey.set(key,entry);
  if(entry.review?.officialUrl)byOfficial.set((entry.category||'')+':'+canonicalUrl(entry.review.officialUrl),entry);
  for(const url of entryUrls(entry))byUrl.set((entry.category||'')+':'+url,entry);
 }
 return merged;
}
if(require.main===module){
 const current=JSON.parse(fs.readFileSync(process.argv[2]||'intake/approved-publications-current.json','utf8'));
 const incoming=JSON.parse(fs.readFileSync(process.argv[3]||'intake/approved-publications-next.json','utf8'));
 const output=process.argv[4]||'intake/approved-publications-merged.json';
 fs.writeFileSync(output,JSON.stringify(mergeApprovedManifests(current,incoming),null,2)+'\n');
 console.log(JSON.stringify({current:(current.approved||[]).length,incoming:(incoming.approved||[]).length,merged:JSON.parse(fs.readFileSync(output,'utf8')).approved.length}));
}
module.exports={mergeApprovedManifests};
