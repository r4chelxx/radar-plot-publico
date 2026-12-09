#!/usr/bin/env node
// Read-only editorial triage suggestions; never changes queue status or publication.
const fs=require('node:fs');
const {articleIdFromGoogleNewsUrl,storedPublisherUrl}=require('./google-news-link');
function suggest(item){
 const url=String(item.url||'').toLowerCase(),title=String(item.title||'').toLowerCase();
 const text=title+' '+url;
 // Editorial story URLs are not products, datasets, or grant calls even when their headlines contain tool-related keywords.
 let pathname='';try{pathname=new URL(item.url).pathname}catch{}
 if(/\/(?:blog|news|stories|articles?|posts?|podcasts?|press|investigations?|obituaries)(?:\/|$)/i.test(pathname)||/\/20\d{2}\/(?:0?[1-9]|1[0-2])(?:\/|$)/.test(pathname))return {category:null,confidence:'manual-review-editorial-content'};
 // In news headlines, "grant" may be a verb (grant permissions), not funding.
 if(/\bgrants?\s+(?:broad|permission|permissions|access|rights|authority|power|powers)\b/.test(title)&&! /\b(fellowship|funding|scholarship|reporting.fund|journalism.prize)\b/.test(text))return {category:null,confidence:'manual-review-nonfunding-grant'};
 const patterns=[
  ['opportunities',/\b(grants?|fellowships?|scholarships?|stipends?|funding|reporting.fund|journalism.prize|journalism.award|bolsas?|editais?|financiamento|becas?|convocatorias?|subvenciones?|financiaci[oó]n|financiamiento|ayudas?|bourses?|subventions?|financements?|prix|concours)\b|\bcall for (?:applications?|proposals?|entries|nominations?)\b|\bappels? [àa] candidatures?\b|\/fundings?\//],
  ['tools',/\b(tool|software|visualization|mapping|chart|editor|scraping|python|javascript|gis)\b|mapbox\.com|figma\.com/],
  ['datasets',/\b(dataset|datasets|open.data|data.portal|statistics|data.catalog)\b/]
 ];
 // Localized awards and competitions stay suggestions for human review unless
 // the title also has a clear funding signal. This does not change queue state.
 const event=/\b(awards?|prizes?|competition|contest|conference|premios?|pr[eê]mios?|prix|concours|concursos?)\b/.test(text);
 const funding=/\b(grants?|fellowships?|scholarships?|stipends?|funding|bolsas?|editais?|financiamento|becas?|subvenciones?|financiaci[oó]n|financiamiento|bourses?|subventions?|financements?)\b/.test(text);
 if(event&&!funding)return {category:null,confidence:'manual-review-event-or-award'};
 const matches=patterns.filter(([,p])=>p.test(text)).map(([c])=>c);
 return matches.length===1?{category:matches[0],confidence:'heuristic-review-required'}:{category:null,confidence:matches.length?'ambiguous':'insufficient-evidence'};
}
function reviewRank(item){
 const priority=item.priority==='high'?0:1;
 const category=item.category==='opportunities'?0:item.category==='tools'?1:item.category==='datasets'?2:3;
 const evidence=item.inspectionStatus==='html-fetched'?0:1;
 const certainty=item.historyConflict?2:item.category?0:1;
 return [priority,certainty,Number(item.indirectSource),evidence,category];
}
function compareReview(a,b){
 const x=reviewRank(a),y=reviewRank(b);
 for(let i=0;i<x.length;i++)if(x[i]!==y[i])return x[i]-y[i];
 const oldest=item=>Date.parse(item.firstSeen||'')||Number.MAX_SAFE_INTEGER;
 return oldest(a)-oldest(b)||String(a.title||'').localeCompare(String(b.title||''));
}
function selectDailyReview(items,limit=24){
 const pool=items.filter(x=>x.priority==='high'&&x.category&&!x.historyConflict&&(!x.indirectSource||Boolean(x.resolvedDirectUrl)));
 const groups=['opportunities','tools','datasets'];
 const selected=[],seen=new Set();
 // Reserve category coverage before filling remaining slots in review order.
 for(const category of groups)for(const item of pool.filter(x=>x.category===category).slice(0,4)){
  if(selected.length>=limit)break;
  if(!seen.has(item.id)){selected.push(item);seen.add(item.id);}
 }
 for(const item of pool){if(selected.length>=limit)break;if(!seen.has(item.id)){selected.push(item);seen.add(item.id);}}
 return selected;
}
function selectInspectedReview(items,limit=24){
 return selectDailyReview(items.filter(x=>x.inspectionStatus==='html-fetched'),limit);
}
function ageBuckets(candidates,now=new Date()){
 const today=Date.parse(now);
 const buckets={over7Days:0,over14Days:0,over30Days:0,missingFirstSeen:0};
 for(const item of candidates){
  const seen=Date.parse(item.firstSeen||'');
  if(!Number.isFinite(seen)){buckets.missingFirstSeen++;continue;}
  const days=(today-seen)/86400000;
  if(days>7)buckets.over7Days++;
  if(days>14)buckets.over14Days++;
  if(days>30)buckets.over30Days++;
 }
 return buckets;
}
function compareQueues(current,previous){
 if(!previous||!Array.isArray(previous.candidates))return null;
 const old=new Map(previous.candidates.map(x=>[x.id,x.status]));
 const now=new Map((current.candidates||[]).map(x=>[x.id,x.status]));
 const wasPending=new Set([...old].filter(([,s])=>s==='pending').map(([id])=>id));
 const isPending=new Set([...now].filter(([,s])=>s==='pending').map(([id])=>id));
 const resolved=[...wasPending].filter(id=>now.has(id)&&!isPending.has(id));
 return {previousPending:wasPending.size,currentPending:isPending.size,netChange:isPending.size-wasPending.size,newPending:[...isPending].filter(id=>!old.has(id)).length,reopened:[...isPending].filter(id=>old.has(id)&&!wasPending.has(id)).length,resolved:resolved.length,removedFromQueue:[...wasPending].filter(id=>!now.has(id)).length};
}
function report(queue,historyData={},previousQueue=null){
 const history=historyData.leads||{};
 const pending=(queue.candidates||[]).filter(x=>x.status==='pending');
 const uncategorized=pending.filter(x=>!['opportunities','tools','datasets'].includes(x.category));
 const items=pending.map(x=>{
  const lead=history[x.id]||{};
  const indirectSource=Boolean(articleIdFromGoogleNewsUrl(x.url));
  const historyPublisher=storedPublisherUrl({url:x.url,sourceResolution:lead.sourceResolution});
  const auditedPublisher=storedPublisherUrl({...x,sourceResolution:x.sourceResolution||x.audit?.sourceResolution});
  const legacyPublisher=storedPublisherUrl({url:x.url,audit:{httpStatus:200,finalUrl:lead.finalUrl}});
  const resolvedDirectUrl=auditedPublisher||historyPublisher||legacyPublisher;
  const proposal=['opportunities','tools','datasets'].includes(x.category)?{category:x.category,confidence:'existing-category-review-required'}:suggest(x);
  const historyCategory=['opportunities','tools','datasets'].includes(lead.category)?lead.category:null;
  const historyConflict=Boolean(historyCategory&&proposal.category&&historyCategory!==proposal.category);
  const auditedHtml=x.audit?.httpStatus===200&&/^(?:text\/html|application\/xhtml\+xml)\b/i.test(x.audit?.contentType||'');
  const publisherHtml=auditedHtml&&auditedPublisher&&x.audit.finalUrl===auditedPublisher;
  // A wrapper can return HTML without identifying or exposing its publisher.
  const historicalStatus=(!indirectSource||historyPublisher)&&lead.pageStatus||null;
  const inspectionStatus=historicalStatus||((indirectSource?publisherHtml:auditedHtml)?'html-fetched':null);
  return {id:x.id,title:x.title,url:x.url,firstSeen:x.firstSeen||null,priority:x.reviewPriority||'normal',...proposal,historyCategory,historyConflict,historySource:lead.source||null,inspectionStatus,lastInspectedAt:lead.lastInspectedAt||x.audit?.checkedAt||null,indirectSource,resolvedDirectUrl,reviewUrl:indirectSource?resolvedDirectUrl:x.url,requiresSourceReview:historyConflict||!proposal.category||indirectSource};
 });
 const counts=items.filter(x=>x.confidence!=='existing-category-review-required').reduce((a,x)=>(a[x.category||x.confidence]=(a[x.category||x.confidence]||0)+1,a),{});
 return {pending:pending.length,uncategorized:uncategorized.length,backlogAge:ageBuckets(pending),backlogChange:compareQueues(queue,previousQueue),counts,historyCoverage:{categorized:items.filter(x=>x.historyCategory).length,inspectedHtml:items.filter(x=>x.inspectionStatus==='html-fetched').length,conflicts:items.filter(x=>x.historyConflict).length,uncategorizedQueueWithHistoryCategory:items.filter(x=>!['opportunities','tools','datasets'].includes((queue.candidates||[]).find(y=>y.id===x.id)?.category)&&x.historyCategory).length,opportunityHistoryOnDirectUrls:items.filter(x=>x.historyCategory==='opportunities'&&!x.indirectSource).length},reviewOrderPolicy:'priority > unambiguous suggestion > direct primary link > inspected HTML > opportunity/tool/dataset > first seen > title; indirect links require safe publisher resolution',indirectPending:items.filter(x=>x.indirectSource).length,sourceResolution:items.filter(x=>x.indirectSource).sort(compareReview).slice(0,40),resolvedIndirect:items.filter(x=>x.indirectSource&&x.resolvedDirectUrl).length,unresolvedIndirect:items.filter(x=>x.indirectSource&&!x.resolvedDirectUrl).length,indirectResolutionRate:items.filter(x=>x.indirectSource).length?Number((items.filter(x=>x.indirectSource&&x.resolvedDirectUrl).length/items.filter(x=>x.indirectSource).length).toFixed(3)):null,reviewReady:{highPriority:items.filter(x=>x.priority==='high'&&x.category&&!x.historyConflict&&(!x.indirectSource||x.resolvedDirectUrl)).length,highPriorityWithHtml:items.filter(x=>x.priority==='high'&&x.category&&!x.historyConflict&&(!x.indirectSource||x.resolvedDirectUrl)&&x.inspectionStatus==='html-fetched').length},dailyReview:selectDailyReview(items.slice().sort(compareReview)),inspectedReview:selectInspectedReview(items.slice().sort(compareReview),24),suggestions:items.filter(x=>x.confidence!=='existing-category-review-required').sort(compareReview)};
}
module.exports={suggest,report};
if(require.main===module){
 const data=JSON.parse(fs.readFileSync(process.argv[2]||'intake/editorial-queue.json','utf8'));
 const history=process.argv[3]&&fs.existsSync(process.argv[3])?JSON.parse(fs.readFileSync(process.argv[3],'utf8')):{};
 const previous=process.argv[4]&&fs.existsSync(process.argv[4])?JSON.parse(fs.readFileSync(process.argv[4],'utf8')):null;
 process.stdout.write(JSON.stringify(report(data,history,previous),null,2)+'\n');
}
