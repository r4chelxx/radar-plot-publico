#!/usr/bin/env node
'use strict';
// Convert only fresh, category-complete evidence drafts into machine-verified approvals.
const fs=require('node:fs'),crypto=require('node:crypto'),vm=require('node:vm'),path=require('node:path');
const {onlyEducationAidTargets}=require('./world-bank-indicator-evidence');
const {datasetCollection}=require('../data/dataset-collections');
const {isSoftware}=require('../data/tool-resource-types');
const {validDate}=require('./update-deadline-statuses');
const {rollingApplicationEvidence}=require('./editorial-page-evidence');
const {isEditorialPage,hasGenericToolIdentity}=require('./tool-publication-evidence');
const {isOpportunityAggregator}=require('./opportunity-primary-target');
const sourceFields={
 opportunities:'rules',datasets:'url',tools:'url'
};
const requiredChecks={
 opportunities:['callSignal','eligibility'],
 datasets:['datasetSignal','directResource','format','coverage'],
 tools:['productSignal','function','access']
};
const requiredFields={
 opportunities:['title','org','summary','type','scope','deadline','deadlineStatus','eligibility','status','rules'],
 datasets:['name','org','territoryTier','kind','themes','coverage','frequency','format','period','granularity','geoUnit','api','docs','limitations','lastChecked','url','description'],
 tools:['name','kind','url','desc']
};
const safeUrl=value=>{try{const u=new URL(value);return u.protocol==='https:'&&!!u.hostname}catch{return false}};
const canonical=value=>{try{const u=new URL(value);u.hash='';u.hostname=u.hostname.toLowerCase();u.pathname=u.pathname.replace(/\/+$/,'')||'/';return u.toString()}catch{return ''}};
const complete=value=>value!=null&&value!==''&&(!Array.isArray(value)||value.length>0);
const safeOrganization=value=>{const name=String(value||'').trim();return name.length>0&&name.length<=120&&/^[A-ZÀ-Þ]/u.test(name)&&!/^(?:that|which|who|this|these|those)\b/i.test(name)&&!/(?:will assume|must assume|can apply|should apply|is open to|are open to)\b/i.test(name)};
function jlabPublicationPage(value){try{const u=new URL(value),host=(u.hostname.toLowerCase().startsWith('www.')?u.hostname.slice(4):u.hostname.toLowerCase()),path=u.pathname.toLowerCase();return (host==='j-lab.org'&&path.startsWith('/publications/'))||(host==='sej.org'&&(path==='/library/reporting-tools/overview'||path==='/library/reporting-tools/overview/'))}catch{return false}}
function socialPostUrl(value){try{const host=new URL(value).hostname.toLowerCase().replace(/^www\./,'');return /^(?:instagram\.com|facebook\.com|linkedin\.com|tiktok\.com|x\.com|twitter\.com|youtube\.com|youtu\.be|threads\.net|reddit\.com|pinterest\.com|t\.me)$/.test(host)}catch{return false}}
function readPublishedOpportunityCatalogs(dir='data'){
 const publicFile=path.join(dir,'public-opportunities.js');
 const file=fs.existsSync(publicFile)?publicFile:path.join(dir,'opportunities.js');
 if(!fs.existsSync(file))return [];
 const context={window:{RADAR_PARTS:{}}};vm.createContext(context);
 vm.runInContext(fs.readFileSync(file,'utf8'),context,{filename:file});
 return context.window.RADAR_PARTS.opportunities||[];
}
function readPublishedResourceCatalogs(dir='data'){
 const context={window:{RADAR_PARTS:{}}};vm.createContext(context);
 for(const category of ['datasets','tools']){
  const file=path.join(dir,category+'.js');
  if(fs.existsSync(file))vm.runInContext(fs.readFileSync(file,'utf8'),context,{filename:file});
 }
 return context.window.RADAR_PARTS;
}
function worldBankSeriesKey(record){
 for(const value of [record.url,record.docs,record.api]){
  if(!value)continue;
  try{
   const url=new URL(value);
   if(!['data.worldbank.org','api.worldbank.org','databank.worldbank.org'].includes(url.hostname))continue;
   const match=/\/(?:indicators?|series)\/([A-Z0-9_.-]+)\/?$/i.exec(url.pathname);
   if(match&&/^5\.1\.\d+_[A-Z]{3}\.TOTA\.AID\./i.test(match[1]))return match[1].toUpperCase();
  }catch{}
 }
 return null;
}
function buildAutomaticPublications(drafts,manual={approved:[]},now=new Date(),publishedOpportunities=[],publishedResources={}){
 const localDay=new Intl.DateTimeFormat('en-CA',{timeZone:'America/Bahia',year:'numeric',month:'2-digit',day:'2-digit'}).format(now);
 const automaticEnabled=process.env.RADAR_ENABLE_AUTOMATIC_PUBLICATION!=='false';
 const manualItems=Array.isArray(manual.approved)?manual.approved:[];
 if(!automaticEnabled)return {manifest:{schemaVersion:1,policy:'Manual approvals only while automatic publication is under reconstruction.',approved:manualItems},summary:{manualApproved:manualItems.length,automaticallyApproved:0,byCategory:{opportunities:0,datasets:0,tools:0},skipped:{automaticPublicationDisabled:true}}};
 const knownIds=new Set([...manualItems.map(x=>x.record?.id),...publishedOpportunities.map(x=>x.id)].filter(Boolean));
 const knownUrls=new Set([...manualItems.map(x=>canonical(x.record?.url||x.record?.rules)),...publishedOpportunities.map(x=>canonical(x.url||x.rules))].filter(Boolean));
 const existingResources=Object.fromEntries(['datasets','tools'].map(category=>[category,{
  ids:new Set((publishedResources[category]||[]).map(record=>record.id)),
  urls:new Set((publishedResources[category]||[]).map(record=>canonical(record.url)).filter(Boolean))
 }]));
 const existingWorldBankSeries=new Set((publishedResources.datasets||[]).map(worldBankSeriesKey).filter(Boolean));
 const representedCollections=new Set([
  ...(publishedResources.datasets||[]),
  ...manualItems.filter(entry=>entry.category==='datasets').map(entry=>entry.record)
 ].map(record=>datasetCollection(record)?.key).filter(Boolean));
 const retained=[];
 const retain=(draft,reason)=>{const record=draft.recordDraft||{},source=draft.source||{};if(knownIds.has(record.id)||knownUrls.has(canonical(record.url||record.rules)))return;retained.push({reason,retainedAt:now.toISOString(),entry:{category:draft.category,record,source,review:{officialUrl:source.url,checkedAt:source.checkedAt,evidence:draft.evidence?.sourceExcerpt||'',evidenceChecks:draft.evidence?.checks||{}}}});};
 const approved=[],skipped={notDraft:0,staleSource:0,missingFields:0,failedEvidenceChecks:0,duplicate:0,familyCovered:0};
 const evidenceFailures={};
 const failEvidence=(draft,code,retry=false)=>{
  skipped.failedEvidenceChecks++;
  evidenceFailures[code]=(evidenceFailures[code]||0)+1;
  if(retry)retain(draft,code);
 };
 const programmeKey=record=>!record.deadline&&record.status==='aberta'&&String(record.title||'').length>=12&&record.org
  ?[record.title,record.org].map(value=>String(value).normalize('NFKD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim()).join('|'):null;
 const knownProgrammes=new Set([...publishedOpportunities,...manualItems.filter(x=>x.category==='opportunities').map(x=>x.record)].map(programmeKey).filter(Boolean));
 const publishedExact=new Set(publishedOpportunities.map(record=>String(record.id)+'|'+canonical(record.rules)));
 const publishedByUrl=new Map();
 for(const item of publishedOpportunities){const key=canonical(item.rules);if(!key)continue;const matches=publishedByUrl.get(key)||[];matches.push(item);publishedByUrl.set(key,matches)}
 for(const draft of drafts.drafts||[]){
  if(draft.status!=='draft_only'||draft.publicationReady!==false||draft.reviewDecision!=='evidence_complete_for_record_draft'){skipped.notDraft++;continue}
  const category=draft.category,record=draft.recordDraft||{},checks=draft.evidence?.checks||{},source=draft.source||{},excerpt=String(draft.evidence?.sourceExcerpt||'');
  const existing=existingResources[category];
  if(existing&&(existing.ids.has(record.id)||existing.urls.has(canonical(record.url))||(category==='datasets'&&existingWorldBankSeries.has(worldBankSeriesKey(record))))){
   skipped.duplicate++;continue;
  }
  // This family is already represented by individually accessible country and
  // donor series. A new geographic slice is not a new dataset collection.
  const collection=category==='datasets'?datasetCollection(record):null;
  if(collection&&representedCollections.has(collection.key)){
   skipped.familyCovered++;continue;
  }
  if(!requiredFields[category]||!sourceFields[category]){failEvidence(draft,'unsupported-category');continue}
  if(!safeUrl(source.url)||source.httpStatus!==200||!/^(?:text\/html|application\/xhtml\+xml)(?:\s*;|$)/i.test(source.contentType||'')||excerpt.length<25){failEvidence(draft,'source-proof-incomplete',true);continue}
  const checked=Date.parse(source.checkedAt||''),age=now.getTime()-checked;
  if(!Number.isFinite(checked)||age<0||age>24*60*60*1000){skipped.staleSource++;retain(draft,'stale draft evidence; source requires reinspection');continue}
  const rolling=category==='opportunities'&&checks.rolling===true&&rollingApplicationEvidence(excerpt)&&!record.deadline;
  const webAccess=category==='datasets'&&checks.webAccess===true&&/^HTML\b/i.test(record.format||'')&&draft.evidence?.tabularData?.some(x=>x.rows>=3&&x.columns>=2);
  if((draft.missingFields||[]).length||requiredFields[category].some(field=>!complete(record[field])&&!(field==='deadline'&&rolling)&&!(field==='api'&&webAccess))){skipped.missingFields++;retain(draft,'incomplete draft fields: '+requiredFields[category].filter(field=>!complete(record[field])&&!(field==='deadline'&&rolling)&&!(field==='api'&&webAccess)).join(', '));continue}
  // Keep drafts that the final public prose gate would reject in the retry
  // queue, instead of reporting them as approved and silently publishing zero.
  if(category==='tools'&&!isSoftware(record)){failEvidence(draft,'tool-reference-needs-editorial-classification');continue}
  if(category==='tools'&&!/[.!?]/.test(String(record.desc||''))){failEvidence(draft,'tool-description-incomplete',true);continue}
  if(category==='opportunities'&&/(?:\.{3}|…)/.test(String(record.summary||''))){failEvidence(draft,'opportunity-summary-truncated',true);continue}
  if(['opportunities','datasets'].includes(category)&&!safeOrganization(record.org)){skipped.invalidOrganization=(skipped.invalidOrganization||0)+1;retain(draft,'invalid draft organization; attribution requires source review');continue}
  if(!requiredChecks[category].every(key=>checks[key]===true)){failEvidence(draft,'category-evidence-checks',true);continue}
  if(category==='opportunities'){
   if(isOpportunityAggregator(source.url)){
    failEvidence(draft,'opportunity-needs-primary-source',true);
    continue;
   }
   if(record.status!=='aberta'||(!rolling&&(!validDate(record.deadline)||record.deadline<localDay))||!safeUrl(record.rules)||!record.eligibility){failEvidence(draft,'opportunity-status-or-rules');continue}
  }else if(category==='datasets'){
   if(onlyEducationAidTargets(record)){failEvidence(draft,'education-aid-targets-only',true);continue;}
   const datasetText=String(record.name||'')+' '+String(record.coverage||'')+' '+String(record.description||'')+' '+String(record.url||'');
   const datasetNoise=/(?:podcast|youtube|ranking|rankings|top ai companies|newsletter|blog|article|press release)/i.test(datasetText);
   if(datasetNoise||!safeUrl(record.url)||(!safeUrl(record.api)&&!webAccess)||!safeUrl(record.docs)){failEvidence(draft,'dataset-resource-or-identity');continue}
  }else if(category==='tools'){
   const identityText=String(record.name||'')+' '+String(record.kind||'');
   const description=String(record.desc||'');
   const types=(draft.evidence?.structuredData||[]).flatMap(x=>[].concat(x['@type']||[]));
   const editorialType=types.length>0&&types.every(x=>/^(?:Blog|BlogPosting|NewsArticle|Article|PodcastSeries|PodcastEpisode)$/i.test(x));
   const nonProduct=hasGenericToolIdentity(record) || isEditorialPage(record,{evidence:excerpt}) || types.some(x=>/^Book$/i.test(String(x))) || /\b(?:podcast|newsletter|article|courses?|training|conference|event|community|series|blog|publication)\b/i.test(identityText)
    ||/\b(?:is a blog|blog dedicated to|listen to .{0,180} on spotify)\b/i.test(description)||editorialType
    ||/podcasts?\.apple\.com|open\.spotify\.com\/(?:show|episode)\/|substack\.com|buttondown\.(?:email|com)\/[^/]+\/archive\/|\/news\/|\/blog\/|\/events?/i.test(String(record.url||''));
   if(nonProduct||socialPostUrl(source.url)||socialPostUrl(record.url)||jlabPublicationPage(source.url)||jlabPublicationPage(record.url)||/creativework|series|podcast|newsletter/i.test(String(record.kind||''))){failEvidence(draft,'tool-identity');continue;}
   // Match the publisher's final gate: product wording alone cannot prove access or terms.
   if(!/(?:access|free|paid|license|licen[çc]a|account|conta|demo|demonstra[cç][aã]o|availability|available|install|download|limitations|limita[cç][oõ]es|documentation|docs|github|cran|npm|python|browser|web app|online|cloud|desktop|api|open source|pricing|subscription|commercial|trial|gratuito|disponível|acesso|on your phone|mobile|\bpc\b)/i.test(excerpt)){failEvidence(draft,'tool-access-evidence',true);continue;}
   if(!safeUrl(record.url)||String(record.desc).length<70){failEvidence(draft,'tool-url-or-description',true);continue}
  }
  const sourceField=sourceFields[category],recordUrl=record[sourceField];
  if(!safeUrl(recordUrl)||new URL(recordUrl).hostname!==new URL(source.url).hostname){failEvidence(draft,'publication-url-mismatch',true);continue}
  const identity=canonical(recordUrl);
  const programme=category==='opportunities'?programmeKey(record):null;
  const matches=category==='opportunities'?publishedByUrl.get(identity)||[]:[];
  const prior=matches.length===1?matches[0]:null;
  const renewal=prior&&validDate(record.deadline)&&validDate(prior.deadline)&&record.deadline>prior.deadline
   &&checks.deadline===record.deadline&&canonical(source.url)===identity
   &&(!record.id||record.id===prior.id||!knownIds.has(record.id))
   ?{previousDeadline:prior.deadline,previousTitle:prior.title}:null;
  if(knownIds.has(record.id)||knownUrls.has(identity)||programme&&knownProgrammes.has(programme)&&!publishedExact.has(String(record.id)+'|'+identity)){
   if(!renewal||matches.length!==1||manualItems.some(x=>x.category==='opportunities'&&x.record?.id===prior.id&&x.record.deadline!==prior.deadline)){skipped.duplicate++;continue}
  }
  if(renewal)record.id=prior.id;
  if(programme)knownProgrammes.add(programme);
  knownIds.add(record.id);knownUrls.add(identity);
  approved.push({category,record,review:{
   decision:'approved',reviewedBy:'Radar evidence gate v1',reviewedAt:source.checkedAt.slice(0,10),
   reviewPolicyVersion:'radar-evidence-v1',officialUrl:source.url,...(source.discoveryUrl?{discoveryUrl:source.discoveryUrl}:{}),checkedAt:source.checkedAt,evidence:excerpt,
   evidenceHash:crypto.createHash('sha256').update(excerpt).digest('hex'),
   sourceStatus:source.httpStatus,contentType:source.contentType,evidenceChecks:checks,...(renewal?{renewal}:{})
  }});
  if(collection)representedCollections.add(collection.key);
 }
 const renewed=new Set(approved.filter(x=>x.review.renewal).map(x=>x.record.id));
 return {reviewNeeded:{schemaVersion:1,records:retained},manifest:{schemaVersion:1,policy:'Human approvals plus deterministic evidence-gate v1 approvals. Each automated approval is source-linked and independently validated by the publisher.',approved:[...manualItems.filter(x=>x.category!=='opportunities'||!renewed.has(x.record?.id)),...approved]},summary:{manualApproved:manualItems.length,automaticallyApproved:approved.length,renewedOpportunities:renewed.size,byCategory:Object.fromEntries(['opportunities','datasets','tools'].map(category=>[category,approved.filter(x=>x.category===category&&!x.review.renewal).length])),skipped,evidenceFailures}};
}
if(require.main===module){
 const [draftPath,manualPath,outPath]=process.argv.slice(2);
 if(!draftPath||!manualPath||!outPath)throw Error('Usage: build-automated-publications.js DRAFTS MANUAL_MANIFEST OUTPUT');
 const published=readPublishedOpportunityCatalogs();
 const result=buildAutomaticPublications(JSON.parse(fs.readFileSync(draftPath,'utf8')),JSON.parse(fs.readFileSync(manualPath,'utf8')),new Date(),published,readPublishedResourceCatalogs());
 fs.writeFileSync(outPath,JSON.stringify(result.manifest,null,2)+'\n');
 fs.writeFileSync(outPath+'.review-needed.json',JSON.stringify(result.reviewNeeded||{schemaVersion:1,records:[]},null,2)+'\n');
 console.log(JSON.stringify(result.summary));
}
module.exports={buildAutomaticPublications,readPublishedOpportunityCatalogs,readPublishedResourceCatalogs};

