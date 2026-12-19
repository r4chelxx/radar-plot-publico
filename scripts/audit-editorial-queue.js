#!/usr/bin/env node
// Audits persisted candidate URLs in bounded batches. Reachability is not editorial approval.
const fs=require('node:fs');
const path=require('node:path');
const {findCatalogMatch,loadCatalogIndex}=require('./public-catalog-index');
const {articleIdFromGoogleNewsUrl,storedPublisherUrl}=require('./google-news-link');
const {extractEvidence,enrichAtlasEvidence,readBoundedEvidence,retryAfterAt}=require('./editorial-page-evidence');
const {worldBankIndicatorCode,enrichWorldBankIndicator}=require('./world-bank-indicator-evidence');
const {officialDatasetEvidence,datasetEvidenceFields}=require('./official-dataset-evidence');
const {inspectionUrl,isStaticEditorialAsset}=require('./lead-identity');
const {validate,resolveRetryPointers}=require('./review-retry-index');
const {explicitPageFacts}=require('./primary-page-facts');
const {officialOpportunityTarget,isOpportunityAggregator}=require('./opportunity-primary-target');
const {extractStructuredMetadata,metadataForLink}=require('./structured-lead-metadata');
const queuePath=process.argv[2]||'intake/editorial-queue.json';
const reportPath=process.argv[3]||'intake/editorial-queue-audit.json';
const defaultAuditLimit=150;
const maxAgeDays=Math.max(1,Number(process.env.RADAR_QUEUE_AUDIT_MAX_AGE_DAYS||1));
const now=new Date();
const dayMs=86400000;

