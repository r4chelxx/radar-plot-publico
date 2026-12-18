const test=require('node:test'),assert=require('node:assert/strict');
const {selectBacklog}=require('../scripts/select-historical-backlog');
const {identity}=require('../scripts/lead-identity');
const now=new Date('2026-10-23T13:00:00Z');
const lead=(n,extras={})=>({url:'https://example.org/story/'+n,title:'Story '+n,source:'Public site',category:'opportunities',classification:'needs-editorial-review',firstSeen:'2026-10-10T00:00:00Z',editorialStatus:'unverified',...extras});
const state=arr=>({schemaVersion:1,leads:Object.fromEntries(arr.map(x=>[identity(x.url).id,x]))});
test('newly discovered opportunities are not starved by historical leads',()=>{
 const historic=Array.from({length:230},(_,i)=>lead(i));
 const fresh=lead('new',{firstSeen:'2026-10-22T00:00:00Z'});
 const result=selectBacklog(state(historic),[fresh],15,now);
 assert.equal(result.total,231);assert.equal(result.selected.length,15);
 assert.equal(result.selected[0].url,fresh.url);
});
test('inspection rotates without starving old backlog',()=>{
 const all=Array.from({length:230},(_,i)=>lead(i));
 const st=state(all),inspected=new Set();
 for(let day=0;day<24;day++){
  const current=new Date(now.getTime()+day*86400000);
  const result=selectBacklog(st.leads?st:null,[],15,current);
  for(const item of result.selected){
   if(!inspected.has(item.id))inspected.add(item.id);
   st.leads[item.id].lastInspectedAt=current.toISOString();
  }
 }
 assert.equal(inspected.size,230);
});
test('recently inspected leads wait, terminal decisions stay out',()=>{
 const result=selectBacklog(state([
  lead(1,{lastInspectedAt:'2026-10-22T13:00:00Z'}),
  lead(2,{editorialStatus:'rejected'}),
  lead(3,{pageStatus:'fetch-failed',lastInspectedAt:'2026-10-14T13:00:00Z'}),
  lead(4,{classification:'catalog-match'}),
  lead(5)
 ]),[],15,now);
 assert.deepEqual(result.selected.map(x=>x.url).sort(),[lead(3).url,lead(5).url].sort());
});

test('opportunities are rechecked after seven days while datasets wait 21 days',()=>{
 const older='2026-10-15T13:00:00Z';
 const result=selectBacklog(state([lead('grant',{lastInspectedAt:older}),lead('dataset',{category:'datasets',lastInspectedAt:older})]),[],40,now);
 assert.deepEqual(result.selected.map(x=>x.url),[lead('grant').url]);
});
test('failed pages retry after three days but not after one day',()=>{
 const result=selectBacklog(state([lead('retry',{pageStatus:'http-error',lastInspectedAt:'2026-10-19T13:00:00Z'}),lead('wait',{pageStatus:'fetch-failed',lastInspectedAt:'2026-10-22T13:00:00Z'})]),[],40,now);
 assert.deepEqual(result.selected.map(x=>x.url),[lead('retry').url]);
});
test('generic submission guide and social profile do not consume opportunity inspection slots',()=>{
 const guide=lead('guide',{url:'https://fapesp.br/comosubmeterproposta',title:'Como submeter propostas à FAPESP'});
 const profile=lead('profile',{url:'https://www.linkedin.com/company/grants-for-journalists',title:'Grants for Journalists'});
 const actual=lead('call',{url:'https://fapesp.br/actual-call',title:'Journalism call'});
 const r=selectBacklog(state([guide,profile,actual]),[],3,now);
 assert.deepEqual(r.selected.map(x=>x.url),[actual.url]);
});
test('repeated 403s on a dataset host do not consume the whole dataset inspection batch',()=>{
 const blocked=Array.from({length:25},(_,i)=>lead('blocked-'+i,{url:'https://blocked.example/dataset/'+i,category:'datasets',pageStatus:'http-error',httpStatus:403,lastInspectedAt:i<8?'2026-10-01T00:00:00Z':null}));
 const healthy=Array.from({length:25},(_,i)=>lead('healthy-'+i,{url:'https://open.example/dataset/'+i,category:'datasets'}));
 const result=selectBacklog(state([...blocked,...healthy]),[],30,now);
 assert.equal(result.selected.filter(x=>x.url.startsWith('https://blocked.example/')).length,5);
 assert.equal(result.selected.filter(x=>x.url.startsWith('https://open.example/')).length,25);
 assert.equal(result.deferredDatasetHost,20);
});
test('repeated 502s on an opportunity host leave inspection slots for other publishers',()=>{
 const blocked=Array.from({length:22},(_,i)=>lead('unavailable-'+i,{url:'https://unavailable.example/grants/'+i,pageStatus:i<8?'http-error':undefined,httpStatus:i<8?502:undefined,lastInspectedAt:i<8?'2026-10-01T00:00:00Z':null}));
 const healthy=Array.from({length:20},(_,i)=>lead('official-'+i,{url:'https://official.example/grants/'+i}));
 const r=selectBacklog(state([...blocked,...healthy]),[],30,now);
 assert.equal(r.selected.filter(x=>x.url.startsWith('https://unavailable.example/')).length,5);
 assert.equal(r.selected.filter(x=>x.url.startsWith('https://official.example/')).length,20);
 assert.equal(r.deferredFailedHost,17);
});

