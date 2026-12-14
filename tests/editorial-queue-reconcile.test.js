const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),cp=require('node:child_process');
const {identity}=require('../scripts/lead-identity');
test('reviewed and published links cannot return to pending on next discovery',()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'radar-queue-'));
 try{
  const u=['https://example.org/published','https://example.org/rejected','https://example.org/new'];
  const c=u.map(url=>({...identity(url),title:url,providers:['DVS'],classification:'needs-editorial-review'}));
  const p=name=>path.join(dir,name);
  fs.writeFileSync(p('quality.json'),JSON.stringify({review:c}));
  const audit={checkedAt:'2026-11-10T12:00:00Z',httpStatus:200,evidenceText:'Previously captured primary-source evidence.'};
  fs.writeFileSync(p('queue.json'),JSON.stringify({candidates:c.map(x=>({...x,status:'pending',firstSeen:'2026-10-20',audit}))}));
  fs.writeFileSync(p('history.json'),JSON.stringify({leads:{[c[0].id]:{editorialStatus:'published'}}}));
  fs.writeFileSync(p('decisions.json'),JSON.stringify({decisions:[{url:u[1],status:'rejected'}]}));
  const run=()=>cp.execFileSync(process.execPath,[path.resolve('scripts/merge-editorial-queue.js'),p('quality.json'),p('queue.json'),p('history.json'),p('decisions.json')]);
  run();run();
  const items=JSON.parse(fs.readFileSync(p('queue.json'))).candidates;
  assert.equal(items.find(x=>x.url===c[0].url).status,'published');
  assert.equal(items.find(x=>x.url===c[1].url).status,'rejected');
  assert.equal(items.find(x=>x.url===c[2].url).status,'pending');
  assert.deepEqual(items.find(x=>x.url===c[2].url).audit,audit,'rediscovery preserves evidence and its original timestamp');
 }finally{fs.rmSync(dir,{recursive:true,force:true})}
});

test('pending published catalog records reconcile to published without rewriting terminal decisions',()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'radar-published-catalog-'));
 try{
  const p=name=>path.join(dir,name),catalog=path.join(dir,'catalog');fs.mkdirSync(catalog);
  const published=identity('https://example.org/live-tool'),rejected=identity('https://example.org/rejected-tool'),unmatched=identity('https://example.org/not-in-catalog');
  const candidates=[
   {...published,title:'Live tool',category:'tools',status:'pending',firstSeen:'2026-10-20'},
   {...rejected,title:'Rejected tool',category:'tools',status:'rejected',firstSeen:'2026-10-20'},
   {...unmatched,title:'Unverified tool',category:'tools',status:'pending',firstSeen:'2026-10-20'}
  ];
  fs.writeFileSync(path.join(catalog,'opportunities.js'),'window.RADAR_PARTS=window.RADAR_PARTS||{};window.RADAR_PARTS.opportunities=[];');
  fs.writeFileSync(path.join(catalog,'datasets.js'),'window.RADAR_PARTS=window.RADAR_PARTS||{};window.RADAR_PARTS.datasets=[];');
  fs.writeFileSync(path.join(catalog,'tools.js'),'window.RADAR_PARTS=window.RADAR_PARTS||{};window.RADAR_PARTS.tools='+JSON.stringify([{id:'live-tool',url:'https://example.org/live-tool'},{id:'rejected-tool',url:'https://example.org/rejected-tool'}])+';');
  fs.writeFileSync(p('quality.json'),JSON.stringify({review:[]}));
  fs.writeFileSync(p('queue.json'),JSON.stringify({candidates}));
  fs.writeFileSync(p('history.json'),JSON.stringify({leads:{[rejected.id]:{category:'tools'},[unmatched.id]:{category:'tools'}}}));
  fs.writeFileSync(p('decisions.json'),JSON.stringify({decisions:[]}));
  cp.execFileSync(process.execPath,[path.resolve('scripts/merge-editorial-queue.js'),p('quality.json'),p('queue.json'),p('history.json'),p('decisions.json')],{env:{...process.env,RADAR_CATALOG_DIR:catalog}});
  const out=JSON.parse(fs.readFileSync(p('queue.json'),'utf8')).candidates;
  assert.equal(out.find(x=>x.id===published.id).status,'published');
  assert.equal(out.find(x=>x.id===rejected.id).status,'rejected');
  assert.equal(out.find(x=>x.id===unmatched.id).status,'pending');
 }finally{fs.rmSync(dir,{recursive:true,force:true})}
});

