// Deterministic backlog rotation across historical public leads, not just today's discovery.
const {identity,isStaticEditorialAsset}=require('./lead-identity');
const {articleIdFromGoogleNewsUrl,storedPublisherUrl}=require('./google-news-link');
const {classifyLead}=require('./lead-category');
const TERMINAL=new Set(['published','duplicate','rejected']);
const isArchivedOpportunity=lead=>lead.editorialStatus==='archived'&&lead.archiveKind==='closed-opportunity';
const isGoogleNewsWrapper=url=>Boolean(articleIdFromGoogleNewsUrl(url));
const hasPublisherResolution=lead=>isGoogleNewsWrapper(lead.url)&&Boolean(lead.sourceResolution?.primaryUrl);
const materializeResolution=lead=>hasPublisherResolution(lead)?{...lead,url:lead.sourceResolution.primaryUrl,historicalId:lead.id}:lead;
function recheckDays(lead){
 if(isGoogleNewsWrapper(lead.url)&&!lead.sourceResolution?.primaryUrl)return 0;
 if(isArchivedOpportunity(lead))return 30;
 if(lead.pageStatus==='http-error'&&Number(lead.httpStatus)===404)return 14;
 if(lead.pageStatus==='fetch-failed'||lead.pageStatus==='http-error')return 3;
 if(lead.category==='opportunities')return 7;
 return 21;
}
function selectBacklog(previous,current,limit=10,now=new Date(),options={}){
 const seen=new Map();
 for(const [id,lead] of Object.entries(previous?.leads||{})){
  if(lead.classification!=='needs-editorial-review'||TERMINAL.has(lead.editorialStatus)||(lead.editorialStatus==='archived'&&!isArchivedOpportunity(lead)))continue;
  seen.set(id,{...lead,id,origin:'historical'});
 }
 for(const lead of current||[]){
  if(lead.classification!=='needs-editorial-review')continue;
  let id;try{id=identity(lead.url).id}catch{continue}
  const historical=previous?.leads?.[id];
  if(historical&&(TERMINAL.has(historical.editorialStatus)||historical.editorialStatus==='archived')){
   // A credible edition change deserves inspection, even with the same URL.
   // Keep the persisted editorial decision intact and respect a daily cooldown.
   if(lead.catalogRenewalHint===true&&['published','archived'].includes(historical.editorialStatus)){
    seen.set(id,{...historical,...lead,id,origin:'historical',editorialStatus:historical.editorialStatus,lastInspectedAt:historical.lastInspectedAt});
   }
   continue;
  }
  if(!seen.has(id))seen.set(id,{...lead,id,origin:'new'});
  else{
   const prior=seen.get(id);
   const category=(!prior.category||prior.category==='uncategorized')&&['opportunities','datasets','tools'].includes(lead.category)?lead.category:prior.category;
   const generic=/^(?:untitled candidate|dataset candidate|read more|learn more|saiba mais|apply)$/i;
   const title=generic.test(String(prior.title||'').trim())&&lead.title&&!generic.test(String(lead.title).trim())?lead.title:prior.title;
   const recovered=storedPublisherUrl(lead);
   const sourceResolution=prior.sourceResolution||(recovered?lead.sourceResolution:null);
   seen.set(id,{...prior,category,title,...(lead.catalogRenewalHint===true?{catalogRenewalHint:true}:{}),...(lead.catalogUrlAmbiguous===true?{catalogUrlAmbiguous:true}:{}),...(sourceResolution?{sourceResolution}:{})});
  }
 }
 const indirect=x=>/^https:\/\/news\.google\.com\/rss\/articles\//i.test(x.url||'')?1:0;
 const categoryRank=x=>({opportunities:0,datasets:1,tools:2,uncategorized:3}[x.category]??4);
 const accessibilityRank=x=>['http-error','fetch-failed','non-html','blocked-url'].includes(x.pageStatus)?1:0;
 const nowMs=now.getTime();
 const all=[...seen.values()].filter(item=>!isStaticEditorialAsset(item.url));
 // Keep navigation and other low-signal pages outside the evidence batch.
 // A limited share of routine rechecks can rotate into first visits below.

 function isNoiseCandidate(x){
  const title=String(x.title||'').trim();
  const url=String(x.url||'');
  if(x.category==='opportunities'&&(/^(?:https:\/\/)?(?:www\.)?(?:fapesp\.br\/comosubmeterproposta(?:\/?|\?.*)|linkedin\.com\/(?:company|in)\/)/i.test(url)||/^(?:how to submit proposals?|como submeter propostas?)$/i.test(title)))return true;
  if(x.category==='tools'&&(/^(?:skip to main content|related changes|what links here|visit tool|all tools|li(?:n|nked)i)/i.test(title)||/linkedin\.com\/(?:company|in)\//i.test(url)||/mediawiki\.org\/wiki\/(?:Special:|Moderator_Tools|Toolserver:)/i.test(url)||/wikidata\.org\/wiki\/Wikidata:Tools\//i.test(url)||/(?:\/(?:courses?|tv|news|articles?|blog|events?)(?:\/|$)|#content$)/i.test(url)))return true;
  if(x.category==='datasets'&&(/^(?:skip to main content|related changes|what links here|dados abertos|datasets?\s*\(\d[\d,.]*\)|research group|in[ií]cio|home|data sources|data dictionary|our bulk data distributions)$/i.test(title)||/mediawiki\.org\/wiki\/Special:/i.test(url)||/opensanctions\.org\/datasets\/sources\/?|opensanctions\.org\/reference\/?/i.test(url)||/#content$/i.test(url)))return true;
  return false;
 }
 const isCatalogCategory=item=>['opportunities','datasets','tools'].includes(item.category);
 const retryCategories=options.retryCategories instanceof Map?options.retryCategories:new Map();
 const restored=all.map(x=>{
  const category=retryCategories.get(x.id);
  return (!x.category||x.category==='uncategorized')&&['opportunities','datasets','tools'].includes(category)?{...x,category}:x;
 });
 const classified=restored.filter(x=>isCatalogCategory(x)&&!isNoiseCandidate(x)).map(materializeResolution);
 const actionable=options.knownCatalog?classified.filter(item=>!options.knownCatalog(item)):classified;
 const alreadyInCatalog=classified.length-actionable.length;
 // Archived records use the most recent review or inspection as their recheck anchor.
 const inspectedAnchor=x=>{
  if(!isArchivedOpportunity(x)||x.catalogRenewalHint)return x.lastInspectedAt;
  const timestamps=[x.reviewedAt,x.lastInspectedAt].map(v=>Date.parse(v||'')).filter(Number.isFinite);
  return timestamps.length?new Date(Math.max(...timestamps)).toISOString():null;
 };
 const retryIds=options.retryIds instanceof Set?options.retryIds:new Set();
 const retryDue=x=>{
  if(!retryIds.has(x.id)||isArchivedOpportunity(x))return false;
  const delay=['http-error','fetch-failed'].includes(x.pageStatus)?recheckDays(x):1;
  return !x.lastInspectedAt||!Number.isFinite(Date.parse(x.lastInspectedAt))||nowMs-Date.parse(x.lastInspectedAt)>=delay*86400000;
 };
 const ready=actionable.filter(x=>{if(Date.parse(x.retryAfterAt||'')>nowMs)return false;const at=inspectedAnchor(x);return retryDue(x)||!at||!Number.isFinite(Date.parse(at))||nowMs-Date.parse(at)>=(x.catalogRenewalHint?1:recheckDays(x))*86400000});
 ready.sort((a,b)=>Number(isArchivedOpportunity(a))-Number(isArchivedOpportunity(b))||
  categoryRank(a)-categoryRank(b)||
  accessibilityRank(a)-accessibilityRank(b)||
  Number(Boolean(a.lastInspectedAt))-Number(Boolean(b.lastInspectedAt))||
  indirect(a)-indirect(b)||
  Number(a.origin==='historical')-Number(b.origin==='historical')||
  String(a.lastInspectedAt||a.firstSeen||'').localeCompare(String(b.lastInspectedAt||b.firstSeen||''))||
  String(a.id).localeCompare(String(b.id)));
 const cap=Math.min(Math.max(1,limit),600);
 const balancedTake=(items,n,reserved=[])=>{
  const categories=['opportunities','datasets','tools'];
  const selected=reserved.slice(0,n),used=new Set(selected.map(x=>x.id));
  const base=Math.floor(n/categories.length),remainder=n%categories.length;
  categories.forEach((category,index)=>{
   const quota=base+(index<remainder?1:0);
   if(selected.filter(x=>x.category===category).length>=quota)return;
   for(const item of items){
    if(selected.length>=n||used.has(item.id)||item.category!==category)continue;
    selected.push(item);used.add(item.id);
    if(selected.filter(x=>x.category===category).length>=quota)break;
   }
  });
  for(const item of items){if(selected.length>=n)break;if(!used.has(item.id)){selected.push(item);used.add(item.id)}}
  return selected;
 };
 const unresolvedWrappers=ready.filter(x=>isGoogleNewsWrapper(x.url)&&!x.sourceResolution?.primaryUrl)
  .sort((a,b)=>String(a.lastInspectedAt||a.firstSeen||'').localeCompare(String(b.lastInspectedAt||b.firstSeen||''))||String(a.id).localeCompare(String(b.id)))
 const wrapperLimit=Math.min(options.googleNewsResolveLimit??6,Math.max(1,Math.floor(cap/3)));
 const freshWrappers=wrapperLimit>=9?unresolvedWrappers.filter(item=>{
  const firstSeen=Date.parse(item.firstSeen||'');
  return item.category==='opportunities'&&!item.lastInspectedAt&&(item.origin==='new'||Number.isFinite(firstSeen)&&nowMs-firstSeen<=7*86400000);
 }).slice(0,Math.floor(wrapperLimit/3)):[];
 const freshWrapperIds=new Set(freshWrappers.map(item=>item.id));
 const googleNewsReserve=[...freshWrappers,...unresolvedWrappers.filter(item=>!freshWrapperIds.has(item.id))].slice(0,wrapperLimit);
 const reserveIds=new Set(googleNewsReserve.map(x=>x.id));
 // Only the reserved wrappers consume the small resolver budget. The rest stay
 // in history and rotate on later runs without wasting HTML requests or slots.
 // Repeated HTTP failures on a host must not consume an entire category's
 // inspection budget. Keep a bounded sample for recovery checks.
 const hostOf=x=>{try{return new URL(x.url).hostname.toLowerCase().replace(/^www\./,'')}catch{return null}};
 const hostHealth=new Map();
 for(const item of classified){
  const host=hostOf(item);if(!host)continue;
  const key=item.category+'|'+host,health=hostHealth.get(key)||{failures:0,inspected:0};
  if(item.lastInspectedAt&&item.pageStatus){
   health.inspected++;
   if(item.pageStatus==='http-error'&&[403,429,500,502,503,504].includes(Number(item.httpStatus)))health.failures++;
  }
  hostHealth.set(key,health);
 }
 const sampledHosts=new Map(),hostLimit=Math.max(5,Math.floor(cap/20));
 const eligibleReady=ready.filter(x=>{
  if(isGoogleNewsWrapper(x.url)&&!x.sourceResolution?.primaryUrl&&!reserveIds.has(x.id))return false;
  const host=hostOf(x);if(!host)return false;
  const key=x.category+'|'+host,health=hostHealth.get(key);
  if(!health||health.failures<5||health.failures/health.inspected<0.75)return true;
  const count=sampledHosts.get(key)||0;
  if(count>=hostLimit)return false;
  sampledHosts.set(key,count+1);
  return true;
 });
 const translationRetry=balancedTake(eligibleReady.filter(retryDue),Math.min(30,Math.max(1,Math.floor(cap/4))));
 const reservedFirst=cap>=18?[...new Map([...translationRetry,...googleNewsReserve].map(item=>[item.id,item])).values()].slice(0,cap):translationRetry;
 const reservedIds=new Set(reservedFirst.map(item=>item.id));
 const active=eligibleReady.filter(x=>!reservedIds.has(x.id)&&(!isArchivedOpportunity(x)||x.catalogRenewalHint));
 // Give fresh links, old links awaiting their first visit, and due rechecks
 // each a turn within every category. Unused shares go to the other groups.
 const groupsByCategory=new Map();
 for(const item of active){
  if(!groupsByCategory.has(item.category))groupsByCategory.set(item.category,[[],[],[]]);
  const cohort=item.origin==='new'?0:Number.isFinite(Date.parse(item.lastInspectedAt||''))?2:1;
  groupsByCategory.get(item.category)[cohort].push(item);
 }
 const ordered=[];
 for(const groups of groupsByCategory.values()){
  for(let i=0;i<Math.max(...groups.map(group=>group.length));i++){
   for(const group of groups)if(group[i])ordered.push(group[i]);
  }
 }
 // Closed calls only use surplus slots, after active candidates are selected.
 const selected=balancedTake(ordered,cap,reservedFirst);
 const archived=eligibleReady.filter(x=>isArchivedOpportunity(x)&&!x.catalogRenewalHint);
 selected.push(...archived.slice(0,cap-selected.length));
 // Use spare slots first. Within a full batch, rotate a bounded share of
 // routine rechecks. First visits, explicit retries and urgent calls keep their slots.
 const spare=cap-selected.length;
 const urgent=item=>{
  const deadline=Date.parse(item.deadline||item.structuredEvidence?.deadline||'');
  return item.category==='opportunities'&&Number.isFinite(deadline)
   &&deadline>=nowMs-86400000&&deadline-nowMs<=30*86400000;
 };
 const replaceable=selected.filter(item=>item.origin==='historical'
  &&Number.isFinite(Date.parse(item.lastInspectedAt||''))&&!reservedIds.has(item.id)
  &&!retryIds.has(item.id)&&!item.catalogRenewalHint&&item.reviewPriority!=='high'&&!urgent(item)).reverse();
 const reservedExploration=Math.min(replaceable.length,Math.floor(cap/20),12);
 const explorationLimit=Math.min(spare+reservedExploration,Math.floor(cap/10),30);
 const sampleEligible=restored.filter(item=>!isCatalogCategory(item)&&!item.lastInspectedAt
  &&!(Date.parse(item.retryAfterAt||'')>nowMs)&&!isGoogleNewsWrapper(item.url)
  &&(!options.knownCatalog||!options.knownCatalog(item)));
 const navigation=item=>{
  const title=String(item.title||'').trim();
  const path=new URL(item.url).pathname.replace(/\/+$/,'');
  return /^(?:home|in[ií]cio|skip to main content|ir para o conte[uú]do|menu|login|sign in|contato|contact|privacy policy)$/i.test(title)
   ||/^\/(?:login|sign-in|contato|contact|privacy(?:-policy)?)$/i.test(path);
 };
 let explorationNavigationExcluded=0;
 const exploration=[];
 for(const item of sampleEligible){
  if(!hostOf(item))continue;
  if(navigation(item)){explorationNavigationExcluded++;continue;}
  const category=classifyLead({title:item.title,url:item.url});
  exploration.push({item,signal:category!=='uncategorized'});
 }
 exploration.sort((a,b)=>Number(b.signal)-Number(a.signal)
  ||String(a.item.firstSeen||'').localeCompare(String(b.item.firstSeen||''))||a.item.id.localeCompare(b.item.id));
 const hostExploration=new Map(),explored=[];
 for(const {item} of exploration){
  if(explored.length>=explorationLimit)break;
  const host=hostOf(item);
  const count=hostExploration.get(host)||0;
  if(count>=3)continue;
  explored.push({...item,classificationSample:true});
  hostExploration.set(host,count+1);
 }
 const explorationRotatedRechecks=Math.max(0,explored.length-spare);
 const rotatedIds=new Set(replaceable.slice(0,explorationRotatedRechecks).map(item=>item.id));
 const finalSelection=selected.filter(item=>!rotatedIds.has(item.id)).concat(explored);
 return {
  explorationSelected:explored.length,explorationPool:exploration.length,explorationNavigationExcluded,explorationRotatedRechecks,
  selected:finalSelection,total:all.length,alreadyInCatalog,ready:ready.length,waiting:actionable.length-ready.length,
  eligibleReady:eligibleReady.length+explored.length,deferredWrappers:ready.filter(x=>isGoogleNewsWrapper(x.url)&&!x.sourceResolution?.primaryUrl&&!reserveIds.has(x.id)).length,
  deferredDatasetHost:ready.filter(x=>x.category==='datasets').length-eligibleReady.filter(x=>x.category==='datasets').length,
  deferredFailedHost:ready.filter(x=>!isGoogleNewsWrapper(x.url)).length-eligibleReady.filter(x=>!isGoogleNewsWrapper(x.url)).length,
  excluded:all.length-actionable.length
 };
}
module.exports={selectBacklog,recheckDays};