test('archived closed opportunities wait 30 days and reenter the existing inspection rotation',()=>{
 const archived=lead('closed',{editorialStatus:'archived',archiveKind:'closed-opportunity',reviewedAt:'2026-10-01',lastInspectedAt:null});
 const st=state([archived]);
 assert.equal(selectBacklog(st,[archived],40,new Date('2026-10-30T12:00:00Z')).selected.length,0);
 const r=selectBacklog(st,[archived],40,new Date('2026-11-01T12:00:00Z'));
 assert.equal(r.selected.length,1);assert.equal(r.selected[0].editorialStatus,'archived');
});
test('archived rechecks never displace eligible active leads',()=>{
 const st=state([lead('active'),lead('closed',{editorialStatus:'archived',archiveKind:'closed-opportunity',reviewedAt:'2026-08-01'})]);
 const r=selectBacklog(st,[],1,new Date('2026-10-30T12:00:00Z'));
 assert.equal(r.selected[0].url,lead('active').url);
});
test('terminal leads are not resurrected by fresh daily discovery',()=>{
 const st=state([lead('rejected',{editorialStatus:'rejected'}),lead('archived',{editorialStatus:'archived',archiveKind:'closed-opportunity',reviewedAt:'2026-10-30'})]);
 const r=selectBacklog(st,[lead('rejected'),lead('archived')],40,new Date('2026-10-30T12:00:00Z'));
 assert.equal(r.selected.length,0);
});

test('direct primary source precedes indirect Google News RSS link within the same cohort',()=>{
 const indirect=lead('rss',{url:'https://news.google.com/rss/articles/example',firstSeen:'2026-10-01T00:00:00Z'});
 const direct=lead('official',{url:'https://example.org/grants/official',firstSeen:'2026-10-22T00:00:00Z'});
 const result=selectBacklog(state([indirect,direct]),[],2,now);
 assert.equal(result.selected[0].url,direct.url);
 assert.equal(result.selected[1].url,indirect.url);
});