test('pending uncategorized queue items recover only valid exact historical categories',()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'radar-history-category-'));
 try{
  const p=name=>path.join(dir,name), known=identity('https://example.org/resource-a'), terminal=identity('https://example.org/resource-b');
  const candidates=[
   {...known,title:'Resource from historical archive',category:'uncategorized',status:'pending',firstSeen:'2026-10-20'},
   {...terminal,title:'Another archived resource',category:'uncategorized',status:'rejected',firstSeen:'2026-10-20'}
  ];
  fs.writeFileSync(p('quality.json'),JSON.stringify({review:[]}));
  fs.writeFileSync(p('queue.json'),JSON.stringify({candidates}));
  fs.writeFileSync(p('history.json'),JSON.stringify({leads:{[known.id]:{category:'datasets'},[terminal.id]:{category:'tools'},unrelated:{category:'opportunities'}}}));
  fs.writeFileSync(p('decisions.json'),JSON.stringify({decisions:[]}));
  cp.execFileSync(process.execPath,[path.resolve('scripts/merge-editorial-queue.js'),p('quality.json'),p('queue.json'),p('history.json'),p('decisions.json')]);
  const out=JSON.parse(fs.readFileSync(p('queue.json'),'utf8')).candidates;
  assert.equal(out.find(x=>x.id===known.id).category,'datasets');
  assert.equal(out.find(x=>x.id===known.id).status,'pending');
  assert.equal(out.find(x=>x.id===terminal.id).category,'uncategorized');
  assert.equal(out.find(x=>x.id===terminal.id).status,'rejected');
 }finally{fs.rmSync(dir,{recursive:true,force:true})}
});

test('persisted pending queue reconciles known tools and excludes nonfunding grant headlines',()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'radar-category-'));
 try{
  const p=name=>path.join(dir,name);
  const records=[
   {url:'https://felt.com/',title:'Felt',category:'uncategorized'},
   {url:'https://scikit-learn.org/',title:'Scikit-learn',category:'uncategorized'},
   {url:'https://example.org/permissions',title:'Terms grant broad scraping permissions',category:'opportunities'},
   {url:'https://example.org/fellowship',title:'Investigative Journalism Fellowship',category:'opportunities'}
  ].map(x=>({...identity(x.url),...x,status:'pending',firstSeen:'2026-10-20'}));
  fs.writeFileSync(p('quality.json'),JSON.stringify({review:[]}));
  fs.writeFileSync(p('queue.json'),JSON.stringify({candidates:records}));
  fs.writeFileSync(p('history.json'),JSON.stringify({leads:Object.fromEntries(records.map(x=>[x.id,{category:x.category==='opportunities'?'opportunities':'tools'}]))}));
  fs.writeFileSync(p('decisions.json'),JSON.stringify({decisions:[]}));
  const run=()=>cp.execFileSync(process.execPath,[path.resolve('scripts/merge-editorial-queue.js'),p('quality.json'),p('queue.json'),p('history.json'),p('decisions.json')]);
  run();run();
  const items=JSON.parse(fs.readFileSync(p('queue.json'),'utf8')).candidates;
  const byTitle=title=>items.find(x=>x.title===title);
  assert.equal(byTitle('Felt').category,'tools');
  assert.equal(byTitle('Scikit-learn').category,'tools');
  assert.equal(byTitle('Terms grant broad scraping permissions').category,'uncategorized');
  assert.equal(byTitle('Investigative Journalism Fellowship').category,'opportunities');
  assert.ok(items.every(x=>x.status==='pending'));
 }finally{fs.rmSync(dir,{recursive:true,force:true})}
});

