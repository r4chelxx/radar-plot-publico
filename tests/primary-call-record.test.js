'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),cp=require('node:child_process');
const {primaryCallUrl}=require('../scripts/audit-editorial-queue');
const {buildDrafts}=require('../scripts/build-editorial-record-drafts');
const {officialName}=require('../scripts/repair-dataset-titles');
test('repairing a display title preserves the approval evidence and its digest',async()=>{
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'radar-title-repair-')),previous=process.cwd();
 try{
  fs.mkdirSync(path.join(root,'data'));fs.mkdirSync(path.join(root,'intake'));
  fs.writeFileSync(path.join(root,'data/datasets.js'),'window.RADAR_PARTS.datasets='+JSON.stringify([{id:'one',name:'Old title...',url:'https://datacatalog.worldbank.org/search/dataset/123'}]));
  const proof={evidence:'Old title... and original verified evidence',evidenceHash:'original-digest'};
  fs.writeFileSync(path.join(root,'intake/approved-publications.json'),JSON.stringify({approved:[{record:{id:'one',name:'Old title...'},review:proof}]}));
  const html='<script id="__NEXT_DATA__">'+JSON.stringify({props:{pageProps:{dataset:{dataset_unique_id:'123',name:'Complete official title'}}}})+'</script>';
  process.chdir(root);
  await require(path.join(previous,'scripts/repair-dataset-titles')).run(async()=>({ok:true,text:async()=>html}));
  const repaired=JSON.parse(fs.readFileSync('intake/approved-publications.json')).approved[0];
  assert.equal(repaired.record.name,'Complete official title');assert.deepEqual(repaired.review,proof);
 }finally{process.chdir(previous);fs.rmSync(root,{recursive:true,force:true})}
});
test('an aggregator official-information link is followed, social and private targets are not',()=>{
 const html='<p>For more information, visit <a href="https://spencerfellows.org/how-to-apply-2/">Spencer Fellowship</a></p>';
 assert.equal(primaryCallUrl(html,'https://opportunitydesk.org/call'),'https://spencerfellows.org/how-to-apply-2/');
 assert.equal(primaryCallUrl('<a href="https://facebook.com/page">Official website</a>','https://opportunitydesk.org/call'),null);
 assert.equal(primaryCallUrl('<a href="https://127.0.0.1/">Official website</a>','https://opportunitydesk.org/call'),null);
});
test('a fresh primary call preserves its actual program name, abbreviated deadline and US restriction',()=>{
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'radar-primary-'));
 try{
  const evidence='The Spencer Education Journalism Fellowship is open to journalists. Based at Columbia Journalism School, it supports education reporting. The deadline to apply is 11:59 p.m. EST on Feb. 4, 2099. Applicants must also be U.S. citizens or permanent resident/green card holders.';
  const queue={candidates:[{id:'primary',status:'pending',category:'opportunities',url:'https://opportunitydesk.org/call',audit:{pageTitle:'How to Apply',pageDescription:'An education journalism fellowship open to journalists.',evidenceText:evidence,httpStatus:200,contentType:'text/html',checkedAt:new Date().toISOString(),finalUrl:'https://spencerfellows.org/how-to-apply-2/'}}]};
  const q=path.join(root,'q.json'),r=path.join(root,'r.json');fs.writeFileSync(q,JSON.stringify(queue));
  cp.execFileSync(process.execPath,[path.resolve('scripts/review-editorial-evidence.js'),q,r]);
  const review=JSON.parse(fs.readFileSync(r));assert.equal(review.records[0].checks.deadline,'2099-02-04');
  const draft=buildDrafts(queue,review).drafts[0];assert.ok(draft);assert.deepEqual(draft.missingFields,[]);
  const draftsFile=path.join(root,'drafts.json');
  fs.writeFileSync(draftsFile,JSON.stringify(buildDrafts(queue,review)));
  cp.execFileSync(process.execPath,[path.resolve('scripts/validate-editorial-record-drafts.js'),q,r,draftsFile]);
  const altered=JSON.parse(JSON.stringify(queue));altered.candidates[0].audit.finalUrl='https://uninspected.example/call';
  fs.writeFileSync(q,JSON.stringify(altered));
  assert.throws(()=>cp.execFileSync(process.execPath,[path.resolve('scripts/validate-editorial-record-drafts.js'),q,r,draftsFile],{stdio:'pipe'}));
  assert.match(draft.recordDraft.title,/Spencer Education Journalism Fellowship/);
  assert.equal(draft.source.url,'https://spencerfellows.org/how-to-apply-2/');
  assert.equal(draft.recordDraft.rules,draft.source.url);
  assert.match(draft.recordDraft.scope,/green card holders/);assert.equal(draft.recordDraft.eligibility,'restrita');
 }finally{fs.rmSync(root,{recursive:true,force:true})}
});
test('dataset title repair requires exact official dataset identity',()=>{
 const html='<script id="__NEXT_DATA__">'+JSON.stringify({props:{pageProps:{dataset:{dataset_unique_id:'123',identification:{title:'Complete dataset name'}}}}})+'</script>';
 assert.equal(officialName({url:'https://datacatalog.worldbank.org/search/dataset/123'},html),'Complete dataset name');
 assert.equal(officialName({url:'https://datacatalog.worldbank.org/search/dataset/999'},html),null);
});

