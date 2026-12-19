// Public-source lead history only. Never ingest Gmail messages or private identifiers.
const fs=require('node:fs');
const {identity}=require('./lead-identity');
const {storedPublisherUrl}=require('./google-news-link');
const {urlKey}=require('./public-catalog-index');
const triage=JSON.parse(fs.readFileSync('intake/candidate-triage.json','utf8'));
const path='intake/lead-history-previous.json';
const loaded=fs.existsSync(path);
const previous=loaded?JSON.parse(fs.readFileSync(path,'utf8')):{schemaVersion:1,updatedAt:null,leads:{}};
if(previous.schemaVersion!==1||!previous.leads||Array.isArray(previous.leads))throw new Error('Unsupported history state');
const now=new Date().toISOString(),next={schemaVersion:1,updatedAt:now,leads:{...previous.leads}};
const sourcePath='intake/source-review.json';
if(fs.existsSync(sourcePath)){
 const report=JSON.parse(fs.readFileSync(sourcePath,'utf8'));
 const sourceCoverage={...previous.sourceCoverage};
 for(const row of report.results||[]){
  if(!row.url||!Number.isFinite(Date.parse(row.checkedAt||'')))continue;
  const last=sourceCoverage[row.url];
  if(!last||Date.parse(row.checkedAt)>Date.parse(last))sourceCoverage[row.url]=row.checkedAt;
 }
 next.sourceCoverage=sourceCoverage;
}else if(previous.sourceCoverage){
 next.sourceCoverage=previous.sourceCoverage;
}
const delta={new:[],returning:[],changed:[],invalid:[],stateLoaded:loaded};
const currentIds=new Set();
const categories=new Set(['opportunities','datasets','tools']);
for(const lead of triage.leads||[]){
 let url,id;try{({url,id}=identity(lead.url))}catch{delta.invalid.push({url:String(lead.url||'').slice(0,200)});continue}
 if(currentIds.has(id))continue;
 currentIds.add(id);
 const old=next.leads[id];
 const category=categories.has(old?.category)&&!categories.has(lead.category)?old.category:lead.category;
 const sourceResolution=old?.sourceResolution||(storedPublisherUrl(lead)?lead.sourceResolution:null);
 const item={url,title:lead.title,source:lead.source,category,classification:lead.classification,
  firstSeen:old?.firstSeen||now,lastSeen:now,seenCount:(old?.seenCount||0)+1,
  editorialStatus:old?.editorialStatus||'unverified',
  lastInspectedAt:old?.lastInspectedAt||null,...(old?.retryAfterAt?{retryAfterAt:old.retryAfterAt}:{}),pageStatus:old?.pageStatus||null,httpStatus:old?.httpStatus??null,
  ...(old?.firstInspectedAt?{firstInspectedAt:old.firstInspectedAt}:{}),
  ...(old?.archiveKind?{archiveKind:old.archiveKind,deadline:old.deadline??null,
   archiveVerifiedAt:old.archiveVerifiedAt,archiveSource:old.archiveSource,archiveStatus:old.archiveStatus,
   deadlineSource:old.deadlineSource,nextRecheckAt:old.nextRecheckAt}:{}),
  ...(old?.publicationVerification?{publicationVerification:old.publicationVerification}:{}),
  inspectionCount:old?.inspectionCount||0,reviewedAt:old?.reviewedAt||null,reviewedBy:old?.reviewedBy||null,
  ...(sourceResolution?{sourceResolution}:{}),
  ...(old?.catalogTargetUrl?{catalogTargetUrl:old.catalogTargetUrl}:{}),
  ...(lead.catalogUrlAmbiguous||old?.catalogUrlAmbiguous?{catalogUrlAmbiguous:true}:{}),
  ...(lead.catalogRenewalHint===true?{catalogRenewalHint:true}:{}),
  ...(old?.googleNewsResolutionError?{googleNewsResolutionError:old.googleNewsResolutionError}:{}),
  editorialEvidence:old?.editorialEvidence||null,decisionReason:old?.decisionReason||null,
  lastEditorialQueuedAt:old?.lastEditorialQueuedAt||null,editorialQueueCount:old?.editorialQueueCount||0};
 next.leads[id]=item;
 if(!old)delta.new.push({id,url,title:lead.title,category:lead.category});
 else{
  delta.returning.push({id,url});
  if(old.title!==item.title||old.category!==item.category||old.classification!==item.classification)
   delta.changed.push({id,url,previous:{title:old.title,category:old.category,classification:old.classification},current:{title:item.title,category:item.category,classification:item.classification}});
 }
}
// Record attempts from the full historical pool, including links absent from today's feeds.
const evidencePath='intake/lead-evidence.json';
let inspectedHistorical=0,unreachable=0;
if(fs.existsSync(evidencePath)){
 const evidence=JSON.parse(fs.readFileSync(evidencePath,'utf8'));
 for(const item of evidence.results||[]){
  let id;try{id=item.historicalId||identity(item.url).id}catch{continue}
  const old=next.leads[id]||previous.leads[id];
  if(!old)continue;
  let catalogTargetUrl;
  if(item.pageStatus==='catalog-match'){
   try{
    const safeUrl=identity(item.finalUrl).url;
    if(urlKey(safeUrl)===urlKey(item.finalUrl))catalogTargetUrl=safeUrl;
   }catch{}
  }
  const recovered=categories.has(item.recoveredCategory)&&!categories.has(old.category);
  const firstInspectedAt=old.firstInspectedAt||(!old.lastInspectedAt?now:old.inspectionCount===1?old.lastInspectedAt:null);
  next.leads[id]={...old,...(recovered?{category:item.recoveredCategory}:{}),
   ...(firstInspectedAt?{firstInspectedAt}:{}),lastInspectedAt:now,pageStatus:item.pageStatus,httpStatus:item.httpStatus??null,retryAfterAt:item.retryAfterAt||null,
   inspectionCount:(old.inspectionCount||0)+1,
   ...(catalogTargetUrl?{catalogTargetUrl}:{}),
   ...(item.sourceResolution?{sourceResolution:item.sourceResolution}:{}),
   ...(item.googleNewsResolutionError?{googleNewsResolutionError:item.googleNewsResolutionError}:{googleNewsResolutionError:null}),
   // HTTP success or a fetched page is NOT an editorial decision.
   editorialStatus:old.editorialStatus||'unverified'};
  inspectedHistorical++;
  if(!['html-fetched','catalog-match'].includes(item.pageStatus))unreachable++;
 }
}
const summary={generatedAt:now,stateLoaded:loaded,storedTotal:Object.keys(next.leads).length,seenThisRun:currentIds.size,inspectedHistorical,unreachable,new:delta.new.length,returning:delta.returning.length,changed:delta.changed.length,invalid:delta.invalid.length,
 policy:'Only public web links. New means unseen in persisted history, not a new or eligible opportunity. No Gmail data.'};
fs.writeFileSync('intake/lead-history-next.json',JSON.stringify(next,null,2)+'\n');
fs.writeFileSync('intake/lead-history-delta.json',JSON.stringify({summary,delta},null,2)+'\n');
console.log(JSON.stringify(summary));
