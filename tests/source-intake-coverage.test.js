'use strict';
// CI guard for daily priorities and a bounded, complete rotation across non-daily sources.
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const {loadSources}=require('../scripts/load-source-catalog');
const {selectSourceSweep}=require('../scripts/select-source-sweep');
const source=fs.readFileSync('scripts/source-intake.js','utf8');
const triage=fs.readFileSync('scripts/triage-candidates.js','utf8');
new vm.Script(source,{filename:'scripts/source-intake.js'});
const {sources}=loadSources();
const daily=sources.filter(s=>s.cadence==='diária');
assert.ok(daily.length>=20,'Daily source coverage unexpectedly dropped below 20 unique URLs');
const scheduled=selectSourceSweep(sources,{now:Date.UTC(2026,10,6)});
assert.equal(scheduled.limit,60,'Default production sweep should inspect 60 rotating sources');
assert.equal(scheduled.batchCount,Math.ceil(scheduled.rotating.length/60),'Every rotating source must fit within the configured cycle');
assert.ok(scheduled.selected.length<=60,'A scheduled batch must stay within its source limit');
assert.ok(scheduled.daily.every(s=>scheduled.selectedSources.some(x=>x.url===s.url)),'Every daily source must be selected');
const rotated=new Set();
for(let day=0;day<scheduled.batchCount;day++){
  const batch=selectSourceSweep(sources,{now:Date.UTC(2026,10,6)+day*86400000});
  for(const source of batch.selected)rotated.add(source.url);
}
assert.equal(rotated.size,scheduled.rotating.length,'The scheduled cycle must reach every non-daily source');

const diagnostic=selectSourceSweep(sources,{limit:15,now:Date.UTC(2026,10,6)});
assert.ok(diagnostic.selected.length<=15,'Explicit diagnostic batches may be limited');
assert.ok(diagnostic.daily.every(s=>diagnostic.selectedSources.some(x=>x.url===s.url)),'Diagnostic batches must retain daily sources');
const all=selectSourceSweep(sources,{limit:'all',now:Date.UTC(2026,10,6)});
assert.equal(all.selectedSources.length,sources.length,'SOURCE_LIMIT=all must select the complete registry');
assert.match(source,/Promise\.all\(selectedSources\.slice\(i,i\+concurrency\)\.map\(inspect\)\)/,'Full source sweep must use bounded concurrency');
assert.match(source,/sourceSweepComplete:results\.length===unique\.length/,'Run output must state whether the complete catalog was scanned');
assert.ok(source.includes("scanMode:limit>=rotating.length?'full-catalog':(process.env.SOURCE_LIMIT?'diagnostic-rotation':'scheduled-rotation')"),'Run output must distinguish scheduled rotation from diagnostic limits');
assert.match(source,/dailyFailures/);
assert.match(source,/accessSummary/);
assert.match(source,/const blockedSources=results\.filter\(item=>item\.httpStatus===403\|\|item\.httpStatus===429\)/);
assert.match(source,/const httpFailures=results\.filter\(item=>item\.accessStatus==='http-error'\)/);
assert.match(source,/dailyFailures,blockedSources,httpFailures,networkFailures,coverageGaps,accessSummary/);
assert.match(source,/const networkFailures=results\.filter\(item=>item\.accessStatus==='failed'\)/);
assert.match(source,/networkCode/);
assert.match(source,/coverageGaps=results\.filter/);
assert.match(source,/coverageStatus:'partial'/);
assert.match(source,/MAX_SOURCE_HTML_CHARS=350000/,'Large official catalogs must not be truncated at 100 KB');
assert.match(source,/toolCatalog=\/tool\|ferrament\|product\|produto\/i/,'Product-card extraction must be limited to registered tool catalogs');
const directPage=sources.find(s=>s.name==='Equality Fund — Journalism Fellowship');
assert.equal(directPage?.sourcePageAsLead,true,'Known direct fellowship source page must be opted into candidate discovery');
assert.equal(sources.find(s=>s.name==='USC Annenberg Innovation Lab')?.sourcePageAsLead,true,'Known direct civic media fellowship page must be opted into candidate discovery');
const catchlight=sources.find(s=>s.name==='CatchLight Global Fellowship');
assert.equal(catchlight?.url,'https://catchlight.io/catchlight-global/','Use the official Global Fellowship page instead of the generic homepage');
assert.equal(catchlight?.category,'oportunidades/financiamento');
assert.equal(catchlight?.sourcePageAsLead,true);
assert.equal(catchlight?.sourcePageLabel,'CatchLight Global Fellowship');
assert.match(source,/directSourcePageLead/,'Source intake must add explicitly monitored source pages to its lead set');
assert.match(triage,/sourceUrls\.has\(url\)&&!link\.sourcePageAsLead/,'An explicitly monitored source homepage must enter editorial review');
assert.match(source,/name:s\.name,type:s\.type\|\|''/,'Source type must travel with extracted product leads');
assert.match(triage,/officialToolCard=\/tool\|ferrament\|product\|produto\/i\.test\(String\(source\.type\|\|''\)\)/,'Tool classification must require a registered tool source type');
assert.match(triage,/glue-card\|card\[_-\]select\|tool-card\|product-card/,'Tool classification must require product-card markup');
assert.match(source,/http-error-page/,'HTTP error pages must be explicitly diagnosed');
console.log(JSON.stringify({syntax:'ok',uniqueSources:sources.length,dailyUnique:daily.length,defaultSweep:'all-sources',diagnosticLimit:15}));
const summary=fs.readFileSync('scripts/write-run-summary.js','utf8');
for(const indicator of ['Fontes diárias esperadas','Fontes diárias consultadas','Fontes diárias acessíveis','Fontes diárias com falha','Fontes com links temáticos extraídos','Fontes acessíveis sem links temáticos','Fontes bloqueadas ou com falha de rede'])assert.ok(summary.includes(indicator),'Missing source health indicator: '+indicator);
assert.match(summary,/sourceDiagnostics/);