test('the audit defers Google News wrappers until a publisher was inspected',()=>{
 const {auditTarget}=require('../scripts/audit-editorial-queue');
 const url='https://news.google.com/rss/articles/encoded';
 const publisher='https://official.example/journalism-fellowship';
 assert.equal(auditTarget({url,audit:{httpStatus:200,finalUrl:url}}),null);
 assert.equal(auditTarget({url,audit:{httpStatus:403,finalUrl:publisher}}),null);
 assert.equal(auditTarget({url,audit:{httpStatus:200,finalUrl:'https://127.0.0.1/page'}}),null);
 assert.equal(auditTarget({url,audit:{httpStatus:200,finalUrl:publisher}}),publisher);
 assert.equal(auditTarget({url:publisher}),publisher);
 assert.equal(auditTarget({url,audit:{httpStatus:403},sourceResolution:{discoveryUrl:url,primaryUrl:publisher}}),publisher);
});

test('queue audit extracts explicit primary-page facts without mixing in discovery text or links',async()=>{
 const {inspect}=require('../scripts/audit-editorial-queue');
 const url='https://official.example/call';
 const html='<title>Climate Reporting Fellowship</title><main><p>Journalists worldwide can apply for this fellowship. Applications close January 31, 2099.</p></main>';
 const result=await inspect({url,category:'opportunities',sourceEvidence:'The listing says the deadline is different.',
  resourceLinks:[{url:'https://directory.example/another-program'}]},true,async()=>({
   ok:true,status:200,url,headers:new Headers({'content-type':'text/html'}),text:async()=>html
  }));
 assert.equal(result.audit.structuredEvidence.deadline,'2099-01-31');
 assert.equal(result.audit.structuredEvidence.eligibilityExplicit,true);
 assert.ok(!result.audit.evidenceText.includes('listing says'));
 assert.deepEqual(result.audit.resourceLinks,[]);
});
test('queue audit preserves transient HTTP status without parsing the blocked page',async()=>{
 const {inspect}=require('../scripts/audit-editorial-queue');
 const url='https://official.example/blocked';
 const result=await inspect({url,sourceEvidence:'A listing claimed this was open'},true,async()=>({
  ok:false,status:503,url,headers:new Headers({'content-type':'text/html'}),
  text(){throw Error('body must not be read');}
 }));
 assert.equal(result.audit.httpStatus,503);
 assert.equal(result.audit.result,'inconclusive');
 assert.equal(result.audit.evidenceText,'');
});

