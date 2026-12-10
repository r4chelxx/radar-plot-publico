#!/usr/bin/env node
// Join the PUBLIC unified discovery queue to the historical daily inspection rotation.
// Does not approve or publish candidates. Existing editorial decisions remain authoritative.
const fs=require('node:fs');
const {identity,isStaticEditorialAsset}=require('./lead-identity');
const {storedPublisherUrl}=require('./google-news-link');
const {classifyLead}=require('./lead-category');
const triagePath=process.argv[2]||'intake/candidate-triage.json';
const queuePath=process.argv[3]||'intake/editorial-queue-public.json';
const triage=JSON.parse(fs.readFileSync(triagePath,'utf8'));
const queue=JSON.parse(fs.readFileSync(queuePath,'utf8'));
if(queue.schemaVersion!==1||!Array.isArray(queue.candidates)||!Array.isArray(triage.leads))throw Error('Invalid public queue or source triage');
const seen=new Set();
for(const lead of triage.leads){try{seen.add(identity(lead.url).id)}catch{}}
const totals={queue:queue.candidates.length,added:0,alreadyInTriage:0,reclassified:0,excluded:0,byProvider:{}};
for(const item of queue.candidates){
 if(item.status!=='pending'&&item.status!=='in-review'){totals.excluded++;continue}
 if(!item.url||!item.title){totals.excluded++;continue}
 let id,url;try{({id,url}=identity(item.url))}catch{totals.excluded++;continue}
 if(!url.startsWith('https://')||isStaticEditorialAsset(url)){totals.excluded++;continue}
 const providers=(item.providers||[]).filter(x=>typeof x==='string').slice(0,10);
 const source=providers.join(' / ').slice(0,200)||'Public web discovery';
 const title=String(item.title).replace(/[\r\n]+/g,' ').trim().slice(0,220);
 if(title.length<3){totals.excluded++;continue}
 const detected=classifyLead({title,url});
 // Preserve an existing queue category as a review hint when the title alone is inconclusive.
 const category=detected==='uncategorized'&&['opportunities','datasets','tools'].includes(item.category)?item.category:detected;
 const publisher=storedPublisherUrl(item);
 const sourceResolution=publisher?{kind:'google-news-url-resolution',discoveryUrl:url,primaryUrl:publisher}:null;
 if(seen.has(id)){
  const existing=triage.leads.find(x=>{try{return identity(x.url).id===id}catch{return false}});
  if(existing&&existing.category==='uncategorized'&&category!=='uncategorized'&&!['published','duplicate','rejected','archived'].includes(existing.editorialStatus)){existing.category=category;existing.discoveryOrigin=existing.discoveryOrigin||'public-editorial-queue';totals.reclassified++;}
  if(existing&&sourceResolution&&!existing.sourceResolution)existing.sourceResolution=sourceResolution;
  totals.alreadyInTriage++;continue
 }
 triage.leads.push({source,title,url,category,...(sourceResolution?{sourceResolution}:{}),classification:'needs-editorial-review',possibleMatches:[],deadline:null,eligibility:null,editoriallyVerified:false,discoveryOrigin:'public-editorial-queue'});
 seen.add(id);totals.added++;
 for(const provider of providers)totals.byProvider[provider]=(totals.byProvider[provider]||0)+1;
}
triage.publicQueueImport=totals;
fs.writeFileSync(triagePath,JSON.stringify(triage,null,2)+'\n');
console.log(JSON.stringify(totals));