test('orphaned queue records are removed when no history, catalog, or fresh review remains',()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'radar-orphan-queue-'));
 try{
  const p=name=>path.join(dir,name);
  const orphan={...identity('https://example.org/old-orphan'),title:'Old orphan',category:'tools',status:'pending',firstSeen:'2026-10-20'};
  const fresh={...identity('https://example.org/fresh-review'),title:'Fresh review',category:'tools',status:'pending',firstSeen:'2026-10-20'};
  fs.writeFileSync(p('quality.json'),JSON.stringify({review:[{...fresh,classification:'needs-editorial-review'}]}));
  fs.writeFileSync(p('queue.json'),JSON.stringify({candidates:[orphan,fresh]}));
  fs.writeFileSync(p('history.json'),JSON.stringify({leads:{}}));
  fs.writeFileSync(p('decisions.json'),JSON.stringify({decisions:[]}));
  cp.execFileSync(process.execPath,[path.resolve('scripts/merge-editorial-queue.js'),p('quality.json'),p('queue.json'),p('history.json'),p('decisions.json')]);
  const out=JSON.parse(fs.readFileSync(p('queue.json'),'utf8')).candidates;
  assert.equal(out.some(x=>x.id===orphan.id),false);
  assert.equal(out.some(x=>x.id===fresh.id),true);
 }finally{fs.rmSync(dir,{recursive:true,force:true})}
});

test('inspection evidence survives for historical pending leads without touching terminal status',()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'radar-inspected-history-'));
 try{
  const original=identity('https://example.org/historical');
  const rejected=identity('https://example.org/rejected');
  const destination=identity('https://example.org/official');
  const write=(name,data)=>fs.writeFileSync(path.join(dir,name+'.json'),JSON.stringify(data));
  const queue=[original,rejected,destination].map(x=>({...x,title:'Research Data',category:'datasets',status:x===rejected?'rejected':'pending',firstSeen:'2026-10-20'}));
  const inspected={httpStatus:200,pageStatus:'html-fetched',checkedAt:'2026-12-09T10:00:00Z',contentType:'text/html',url:destination.url,finalUrl:destination.url,evidenceText:'Primary source evidence',structuredEvidence:{organization:'Statistics office'}};
  write('quality',{review:[]});
  write('queue',{candidates:queue});
  write('history',{leads:Object.fromEntries(queue.map(x=>[x.id,{}]))});
  write('evidence',{results:[{...inspected,historicalId:original.id},{...inspected,historicalId:rejected.id}]});
  const files=['quality','queue','history','decisions'].map(name=>path.join(dir,name+'.json'));
  cp.execFileSync(process.execPath,[path.resolve('scripts/merge-editorial-queue.js'),...files],{env:{...process.env,RADAR_LEAD_EVIDENCE_PATH:path.join(dir,'evidence.json')}});
  const out=JSON.parse(fs.readFileSync(files[1],'utf8')).candidates;
  assert.equal(out.find(x=>x.id===original.id).audit.structuredEvidence.organization,'Statistics office');
  assert.equal(out.find(x=>x.id===original.id).status,'pending');
  assert.equal(out.find(x=>x.id===rejected.id).audit,undefined);
  assert.equal(out.find(x=>x.id===destination.id).audit,undefined);
 }finally{fs.rmSync(dir,{recursive:true,force:true})}
});