const test=require('node:test');
const {inspectSource}=require('../scripts/source-intake');
test('blocked listings are reported without reading or following their error-page links',async()=>{
 const calls=[];
 const result=await inspectSource({name:'Official source',url:'https://official.example/'},async url=>{
  calls.push(url);
  return {ok:false,status:403,body:{cancel(){}},text(){assert.fail('read the blocked response body');}};
 });
 assert.deepEqual(calls,['https://official.example/']);
 assert.equal(result.httpStatus,403);
 assert.equal(result.extractionStatus,'http-error-page');
 assert.equal(result.expansionAttempted,0);
 assert.deepEqual(result.leads,[]);
});
test('connection timeout is distinguished from other network failures',async()=>{
 const source={name:'Official source',url:'https://official.example/'};
 const timeout=await inspectSource(source,async()=>{throw new DOMException('Expired','TimeoutError');});
 const offline=await inspectSource(source,async()=>{throw Error('Unreachable');});
 assert.equal(timeout.accessReason,'timeout');
 assert.equal(offline.accessReason,'network-error');
 assert.equal(timeout.extractionStatus,'not-attempted');
});

test('a completed sweep advances rotation on the same day and keeps daily sources',()=>{
 const stamp='2026-12-18T09:00:00Z';
 const first=selectSourceSweep(sources,{now:Date.parse(stamp),coverage:{}});
 const coverage=Object.fromEntries(first.selectedSources.map(source=>[source.url,stamp]));
 const next=selectSourceSweep(sources,{now:Date.parse(stamp)+3600000,coverage});
 assert.equal(next.selected.length,first.selected.length);
 assert(next.selected.every(source=>!coverage[source.url]));
 assert(next.daily.every(source=>next.selectedSources.includes(source)));
});
