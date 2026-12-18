#!/usr/bin/env node
// The full historical link audit runs separately; publication validates only new URLs.
const fs=require('node:fs'),vm=require('node:vm'),{execFileSync}=require('node:child_process');
const categories=['opportunities','datasets','tools'];
const catalogPath=category=>'data/'+(category==='opportunities'?'public-opportunities':category)+'.js';
function load(source){
 const context={window:{RADAR_PARTS:{}}};
 vm.createContext(context);
 for(const category of categories)vm.runInContext(source(category),context,{filename:catalogPath(category)});
 return context.window.RADAR_PARTS;
}
function changedLinks(category,record,old){
 const [primary,...extra]=category==='opportunities'?['rules','apply']:category==='datasets'?['url','docs','api']:['url'];
 const fields=[primary,...extra.filter(field=>/^https?:\/\//i.test(record[field]||''))];
 return [...new Set(fields.filter(field=>record[field]&&record[field]!==old?.[field]).map(field=>record[field]))];
}
function newUrls(){
 const current=load(category=>fs.readFileSync(catalogPath(category),'utf8'));
 const old=load(category=>execFileSync('git',['show','HEAD:'+catalogPath(category)],{encoding:'utf8',maxBuffer:20*1024*1024}));
 return categories.flatMap(category=>{
  const previous=new Map((old[category]||[]).map(record=>[record.id,record]));
  return (current[category]||[]).flatMap(record=>changedLinks(category,record,previous.get(record.id))
   .map(url=>({category,id:record.id,url})));
 });
}
function recentQueueEvidence(x,queuePath=process.env.RADAR_EDITORIAL_QUEUE||'/tmp/radar-editorial-queue.json',now=Date.now()){
 if(!fs.existsSync(queuePath))return false;
 const queue=JSON.parse(fs.readFileSync(queuePath,'utf8'));
 return (queue.candidates||[]).some(item=>item.url===x.url&&item.category===x.category
  &&item.audit?.httpStatus===200&&item.audit?.finalUrl===x.url
  &&String(item.audit?.evidenceText||'').length>=120
  &&now-Date.parse(item.audit.checkedAt)>-60000&&now-Date.parse(item.audit.checkedAt)<=86400000);
}
async function check(x,fetcher=fetch){
 const u=new URL(x.url);if(u.protocol!=='https:')throw Error('Non-HTTPS URL: '+x.id);
 let error='',explicitHttpFailure=false;
 for(let attempt=0;attempt<2;attempt++){
  try{
   const r=await fetcher(x.url,{redirect:'follow',headers:{'user-agent':'Mozilla/5.0 Radar-PLOT-Editorial/1.0'},signal:AbortSignal.timeout(12000)});
   if(r.status===404||r.status===410||r.status>=500){explicitHttpFailure=true;throw Error('HTTP '+r.status);}
   if(r.status>=200&&r.status<400)return {...x,status:r.status,result:'ok'};
   // Auth, bot protection and rate limiting are inconclusive, not proof of a dead link.
   if([401,403,405,406,429].includes(r.status))return {...x,status:r.status,result:'manual-review-blocked'};
   throw Error('HTTP '+r.status);
  }catch(e){error=e.message;}
 }
 // A fresh primary-page HTTP 200 from this same run can corroborate a later
 // transient timeout. Never substitute it for an explicit HTTP rejection.
 if(!explicitHttpFailure&&/timed? out|timeout|aborted/i.test(error)&&recentQueueEvidence(x))return {...x,result:'recent-primary-evidence-after-timeout'};
 throw Error('New editorial URL unavailable: '+x.id+' '+x.url+' '+error);
}
async function preflightApprovals(manifest,catalog,probe=check){
 const previous=Object.fromEntries(categories.map(category=>[category,new Map((catalog[category]||[]).map(record=>[record.id,record]))]));
 const pending=[...(manifest.approved||[])];
 const retained=[],accepted=new Set();
 const worker=async()=>{
  while(pending.length){
   const entry=pending.shift();
   const {category,record}=entry;
   let reason=null;
   for(const url of changedLinks(category,record,previous[category]?.get(record.id))){
    const subject={category,id:record.id,url};
    try {
     const result=await probe(subject);
     const freshPrimary=entry.review?.officialUrl===url&&entry.review?.sourceStatus===200
      &&Date.now()-Date.parse(entry.review.checkedAt)>=0&&Date.now()-Date.parse(entry.review.checkedAt)<=86400000;
     if(result.result==='manual-review-blocked'&&!freshPrimary&&!recentQueueEvidence(subject)){
      reason='source-access: HTTP '+result.status+' without fresh evidence for this URL';
      break;
     }
    } catch {
     reason='source-access: URL could not be verified before publication';
     break;
    }
   }
   if(reason)retained.push({reason,retainedAt:new Date().toISOString(),entry});
   else accepted.add(entry);
  }
 };
 await Promise.all(Array.from({length:Math.min(4,pending.length)},worker));
 return {manifest:{...manifest,approved:manifest.approved.filter(entry=>accepted.has(entry))},retained};
}
function replaceJson(file,data){
 const temp=file+'.tmp';
 fs.writeFileSync(temp,JSON.stringify(data,null,2)+'\n');
 fs.renameSync(temp,file);
}
async function main(){
 const manifestPath=process.argv[2];
 if(manifestPath){
  const manifest=JSON.parse(fs.readFileSync(manifestPath,'utf8'));
  const catalog=load(category=>fs.readFileSync(catalogPath(category),'utf8'));
  const {manifest:verified,retained}=await preflightApprovals(manifest,catalog);
  const reviewPath=manifestPath+'.review-needed.json';
  const review=fs.existsSync(reviewPath)?JSON.parse(fs.readFileSync(reviewPath,'utf8')):{schemaVersion:1,records:[]};
  if(retained.length){
   replaceJson(reviewPath,{...review,records:[...review.records,...retained]});
   replaceJson(manifestPath,verified);
  }
  console.log(JSON.stringify({retained:retained.map(row=>({id:row.entry.record.id,category:row.entry.category,reason:row.reason})),ready:verified.approved.length}));
  return;
 }
 const urls=newUrls();
 if(!urls.length){console.log('No new or changed editorial URLs to audit');return;}
 const results=[];
 for(const x of urls)results.push(await check(x));
 console.log(JSON.stringify({newEditorialUrls:results.length,results},null,2));
}
if(require.main===module)main().catch(e=>{console.error(e.message);process.exitCode=1});
module.exports={newUrls,recentQueueEvidence,check,preflightApprovals};
