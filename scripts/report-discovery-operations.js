#!/usr/bin/env node
// Aggregate live collector health and editorial queue quality, without exposing private leads.
const fs=require('node:fs');
const {editorialFunnel}=require('./editorial-funnel');
const {inspectionBreakdown}=require('./inspection-health');
const read=file=>JSON.parse(fs.readFileSync(file,'utf8'));
const feed=read('intake/live-web-health.json'),dvs=read('intake/dvs-public-health.json'),funding=read('intake/public-funding-health.json'),quality=read('intake/discovery-quality.json');
const opportunity=fs.existsSync('intake/opportunity-web-health.json')?read('intake/opportunity-web-health.json'):{health:[]};
const gmail=fs.existsSync('intake/gmail-health.json')?read('intake/gmail-health.json'):{health:[]};
const linkedin=fs.existsSync('intake/linkedin-indexed-health.json')?read('intake/linkedin-indexed-health.json'):{health:[]};
const sources=[
 ...(gmail.health||[]).map(x=>({name:x.source,status:x.status,candidates:x.items||0,error:x.reason||null,coverageStatus:x.coverageStatus||null})),
 ...(linkedin.health||[]).map(x=>({name:x.source+': '+(x.query||'public'),status:x.status,candidates:x.items||0,error:x.reason||null})),
 ...(feed.health||[]).map(x=>({name:x.source,status:x.status,candidates:x.items||0,error:x.reason||null})),
 ...(dvs.health||[]).map(x=>({name:x.page,status:x.status,candidates:x.candidates||0,error:x.reason||null})),
 ...(funding.health||[]).map(x=>({name:x.source,status:x.status,candidates:x.items||0,error:x.reason||null,coverageStatus:x.coverageStatus||null})),
 ...(opportunity.health||[]).map(x=>({name:'Opportunity search: '+x.query,status:x.status,candidates:x.items||0,error:x.reason||null}))
];
const successful=sources.filter(x=>x.status==='ok'||x.status==='fallback');
const failed=sources.filter(x=>x.status!=='ok'&&x.status!=='fallback');
const families={gmail:gmail.health||[],linkedin:linkedin.health||[],feeds:(feed.health||[]),dvs:(dvs.health||[]),fundingPages:(funding.health||[]),opportunitySearch:(opportunity.health||[])};
const coverage=Object.fromEntries(Object.entries(families).map(([name,items])=>[name,{total:items.length,healthy:items.filter(x=>x.status==='ok'||x.status==='fallback').length,recovered:items.filter(x=>x.status==='fallback').length,failed:items.filter(x=>x.status!=='ok'&&x.status!=='fallback').length,candidates:items.reduce((n,x)=>n+(x.items||x.candidates||0),0)}]));
const gmailPartial=(gmail.health||[]).some(x=>x.status==='ok'&&x.coverageStatus==='partial');
const gmailBodies=(gmail.health||[]).reduce((totals,item)=>({
 full:totals.full+(Number(item.fullBodiesRead)||0),
 snippetOnly:totals.snippetOnly+(Number(item.snippetOnly)||0),
 missingTextParts:totals.missingTextParts+(Number(item.missingTextParts)||0),
}),{full:0,snippetOnly:0,missingTextParts:0});
const gmailReadBudget=(gmail.health||[]).some(x=>x.budgetReached===true);
const gmailTemporaryFailure=(gmail.health||[]).some(x=>x.failureClass==='gmail-api-temporary');
const gmailRateLimited=(gmail.health||[]).some(x=>x.failureClass==='gmail-api-rate-limit');
const warnings=[];
for(const [name,x] of Object.entries(coverage)){
 if(!x.total||!x.healthy)warnings.push(name+': all sources unavailable');
 else if(x.failed)warnings.push(name+': '+x.failed+' of '+x.total+' sources unavailable');
 if(x.healthy&&!x.candidates)warnings.push(name+': successful sources returned no candidates');
}
if(gmailRateLimited)warnings.push('gmail: API quota limited message reads; the saved checkpoint will resume the crawl');
else if(gmailTemporaryFailure)warnings.push('gmail: temporary API failure interrupted the collection; completed reads were retained');
else if(gmailReadBudget)warnings.push('gmail: reached the per-run message budget; the saved checkpoint will continue on the next run');
else if(gmailPartial)warnings.push('gmail: historical coverage is partial; the saved checkpoint will resume the crawl');
for(const item of gmail.health||[])if(item.status==='unconfigured')warnings.push('gmail: OAuth credentials not configured; no newsletter messages were read');
for(const item of linkedin.health||[])if(item.coverageStatus==='partial-index-only')warnings.push('linkedin: indexed search is partial; posts outside search coverage were not read');
for(const item of funding.health||[])if((item.status==='ok'||item.status==='fallback')&&!item.items)warnings.push('fundingPages: '+item.source+' returned no relevant static links; manual or feed review needed');
const queue=fs.existsSync('intake/editorial-queue-report.json')?read('intake/editorial-queue-report.json'):{source:'unavailable',candidates:[]};
const manifest=fs.existsSync('intake/approved-publications.json')?read('intake/approved-publications.json'):{approved:[]};
const baselinePath=process.argv[2];
const previousQueue=baselinePath&&fs.existsSync(baselinePath)?read(baselinePath):null;
const inspection=fs.existsSync('intake/lead-evidence.json')?read('intake/lead-evidence.json'):null;
const funnel=editorialFunnel(queue,manifest,quality,new Date(),{previousQueue,inspection});
const inspectionByCategory=inspection?(inspection.inspectionByCategory||inspectionBreakdown(inspection.results)):null;
const inspectionStatus=inspection?.inspectionHealth?.status||'unavailable';
if(['degraded','unavailable'].includes(inspectionStatus)){
 warnings.push('inspection: '+inspectionStatus+'; partial evidence and pending records remain available for retry');
}
for(const [category,item] of Object.entries(inspectionByCategory||{})){
 if(item.status==='unavailable'||item.status==='degraded')warnings.push('inspection '+category+': '+item.htmlFetched+'/'+item.inspected+' usable HTML responses');
}
const stages={discovery:'reported',inspection:inspectionStatus,editorial:(!queue.source||queue.source==='unavailable')?'unavailable':'reported',publication:'outside-discovery'};
const report={stages,inspectionByCategory,gmailBodies,catalogReuse:{atDiscovery:quality.counts.catalogMatches,atSearch:(opportunity.health||[]).reduce((n,x)=>n+(Number(x.alreadyInRadar)||0),0),beforeInspection:inspection?.selection?.alreadyInCatalog||0,afterResolution:inspection?.catalogRediscoveries||0},sourceLimitations:{gmailConfigured:(gmail.health||[]).some(x=>x.status==='ok'),gmailCoverage:gmailPartial?'partial':(gmail.health||[]).some(x=>x.coverageStatus==='complete')?'complete':'unavailable',gmailRateLimited,gmailReadBudget,gmailTemporaryFailure,linkedinVerifiedFullCoverage:false,linkedinCoverage:'partial-index-only',publicationConfirmed:false},editorialQueueSource:queue.source||'unavailable',editorialQueueUpdatedAt:queue.updatedAt||null,editorialFunnel:funnel,generatedAt:new Date().toISOString(),sources,coverage,warnings,overallStatus:warnings.length?'degraded':'healthy',sourcePerformance:{successful:successful.map(x=>({name:x.name,candidates:x.candidates})).sort((a,b)=>b.candidates-a.candidates),failed:failed.map(x=>({name:x.name,error:x.error}))},opportunities:{queries:(opportunity.health||[]).length,queryFailures:(opportunity.health||[]).filter(x=>x.status!=='ok').length,searchCandidates:(opportunity.health||[]).reduce((n,x)=>n+(x.items||0),0),note:'Search candidates are unverified leads, not published opportunities.'},totals:{healthy:successful.length,failed:failed.length,candidates:quality.counts.total,catalogMatches:quality.counts.catalogMatches,needsReview:quality.counts.needsReview,highPriority:quality.summary?.highPriority||0,normalPriority:quality.summary?.normalPriority||0},notes:'Candidate links require editorial verification. Gmail uses read-only OAuth when configured; LinkedIn indexed public search is partial and curated post imports remain optional.'};
fs.writeFileSync('intake/discovery-operations.json',JSON.stringify(report,null,2)+'\n');
console.log(JSON.stringify({status:report.overallStatus,coverage:report.coverage,warnings:report.warnings,totals:report.totals}));
