const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path'),cp=require('node:child_process');
const {identity}=require('../scripts/lead-identity');
const script=path.resolve(__dirname,'../scripts/update-lead-history.js');
test('history persists firstSeen and counts recurring links without duplicating them',()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'radar-history-'));
 try{
  fs.mkdirSync(path.join(dir,'intake'));
  const triage={leads:[{url:'https://example.org/grant/?utm_source=mail',title:'Grant 2026',source:'Public site',category:'opportunities',classification:'needs-editorial-review'}]};
  fs.writeFileSync(path.join(dir,'intake/candidate-triage.json'),JSON.stringify(triage));
  cp.execFileSync(process.execPath,[script],{cwd:dir});
  const first=JSON.parse(fs.readFileSync(path.join(dir,'intake/lead-history-next.json')));
  assert.equal(Object.keys(first.leads).length,1);
  const id=Object.keys(first.leads)[0];
  assert.equal(first.leads[id].seenCount,1);
  assert.equal(first.leads[id].url,'https://example.org/grant');
  fs.copyFileSync(path.join(dir,'intake/lead-history-next.json'),path.join(dir,'intake/lead-history-previous.json'));
  triage.leads[0].title='Grant 2026 - updated';
  fs.writeFileSync(path.join(dir,'intake/candidate-triage.json'),JSON.stringify(triage));
  cp.execFileSync(process.execPath,[script],{cwd:dir});
  const second=JSON.parse(fs.readFileSync(path.join(dir,'intake/lead-history-next.json')));
  const delta=JSON.parse(fs.readFileSync(path.join(dir,'intake/lead-history-delta.json')));
  assert.equal(Object.keys(second.leads).length,1);
  assert.equal(second.leads[id].firstSeen,first.leads[id].firstSeen);
  assert.equal(second.leads[id].seenCount,2);
  assert.equal(delta.summary.new,0);
  assert.equal(delta.summary.returning,1);
  assert.equal(delta.summary.changed,1);
 }finally{fs.rmSync(dir,{recursive:true,force:true})}
});


test('Google News publisher resolution updates the original wrapper history id',()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'radar-google-history-'));
 try{
  fs.mkdirSync(path.join(dir,'intake'));
  const wrapper='https://news.google.com/rss/articles/test-id';
  const id=identity(wrapper).id;
  fs.writeFileSync(path.join(dir,'intake/candidate-triage.json'),JSON.stringify({leads:[{url:wrapper,title:'Grant 2027',source:'Google News',category:'opportunities',classification:'needs-editorial-review'}]}));
  fs.writeFileSync(path.join(dir,'intake/lead-history-previous.json'),JSON.stringify({schemaVersion:1,leads:{[id]:{url:wrapper,title:'Grant 2027',category:'opportunities',classification:'needs-editorial-review',editorialStatus:'unverified',lastInspectedAt:null,inspectionCount:0}}}));
  fs.writeFileSync(path.join(dir,'intake/lead-evidence.json'),JSON.stringify({results:[{url:'https://publisher.example/grant',historicalId:id,pageStatus:'html-fetched',sourceResolution:{kind:'google-news-url-resolution',discoveryUrl:wrapper,primaryUrl:'https://publisher.example/grant'}}]}));
  cp.execFileSync(process.execPath,[script],{cwd:dir});
  const result=JSON.parse(fs.readFileSync(path.join(dir,'intake/lead-history-next.json')));
  assert.equal(Object.keys(result.leads).length,1);
  assert.equal(result.leads[id].sourceResolution.primaryUrl,'https://publisher.example/grant');
  assert.equal(result.leads[id].lastInspectedAt!==null,true);
 }finally{fs.rmSync(dir,{recursive:true,force:true})}
});

test('rediscovery preserves category, archive metadata and HTTP status until reinspection',()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'radar-history-recheck-'));
 try{
  const intake=path.join(dir,'intake');
  fs.mkdirSync(intake);
  const url='https://example.org/fellowship',id=identity(url).id;
  const write=(name,data)=>fs.writeFileSync(path.join(intake,name+'.json'),JSON.stringify(data));
  const prior={url,category:'opportunities',editorialStatus:'archived',archiveKind:'closed-opportunity',
   firstInspectedAt:'2026-10-01T12:00:00.000Z',lastInspectedAt:'2026-11-01T12:00:00.000Z',
   deadline:'2026-10-31',archiveVerifiedAt:'2026-11-02',archiveSource:url,nextRecheckAt:'2027-01-01',
   httpStatus:404,pageStatus:'http-error'};
  write('lead-history-previous',{schemaVersion:1,leads:{[id]:prior}});
  write('candidate-triage',{leads:[{url,category:'uncategorized',classification:'needs-editorial-review'}]});
  const run=()=>{
   cp.execFileSync(process.execPath,[script],{cwd:dir});
   return JSON.parse(fs.readFileSync(path.join(intake,'lead-history-next.json'))).leads[id];
  };
  const rediscovered=run();
  assert.equal(rediscovered.category,'opportunities');
  for(const key of ['archiveKind','deadline','archiveVerifiedAt','archiveSource','nextRecheckAt','firstInspectedAt']){
   assert.equal(rediscovered[key],prior[key],key);
  }
  assert.equal(rediscovered.httpStatus,404);
  write('lead-evidence',{results:[{url,historicalId:id,httpStatus:200,pageStatus:'html-fetched'}]});
  const rechecked=run();
  assert.equal(rechecked.httpStatus,200);
  assert.equal(rechecked.firstInspectedAt,prior.firstInspectedAt);
  assert.equal(rechecked.editorialStatus,'archived');
 }finally{fs.rmSync(dir,{recursive:true,force:true})}
});

test('history remembers a public catalog redirect without treating it as a failed request or approving it',()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'radar-catalog-history-'));
 try{
  fs.mkdirSync(path.join(dir,'intake'));
  const url='https://example.org/shortcut';
  const id=identity(url).id;
  fs.writeFileSync(path.join(dir,'intake/candidate-triage.json'),JSON.stringify({leads:[{url,title:'Grant',category:'opportunities',classification:'needs-editorial-review'}]}));
  fs.writeFileSync(path.join(dir,'intake/lead-evidence.json'),JSON.stringify({results:[{url,historicalId:id,pageStatus:'catalog-match',finalUrl:'https://example.org/grant?utm_source=mail'}]}));
  cp.execFileSync(process.execPath,[script],{cwd:dir});
  const history=JSON.parse(fs.readFileSync(path.join(dir,'intake/lead-history-next.json')));
  const delta=JSON.parse(fs.readFileSync(path.join(dir,'intake/lead-history-delta.json')));
  assert.equal(history.leads[id].catalogTargetUrl,'https://example.org/grant');
  assert.equal(history.leads[id].editorialStatus,'unverified');
  assert.equal(delta.summary.unreachable,0);
 }finally{fs.rmSync(dir,{recursive:true,force:true})}
});
