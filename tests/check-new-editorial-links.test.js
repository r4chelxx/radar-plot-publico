const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {check,recentQueueEvidence}=require('../scripts/check-new-editorial-links');
test('a recent exact public audit corroborates only a transient timeout',async()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'radar-link-audit-'));
 const prior=process.env.RADAR_EDITORIAL_QUEUE;
 try{
  const file=path.join(dir,'queue.json'),x={id:'series',category:'datasets',url:'https://data.worldbank.org/indicator/example'};
  process.env.RADAR_EDITORIAL_QUEUE=file;
  const entry={url:x.url,category:x.category,audit:{checkedAt:new Date().toISOString(),httpStatus:200,finalUrl:x.url,evidenceText:'Official series metadata '.repeat(10)}};
  fs.writeFileSync(file,JSON.stringify({candidates:[entry]}));
  assert.equal(recentQueueEvidence(x),true);
  const timeout=()=>{throw Error('The operation was aborted due to timeout')};
  assert.equal((await check(x,timeout)).result,'recent-primary-evidence-after-timeout');
  const httpThenTimeout=(()=>{let n=0;return()=>++n===1?{status:404}:timeout()})();
  await assert.rejects(check(x,httpThenTimeout),/New editorial URL unavailable/);
  entry.audit.checkedAt=new Date(Date.now()-2*86400000).toISOString();
  fs.writeFileSync(file,JSON.stringify({candidates:[entry]}));
  await assert.rejects(check(x,timeout),/New editorial URL unavailable/);
 }finally{
  if(prior===undefined)delete process.env.RADAR_EDITORIAL_QUEUE;else process.env.RADAR_EDITORIAL_QUEUE=prior;
  fs.rmSync(dir,{recursive:true,force:true});
 }
});

test('an unavailable source defers only its approval and an updated URL is checked',async()=>{
 const {preflightApprovals}=require('../scripts/check-new-editorial-links');
 const make=(id,url)=>({category:'tools',record:{id,url},review:{}});
 const approved=[make('revised','https://tools.example/new'),make('unavailable','https://tools.example/down'),make('valid','https://tools.example/ok'),make('old','https://tools.example/existing')];
 const seen=[];
 const probe=async ({url})=>{
  seen.push(url);
  if(url.endsWith('/down'))throw Error('HTTP 503');
  return {result:'ok'};
 };
 const result=await preflightApprovals({approved},{tools:[{id:'revised',url:'https://tools.example/old'},{id:'old',url:'https://tools.example/existing'}]},probe);
 assert.deepEqual(result.manifest.approved.map(entry=>entry.record.id),['revised','valid','old']);
 assert.deepEqual(result.retained.map(row=>row.entry.record.id),['unavailable']);
 assert(seen.includes('https://tools.example/new'));
 assert(!seen.includes('https://tools.example/existing'));
});
