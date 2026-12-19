const {loadCatalogIndex,findCatalogMatch}=require('./public-catalog-index');
// Evidence gathering only: NEVER confirms a deadline, eligibility or publication.
const fs=require('node:fs'),crypto=require('node:crypto');
const {cleanText,cleanTitle}=require('./editorial-text');
const {hasDocumentedToolFunction,isEditorialPage}=require('./tool-publication-evidence');
const {officialOpportunityTarget,isOpportunityAggregator}=require('./opportunity-primary-target');
const {inspectionUrl}=require('./lead-identity');
const {classifyLead}=require('./lead-category');
const {selectBacklog}=require('./select-historical-backlog');
const {auditCapacity}=require('./audit-capacity');
const {inspectionHealth}=require('./inspection-health');
const {extractStructuredMetadata,metadataForLink}=require('./structured-lead-metadata');
const {extractEvidence,enrichAtlasEvidence,readBoundedEvidence,retryAfterAt}=require('./editorial-page-evidence');
const {worldBankIndicatorCode,enrichWorldBankIndicator}=require('./world-bank-indicator-evidence');
const {officialDatasetEvidence}=require('./official-dataset-evidence');
const {resolveGoogleNewsLinkFromPage,GOOGLE_NEWS_COOKIE,articleIdFromGoogleNewsUrl}=require('./google-news-link');
const limit=Math.min(600,Math.max(1,Number(process.env.LEAD_PAGE_LIMIT||600)));
const configuredResolverLimit=Number(process.env.LEAD_GOOGLE_NEWS_RESOLVE_LIMIT??30);
const googleNewsResolveLimit=Number.isFinite(configuredResolverLimit)?Math.min(30,Math.max(0,Math.floor(configuredResolverLimit))):30;
let googleNewsResolutionAttempts=0,googleNewsResolutionSuccesses=0,googleNewsResolutionFailures=0;
function decode(value){return String(value||'').replace(/&(?:amp|and);/gi,'&').replace(/&quot;/gi,'"').replace(/&#39;/gi,"'").replace(/&nbsp;/gi,' ').replace(/<[^>]+>/g,' ').replace(/\s+/g,' ').trim();}
function visibleText(html){return cleanText(String(html||'')).slice(0,1200);}
function editorialText(html){
 const source=String(html||'');
 const match=source.match(/<(?:article|main)\b[^>]*>([\s\S]*?)<\/(?:article|main)>/i)||source.match(/<div[^>]+(?:entry-content|post-content|article-content|td-post-content)[^>]*>([\s\S]*?)<\/div>/i);
 return cleanText(match?match[1]:source,3000);
}
const {isoDate,explicitPageFacts}=require('./primary-page-facts');
const {jsonLdScripts}=require('./html-scripts');
function structuredPageFacts(html){
 const out={};
 const scripts=jsonLdScripts(html);
 const values=[];
 const visit=value=>{
  if(!value)return;
  if(Array.isArray(value)){value.forEach(visit);return}
  if(typeof value==='object'){values.push(value);Object.values(value).forEach(visit)}
 };
 for(const body of scripts){
  try{visit(JSON.parse(body.replace(/<!--[\s\S]*?-->/g,' ').trim()))}catch{}
 }
 const first=(keys)=>{
  for(const item of values){
   for(const key of keys){
    const value=item[key];
    if(typeof value==='string'&&value.trim())return value.trim();
    if(Array.isArray(value)&&value.some(x=>typeof x==='string'))return value.filter(x=>typeof x==='string').join('; ').slice(0,320);
   }
  }
  return null;
 };
 const rawDeadline=first(['applicationDeadline','submissionDeadline','closingDate','deadline']);
 const deadline=isoDate(rawDeadline||'');
 const eligibility=first(['eligibility','eligibilityCriteria','eligibleApplicants','applicantType','audience']);
 const rawStatus=first(['applicationStatus','availability','status']);
 const status=/closed|ended|expired|encerrad/i.test(String(rawStatus||''))?'encerrada':/open|active|available|aberta/i.test(String(rawStatus||''))?'aberta':null;
 return {deadline:deadline||null,eligibility:eligibility?decode(eligibility):null,eligibilityExplicit:Boolean(eligibility),status};
}
function allowed(raw){
 try{
  const u=new URL(raw);const h=u.hostname.toLowerCase();
  return u.protocol==='https:'&&!u.username&&!u.password&&h!=='localhost'&&!h.endsWith('.local')&&!h.endsWith('.internal')&&!/^\d+\.\d+\.\d+\.\d+$/.test(h)&&!h.includes(':');
 }catch{return false}
}
function primaryResourceTarget(html,baseUrl,category){
 const source=String(html||''); let base;try{base=new URL(baseUrl)}catch{return null}
 const social=/^(?:instagram|facebook|linkedin|tiktok|x|twitter|youtube|youtu|threads|reddit|pinterest|t\.me)(?:\.|$)/i;
 const labels=category==='datasets'
  ? /(?:dataset|data\s+(?:catalog|set|resource)|view\s+dataset|dataset\s+details|access\s+data|download\s+data|open\s+data|data\s+portal|api\s+documentation)/i
  : /(?:official(?:\s+(?:website|page|site))?|product\s+(?:page|details)|use\s+the\s+tool|tool\s+documentation|documentation|docs|view\s+tool|software\s+page)/i;
 const samePage=base.href.replace(/#.*$/,'').replace(/\/$/,'');
 for(const m of source.matchAll(/<a\b[^>]*href\s*=\s*['"]([^'"]+)['"][^>]*>([\s\S]*?)<\/a\s*>/gi)){
  const label=decode(m[2].replace(/<[^>]+>/g,' ').replace(/\s+/g,' '));
  if(!labels.test(label))continue;
  try{
   const raw=decode(m[1]).trim(); if(/^(?:mailto:|javascript:|#)/i.test(raw))continue;
   const u=new URL(raw,base); const normalized=u.href.replace(/#.*$/,'').replace(/\/$/,'');
   if(u.protocol!=='https:'||normalized===samePage||social.test(u.hostname))continue;
   if(/\.(?:pdf|docx?|xlsx?|zip|csv|json)(?:$|[?#])/i.test(u.pathname))continue;
   return u.href;
  }catch{}
 }
 return null;
}

function existingRecord(lead,index){
 if(!index||lead.editorialStatus==='archived'||lead.catalogRenewalHint===true)return null;
 const match=findCatalogMatch(index,lead)||(lead.catalogTargetUrl?findCatalogMatch(index,{...lead,url:lead.catalogTargetUrl}):null);
 return match&&!match.editionNeedsReview?match:null;
}
function catalogResult(lead,match){
 return {...lead,pageStatus:'catalog-match',finalUrl:match.finalUrl||lead.url,catalogMatch:match.record,catalogMatchReason:match.reason,editoriallyVerified:false};
}
async function inspect(lead,options={}){
 if(!allowed(lead.url))return {...lead,pageStatus:'blocked-url',editoriallyVerified:false};
 const match=existingRecord(lead,options.catalogIndex);
 if(match)return catalogResult(lead,match);
 const googleNewsUrl=Boolean(articleIdFromGoogleNewsUrl(lead.url));
 const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),googleNewsUrl?22000:9000);
 try{
  const fetcher=options.fetcher||fetch;
  const response=await fetcher(inspectionUrl(lead.url),{signal:controller.signal,redirect:'follow',headers:{'user-agent':googleNewsUrl?'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36':'RadarPLOT-monitor/1.0','accept-language':'en-US,en;q=0.9','accept':'text/html,application/xhtml+xml;q=0.9,*/*;q=0.8',...(googleNewsUrl?{cookie:GOOGLE_NEWS_COOKIE}:{})}});
  const finalUrl=response.url||lead.url;
  if(finalUrl!==lead.url){
   const redirected=existingRecord({...lead,url:finalUrl},options.catalogIndex);
   if(redirected){
    try{await response.body?.cancel();}catch{}
    return catalogResult(lead,{...redirected,finalUrl});
   }
  }
  const contentType=response.headers.get('content-type')||'';
  if(!response.ok||!/(text\/html|application\/xhtml\+xml)/i.test(contentType)){
  await response.body?.cancel().catch(()=>{});
  return {...lead,pageStatus:response.ok?'non-html':'http-error',httpStatus:response.status,finalUrl:response.url||lead.url,retryAfterAt:retryAfterAt(response),editoriallyVerified:false};
 }
  const html=await readBoundedEvidence(response);
  const dataset=lead.category==='datasets'?await officialDatasetEvidence(finalUrl,fetcher,controller.signal):null;
  if(dataset){
   return {...lead,pageStatus:'html-fetched',httpStatus:response.status,contentType,finalUrl,
    checkedAt:new Date().toISOString(),pageTitle:dataset.name,pageDescription:dataset.description,
    evidenceText:[dataset.name,dataset.description,'Responsável: '+dataset.publisher.name+'.',
     'Metadados oficiais: '+dataset.catalogMetadataUrl].join(' '),
    structuredEvidence:{title:dataset.name,description:dataset.description,organization:dataset.publisher.name},
    structuredData:[dataset],tabularData:[],
    resourceLinks:dataset.distribution.map(file=>({url:file.contentUrl,label:file.encodingFormat})),
    editoriallyVerified:false};
  }
  const structuredMetadata=extractStructuredMetadata(html,response.url||lead.url);
  const pageEvidence=extractEvidence(html,response.url||lead.url);
  const metadata=metadataForLink(structuredMetadata,response.url||lead.url,lead.category)||metadataForLink(structuredMetadata,lead.url,lead.category)||null;
  const rawTitle=((html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)||[])[1]||'');
 const metadataTitle=metadata?.title||rawTitle;
 const indicatorCode=lead.category==='datasets'?worldBankIndicatorCode(response.url||lead.url):null;
 const indicator=await enrichWorldBankIndicator(indicatorCode,decode(metadataTitle),pageEvidence,fetcher,controller.signal);
 const atlas=lead.category==='datasets'?await enrichAtlasEvidence(response.url||lead.url,html,pageEvidence,fetcher,controller.signal):null;
 const title=atlas?.title||indicator?.title||cleanTitle(metadataTitle,metadata?.organization||lead.source||'');
 const metaDescription=((html.match(/<meta[^>]+(?:name|property)=["'](?:description|og:description)["'][^>]+content=["']([^"']{1,1200})/i)||[])[1]||'').trim();
 const description=cleanText(atlas?.description||indicator?.description||metadata?.description||metaDescription||editorialText(html),1200);
 const pageFacts=explicitPageFacts(html);
 const structuredFacts=structuredPageFacts(html);
 const facts={deadline:pageFacts.deadline||structuredFacts.deadline||null,eligibility:pageFacts.eligibility||structuredFacts.eligibility||null,eligibilityExplicit:Boolean(pageFacts.eligibility||structuredFacts.eligibility),organization:lead.category==='opportunities'?(pageFacts.organization||structuredFacts.organization||metadata?.organization||null):(structuredFacts.organization||pageFacts.organization||metadata?.organization||null),status:pageFacts.status||structuredFacts.status||null};
 const structuredEvidence={...(metadata||{}),...structuredFacts,title:atlas?.title||indicator?.title||cleanTitle(metadata?.title||title,metadata?.organization||lead.source||''),description,...(facts.deadline?{deadline:facts.deadline}:{}),...(facts.eligibility?{eligibility:facts.eligibility,eligibilityExplicit:true}:{}),...(facts.organization?{organization:facts.organization}:{}),...(facts.status?{status:facts.status}:{})};
 // Google News RSS links point to opaque wrappers. Resolve only a small,
 // run-limited sample, then inspect the publisher page under the same evidence gate.
 if(googleNewsUrl&&!options.followed){
  let resolutionError=null;
  if(googleNewsResolutionAttempts<googleNewsResolveLimit){
   googleNewsResolutionAttempts++;
   try{
    const primaryUrl=await resolveGoogleNewsLinkFromPage(lead.url,html,{signal:controller.signal});
    if(primaryUrl&&allowed(primaryUrl)&&primaryUrl!==lead.url){
     googleNewsResolutionSuccesses++;
     const primary=await inspect({...lead,url:primaryUrl},{...options,followed:true});
     const sourceEvidence=String(lead.sourceEvidence||'Google News RSS discovery only; publisher page remains unverified.')
      .replace('The exact article URL was not resolved; this is not verification.','Google News RSS metadata only; not verification.');
     return {...primary,discoveryUrl:lead.url,sourceResolution:{discoveryUrl:lead.url,primaryUrl,primaryFinalUrl:primary.finalUrl||primaryUrl,kind:'google-news-url-resolution'},sourceEvidence:sourceEvidence+' Resolved publisher page still requires independent evidence review.',providers:lead.providers};
    }
    resolutionError='Google News resolver returned no safe publisher URL';
    googleNewsResolutionFailures++;
   }catch(e){resolutionError=String(e.message||e).slice(0,180);googleNewsResolutionFailures++}
  }else resolutionError='Per-run Google News resolution limit reached';
  lead={...lead,googleNewsResolutionError:resolutionError};
 }
 if(!title&&!description&&!String(pageEvidence.evidenceText||'').trim()&&!(pageEvidence.resourceLinks||[]).length&&!(pageEvidence.tabularData||[]).length&&!(pageEvidence.structuredData||[]).length){
  return {...lead,pageStatus:'non-informative',httpStatus:response.status,contentType,finalUrl:response.url||lead.url,checkedAt:new Date().toISOString(),reason:'HTML response contained no extractable title, description, page text, structured data, or resource links',editoriallyVerified:false};
 }
 // Aggregator/listing pages are discovery surfaces, not sufficient evidence by
 // themselves. Follow one clearly labelled external official/application link
 // once, then use the primary page's facts for the draft.
 const hasCallFacts=lead.category==='opportunities'&&facts.deadline&&facts.eligibilityExplicit;
 const software=pageEvidence.structuredData.find(item=>[].concat(item['@type']||[]).some(type=>/^(?:SoftwareApplication|SoftwareProduct|WebApplication)$/i.test(type)));
 const hasToolFacts=lead.category==='tools'&&software?.name&&hasDocumentedToolFunction([software.description,description].join(' '))
  &&(software.offers||software.operatingSystem||/download|browser|online|free|open source/i.test(description))
  &&!isEditorialPage({name:title,url:response.url||lead.url,desc:description});
 const fromAggregator=lead.category==='opportunities'&&isOpportunityAggregator(finalUrl);
 if(['opportunities','datasets','tools'].includes(lead.category)&&!options.followed&&!indicatorCode&&(!hasCallFacts||fromAggregator)&&!hasToolFacts&&!atlas){
  const primaryUrl=lead.category==='opportunities' ? officialOpportunityTarget(html,response.url||lead.url,{externalOnly:fromAggregator}) : primaryResourceTarget(html,response.url||lead.url,lead.category);
  if(primaryUrl){
   const primary=await inspect({...lead,url:primaryUrl},{...options,followed:true});
   if(['html-fetched','catalog-match'].includes(primary.pageStatus)){
    return {...primary,discoveryUrl:lead.url,sourceResolution:{discoveryUrl:lead.url,primaryUrl,primaryFinalUrl:primary.finalUrl||primaryUrl,kind:lead.category},sourceEvidence:lead.sourceEvidence||'',providers:lead.providers};
   }
  }
 }
 const dateMentions=[...html.replace(/<script\b[\s\S]*?<\/script>/gi,' ').replace(/<style\b[\s\S]*?<\/style>/gi,' ').replace(/<[^>]+>/g,' ').matchAll(/\b20\d{2}[-\/]\d{2}[-\/]\d{2}\b/g)].slice(0,12).map(x=>x[0]);
 return {...lead,tabularData:pageEvidence.tabularData,resourceLinks:pageEvidence.resourceLinks,structuredData:pageEvidence.structuredData,pageStatus:'html-fetched',httpStatus:response.status,contentType,finalUrl:response.url||lead.url,checkedAt:new Date().toISOString(),pageTitle:title,pageDescription:description||null,evidenceText:pageEvidence.evidenceText,structuredEvidence,deadline:lead.deadline||structuredEvidence?.deadline||null,eligibility:lead.eligibility||structuredEvidence?.eligibility||null,status:lead.status||structuredEvidence?.status||null,dateMentionsUnclassified:[...new Set(dateMentions)],fingerprint:crypto.createHash('sha256').update(html).digest('hex').slice(0,16),editoriallyVerified:false};
 }catch(e){return {...lead,pageStatus:'fetch-failed',error:String(e).slice(0,200),editoriallyVerified:false}}
 finally{clearTimeout(timer)}
}
async function main(){
 const input=JSON.parse(fs.readFileSync('intake/candidate-triage.json','utf8'));
 const previous=fs.existsSync('intake/lead-history-previous.json')?JSON.parse(fs.readFileSync('intake/lead-history-previous.json','utf8')):null;
 const capacity=previous?auditCapacity(previous.leads):{limit,pressure:null,policy:'no-history'};
 const effectiveLimit=Math.min(limit,capacity.limit);
 const retryPath='intake/review-retry-index.json';
 const retryIndex=fs.existsSync(retryPath)?require('./review-retry-index').validate(JSON.parse(fs.readFileSync(retryPath,'utf8'))):{items:[]};
 const retryIds=new Set(retryIndex.items.map(x=>x.id));
 const retryCategories=new Map(retryIndex.items.map(x=>[x.id,x.category]));
 const matchedRetryIds=new Set(Object.keys(previous?.leads||{}).filter(id=>retryIds.has(id)));
 for(const item of input.leads||[]){try{const id=require('./lead-identity').identity(item.url).id;if(retryIds.has(id))matchedRetryIds.add(id)}catch{}}
 const catalogIndex=loadCatalogIndex();
 const backlog=selectBacklog(previous,input.leads||[],effectiveLimit,new Date(),{retryIds,retryCategories,googleNewsResolveLimit,knownCatalog:item=>existingRecord(item,catalogIndex)});
 const selected=backlog.selected;
 const results=[];
 const concurrency=Math.min(12,Math.max(1,Number(process.env.LEAD_INSPECTION_CONCURRENCY||12)));
 let cursor=0;
 async function worker(){
  while(true){
   const index=cursor++;
   if(index>=selected.length)return;
   const item=selected[index];
   const evidence=await inspect(item,{catalogIndex});
   const recoveredCategory=item.classificationSample&&evidence.pageStatus==='html-fetched'
    ? classifyLead({pageTitle:evidence.pageTitle,evidenceText:evidence.pageDescription,url:evidence.finalUrl})
    : null;
   results[index]={...evidence,recoveredCategory,historicalId:item.id,historyAtSelection:item.origin,archivedRecheck:item.editorialStatus==='archived',requiresReopeningReview:item.editorialStatus==='archived'};
  }
 }
 await Promise.all(Array.from({length:Math.min(concurrency,selected.length)},()=>worker()));
 const statusCounts=results.reduce((a,x)=>(a[x.pageStatus]=(a[x.pageStatus]||0)+1,a),{});
 const httpStatusCounts=results.reduce((a,x)=>(x.httpStatus&&(a[x.httpStatus]=(a[x.httpStatus]||0)+1),a),{});
 const catalogRediscoveries=statusCounts['catalog-match']||0;
 const health=inspectionHealth(statusCounts,results.length-catalogRediscoveries);
 const htmlFetched=health.htmlFetched;
 const out={statusCounts,httpStatusCounts,catalogRediscoveries,degraded:health.degraded,inspectionHealth:health,generatedAt:new Date().toISOString(),policy:'Unverified evidence only. Date mentions are NOT deadlines.',eligibleForPublication:0,eligibleCandidates:backlog.eligibleReady,inspected:results.length,archivedRechecks:results.filter(x=>x.archivedRecheck).length,capacity:{configured:limit,effective:effectiveLimit,pressure:capacity.pressure,policy:capacity.policy},selection:{historyLoaded:previous!==null,backlogTotal:backlog.total,alreadyInCatalog:backlog.alreadyInCatalog,ready:backlog.ready,waiting:backlog.waiting,eligibleReady:backlog.eligibleReady,deferredWrappers:backlog.deferredWrappers,excluded:backlog.excluded,explorationSelected:backlog.explorationSelected,explorationPool:backlog.explorationPool,explorationRotatedRechecks:backlog.explorationRotatedRechecks,explorationNavigationExcluded:backlog.explorationNavigationExcluded,noDueItems:backlog.eligibleReady===0,retryIndexCount:retryIds.size,retryMatched:matchedRetryIds.size,retryUnmatched:retryIds.size-matchedRetryIds.size,retrySelected:selected.filter(item=>retryIds.has(item.id)).length,priorities:selected.reduce((a,x)=>{const group=x.origin==='new'?'new':x.editorialStatus==='archived'?'archivedRecheck':Number.isFinite(Date.parse(x.lastInspectedAt||''))?'dueRecheck':'historicalFirstInspection';a[group]=(a[group]||0)+1;return a;},{})},results};
 fs.writeFileSync('intake/lead-evidence.json',JSON.stringify(out,null,2)+'\n');
 if(process.env.GITHUB_STEP_SUMMARY)fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY,`### Fila de retomada\n- Índices: ${retryIds.size}\n- Encontrados no histórico ou na fila: ${matchedRetryIds.size}\n- Sem correspondência: ${retryIds.size-matchedRetryIds.size}\n- Selecionados para nova inspeção: ${out.selection.retrySelected}\n`);
 const resolutions=results.filter(x=>x.sourceResolution?.primaryUrl);
 const resolutionHosts=resolutions.reduce((a,x)=>{try{const h=new URL(x.sourceResolution.primaryUrl).hostname;a[h]=(a[h]||0)+1}catch{}return a},{});
 console.log(JSON.stringify({inspected:results.length,catalogRediscoveries,alreadyInCatalog:backlog.alreadyInCatalog,htmlFetched,statusCounts,httpStatusCounts,degraded:out.degraded,inspectionStatus:health.status,successRate:health.successRate,officialResolutions:resolutions.length,resolutionHosts,googleNewsResolution:{attempted:googleNewsResolutionAttempts,resolved:googleNewsResolutionSuccesses,failed:googleNewsResolutionFailures,limit:googleNewsResolveLimit}}));
}

if(require.main===module)main().catch(e=>{console.error(e);process.exitCode=1});
module.exports={inspect};