test('rediscovery keeps a confirmed source and its original inspection date when listing metadata changes',()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'radar-rediscovered-source-'));
 try{
  const names=['quality','queue','history','decisions'].map(name=>path.join(dir,name+'.json'));
  const original=identity('https://news.google.com/rss/articles/example');
  const sourceResolution={discoveryUrl:original.url,primaryUrl:'https://publisher.example/real-call'};
  const audit={checkedAt:'2026-12-08T10:00:00Z',httpStatus:200,evidenceOrigin:'primary-page',finalUrl:sourceResolution.primaryUrl};
  fs.writeFileSync(names[0],JSON.stringify({review:[{...original,title:'Journalism Fellowship',sourceEvidence:'Updated listing',classification:'needs-editorial-review'}]}));
  fs.writeFileSync(names[1],JSON.stringify({candidates:[{...original,sourceResolution,audit,status:'pending',firstSeen:'2026-10-01'}]}));
  cp.execFileSync(process.execPath,[path.resolve('scripts/merge-editorial-queue.js'),...names]);
  const [item]=JSON.parse(fs.readFileSync(names[1])).candidates;
  assert.deepEqual(item.sourceResolution,sourceResolution);
  assert.deepEqual(item.audit,audit);
  assert.equal(item.status,'pending');
 }finally{fs.rmSync(dir,{recursive:true,force:true})}
});

test('a newsletter tool with a corroborating title keeps its priority category',()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'radar-newsletter-tool-'));
 try{
  const p=name=>path.join(dir,name),lead={...identity('https://research.example/chart-check'),category:'tools',
   providers:['Gmail Radar PLOT newsletter'],title:'A new tool for interactive chart review',classification:'needs-editorial-review'};
  fs.writeFileSync(p('quality.json'),JSON.stringify({review:[lead]}));
  cp.execFileSync(process.execPath,[path.resolve('scripts/merge-editorial-queue.js'),p('quality.json'),p('queue.json'),p('history.json'),p('decisions.json')]);
  const [item]=JSON.parse(fs.readFileSync(p('queue.json'),'utf8')).candidates;
  assert.equal(item.category,'tools');
  assert.equal(item.status,'pending');
 }finally{fs.rmSync(dir,{recursive:true,force:true})}
});

test('a new edition on a published URL stays in the queue with its renewal evidence',()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'radar-renewal-queue-'));
 try{
  const p=name=>path.join(dir,name),catalog=p('catalog');
  fs.mkdirSync(catalog);
  const link=identity('https://example.org/fellowship');
  fs.writeFileSync(path.join(catalog,'opportunities.js'),'window.RADAR_PARTS=window.RADAR_PARTS||{};window.RADAR_PARTS.opportunities=[];');
  fs.writeFileSync(path.join(catalog,'public-opportunities.js'),'window.RADAR_PARTS=window.RADAR_PARTS||{};window.RADAR_PARTS.opportunities='+JSON.stringify([{id:'old',title:'Journalism Fellowship 2026',rules:link.url,deadline:'2026-10-20'}])+';');
  for(const category of ['datasets','tools'])fs.writeFileSync(path.join(catalog,category+'.js'),'window.RADAR_PARTS.'+category+'=[];');
  fs.writeFileSync(p('quality.json'),JSON.stringify({review:[{...link,title:'Journalism Fellowship 2027',category:'opportunities',classification:'needs-editorial-review',catalogRenewalHint:true}]}));
  fs.writeFileSync(p('queue.json'),JSON.stringify({candidates:[{...link,title:'Journalism Fellowship 2026',category:'opportunities',status:'published',firstSeen:'2026-10-20',audit:{checkedAt:'2026-10-20',result:'available'}}]}));
  fs.writeFileSync(p('history.json'),JSON.stringify({leads:{[link.id]:{editorialStatus:'published'}}}));
  fs.writeFileSync(p('decisions.json'),JSON.stringify({decisions:[]}));
  cp.execFileSync(process.execPath,[path.resolve('scripts/merge-editorial-queue.js'),p('quality.json'),p('queue.json'),p('history.json'),p('decisions.json')],{env:{...process.env,RADAR_CATALOG_DIR:catalog}});
  const [item]=JSON.parse(fs.readFileSync(p('queue.json'))).candidates;
  assert.equal(item.title,'Journalism Fellowship 2027');
  assert.equal(item.status,'pending');
  assert.equal(item.catalogRenewalHint,true);
  assert.equal(item.audit,undefined);
 }finally{fs.rmSync(dir,{recursive:true,force:true})}
});
