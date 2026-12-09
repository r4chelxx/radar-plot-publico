const test=require('node:test');
const assert=require('node:assert/strict');
const {suggest,report}=require('../scripts/report-backlog-triage');
test('clear funding opportunity suggests review only',()=>assert.equal(suggest({title:'Journalism Reporting Grant',url:'https://example.org/grant'}).category,'opportunities'));
test('dated news and obituary URLs are not suggested as tools from headline keywords',()=>{
 const samples=[
  {title:'Meta delays rollout of terms that would allow broad scraping of news sites',url:'https://www.niemanlab.org/2026/10/meta-delays-rollout-of-terms-that-would-allow-broad-scraping-of-news-sites'},
  {title:'Meta’s new commercial terms will allow the scraping of news sites',url:'https://www.niemanlab.org/2026/10/metas-new-commercial-terms-will-allow-the-scraping-of-news-sites'},
  {title:'Today is the big day for the pollsters',url:'https://www.washingtonpost.com/obituaries/2026/11/01/milton-coleman'},
  {title:'Novaya Gazeta’s Journalism Will Live On',url:'https://www.themoscowtimes.com/2024/02/29/moscow-police-detain-editor'},
  {title:'The Susan Collins Effect',url:'https://www.bangordailynews.com/2009/11/02/bangor/editor-retiring'}
 ];
 for(const item of samples){const result=suggest(item);assert.equal(result.category,null,item.title);assert.equal(result.confidence,'manual-review-editorial-content',item.title)}
});
test('award and conference require manual review',()=>{assert.equal(suggest({title:'Data Visualization Awards',url:'https://example.org/awards'}).category,null);assert.equal(suggest({title:'Conference',url:'https://example.org/event'}).confidence,'manual-review-event-or-award')});
test('tools and datasets can be suggested without mutating queue',()=>{const q={candidates:[{id:'a',title:'Python',url:'https://www.python.org/',status:'pending',reviewPriority:'high'},{id:'b',title:'Open Data Portal',url:'https://example.org/open-data',status:'pending'}]};const before=JSON.stringify(q);const result=report(q);assert.equal(result.uncategorized,2);assert.equal(result.suggestions[0].category,'tools');assert.equal(result.suggestions[1].category,'datasets');assert.equal(JSON.stringify(q),before)});

test('historical category and inspection are evidence, not automatic approval',()=>{
 const q={candidates:[{id:'z',title:'Reporting Grant',url:'https://example.org/reporting-grant',status:'pending'}]};
 const h={leads:{z:{category:'tools',source:'DVS',pageStatus:'html-fetched',lastInspectedAt:'2026-10-30T12:00:00Z'}}};
 const x=report(q,h);assert.equal(x.historyCoverage.inspectedHtml,1);assert.equal(x.historyCoverage.conflicts,1);assert.equal(x.suggestions[0].historyConflict,true);assert.equal(q.candidates[0].category,undefined);
});

test('review order favors high-priority opportunities and preserves other categories',()=>{
 const q={candidates:[{id:'a',title:'Dataset',url:'https://example.org/dataset',status:'pending',reviewPriority:'high'},{id:'b',title:'Reporting Grant',url:'https://example.org/grant',status:'pending',reviewPriority:'high'},{id:'c',title:'Python Tool',url:'https://example.org/python',status:'pending',reviewPriority:'normal'}]};
 const result=report(q);
 assert.deepEqual(result.suggestions.map(x=>x.id),['b','a','c']);
 assert.equal(result.reviewReady.highPriority,2);
 assert.equal(q.candidates[0].category,undefined);
});

test('daily review is capped, high-priority and balanced across categories',()=>{
 const q={candidates:[...Array.from({length:30},(_,i)=>({id:'g'+i,title:'Reporting Grant '+i,url:'https://example.org/grant/'+i,status:'pending',reviewPriority:'high'})),{id:'tool',title:'Python Tool',url:'https://example.org/python',status:'pending',reviewPriority:'high'},{id:'data',title:'Open Data Portal',url:'https://example.org/open-data',status:'pending',reviewPriority:'high'},{id:'low',title:'Reporting Grant',url:'https://example.org/grant',status:'pending',reviewPriority:'normal'}]};
 const before=JSON.stringify(q),x=report(q);
 assert.equal(x.dailyReview.length,24);
 assert.ok(x.dailyReview.some(y=>y.id==='tool'));
 assert.ok(x.dailyReview.some(y=>y.id==='data'));
 assert.ok(x.dailyReview.every(y=>y.priority==='high'));
 assert.equal(JSON.stringify(q),before);
});

test('backlog aging is cumulative and does not mutate candidates',()=>{
 const q={candidates:[{id:'old',status:'pending',firstSeen:'2026-09-01T00:00:00Z'},{id:'new',status:'pending',firstSeen:new Date().toISOString()},{id:'done',status:'published',firstSeen:'2020-01-01T00:00:00Z'},{id:'unknown',status:'pending'}]};
 const before=JSON.stringify(q),r=report(q);
 assert.equal(r.backlogAge.over7Days,1);
 assert.equal(r.backlogAge.over14Days,1);
 assert.equal(r.backlogAge.over30Days,1);
 assert.equal(r.backlogAge.missingFirstSeen,1);
 assert.equal(JSON.stringify(q),before);
});

