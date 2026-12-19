#!/usr/bin/env node
// Promote explicitly verified editorial records to public catalogs and the dated changelog.
// No candidate is considered approved merely because a collector found it.
const fs=require('node:fs'),vm=require('node:vm'),crypto=require('node:crypto');
const {cleanText,cleanTitle,cleanSummary}=require('./editorial-text');
const {rollingApplicationEvidence}=require('./editorial-page-evidence');
const {normalizeToolName,eligibilityScope}=require('./build-editorial-record-drafts');
const {hasDocumentedToolFunction,isEditorialPage,hasGenericToolIdentity}=require('./tool-publication-evidence');
const {onlyEducationAidTargets}=require('./world-bank-indicator-evidence');
const {datasetCollection}=require('../data/dataset-collections');
const {isSoftware}=require('../data/tool-resource-types');
const {deadlinePassed}=require('../data/deadlines');
const {assertPublicationContent}=require('./public-content-policy');
const {correctionValues,correctedRecord,matchesCorrection}=require('./opportunity-correction');
const {urlKey}=require('./public-catalog-index');
const manifest=process.argv[2]||'intake/approved-publications.json';
const source=JSON.parse(fs.readFileSync(manifest,'utf8'));
if(!Array.isArray(source.approved))throw Error('Manifest requires approved[]');
const spec={
 opportunities:{path:'data/opportunities.js',type:'nova-oportunidade',field:'rules',title:'title'},
 datasets:{path:'data/datasets.js',type:'dados',field:'url',title:'name'},
 tools:{path:'data/tools.js',type:'ferramentas',field:'url',title:'name'}
};
const ctx={window:{RADAR_PARTS:{}}};vm.createContext(ctx);
for(const name of [...Object.keys(spec).map(x=>spec[x].path),'data/changelog.js'])vm.runInContext(fs.readFileSync(name,'utf8'),ctx,{filename:name});
if(fs.existsSync('data/sources.js'))vm.runInContext(fs.readFileSync('data/sources.js','utf8'),ctx,{filename:'data/sources.js'});
const publicOpportunitiesPath='data/public-opportunities.js';
const publicContext={window:{RADAR_PARTS:{}}};
if(fs.existsSync(publicOpportunitiesPath)){
 vm.runInNewContext(fs.readFileSync(publicOpportunitiesPath,'utf8'),publicContext,{filename:publicOpportunitiesPath});
 if(!Array.isArray(publicContext.window.RADAR_PARTS.opportunities))throw Error('Invalid public opportunity catalog');
}
const existingPublic=publicContext.window.RADAR_PARTS.opportunities;
const publicById=new Map((existingPublic||[]).map(record=>[record.id,record]));
const corrections=new Map();
const D=ctx.window.RADAR_PARTS,insertions={opportunities:[],datasets:[],tools:[]},log=[],rejected=[],familyCovered=[],refreshedOpportunityIds=new Set(),renewedOpportunityIds=new Set(),renewals=[];
const dateParts=Object.fromEntries(new Intl.DateTimeFormat('en-US',{timeZone:'America/Bahia',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date()).map(p=>[p.type,p.value]));
const today=[dateParts.year,dateParts.month,dateParts.day].join('-');
const safeUrl=x=>{try{const u=new URL(x);return u.protocol==='https:'&&!!u.hostname}catch{return false}};
const safeOrganization=x=>{
 const value=String(x||'').trim();
 return value.length>0&&value.length<=120&&/^[A-ZÀ-Þ]/u.test(value)
  &&!/^(?:that|which|who|this|these|those)\b/i.test(value)
  &&!/\b(?:will assume|must assume|can apply|should apply|is open to|are open to)\b/i.test(value);
};
const genericToolListingEvidence=(record,proof)=>{
 const text=[record.name||'',record.url||'',record.desc||'',proof.evidence||''].join(' ');
 return /^(?:tools?(?: and resources)?|resources and tools|data portals? (?:&|and) tools|world bank open data)$/i.test(String(record.name||'').trim())
  ||/who\.int\/data\/inequality-monitor\/tools-resources|data\.worldbank\.org\/products\/tools/i.test(String(record.url||''))
  ||/\bdata portals? (?:&|and) tools\b/i.test(text);
};
const genericOpportunityTitle=/^(?:how to apply|about(?: the fellowship)?|application|apply now)$/i;

const placeholder=x=>!String(x||'').trim()||/^(?:n\/?a|unknown|not provided|não informado(?: na fonte estruturada)?|não disponível|desconhecido)$/i.test(String(x).trim());
const canonicalUrl=x=>{const u=new URL(x);u.hash='';u.hostname=u.hostname.toLowerCase();u.pathname=u.pathname.replace(new RegExp('/+$'),'')||'/';return u.toString()};
const programSources=new Set((D.sources||[]).filter(x=>/oportunidad/i.test(x.category||'')&&/^(?:programa (?:de )?(?:fellowship|bolsas?|financiamento)|pr[eê]mio|edital)/i.test(x.type||'')).filter(x=>safeUrl(x.url)).map(x=>canonicalUrl(x.url)));
const primaryCall=record=>!aggregator(record)&&safeUrl(record.rules)&&programSources.has(canonicalUrl(record.rules));
const existingUrls=new Map();
for(const [category,rule] of Object.entries(spec))for(const existing of D[category]||[]){const value=existing[rule.field];if(safeUrl(value))existingUrls.set(canonicalUrl(value),existing.id)}
const resourceAliases=new Map();
const resourceAlternateUrls=new Map();
const resourceKey=(category,value)=>category+':'+value;
for(const category of ['tools','datasets'])for(const resource of D[category]){
 const officialUrls=new Set([resource.url,...(resource.alternateUrls||[])].map(urlKey).filter(Boolean));
 if(!resource.aliases?.length)continue;
 for(const id of resource.aliases)resourceAliases.set(resourceKey(category,id),{id,primaryId:resource.id,category,officialUrls});
 for(const url of officialUrls)resourceAlternateUrls.set(resourceKey(category,url),resource.id);
}
const aliasPath='intake/publication-aliases.json';
const registeredAliases=fs.existsSync(aliasPath)?JSON.parse(fs.readFileSync(aliasPath,'utf8')).aliases:[];
const aliasesById=new Map(registeredAliases.map(alias=>[alias.id,alias]));
for(const {id,primaryId,category} of registeredAliases){
 if(category!=='opportunities'||!/^[-a-z0-9]+$/.test(id)||!/^[-a-z0-9]+$/.test(primaryId)||aliasesById.has(primaryId)){
  throw Error('Invalid stored opportunity alias: '+id);
 }
}
if(aliasesById.size!==registeredAliases.length)throw Error('Duplicate stored opportunity alias');
const aliasEditionKey=(rules,deadline)=>{
 const url=urlKey(rules);
 return url?JSON.stringify([url,deadline??null]):null;
};
const aliasesByEdition=new Map(registeredAliases.filter(alias=>alias.rules).map(alias=>[
 aliasEditionKey(alias.rules,alias.deadline),alias
]));
const approvedIds=new Set();
for(const entry of source.approved){
 try{
 const category=entry.category,rule=spec[category],record=entry.record||{},proof=entry.review||{};
 if(category==='opportunities'){
  record.title=cleanTitle(record.title,record.org);
  record.summary=cleanSummary(record.summary,record.title,record.org);
  if(record.desc)record.desc=record.summary;
 }else if(category==='datasets'){
  record.name=cleanTitle(record.name,record.org);
  if(record.description)record.description=cleanText(record.description,1200);
 }else if(category==='tools'){
  record.name=cleanTitle(record.name,record.org);
  record.desc=cleanText(record.desc,1600);
 }
 if(!rule)throw Error('Unknown publication category: '+category);
 if(!record.id||!/^[-a-z0-9]+$/.test(record.id))throw Error('Invalid record ID');
 if(approvedIds.has(record.id))throw Error('Duplicate approval: '+record.id);
 approvedIds.add(record.id);
 if(['tools','datasets'].includes(category)){
  const aliases=resourceAliases.get(resourceKey(category,record.id));
  const alternateOwner=resourceAlternateUrls.get(resourceKey(category,urlKey(record.url)));
  if(aliases){
   if(!aliases.officialUrls.has(urlKey(record.url)))throw Error('A resource alias cannot be reused for a different URL: '+record.id);
   continue;
  }
  if(alternateOwner&&alternateOwner!==record.id)throw Error('Official URL already published under '+alternateOwner+': '+record.id);
 }

 if(category==='opportunities'){
  const edition=aliasEditionKey(record.rules,record.deadline);
  const registered=aliasesById.get(record.id);
  if(registered){
   if(registered.rules&&aliasEditionKey(registered.rules,registered.deadline)!==edition){
    throw Error('An opportunity alias cannot be reused for a different source or edition: '+record.id);
   }
   continue;
  }
  const duplicate=edition&&aliasesByEdition.get(edition);
  if(duplicate&&record.id!==duplicate.primaryId&&!D.opportunities.some(item=>item.id===record.id)){
   aliasesById.set(record.id,{...duplicate,id:record.id});
   continue;
  }
 }
 const historicalRecord=D[category].find(x=>x.id===record.id&&x[rule.field]===record[rule.field])
  ||(category==='opportunities'&&aggregator(record)&&editionKey(record)&&D.opportunities.some(x=>primaryCall(x)&&editionKey(x)===editionKey(record)));
 const machinePolicy=proof.reviewPolicyVersion==='radar-evidence-v1'||proof.reviewedBy==='Radar evidence gate v1';
 const collection=category==='datasets'?datasetCollection(record):null;
 if(machinePolicy&&!historicalRecord&&collection&&[...D.datasets,...insertions.datasets].some(item=>datasetCollection(item)?.key===collection.key)){
  familyCovered.push(record.id);approvedIds.delete(record.id);continue;
 }
 const automatedReview=/auditoria automática|automatic(?:ally|ed)?|automated|\b(?:bot|robot)\b/i.test(String(proof.reviewedBy||''));
 const boilerplateEvidence=/metadados estruturados explícitos da própria fonte confirmam os campos publicados|fonte primária https, página html acessível/i.test(String(proof.evidence||''));
 let machineValid=false;
 if(machinePolicy){
  const requiredChecks={opportunities:['callSignal','eligibility'],datasets:['datasetSignal','directResource','format','coverage'],tools:['productSignal','function','access']}[category]||[];
  const checkedAt=Date.parse(proof.checkedAt||''),age=Date.now()-checkedAt;
  const digest=crypto.createHash('sha256').update(String(proof.evidence||'')).digest('hex');
  machineValid=proof.reviewedBy==='Radar evidence gate v1'&&proof.reviewPolicyVersion==='radar-evidence-v1'
   &&proof.decision==='approved'&&proof.sourceStatus===200&&/^(?:text\/html|application\/xhtml\+xml)(?:\s*;|$)/i.test(proof.contentType||'')
   &&Number.isFinite(checkedAt)&&age>=0&&(age<=24*60*60*1000||Boolean(historicalRecord))
   &&proof.reviewedAt===String(proof.checkedAt).slice(0,10)
   &&digest===proof.evidenceHash&&requiredChecks.length>0
   &&requiredChecks.every(key=>proof.evidenceChecks?.[key]===true);
 }
 if(proof.decision!=='approved'||!proof.reviewedBy||(automatedReview&&!machineValid)||(machinePolicy&&!machineValid)||boilerplateEvidence||!/^\d{4}-\d{2}-\d{2}$/.test(proof.reviewedAt||'')||!safeUrl(proof.officialUrl)||!proof.evidence||String(proof.evidence).length<25)throw Error('Missing item-level editorial verification: '+record.id);
 if(!record[rule.title]||!safeUrl(record[rule.field]))throw Error('Missing public record fields: '+record.id);
 if(new URL(proof.officialUrl).hostname!==new URL(record[rule.field]).hostname)throw Error('Official source does not match record: '+record.id);
 if(category==='opportunities'&&(()=>{const u=new URL(record.rules);return /(^|\.)poynter\.org$/i.test(u.hostname)&&/^\/shop\/?$/i.test(u.pathname)})())throw Error('Opportunity source is a training directory, not an individual call: '+record.id);
 if(category==='opportunities'&&genericOpportunityTitle.test(String(record.title||'').trim()))throw Error('Opportunity requires a specific named program, not a generic application page: '+record.id);
 if(category==='opportunities'&&record.org&&!safeOrganization(record.org))throw Error('Opportunity organization field is not a valid organization name: '+record.id);
 if(category==='opportunities'&&(!record.deadlineStatus||!record.eligibility||!record.status))throw Error('Opportunity requires deadline status, eligibility and status: '+record.id);
 if(category==='datasets'){
  if(!record.coverage||!record.limitations)throw Error('Dataset requires coverage and limitations: '+record.id);
  const datasetText=[record[rule.title],record[rule.field],record.coverage,record.description,record.kind].join(' ');
  const genericTitle=/^(in[ií]cio|inicio|home|start|eventos?|events?|about|sobre|contact|contato|menu|search|login|register|news|blog|resources?|opportunities?|calend[áa]rio|calendar)$/i.test(String(record[rule.title]).trim());
  const navNoise=/ir para o (conte[uú]do|menu|navega[cç][aã]o|rodap[eé]|mapa do site|in[ií]cio|p[aá]gina inicial|busca)|aten[cç][aã]o! seu navegador|nome do site/i.test(String(record.coverage));
  const datasetSignal=/(dataset|data[- ]?catalog|open[- ]?data|dados?[- ]abertos?|database|base de dados|catalog|cat[aá]logo de dados|api|csv|json|estat[ií]stic|indicador|microdados|portal(?:.{0,20})dados|data portal|geodados|datacatalog|\/datasets?\/)/i.test(datasetText);
  const excludedPage=/calendly\.com|github\.com\/[^\s]+\/(?:security\/advisories|blob\/)[^\s]*(?:CODE_OF_CONDUCT|code_of_conduct)|opensanctions\.org\/docs\/metadata|forum\.ecmwf\.int\/t\/|\/(?:blog|articles?|news|posts?)\//i.test(String(record[rule.field])+' '+datasetText);
  const unverifiedFormat=placeholder(record.format);
  const announcementOrArticle=/\b(feedback[- ]gathering survey|new dataset published|dataset transparency mandates|how we.ve built|data sources)\b/i.test(String(record[rule.title]));
  if(excludedPage||announcementOrArticle||!['dataset','catalog','portal','system'].includes(String(record.kind||'').toLowerCase())||!record.org||/^forum$/i.test(String(record.org))||unverifiedFormat)throw Error('Dataset lacks a direct, usable resource and verified access format: '+record.id);
  if(genericTitle||navNoise||!datasetSignal)throw Error('Dataset evidence is insufficient or page is generic/navigation: '+record.id);
 }
 if(category==='tools'){
  if(machinePolicy&&!historicalRecord&&!isSoftware(record))throw Error('Automatic tool publication requires a software product: '+record.id);
  if(!record.kind||!record.desc||record.desc.length<70)throw Error('Tool requires kind and substantive description with limitations: '+record.id);
  if(isEditorialPage(record,proof))throw Error('Tool evidence identifies a news story or report, not a software product: '+record.id);
  if(hasGenericToolIdentity(record,proof))throw Error('Tool evidence describes an organization or generic function, not a named software product: '+record.id);
  if(genericToolListingEvidence(record,proof))throw Error('Tool evidence identifies a directory or index page, not a software product: '+record.id);
  const jlabPublicationPage=(()=>{try{const u=new URL(record.url),host=(u.hostname.toLowerCase().startsWith('www.')?u.hostname.slice(4):u.hostname.toLowerCase()),path=u.pathname.toLowerCase();return (host==='j-lab.org'&&path.startsWith('/publications/'))||(host==='sej.org'&&(path==='/library/reporting-tools/overview'||path==='/library/reporting-tools/overview/'))}catch{return false}})();
  const socialPlatformPage=/^https?:\/\/(?:www\.)?(?:instagram\.com|facebook\.com|linkedin\.com|tiktok\.com|x\.com|twitter\.com|youtube\.com|youtu\.be|threads\.net|reddit\.com|pinterest\.com|t\.me)(?:\/|$)/i.test(String(record.url));
  const excludedToolPage=jlabPublicationPage||socialPlatformPage||new RegExp("mediawiki\\.org|wikidata\\.org/wiki/Special:NewItem|github\\.com/[^\\s]+/blob/|/news/|/item/|/program(?:/|$)|substack\\.com|/blog/|/conference(?:/|$)|/events?(?:/|$)","i").test(String(record.url));
  const genericToolKind=/^(?:tool|ferramenta|software|application|aplicativo)$/i.test(String(record.kind||'').trim());
  const nonToolTitle=/\b(?:blog|newsletter|conference|festival|portfolio|curated list|courses?|tutorial|researcher|designer|artist|interactive news)\b/i.test([record.name,record.kind].join(' '));
  const navigationTool=/jump to content|main menu|navigation|create account|log in|personal tools|toggle the table|page discussion|read edit view history|contents move to sidebar|search search/i.test(String(record.desc));
  if(excludedToolPage||genericToolKind||nonToolTitle||navigationTool)throw Error('Tool evidence is insufficient or page is navigation, article, profile or event: '+record.id);
 }
 const old=D[category].find(x=>x.id===record.id);
 if(!old&&entry.translation?.status==='needs_review')throw Error('Translation needs editorial review: '+record.id);
 if(!old&&!historicalRecord)assertPublicationContent(category,record,{requireCompleteSummary:machinePolicy});
 if(!old&&machinePolicy&&category==='datasets'&&onlyEducationAidTargets(record))throw Error('Education aid series contains only confirmed targets in the inspected sample: '+record.id);
 const canonical=canonicalUrl(record[rule.field]);
 const matchingId=existingUrls.get(canonical);
 if(matchingId&&matchingId!==record.id)throw Error('Official URL already published under '+matchingId+': '+record.id);
 if(proof.correction){
  const released=publicById.get(record.id);
  if(!released||!old||machinePolicy||automatedReview||proof.renewal||entry.translation?.status==='needs_review'){
   throw Error('Correction requires an existing public opportunity and an explicit editorial approval: '+record.id);
  }
  const values=correctionValues(entry);
  const revised=correctedRecord(entry,old,released,values,today);
  if(canonicalUrl(proof.officialUrl)!==canonicalUrl(revised.rules)||
     (revised.apply!=null&&!safeUrl(revised.apply))||
     !['aberta','encerrada','preparar','monitorar','descartada'].includes(revised.status)||
     !revised.deadlineStatus||String(revised.scope||'').trim().length<10){
   throw Error('Correction requires a verified source, status and scope: '+record.id);
  }
  assertPublicationContent(category,revised,{requireCompleteSummary:true});
  if(!matchesCorrection(old,values)||!matchesCorrection(released,values)){
   const previousUrl=canonicalUrl(old.rules);
   if(existingUrls.get(previousUrl)===record.id)existingUrls.delete(previousUrl);
   existingUrls.set(canonical,record.id);
   Object.assign(old,revised);
   corrections.set(record.id,{values,title:revised.title,recordId:record.id});
  }
  continue;
 }
 if(!old)existingUrls.set(canonical,record.id);
 if(old){
  if(old[rule.field]!==record[rule.field])throw Error('Existing record requires explicit update workflow: '+record.id);
  if(category==='opportunities'&&proof.renewal&&old.deadline===proof.renewal.previousDeadline){
   const newDeadline=String(record.deadline||'');
   if(!machineValid||!machinePolicy||Date.now()-Date.parse(proof.checkedAt)>86400000||proof.renewal.previousTitle!==old.title
    ||proof.evidenceChecks?.deadline!==newDeadline||!/^\d{4}-\d{2}-\d{2}$/.test(newDeadline)
    ||newDeadline<=old.deadline||deadlinePassed(record)||record.status!=='aberta'
    ||!['elegível','parcial','inelegível','restrita'].includes(record.eligibility))throw Error('Opportunity renewal lacks verified new edition and deadline: '+record.id);
   assertPublicationContent(category,record,{requireCompleteSummary:true});
   const previousDeadline=old.deadline;
   for(const field of ['title','org','summary','desc','type','themes','scope','deadline','deadlineAt','deadlineStatus','deadlineSource','status','rules','apply','value','funder','region','restrictions','duration','modality','opens','documents','verified'])if(Object.hasOwn(record,field))old[field]=record[field];
   if(!Object.hasOwn(record,'deadlineAt'))delete old.deadlineAt;
   renewedOpportunityIds.add(old.id);renewals.push({id:old.id,title:old.title,previousDeadline,deadline:newDeadline});
   continue;
  }
  // Refresh only source-derived eligibility fields, with fresh hashed evidence
  // on the identical source URL. This is a correction, never a new publication.
  const evidenceScope=eligibilityScope(proof.evidence);
  const scopeDigest=value=>crypto.createHash('sha256').update(String(value||'')).digest('hex');
  const translatedScope=entry.translation?.status==='translated'&&entry.translation?.target==='pt'
   &&evidenceScope&&entry.translation.sourceHashes?.scope===scopeDigest(evidenceScope)
   &&entry.translation.outputHashes?.scope===scopeDigest(record.scope);
  if(category==='opportunities'&&machinePolicy&&Date.now()-Date.parse(proof.checkedAt)<=86400000&&(record.scope===evidenceScope||translatedScope)&&['elegível','parcial','inelegível','restrita'].includes(record.eligibility)&&(old.scope!==record.scope||old.eligibility!==record.eligibility)){
   assertPublicationContent(category,record);
   old.scope=record.scope;old.eligibility=record.eligibility;refreshedOpportunityIds.add(old.id);
   fs.writeFileSync(spec.opportunities.path,'window.RADAR_PARTS=window.RADAR_PARTS||{};\nwindow.RADAR_PARTS.opportunities='+JSON.stringify(D.opportunities,null,2)+';\n');
  }
  continue;
 }
 // Validate category-specific facts for every new record before it can reach the catalog.
 if(category==='opportunities'){
  const allowedEligibility=new Set(['elegível','parcial','inelegível','restrita']);
  if(record.status!=='aberta')throw Error('Opportunity is not confirmed open: '+record.id);
  if(machinePolicy&&!record.deadline&&!rollingApplicationEvidence(proof.evidence))throw Error('Continuous opportunity requires explicit application evidence: '+record.id);
  if(!allowedEligibility.has(String(record.eligibility||'').toLowerCase()))throw Error('Opportunity eligibility must use a validated catalog status: '+record.id);
  if(!record.scope||String(record.scope).trim().length<10)throw Error('Opportunity requires a substantive eligibility scope: '+record.id);
  if(!record.deadlineStatus||!/confirm|oficial|official|fluxo contínuo|prazo contínuo|ongoing|rolling/i.test(String(record.deadlineStatus)))throw Error('Opportunity deadline state is not evidenced by the primary source: '+record.id);
  if(record.deadline){
   if(!/^\d{4}-\d{2}-\d{2}$/.test(record.deadline)||new Date(record.deadline+'T00:00:00Z').toISOString().slice(0,10)!==record.deadline)throw Error('Opportunity has an invalid deadline date: '+record.id);
   if(deadlinePassed(record))throw Error('Opportunity deadline has passed: '+record.id);
  }else if(!/fluxo contínuo|prazo contínuo|ongoing|rolling|sem (?:data|prazo)|no deadline/i.test(String(record.deadlineStatus)))throw Error('Opportunity without a date must have an explicitly continuous or no-deadline status: '+record.id);
 }
 if(category==='datasets'){
  if(!safeUrl(record.docs))throw Error('Dataset requires official access documentation: '+record.id);
  if(!/^\d{4}-\d{2}-\d{2}$/.test(record.lastChecked||'')||record.lastChecked>today)throw Error('Dataset requires a valid non-future lastChecked date: '+record.id);
 }
 if(category==='tools'){
  const proofText=String(proof.evidence||'');
  if(!hasDocumentedToolFunction(proofText))throw Error('Tool evidence must describe a confirmed product function: '+record.id);
  if(!/(?:access|free|paid|license|licen[çc]a|account|conta|demo|demonstra[cç][aã]o|availability|available|install|download|limitations|limita[cç][oõ]es|documentation|docs|github|cran|npm|python|browser|web app|online|cloud|desktop|api|open source|pricing|subscription|commercial|trial|gratuito|disponível|acesso|on your phone|mobile|\bpc\b)/i.test(proofText))throw Error('Tool evidence must record access, license or availability terms and limitations: '+record.id);
 }
 insertions[category].push(record);
 log.push({type:rule.type,id:record.id,title:record[rule.title],date:today,origin:machinePolicy?'automatica':'manual',detail:proof.evidence});
 }catch(error){if(entry?.record?.id)approvedIds.delete(entry.record.id);rejected.push({id:entry?.record?.id||null,category:entry?.category||null,reason:String(error.message||error).slice(0,300)});}
}
// Reconcile an aggregator alias only when a primary record for the same named
// programme and exact deadline already exists or has passed publication checks.
let toolNamesRepaired=0;
for(const record of D.tools){
 try{
  const u=new URL(record.url);
  if(!/(^|\.)r-project\.org$/.test(u.hostname)||!u.searchParams.has('package')&&!/\/(?:packages\/|package=)/.test(u.pathname))continue;
  const name=normalizeToolName(record.name,record.desc,u.href);
  if(name&&name!==record.name){record.name=name;toolNamesRepaired++;for(const entry of D.changelog)for(const item of entry.items||[])if(item.id===record.id)item.title=name;}
 }catch{}
}
if(toolNamesRepaired){
 fs.writeFileSync(spec.tools.path,'window.RADAR_PARTS=window.RADAR_PARTS||{};\nwindow.RADAR_PARTS.tools='+JSON.stringify(D.tools,null,2)+';\n');
 fs.writeFileSync('data/changelog.js','window.RADAR_PARTS=window.RADAR_PARTS||{};\nwindow.RADAR_PARTS.changelog='+JSON.stringify(D.changelog,null,2)+';\n');
}
if(renewals.length||corrections.size)fs.writeFileSync(spec.opportunities.path,'window.RADAR_PARTS=window.RADAR_PARTS||{};\nwindow.RADAR_PARTS.opportunities='+JSON.stringify(D.opportunities,null,2)+';\n');
function aggregator(record){try{return /(^|\.)(?:opportunitydesk\.org|gfmd\.info|grantsforjournalists\.com)$/.test(new URL(record.rules).hostname)}catch{return false}}
function editionKey(record){
 if(!/^\d{4}-\d{2}-\d{2}$/.test(record.deadline||''))return null;
 const name=cleanTitle(record.title,record.org).replace(/\([^)]*(?:funded|paid|stipend)[^)]*\)/gi,'').replace(/\b20\d{2}(?:\s*[-–/]\s*(?:20)?\d{2})?\b/g,'').replace(/^the\s+/i,'').normalize('NFKD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
 return name.length>=12?name+'|'+record.deadline:null;
};
const allCalls=[...D.opportunities,...insertions.opportunities];
const primaryByEdition=new Map();
for(const call of allCalls.filter(primaryCall)){
 const key=editionKey(call);
 if(key&&!primaryByEdition.has(key)&&!aliasesById.has(call.id))primaryByEdition.set(key,call.id);
}
for(const alias of [...allCalls,...source.approved.filter(x=>x.category==='opportunities').map(x=>x.record)]){
 if(!alias||!aggregator(alias)||aliasesById.has(alias.id))continue;
 const primaryId=primaryByEdition.get(editionKey(alias));
 if(primaryId&&primaryId!==alias.id)aliasesById.set(alias.id,{
  category:'opportunities',id:alias.id,primaryId,rules:alias.rules,deadline:alias.deadline
 });
}
const foundIds=new Set(allCalls.map(call=>call.id));
const publicationAliases=[...aliasesById.values()].filter(alias=>foundIds.has(alias.primaryId));
const duplicateAliases=new Set(publicationAliases.map(alias=>alias.id));
const aliasesByPrimary=new Map();
for(const {id,primaryId} of publicationAliases){
 const ids=aliasesByPrimary.get(primaryId)||[];
 ids.push(id);
 aliasesByPrimary.set(primaryId,ids);
}
fs.mkdirSync('intake',{recursive:true});
const aliasesContent=JSON.stringify({aliases:[...aliasesById.values()]},null,2)+'\n';
if(!fs.existsSync(aliasPath)||fs.readFileSync(aliasPath,'utf8')!==aliasesContent)fs.writeFileSync(aliasPath,aliasesContent);
const removedAliases=allCalls.filter(call=>duplicateAliases.has(call.id)).length;
if(removedAliases){
 D.opportunities=D.opportunities.filter(x=>!duplicateAliases.has(x.id));
 insertions.opportunities=insertions.opportunities.filter(x=>!duplicateAliases.has(x.id));
 log.splice(0,log.length,...log.filter(x=>!duplicateAliases.has(x.id)));
 fs.writeFileSync(spec.opportunities.path,'window.RADAR_PARTS=window.RADAR_PARTS||{};\nwindow.RADAR_PARTS.opportunities='+JSON.stringify(D.opportunities,null,2)+';\n');
}
const deduplicatedChangelog=D.changelog.flatMap(entry=>{
 if(!entry.items?.some(item=>duplicateAliases.has(item.id)))return [entry];
 const items=entry.items.filter(item=>!duplicateAliases.has(item.id));
 return items.length?[{...entry,items}]:[];
});
if(JSON.stringify(D.changelog)!==JSON.stringify(deduplicatedChangelog)){
 D.changelog=deduplicatedChangelog;
 fs.writeFileSync('data/changelog.js','window.RADAR_PARTS=window.RADAR_PARTS||{};\nwindow.RADAR_PARTS.changelog='+JSON.stringify(D.changelog,null,2)+';\n');
}
// Archive existing calls after their stated local deadline without counting them as new.
const expired=new Set(D.opportunities.filter(record=>!['encerrada','descartada'].includes(record.status)&&deadlinePassed(record)).map(record=>record.id));
const archived=expired.size, archivedIds=new Set(expired);
if(archived){
 // Work on parsed records: the catalog mixes indentation styles, so matching
 // entire objects by their whitespace can leave valid deadlines unarchived.
 for(const record of D.opportunities)if(expired.has(record.id)){
  record.status='encerrada';
  expired.delete(record.id);
 }
 if(expired.size)throw Error('Could not archive expired opportunities: '+[...expired].join(', '));
 fs.writeFileSync(spec.opportunities.path,'window.RADAR_PARTS=window.RADAR_PARTS||{};\nwindow.RADAR_PARTS.opportunities='+JSON.stringify(D.opportunities,null,2)+';\n');
}
function prepend(path,variable,records){
 if(!records.length)return;
 let content=fs.readFileSync(path,'utf8'),marker='window.RADAR_PARTS.'+variable+'=[',pos=content.indexOf(marker);
 if(pos<0)throw Error('Missing catalog array: '+path);
 pos+=marker.length;
 content=content.slice(0,pos)+'\n'+records.map(x=>JSON.stringify(x,null,2)).join(',\n')+', '+content.slice(pos);
 fs.writeFileSync(path,content);
}
// Public pages load a separate sanitized catalog. Keep its existing selection,
// update those entries, and include only newly approved records; do not expose
// profile scores, personal decisions or private notes from the internal catalog.
if(existingPublic){
 const existing=existingPublic;
 const fields=['id','title','org','summary','desc','type','themes','scope','deadline','deadlineAt','deadlineStatus','deadlineSource','status','rules','apply','url','value','funder','region','restrictions','duration','modality','opens','documents','verified'];
 const sanitize=record=>Object.fromEntries(fields.filter(key=>Object.prototype.hasOwnProperty.call(record,key)).map(key=>[key,record[key]]));
 const withAliases=record=>{
  const aliases=aliasesByPrimary.get(record.id);
  return aliases?.length?{...record,aliases:[...new Set([...(record.aliases||[]),...aliases])]}:record;
 };
 const current=new Map(D.opportunities.map(x=>[x.id,x]));
 const kept=existing.filter(x=>!duplicateAliases.has(x.id)).map(x=>{
  const next={...x};
  if(renewedOpportunityIds.has(x.id)&&current.has(x.id)){
   delete next.deadlineAt;
   Object.assign(next,sanitize(current.get(x.id)));
  }
  if(refreshedOpportunityIds.has(x.id)&&current.has(x.id))next.scope=current.get(x.id).scope;
  if(corrections.has(x.id))Object.assign(next,corrections.get(x.id).values);
  if(archivedIds.has(x.id))next.status='encerrada';
  return withAliases(next);
 });
 const ids=new Set(kept.map(x=>x.id));
 // Repair missing public entries that passed verification in this run, including
 // previously published records. Do not count restoration as a new finding.
 const approvedExisting=source.approved.filter(x=>x.category==='opportunities'&&approvedIds.has(x.record?.id)&&current.has(x.record.id)).map(x=>({...x.record,status:current.get(x.record.id).status})).filter(record=>{try{assertPublicationContent('opportunities',record);return true;}catch{return false;}});
 const additions=[...insertions.opportunities,...approvedExisting].filter(x=>{if(ids.has(x.id))return false;ids.add(x.id);return true;}).map(record=>withAliases(sanitize(record)));
 if(additions.length||JSON.stringify(existing)!==JSON.stringify(kept))
  fs.writeFileSync(publicOpportunitiesPath,'window.RADAR_PARTS=window.RADAR_PARTS||{};\nwindow.RADAR_PARTS.opportunities='+JSON.stringify([...additions,...kept],null,2)+';\n');
}
for(const [category,records] of Object.entries(insertions))prepend(spec[category].path,category,records);
const updates=Object.values(spec).map(rule=>({rule,items:log.filter(x=>x.type===rule.type)})).filter(x=>x.items.length).map(({rule,items})=>({
 date:today,type:rule.type,title:'Publicação editorial verificada — '+today,
 items:items.map(x=>({id:x.id,title:x.title,origin:x.origin})),
 detail:'Registros aprovados individualmente com documentação oficial e evidência editorial: '+items.map(x=>x.title).join('; ')+'.'
}));
prepend('data/changelog.js','changelog',updates);
prepend('data/changelog.js','changelog',renewals.length?[{date:today,type:'retificacao-oportunidade',title:'Oportunidades renovadas — '+today,items:renewals.map(x=>({id:x.id,title:x.title,previousDeadline:x.previousDeadline,deadline:x.deadline})),detail:'Novas edições confirmadas na fonte oficial: '+renewals.map(x=>x.title+' ('+x.previousDeadline+' → '+x.deadline+')').join('; ')+'.'}]:[]);
if(corrections.size){
 const items=[...corrections.values()].map(({recordId,title,values})=>({id:recordId,title,fields:Object.keys(values),origin:'manual'}));
 prepend('data/changelog.js','changelog',[{date:today,type:'retificacao-oportunidade',title:'Retificações de fichas — '+today,items,
  detail:'Campos corrigidos a partir das fontes oficiais com o mesmo identificador.'}]);
}
console.log(JSON.stringify({date:today,approved:source.approved.length,published:log.length,corrected:corrections.size,renewed:renewals.length,rejected,familyCovered:familyCovered.length,familyCoveredIds:familyCovered,archived,publicationAliases:[...publicationAliases,...[...resourceAliases.values()].map(({id,primaryId,category})=>({id,primaryId,category}))],duplicateAliasesRemoved:removedAliases,alreadyPresent:source.approved.length-log.length-renewals.length-corrections.size-familyCovered.length,byCategory:Object.fromEntries(Object.entries(insertions).map(([k,v])=>[k,v.length]))}));