test('unresolved Google News leads get a bounded inspection reserve alongside balanced categories',()=>{
 const wrapped=Array.from({length:18},(_,i)=>lead('rss-'+i,{url:'https://news.google.com/rss/articles/article-'+i,lastInspectedAt:'2026-10-20T00:00:00Z',pageStatus:'html-fetched'}));
 const direct=Array.from({length:90},(_,i)=>lead('direct-'+i,{firstSeen:'2026-10-01T00:00:00Z'}));
 const datasets=Array.from({length:30},(_,i)=>lead('dataset-'+i,{category:'datasets'}));
 const tools=Array.from({length:30},(_,i)=>lead('tool-'+i,{category:'tools'}));
 const result=selectBacklog(state([...wrapped,...direct,...datasets,...tools]),[],30,now);
 assert.equal(result.selected.length,30);
 assert.equal(result.selected.filter(x=>/news\.google\.com/i.test(x.url)).length,6);
 assert.equal(result.selected.filter(x=>x.category==='opportunities').length,10);
 assert.equal(result.selected.filter(x=>x.category==='datasets').length,10);
 assert.equal(result.selected.filter(x=>x.category==='tools').length,10);
});
test('resolved Google News links are not included in the resolver reserve',()=>{
 const resolved=lead('rss-resolved',{url:'https://news.google.com/rss/articles/resolved',sourceResolution:{kind:'google-news-url-resolution',primaryUrl:'https://publisher.example/story'},lastInspectedAt:now.toISOString()});
 const direct=Array.from({length:6},(_,i)=>lead('direct-'+i));
 const result=selectBacklog(state([resolved,...direct]),[],3,now);
 assert.equal(result.selected.some(x=>x.url===resolved.url),false);
});
test('resolved Google News history is inspected at the publisher URL under the wrapper id',()=>{
 const wrapped=lead('rss-resolved-overdue',{url:'https://news.google.com/rss/articles/resolved',sourceResolution:{kind:'google-news-url-resolution',primaryUrl:'https://publisher.example/story'},lastInspectedAt:'2026-10-01T00:00:00Z'});
 const result=selectBacklog(state([wrapped]),[],1,now,{rotate:true});
 assert.equal(result.selected[0].url,'https://publisher.example/story');
 assert.equal(result.selected[0].historicalId,identity(wrapped.url).id);
});
test('at most six unresolved Google News wrappers consume an inspection batch',()=>{
 const wrapped=Array.from({length:20},(_,i)=>lead('rss-budget-'+i,{url:'https://news.google.com/rss/articles/budget-'+i,lastInspectedAt:'2026-10-20T00:00:00Z'}));
 const direct=Array.from({length:4},(_,i)=>lead('direct-budget-'+i));
 const datasets=Array.from({length:30},(_,i)=>lead('dataset-budget-'+i,{category:'datasets'}));
 const tools=Array.from({length:30},(_,i)=>lead('tool-budget-'+i,{category:'tools'}));
 const result=selectBacklog(state([...wrapped,...direct,...datasets,...tools]),[],60,now,{rotate:true});
 assert.equal(result.selected.length,60);
 assert.equal(result.selected.filter(x=>/^https:\/\/news\.google\.com\//i.test(x.url)).length,6);
});

test('direct new page precedes indirect historical link',()=>{
 const indirect=lead('rss',{url:'https://news.google.com/rss/articles/old'});
 const direct=lead('direct');
 const result=selectBacklog(state([indirect]),[direct],1,now);
 assert.equal(result.selected[0].url,direct.url);
});
test('404 cooldown is longer than transient HTTP failures',()=>{
 const st=state([lead('missing',{pageStatus:'http-error',httpStatus:404,lastInspectedAt:'2026-10-15T13:00:00Z'}),lead('blocked',{pageStatus:'http-error',httpStatus:403,lastInspectedAt:'2026-10-15T13:00:00Z'})]);
 const result=selectBacklog(st,[],10,now);
 assert.deepEqual(result.selected.map(x=>x.url),[lead('blocked').url]);
});

test('index and wiki-category pages do not consume the daily inspection window',()=>{
 const bad=[lead('data-index',{category:'datasets',title:'Data sources',url:'https://www.opensanctions.org/datasets/sources/'}),lead('wiki-tools',{category:'tools',title:'Moderator Tools/Automoderator',url:'https://www.mediawiki.org/wiki/Moderator_Tools/Automoderator'})];
 const result=selectBacklog(state(bad),[],10,now);
 assert.deepEqual(result.selected,[]);
});

test('configured daily batch can rotate through 600 actionable leads',()=>{
 const all=Array.from({length:650},(_,i)=>lead(i));
 const result=selectBacklog(state(all),[],600,now);
 assert.equal(result.total,650);assert.equal(result.selected.length,600);
});


test('Google News wrappers deferred by a per-run cap stay eligible for the next rotation',()=>{
 const recent=new Date(now.getTime()-30*60*1000).toISOString();
 const wrapped=Array.from({length:12},(_,i)=>lead('rss-over-cap-'+i,{
  url:'https://news.google.com/rss/articles/over-cap-'+i,
  lastInspectedAt:recent,
  pageStatus:'non-informative',
  googleNewsResolutionError:'Per-run Google News resolution limit reached'
 }));
 const result=selectBacklog(state(wrapped),[],60,now,{rotate:true});
 const selected=result.selected.filter(x=>/^https:\/\/news\.google\.com\//i.test(x.url));
 assert.equal(selected.length,6);
 assert.equal(result.ready,12);
});

test('reserved wrappers do not exceed the category quota when already full',()=>{
 const wrapped=Array.from({length:6},(_,i)=>lead('quota-rss-'+i,{url:'https://news.google.com/rss/articles/quota-'+i}));
 const direct=Array.from({length:10},(_,i)=>lead('quota-direct-'+i));
 const datasets=Array.from({length:10},(_,i)=>lead('quota-data-'+i,{category:'datasets'}));
 const tools=Array.from({length:10},(_,i)=>lead('quota-tool-'+i,{category:'tools'}));
 const result=selectBacklog(state([...wrapped,...direct,...datasets,...tools]),[],18,now);
 for(const category of ['opportunities','datasets','tools'])assert.equal(result.selected.filter(x=>x.category===category).length,6);
});

test('fresh classification revives a historical uncategorized lead without erasing its inspection state',()=>{
 const historical=lead('recategorized',{title:'Read more',category:'uncategorized',lastInspectedAt:'2026-10-01T00:00:00Z',pageStatus:'fetch-failed'});
 const fresh=lead('recategorized',{title:'International Journalism Fellowship',category:'opportunities'});
 const result=selectBacklog(state([historical]),[fresh],10,now);
 assert.equal(result.selected.length,1);
 assert.equal(result.selected[0].category,'opportunities');
 assert.equal(result.selected[0].title,'International Journalism Fellowship');
 assert.equal(result.selected[0].lastInspectedAt,historical.lastInspectedAt);
 assert.equal(result.selected[0].pageStatus,'fetch-failed');
});

test('a full category gives turns to new, historical first visits, and overdue rechecks',()=>{
 const older=Array.from({length:18},(_,i)=>lead('old-'+i));
 const due=Array.from({length:18},(_,i)=>lead('due-'+i,{lastInspectedAt:'2026-10-01'}));
 const fresh=Array.from({length:18},(_,i)=>lead('fresh-'+i));
 const result=selectBacklog(state([...older,...due]),fresh,15,now);
 assert.equal(result.selected.filter(x=>x.origin==='new').length,5);
 assert.equal(result.selected.filter(x=>x.origin==='historical'&&!x.lastInspectedAt).length,5);
 assert.equal(result.selected.filter(x=>x.lastInspectedAt).length,5);
});
test('spare capacity never bypasses the recheck interval for successfully inspected pages',()=>{
 const recent=lead('recent',{pageStatus:'html-fetched',lastInspectedAt:'2026-10-22'});
 const result=selectBacklog(state([recent]),[],600,now,{rotate:true});
 assert.equal(result.waiting,1);
 assert.equal(result.eligibleReady,0);
 assert.deepEqual(result.selected,[]);
});

test('expanded indirect resolution still protects direct leads and gives recent calls a turn',()=>{
 const wrappers=Array.from({length:35},(_,i)=>lead('old-rss-'+i,{url:'https://news.google.com/rss/articles/older-'+i,firstSeen:'2026-01-01'}));
 const current=lead('new-rss',{url:'https://news.google.com/rss/articles/newest',firstSeen:now.toISOString()});
 const direct=Array.from({length:55},(_,i)=>lead('direct-'+i));
 const result=selectBacklog(state([...wrappers,...direct]),[current],60,now,{googleNewsResolveLimit:18});
 assert.equal(result.selected.filter(x=>x.url.includes('news.google.com')).length,18);
 assert(result.selected.some(x=>x.url===current.url));
 assert.equal(result.selected.length,60);
});

test('spare inspection slots sample unclassified pages without displacing actionable records',()=>{
 const known=lead('verified-type',{url:'https://example.org/grant/verified-type'});
 const samples=Array.from({length:5},(_,i)=>lead('unknown-'+i,{url:'https://example.org/'+i,category:'uncategorized'}));
 const extra=lead('second-host',{url:'https://second.example.org/item',category:'uncategorized'});
 const result=selectBacklog(state([known,...samples,extra]),[],50,new Date('2026-12-18T00:00:00Z'));
 assert.equal(result.selected[0].url,known.url);
 assert.equal(result.explorationSelected,4);
 assert(result.selected.slice(1).every(x=>x.classificationSample));
});

test('a full batch rotates routine rechecks into first visits without dropping urgent candidates',()=>{
 const now=new Date('2026-12-18T15:50:00Z');
 const due=Array.from({length:25},(_,i)=>lead('routine-'+i,{
  url:'https://example.org/grant/routine-'+i,lastInspectedAt:'2026-11-16T00:00:00Z'
 }));
 const urgent=lead('urgent',{url:'https://example.org/grant/urgent',
  deadline:'2026-12-19',lastInspectedAt:'2026-11-16T00:00:00Z'});
 const first=lead('first',{url:'https://example.org/grant/first'});
 const sample=lead('new-classification',{
  url:'https://other.example.org/2027/reporting-fellowship',category:'uncategorized'
 });
 const nav=lead('navigation',{title:'Contato',url:'https://other.example.org/contato',category:'uncategorized'});
 const all=state([urgent,first,...due,nav,sample]);
 const result=selectBacklog(all,[],20,now);
 assert.equal(result.selected.length,20);
 assert(result.selected.some(item=>item.url===first.url));
 assert(result.selected.some(item=>item.url===urgent.url));
 assert.equal(result.explorationRotatedRechecks,1);
 assert.equal(result.explorationNavigationExcluded,1);
 assert.deepEqual(result.selected.filter(item=>item.classificationSample).map(item=>item.url),[sample.url]);
 assert.equal(selectBacklog(state([first,urgent,sample]),[],2,now).explorationSelected,0);
});