test('queue delta distinguishes new, resolved, reopened and removed candidates',()=>{
 const prev={candidates:[{id:'a',status:'pending'},{id:'b',status:'pending'},{id:'c',status:'published'},{id:'d',status:'pending'}]};
 const curr={candidates:[{id:'a',status:'pending'},{id:'b',status:'published'},{id:'c',status:'pending'},{id:'e',status:'pending'}]};
 const d=report(curr,{},prev).backlogChange;
 assert.deepEqual(d,{previousPending:3,currentPending:3,netChange:0,newPending:1,reopened:1,resolved:1,removedFromQueue:1});
 assert.equal(report(curr).backlogChange,null);
});

test('inspected review excludes uninspected leads and retains category coverage',()=>{
 const q={candidates:[{id:'grant',title:'Reporting Grant',url:'https://example.org/grant',status:'pending',reviewPriority:'high'},{id:'tool',title:'Python Tool',url:'https://example.org/python',status:'pending',reviewPriority:'high'},{id:'data',title:'Open Data Portal',url:'https://example.org/open-data',status:'pending',reviewPriority:'high'}]};
 const h={leads:{grant:{pageStatus:'html-fetched'},tool:{pageStatus:'html-fetched'},data:{pageStatus:'fetch-error'}}};
 const x=report(q,h);
 assert.deepEqual(x.inspectedReview.map(y=>y.id).sort(),['grant','tool']);
 assert.equal(x.dailyReview.length,3);
});

test('already categorized pending leads participate in review without becoming heuristic suggestions',()=>{
 const q={candidates:[{id:'known',title:'Official Journalism Grant',url:'https://example.org/funding',category:'opportunities',reviewPriority:'high',status:'pending'},{id:'unknown',title:'Python Tool',url:'https://example.org/python',reviewPriority:'high',status:'pending'}]};
 const r=report(q,{leads:{known:{pageStatus:'html-fetched'}}});
 assert.equal(r.pending,2);
 assert.equal(r.uncategorized,1);
 assert.deepEqual(r.dailyReview.map(x=>x.id).sort(),['known','unknown']);
 assert.deepEqual(r.inspectedReview.map(x=>x.id),['known']);
 assert.deepEqual(r.suggestions.map(x=>x.id),['unknown']);
});

test('indirect news URLs require primary-source resolution before daily review',()=>{
 const q={candidates:[{id:'news',title:'Reporting Grant',url:'https://news.google.com/rss/articles/abc',category:'opportunities',reviewPriority:'high',status:'pending'},{id:'official',title:'Official Reporting Grant',url:'https://example.org/grants',category:'opportunities',reviewPriority:'high',status:'pending'}]};
 const r=report(q);
 assert.equal(r.indirectPending,1);
 assert.deepEqual(r.dailyReview.map(x=>x.id),['official']);
 assert.equal(r.suggestions.length,0);
 assert.equal(r.reviewReady.highPriority,1);
});

test('indirect candidates remain in source-resolution batch',()=>{
 const q={candidates:[{id:'news',title:'Journalism Grant',url:'https://news.google.com/rss/articles/example',category:'opportunities',reviewPriority:'high',status:'pending'}]};
 const r=report(q);
 assert.equal(r.sourceResolution.length,1);
 assert.equal(r.sourceResolution[0].id,'news');
 assert.equal(r.dailyReview.length,0);
});

test('resolved indirect news URL is surfaced for human review, not approval',()=>{
 const q={candidates:[{id:'news',title:'Grant',url:'https://news.google.com/rss/articles/example',category:'opportunities',reviewPriority:'high',status:'pending'}]};
 const r=report(q,{leads:{news:{finalUrl:'https://publisher.example/grant'}}});
 assert.equal(r.resolvedIndirect,1);
 assert.equal(r.sourceResolution[0].resolvedDirectUrl,'https://publisher.example/grant');
 assert.equal(r.dailyReview.length,1);
 assert.equal(q.candidates[0].status,'pending');
});

test('untrusted redirect destinations are not treated as publisher evidence',()=>{
 const candidate={id:'news',title:'Grant',url:'https://news.google.com/rss/articles/example',category:'opportunities',reviewPriority:'high',status:'pending'};
 for(const bad of ['https://news.google.com/rss/articles/another','https://user:pass@publisher.example/grant','http://publisher.example/grant','https://127.0.0.1/private','not a URL']){
  const r=report({candidates:[candidate]},{leads:{news:{finalUrl:bad}}});
  assert.equal(r.resolvedIndirect,0,bad);
  assert.equal(r.sourceResolution[0].resolvedDirectUrl,null,bad);
 }
});