test('a transient failure rechecks the saved primary call even if the aggregator is unavailable',()=>{
 const {auditTarget}=require('../scripts/audit-editorial-queue');
 const url='https://opportunitydesk.org/program';
 const primaryUrl='https://official.example/fellowship';
 const candidate={url,category:'opportunities',audit:{httpStatus:503,sourceResolution:{discoveryUrl:url,primaryUrl}}};
 assert.equal(auditTarget(candidate),primaryUrl);
 assert.equal(auditTarget({...candidate,audit:{...candidate.audit,httpStatus:410}}),url);
 assert.equal(auditTarget({...candidate,audit:{...candidate.audit,sourceResolution:{discoveryUrl:url,primaryUrl:'https://facebook.com/page'}}}),url);
 assert.equal(auditTarget({...candidate,audit:{...candidate.audit,sourceResolution:{discoveryUrl:'https://opportunitydesk.org/another',primaryUrl}}}),url);
});
test('a Google News candidate can retry a source saved in its audit after a network failure',()=>{
 const {auditTarget}=require('../scripts/audit-editorial-queue');
 const url='https://news.google.com/rss/articles/known-call';
 const primaryUrl='https://official.example/fellowship';
 assert.equal(auditTarget({url,audit:{httpStatus:null,sourceResolution:{discoveryUrl:url,primaryUrl}}}),primaryUrl);
});

test('the generic World Bank page uses the exact indicator and observed data from the official API',async()=>{
 const {inspect}=require('../scripts/audit-editorial-queue');
 const {reviewCandidate}=require('../scripts/review-editorial-evidence');
 const url='https://data.worldbank.org/indicator/EXAMPLE.ID';
 const response=(url,json)=>({url,ok:true,status:200,headers:new Headers({'content-type':'text/html'}),
  text:async()=>'<title>World Bank Open Data</title><a href="/catalog">Open Data Portal</a>',json:async()=>json});
 const item={id:'example',url,category:'datasets',title:'Conflicting title from discovery'};
 const makeFetch=observationId=>async address=>{
  if(address===url)return response(address,null);
  if(address.includes('/v2/indicator/'))return response(address,[{},[{id:'EXAMPLE.ID',name:'Verified research observations',source:{id:'12'},sourceNote:'Official methodology for the observed figures.'}]]);
  assert.match(address,/^https:\/\/api\.worldbank\.org\/v2\/country\/all\/indicator\/EXAMPLE\.ID\?source=12&/);
  return response(address,[{},[{indicator:{id:observationId},country:{value:'Brazil'},date:'2025',value:3}]]);
 };
 const confirmed=await inspect(item,true,makeFetch('EXAMPLE.ID'));
 assert.equal(confirmed.audit.pageTitle,'Verified research observations');
 assert.match(confirmed.audit.evidenceText,/Amostra.*Brazil.*2025/);
 const review=reviewCandidate(confirmed);
 assert.equal(review.decision,'evidence_complete_for_record_draft');
 const {buildDrafts}=require('../scripts/build-editorial-record-drafts');
 const [{recordDraft}]=buildDrafts({candidates:[confirmed]},{records:[review]}).drafts;
 assert.equal(recordDraft.territoryTier,'Outros');
 assert.match(recordDraft.coverage,/Amostra.*Brazil.*2025/);
 assert.match(recordDraft.api,/source=12&format=json/);
 const {inspect:inspectHistorical}=require('../scripts/inspect-lead-pages');
 const historical=await inspectHistorical(item,{fetcher:makeFetch('EXAMPLE.ID')});
 assert.equal(historical.pageStatus,'html-fetched');
 assert.equal(historical.finalUrl,url);
 assert.equal(historical.sourceResolution,undefined);
 assert.equal(historical.pageTitle,confirmed.audit.pageTitle);
 assert.deepEqual(historical.structuredData,confirmed.audit.structuredData);
 const historicalCandidate={...historical,audit:historical};
 const historicalReview=reviewCandidate(historicalCandidate);
 assert.equal(historicalReview.decision,'evidence_complete_for_record_draft');
 const historicalDrafts=buildDrafts({candidates:[historicalCandidate]},{records:[historicalReview]});
 assert.deepEqual(historicalDrafts.drafts[0].recordDraft,recordDraft);
 const {buildAutomaticPublications}=require('../scripts/build-automated-publications');
 assert.equal(buildAutomaticPublications(historicalDrafts).summary.automaticallyApproved,1);
 const historicalMismatch=await inspectHistorical(item,{fetcher:makeFetch('OTHER.ID')});
 assert.equal(historicalMismatch.finalUrl,url);
 assert.equal(historicalMismatch.pageTitle,'World Bank Open Data');
 assert.equal(reviewCandidate({...historicalMismatch,audit:historicalMismatch}).decision,'pending_more_evidence');
 const mismatch=await inspect(item,true,makeFetch('OTHER.ID'));
 assert.equal(mismatch.audit.pageTitle,'World Bank Open Data');
 assert.equal(reviewCandidate(mismatch).decision,'pending_more_evidence');
});