function auditDue(item,nowMs,maxAgeDays){
 if(Date.parse(item.audit?.retryAfterAt||'')>nowMs)return false;
 const checked=Date.parse(item.audit?.checkedAt||'');
 if(!Number.isFinite(checked))return true;
 const status=item.audit?.httpStatus;
 const cooldown=[404,410].includes(status)?14:item.audit?.result==='inconclusive'?3:1;
 return nowMs-checked>=Math.max(maxAgeDays,cooldown)*dayMs;
}
function auditBatchLimit(readyCount,override=process.env.RADAR_QUEUE_AUDIT_LIMIT){
 const configured=Number(override);
 if(override&&Number.isFinite(configured)&&configured>0)return Math.min(360,Math.floor(configured));
 return readyCount>=500?320:readyCount>=250?240:defaultAuditLimit;
}
function selectAuditBatch(items,limit=defaultAuditLimit,priorityIds=new Set(),asOf=now){
 const lastService=item=>Date.parse(item.audit?.checkedAt||'')||Date.parse(item.firstSeen||'')||0;
 const ordered=[...items].sort((a,b)=>lastService(a)-lastService(b));
 const today=new Intl.DateTimeFormat('en-CA',{timeZone:'America/Bahia',year:'numeric',month:'2-digit',day:'2-digit'}).format(asOf);
 const soon=new Date(Date.parse(today)+14*dayMs).toISOString().slice(0,10);
 const recent=item=>{const age=asOf.getTime()-Date.parse(item.firstSeen||'');return age>=0&&age<=7*dayMs&&!item.audit?.checkedAt;};
 const deadline=item=>item.audit?.structuredEvidence?.deadline||'';
 const upcoming=item=>item.audit?.httpStatus===200&&/^\d{4}-\d{2}-\d{2}$/.test(deadline(item))&&deadline(item)>=today&&deadline(item)<=soon;
 const selected=[],seen=new Set(),categories=['opportunities','datasets','tools'];
 function take(pool,count){
  for(const item of pool){
   if(count<=0||selected.length>=limit)break;
   if(seen.has(item.id))continue;
   selected.push(item);
   seen.add(item.id);
   count--;
  }
 }
 // Reserve 20% for each category. Refresh drafts and official programs in
 // at most one fifth of each reservation before returning to the oldest work.
 const reserve=Math.max(1,Math.floor(limit*0.2));
 for(const category of categories){
  const pool=ordered.filter(item=>item.category===category);
  const prioritized=pool.filter(item=>priorityIds.has(item.id));
  const before=selected.length;
  take(prioritized,Math.ceil(reserve*0.2));
  const timely=category==='opportunities'?pool.filter(upcoming).sort((a,b)=>deadline(a).localeCompare(deadline(b))):[];
  take(timely,Math.floor(reserve/4));
  take(pool.filter(recent),Math.floor(reserve/4));
  take(pool,reserve-(selected.length-before));
 }
 take(ordered.filter(item=>categories.includes(item.category)),limit-selected.length);
 take(ordered,limit-selected.length);
 return selected;
}
const aggregatorHost=/(^|\.)(?:opportunitydesk\.org|gfmd\.info|grantsforjournalists\.com)$/i;
const excludedSourceHost=/(^|\.)(?:facebook\.com|twitter\.com|x\.com|linkedin\.com|instagram\.com|youtube\.com|youtu\.be|google\.com)$/i;
function directCallTarget(value,base){
 if(typeof value!=='string'||!value.trim())return null;
 try{
  const url=new URL(value,base);
  if(url.protocol!=='https:'||url.username||url.password||url.port||url.hostname===base.hostname
   ||isOpportunityAggregator(url.href)||excludedSourceHost.test(url.hostname)||!url.hostname.includes('.')
   ||/\.(?:local|internal)$/i.test(url.hostname)||/^\d|:/.test(url.hostname))return null;
  return url.href;
 }catch{return null;}
}
function auditTarget(item){
 if(articleIdFromGoogleNewsUrl(item.url))return storedPublisherUrl(item)||
  storedPublisherUrl({...item,sourceResolution:item.audit?.sourceResolution});
 let base;
 try{base=new URL(item.url);}catch{return item.url;}
 if(item.category!=='opportunities'||!isOpportunityAggregator(base.href)||[404,410].includes(item.audit?.httpStatus))return item.url;
 for(const resolution of [item.sourceResolution,item.audit?.sourceResolution]){
  if(resolution?.discoveryUrl!==item.url)continue;
  const target=directCallTarget(resolution.primaryUrl,base);
  if(target)return target;
 }
 return item.url;
}
const excludedPath=/\/(?:blog|news|press|events?|conference|people|team|authors?|profiles?)\//i;
const badTitle=/^(?:home|inicio|in[ií]cio|events?|eventos?|news|notícias|about|sobre|contact|contato|menu|blog|resources?)$/i;
function meta(html,key){for(const tag of html.match(/<meta[^>]*>/gi)||[]){const n=/name=["']([^"']+)["']/i.exec(tag)||/property=["']([^"']+)["']/i.exec(tag),v=/content=["']([^"']*)["']/i.exec(tag);if(n&&v&&n[1].toLowerCase()===key.toLowerCase())return v[1].replace(/&amp;/g,'&').trim()}return ''}
function primaryCallUrl(html,source){
 if(!isOpportunityAggregator(source))return null;
 return officialOpportunityTarget(html,source,{externalOnly:true});
}
async function inspect(item,followPrimary=true,fetcher=fetch){
 const ctrl=new AbortController(),timer=setTimeout(()=>ctrl.abort(),12000);
 try{
  const res=await fetcher(inspectionUrl(item.url),{redirect:'follow',signal:ctrl.signal,headers:{'user-agent':'Radar-PLOT-Queue-Audit/1.0','accept':'text/html,application/json;q=0.9,*/*;q=0.8'}});
  const type=res.headers.get('content-type')||'';
  if(!res.ok){
   try{await res.body?.cancel();}catch{/* Preserve the HTTP result. */}
   const transient=[401,403,408,429].includes(res.status)||res.status>=500;
   return {...item,audit:{checkedAt:now.toISOString(),httpStatus:res.status,
    finalUrl:res.url||item.url,contentType:type,retryAfterAt:retryAfterAt(res,now),evidenceText:'',structuredData:[],resourceLinks:[],
    result:transient?'inconclusive':'unavailable',reason:'Fonte retornou HTTP '+res.status+'.'}};
  }
  const htmlType=/^(?:text\/html|application\/xhtml\+xml)\b/i.test(type);
  const jsonType=/^application\/(?:json|ld\+json)\b/i.test(type);
  if(!htmlType&&!jsonType){
   try{await res.body?.cancel();}catch{}
   const downloadable=/^(?:text\/csv|application\/(?:zip|octet-stream))\b/i.test(type);
   return {...item,audit:{checkedAt:now.toISOString(),httpStatus:res.status,finalUrl:res.url||item.url,contentType:type,
    evidenceText:'',structuredData:[],resourceLinks:[],result:downloadable?'data_resource_candidate':'non_html_resource_candidate',
    reason:'URL acessível com tipo '+type+'; validar função e categoria.'}};
  }
  const html=await readBoundedEvidence(res);
  const structuredEvidence=/^(?:text\/html|application\/xhtml\+xml)\b/i.test(type)?explicitPageFacts(html,now):null;
  const hasCallFacts=structuredEvidence?.deadline&&structuredEvidence.eligibilityExplicit;
  const finalUrl=res.url||item.url;
  const dataset=item.category==='datasets'&&htmlType?await officialDatasetEvidence(finalUrl,fetcher,ctrl.signal):null;
  if(dataset)return {...item,audit:{checkedAt:now.toISOString(),httpStatus:res.status,finalUrl,contentType:type,
   ...datasetEvidenceFields(dataset), evidenceOrigin:'primary-page',result:'needs_editorial_review',
   reason:'Recurso confirmado na ficha específica da API oficial; revisar o escopo editorial.'}};
  const primary=followPrimary&&item.category==='opportunities'&&(!hasCallFacts||isOpportunityAggregator(finalUrl))?primaryCallUrl(html,finalUrl):null;
  if(primary&&item.category==='opportunities'){
   const resolved=await inspect({...item,url:primary,sourceEvidence:'',resourceLinks:[]},false,fetcher);
   if(resolved.audit.httpStatus===200)return {...item,audit:resolved.audit,sourceResolution:{discoveryUrl:item.url,primaryUrl:primary}};
  }
  const metadata=metadataForLink(extractStructuredMetadata(html,finalUrl),finalUrl);
  const title=(metadata?.title||/<title[^>]*>([\s\S]*?)<\/title>/i.exec(html)?.[1]||meta(html,'og:title')||item.title||'').replace(/<[^>]+>/g,' ').replace(/\s+/g,' ').trim().slice(0,240);
  const description=(meta(html,'description')||meta(html,'og:description')).slice(0,800);
  const pageEvidence=extractEvidence(html,finalUrl);
  const normalized=(title+' '+description+' '+item.url).toLowerCase();
  let result='needs_editorial_review',reason='Página acessível; categoria e recurso ainda exigem confirmação específica.';
  if(excludedPath.test(new URL(finalUrl).pathname)||badTitle.test(title)){result='likely_non_resource';reason='Página parece artigo, evento, perfil, navegação ou página genérica.'}
  else if(/text\/html/i.test(type)){
   const category=item.category||'uncategorized';
   const signals={
    opportunities:/\b(apply|application|deadline|eligibility|grant|fellowship|award|prize|bolsa|inscri[cç][aã]o|prazo|elegibilidade)\b/i.test(normalized),
    tools:/\b(software|tool|platform|application|download|documentation|pricing|ferramenta|plataforma|software)\b/i.test(normalized),
    datasets:/\b(dataset|data portal|data catalog|download|csv|json|api|microdata|open data|dados abertos|base de dados)\b/i.test(normalized)
   };
   if(category in signals&&!signals[category]){result='weak_category_evidence';reason='Metadados da página não confirmam a categoria '+category+'.'}
   else if(!title||title.length<4){result='weak_page_metadata';reason='Página sem título/metadados utilizáveis.'}
  }else if(/application\/(?:json|ld\+json)|text\/csv|application\/(?:zip|octet-stream)/i.test(type)){result='data_resource_candidate';reason='A URL entrega conteúdo estruturado/binário; validar formato, escopo, licença e uso editorial.'}
  else{result='non_html_resource_candidate';reason='URL acessível com tipo '+type+'; validar função e categoria.'}
  const indicator=item.category==='datasets'&&/^(?:text\/html|application\/xhtml\+xml)\b/i.test(type)
   ?await enrichWorldBankIndicator(worldBankIndicatorCode(res.url||item.url),title,pageEvidence,fetcher,ctrl.signal):null;
  const atlas=item.category==='datasets'&&/^(?:text\/html|application\/xhtml\+xml)\b/i.test(type)
   ?await enrichAtlasEvidence(res.url||item.url,html,pageEvidence,fetcher,ctrl.signal):null;
  if(indicator||atlas){
   result='needs_editorial_review';
   reason='Recurso confirmado na API oficial; revisar o escopo editorial.';
  }

  return {...item,audit:{checkedAt:now.toISOString(),httpStatus:res.status,finalUrl,contentType:type,
   pageTitle:atlas?.title||indicator?.title||title,pageDescription:atlas?.description||indicator?.description||description,evidenceText:pageEvidence.evidenceText,
   structuredData:pageEvidence.structuredData,structuredEvidence,tabularData:pageEvidence.tabularData,
   resourceLinks:pageEvidence.resourceLinks,evidenceOrigin:'primary-page',result,reason}}
 }catch(e){return{...item,audit:{checkedAt:now.toISOString(),httpStatus:null,contentType:'',pageTitle:item.title||'',pageDescription:'',evidenceText:'',structuredData:[],resourceLinks:[],result:'inconclusive',reason:e.name==='AbortError'?'Timeout; tentar em auditoria futura.':'Falha de rede; tentar em auditoria futura.'}}}
 finally{clearTimeout(timer)}
}
async function main(){
 const queue=JSON.parse(fs.readFileSync(queuePath,'utf8'));
 if(!Array.isArray(queue.candidates))throw Error('Queue requires candidates[]');
 const allPending=queue.candidates.filter(x=>x.status==='pending'&&/^https:\/\//i.test(x.url||''));
 const pending=allPending.filter(item=>!isStaticEditorialAsset(item.url));
 const skippedStaticAssets=allPending.length-pending.length;
 const dueCandidates=pending.filter(item=>auditDue(item,now.getTime(),maxAgeDays));
 const auditTargets=new Map(dueCandidates.map(item=>[item.id,auditTarget(item)]));
 const catalog=loadCatalogIndex(process.env.RADAR_CATALOG_DIR||'data');
 const alreadyInCatalog=new Set();
 const readyCandidates=dueCandidates.filter(item=>{
  const target=auditTargets.get(item.id);
  const candidate={...item,structuredEvidence:item.audit?.structuredEvidence};
  const hit=findCatalogMatch(catalog,candidate,now)||(target?findCatalogMatch(catalog,{...candidate,url:target},now):null);
  if(hit&&!hit.editionNeedsReview&&item.catalogRenewalHint!==true){alreadyInCatalog.add(item.id);return false;}
  return Boolean(target);
 });
 const draftsPath=path.join(path.dirname(queuePath),'publication-drafts.json');
 const previousDrafts=fs.existsSync(draftsPath)?JSON.parse(fs.readFileSync(draftsPath,'utf8')).drafts||[]:[];
 const indexPath='state/review-retry-index.json';
 const retryIndex=fs.existsSync(indexPath)?validate(JSON.parse(fs.readFileSync(indexPath,'utf8'))):{items:[]};
 const pendingById=Object.fromEntries(queue.candidates.map(item=>[item.id,item]));
 const retries=resolveRetryPointers(retryIndex,pendingById);
 const priorityIds=new Set([...previousDrafts.map(x=>x.id),...retries.ids,...pending.filter(x=>x.verificationStatus==='official-program-source').map(x=>x.id)]);
 const maxItems=auditBatchLimit(readyCandidates.length);
 const due=selectAuditBatch(readyCandidates,maxItems,priorityIds);
 const cutoff=Date.now()+7*60*1000;
 let cursor=0;
 const positions=new Map(queue.candidates.map((item,index)=>[item.id,index]));
 const workers=Array.from({length:12},async()=>{
  while(cursor<due.length&&Date.now()<cutoff){
   const item=due[cursor++],target=auditTargets.get(item.id);
   const result=await inspect({...item,url:target});
   const primaryUrl=result.sourceResolution?.primaryUrl||(target!==item.url?target:null);
   const sourceResolution=primaryUrl?{discoveryUrl:item.url,primaryUrl}:null;
   queue.candidates[positions.get(item.id)]={...item,
    audit:sourceResolution?{...result.audit,sourceResolution}:result.audit,
    sourceResolution};
  }
 });
 await Promise.all(workers);
 const audited=due.slice(0,cursor).map(item=>queue.candidates[positions.get(item.id)]);
 const counts={};for(const x of audited)counts[x.audit.result]=(counts[x.audit.result]||0)+1;
 queue.updatedAt=now.toISOString();
 fs.writeFileSync(queuePath,JSON.stringify(queue,null,2)+'\n');
 const report={checkedAt:now.toISOString(),batchLimit:maxItems,intervalDays:maxAgeDays,due:due.length,pending:pending.length,skippedStaticAssets,alreadyInCatalog:alreadyInCatalog.size,checked:audited.length,remainingDue:readyCandidates.length-audited.length,deferredPublisherResolution:dueCandidates.length-readyCandidates.length-alreadyInCatalog.size,retryOutcomes:retries.counts,priorityDraftsChecked:audited.filter(x=>priorityIds.has(x.id)).length,counts,results:audited.map(({id,title,url,category,audit})=>({id,title,url,category,...audit}))};
 fs.mkdirSync(path.dirname(reportPath),{recursive:true});fs.writeFileSync(reportPath,JSON.stringify(report,null,2)+'\n');
 console.log(JSON.stringify({checked:audited.length,selected:due.length,batchLimit:maxItems,pending:pending.length,skippedStaticAssets,alreadyInCatalog:report.alreadyInCatalog,remainingDue:report.remainingDue,deferredPublisherResolution:report.deferredPublisherResolution,counts}));
}
if(require.main===module)main().catch(e=>{console.error(e);process.exitCode=1});
module.exports={auditBatchLimit,auditDue,selectAuditBatch,primaryCallUrl,auditTarget,inspect};