test('resolved indirect leads enter human review with publisher URL but are never approved',()=>{
 const q={candidates:[{id:'news',title:'Journalism Grant',url:'https://news.google.com/rss/articles/abc',category:'opportunities',reviewPriority:'high',status:'pending'}]};
 const r=report(q,{leads:{news:{finalUrl:'https://publisher.example/grant'}}});
 assert.equal(r.dailyReview.length,1);
 assert.equal(r.dailyReview[0].reviewUrl,'https://publisher.example/grant');
 assert.equal(r.dailyReview[0].requiresSourceReview,true);
 assert.equal(q.candidates[0].status,'pending');
});

test('history categories are counted but never promoted to queue classifications',()=>{
 const q={candidates:[{id:'a',title:'Prize',url:'https://example.org/award',status:'pending'}]};
 const r=report(q,{leads:{a:{category:'opportunities',pageStatus:'html-fetched'}}});
 assert.equal(r.historyCoverage.uncategorizedQueueWithHistoryCategory,1);
 assert.equal(r.historyCoverage.opportunityHistoryOnDirectUrls,1);
 assert.equal(q.candidates[0].category,undefined);
});

test('grant as legal verb is not an editorial funding opportunity',()=>{
 const q={candidates:[{id:'legal',title:'New terms grant broad scraping permissions',url:'https://example.org/legal-news',status:'pending',reviewPriority:'high'}]};
 const r=report(q);
 assert.equal(r.dailyReview.length,0);
 assert.equal(r.suggestions[0].category,null);
 assert.equal(r.suggestions[0].confidence,'manual-review-nonfunding-grant');
});

test('indirect source resolution metrics expose blocked editorial leads',()=>{
 const q={candidates:[{id:'a',title:'Grant A',url:'https://news.google.com/rss/articles/a',status:'pending'},{id:'b',title:'Grant B',url:'https://news.google.com/rss/articles/b',status:'pending'}]};
 const r=report(q,{leads:{b:{finalUrl:'https://publisher.example/grant'}}});
 assert.equal(r.indirectPending,2);
 assert.equal(r.resolvedIndirect,1);
 assert.equal(r.unresolvedIndirect,1);
 assert.equal(r.indirectResolutionRate,0.5);
 assert.equal(q.candidates[0].status,'pending');
});

test('persisted queue audit resolution supplies direct URL for human review',()=>{
 const q={candidates:[{id:'news',title:'Journalism Grant',url:'https://news.google.com/rss/articles/abc',category:'opportunities',reviewPriority:'high',status:'pending',audit:{checkedAt:'2026-11-09T12:00:00Z',httpStatus:200,contentType:'text/html; charset=utf-8',finalUrl:'https://publisher.example/grant'}}]};
 const r=report(q);
 assert.equal(r.resolvedIndirect,1);
 assert.equal(r.dailyReview[0].reviewUrl,'https://publisher.example/grant');
 assert.equal(r.inspectedReview.length,1);
 assert.equal(q.candidates[0].status,'pending');
});


test('multilingual funding and application calls enter human review suggestions',()=>{
 for(const title of ['Becas para periodistas de investigación','Convocatoria de subvenciones para reportajes','Bourses de journalisme environnemental','Appel à candidatures pour journalistes','Edital de bolsas para jornalismo de dados']){
  const result=suggest({title,url:'https://example.org/call'});
  assert.equal(result.category,'opportunities',title);
  assert.equal(result.confidence,'heuristic-review-required',title);
 }
});

test('localized award-only titles remain manual review',()=>{
 for(const title of ['Premio de periodismo 2027','Prix de journalisme','Concours de visualisation de données']){
  const result=suggest({title,url:'https://example.org/awards'});
  assert.equal(result.category,null,title);
  assert.equal(result.confidence,'manual-review-event-or-award',title);
 }
});

test('recovered publisher associations appear in the review report without counting wrapper HTML as publisher evidence',()=>{
 const url='https://news.google.com/read/abc',publisher='https://publisher.example/grant';
 const candidate={id:'link',url,title:'Journalism Grant',category:'opportunities',reviewPriority:'high',status:'pending',
  audit:{httpStatus:200,contentType:'text/html',finalUrl:url}};
 const reportData=report({candidates:[candidate]},{leads:{link:{sourceResolution:{discoveryUrl:url,primaryUrl:publisher}}}});
 assert.equal(reportData.resolvedIndirect,1);
 assert.equal(reportData.dailyReview[0].reviewUrl,publisher);
 assert.equal(reportData.inspectedReview.length,0);
});
test('oldest pending leads lead the review list when priority and evidence are equal',()=>{
 const items=['2026-12-01','2026-10-01'].map((firstSeen,i)=>({id:String(i),title:i?'Z grant':'A grant',firstSeen,url:'https://example.org/'+i,category:'opportunities',reviewPriority:'high',status:'pending'}));
 assert.equal(report({candidates:items}).dailyReview[0].firstSeen,'2026-10-01');
});