test('an official call keeps its evidence when a linked form may describe another edition',async()=>{
 const {inspect}=require('../scripts/inspect-lead-pages');
 const {reviewCandidate}=require('../scripts/review-editorial-evidence');
 const url='https://organizer.example/award';
 const html='<title>Investigation Journalism Award</title><main><p>Journalists can apply for the award.</p><p>The deadline for applications is Friday, January 8, 2099.</p><a href="https://forms.gle/previous-edition">Apply now</a></main>';
 const lead=await inspect({id:'call',category:'opportunities',url},{
  fetcher:async address=>{
   assert.equal(address,url);
   return {ok:true,status:200,url,headers:new Headers({'content-type':'text/html'}),text:async()=>html};
  }
 });
 assert.equal(lead.finalUrl,url);
 assert.equal(lead.structuredEvidence.deadline,'2099-01-08');
 assert.equal(reviewCandidate({...lead,audit:lead}).checks.deadline,'2099-01-08');
});

test('Atlas panel only gains dataset evidence when the official public endpoint returns records',async()=>{
 const {inspect}=require('../scripts/inspect-lead-pages');
 const {reviewCandidate}=require('../scripts/review-editorial-evidence');
 const url='https://atlas.jor.br/dados/app/';
 const html='<title>Painel de dados e estatísticas</title><iframe src="https://apps.nucleo.jor.br/example"></iframe>';
 for(const rows of [[],[{nome:'Veículo de exemplo',cidade:'Salvador',estado:'BA'}]]){
  const fetcher=async address=>({ok:true,status:200,url:address,headers:new Headers({'content-type':'text/html'}),
   text:async()=>html,json:async()=>rows});
  const lead=await inspect({id:'atlas',category:'datasets',url},{fetcher});
  const candidate={...lead,audit:lead};
  const review=reviewCandidate(candidate);
  assert.equal(review.decision,rows.length?'evidence_complete_for_record_draft':'pending_more_evidence');
  if(rows.length){
   const draft=buildDrafts({candidates:[candidate]},{records:[review]}).drafts[0];
   assert.equal(draft.recordDraft.api,'https://api.atlas.jor.br/api/v1/media/verified');
   assert.match(draft.recordDraft.description,/Recorte público/);
  }
 }
});

test('a dataset draft takes coverage from its selected collection rather than a sibling description',()=>{
 const {reviewCandidate}=require('../scripts/review-editorial-evidence');
 const url='https://catalog.example/science';
 const candidate={id:'science',category:'datasets',url,audit:{httpStatus:200,
  contentType:'text/html',checkedAt:new Date().toISOString(),finalUrl:url,pageTitle:'Science discoveries dataset',
  pageDescription:'Source-linked scientific discoveries.',evidenceText:'Global vulnerability collection covers countries around the world.',
  structuredData:[{'@type':'Dataset',name:'Science discoveries',description:'Source-linked scientific discoveries.',
   temporalCoverage:'2020/..',publisher:{name:'Science Archive'},distribution:{contentUrl:'https://catalog.example/science.json',encodingFormat:'application/json'}}]}};
 const review=reviewCandidate(candidate);
 const draft=buildDrafts({candidates:[candidate]},{records:[review]}).drafts[0];
 assert.equal(draft.recordDraft.coverage,'2020/..');
 assert.doesNotMatch(draft.recordDraft.geoUnit,/vulnerability|around the world/);
});

test('FAPESP inspections use the working URL while keeping the stored identity',async()=>{
 const {identity}=require('../scripts/lead-identity');
 const {inspect:inspectLead}=require('../scripts/inspect-lead-pages');
 const {inspect:auditLead}=require('../scripts/audit-editorial-queue');
 const url='https://oportunidades.fapesp.br/centro-de-ia-e-gestao-publica-cia-gp/9910';
 const lead={...identity(url),category:'opportunities'};
 const fetcher=async target=>{
  assert.equal(target,url+'/');
  const response=new Response('<title>FAPESP — Bolsa de Jornalismo Científico</title>',{headers:{'content-type':'text/html'}});
  Object.defineProperty(response,'url',{value:target});
  return response;
 };
 assert.equal(identity(url+'/').id,lead.id);
 assert.equal((await inspectLead(lead,{fetcher})).finalUrl,url+'/');
 assert.equal((await auditLead(lead,true,fetcher)).audit.finalUrl,url+'/');
});

test('education aid cards distinguish target figures and genuine location conflicts',()=>{
 const {localizeEducationAid}=require('../scripts/world-bank-indicator-evidence');
 const series={name:'International aid disbursed to total education, JICA to Laos (USD million)',
  api:'https://api.worldbank.org/v2/country/all/indicator/5.1.6_LAO.TOTA.AID.JICA?source=34&format=json',
  coverage:'Amostra de observações da API para Lao PDR; períodos observados: 2013 Target, 2012 Target.',
  period:'Períodos na amostra da API: 2013 Target, 2012 Target'};
 const card=localizeEducationAid(series);
 assert.equal(card.name,'Ajuda à educação — JICA · Laos');
 assert.match(card.description,/correspondem a metas/);
 assert.match(card.period,/2013 \(meta\)/);
 assert.equal(card.api,series.api);
 const conflicting=localizeEducationAid({...series,coverage:series.coverage.replace('Lao PDR','Ghana')});
 assert.equal(conflicting.name,'Ajuda à educação — JICA');
 assert.match(conflicting.limitations,/fonte indica Laos e a amostra da API identifica Gana/);
 const swiss=localizeEducationAid({...series,
  name:'International aid disbursed to total education, Switzerland to Niger (USD million)',
  coverage:'Amostra de observações da API para Niger; períodos observados: 2010.',
  api:'https://api.worldbank.org/v2/country/NER/indicator/5.1.8_NER.TOTA.AID.CHE?source=34&format=json'});
 assert.equal(swiss.name,'Ajuda à educação — Suíça · Níger');
 assert.match(swiss.description,/Suíça.*Níger/);
});

test('education aid reads the recipient series without limiting the result to recent targets',async()=>{
 const {enrichWorldBankIndicator,onlyEducationAidTargets}=require('../scripts/world-bank-indicator-evidence');
 const code='5.1.2_GEO.TOTA.AID.UNICEF',name='International aid disbursed to total education, UNICEF to Georgia (USD million)';
 const evidence={structuredData:[],resourceLinks:[]};
 const observed=await enrichWorldBankIndicator(code,'World Bank Open Data',evidence,async url=>{
  const request=new URL(url);
  if(request.pathname.startsWith('/v2/indicator/'))return {ok:true,json:async()=>[{},[{id:code,name,source:{id:'34'}}]]};
  assert.match(request.pathname,/\/country\/GEO\//);
  assert.equal(request.searchParams.has('mrv'),false);
  return {ok:true,json:async()=>[{pages:1},['2012 Target','2011 Target','2010 Target','2010'].map(date=>({date,indicator:{id:code},country:{id:'GEO',value:'Georgia'},value:1}))]};
 });
 assert.equal(observed.title,name);
 const data=evidence.structuredData[0];
 assert.match(data.temporalCoverage,/2010,/);
 assert.equal(onlyEducationAidTargets({api:data.distribution.contentUrl,period:data.temporalCoverage}),false);
});
test('official Shaufler Prize page yields its organizer and an editorial lead despite truncated metadata',()=>{
 const {opportunityPresentation,knownOrganizationForUrl}=require('../scripts/build-editorial-record-drafts');
 const url='https://cronkite.asu.edu/shaufler-prize';
 const result=opportunityPresentation(url,'Shaufler Prize | Walter Cronkite School','The Shaufler Prize in Journalism recognizes coverage of LGBTQ+ and underrepresented communities. The 2026 Shaufler Prize submission form is NOW OPEN. The application deadline is Friday, January 15, 2027.','The Shauf');
 assert.equal(result.title,'Shaufler Prize in Journalism 2026');
 assert.match(result.summary,/comunidades LGBTQ\+/);
 assert.equal(knownOrganizationForUrl(url),'Walter Cronkite School of Journalism and Mass Communication');
});
