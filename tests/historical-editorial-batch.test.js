const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),cp=require('node:child_process');
test('historical editorial batch is limited, persistent and never auto-approves',()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'radar-history-batch-'));
 try{
  fs.mkdirSync(path.join(dir,'intake'));
  const leads={};
  for(let i=0;i<25;i++)leads['id'+i]={url:'https://example.org/'+i,title:'Candidate '+i,category:'opportunities',source:'official',classification:'needs-editorial-review',editorialStatus:i===0?'published':'unverified',lastInspectedAt:i<8?'2026-10-23T10:00:00Z':null};
  fs.writeFileSync(path.join(dir,'intake/lead-history-next.json'),JSON.stringify({leads}));
  fs.writeFileSync(path.join(dir,'intake/editorial-review.json'),JSON.stringify({candidates:[]}));
  fs.writeFileSync(path.join(dir,'intake/lead-evidence.json'),JSON.stringify({results:[]}));
  cp.execFileSync(process.execPath,[path.resolve('scripts/build-historical-review-batch.js')],{cwd:dir,env:{...process.env,EDITORIAL_BATCH_LIMIT:'15'}});
  const result=JSON.parse(fs.readFileSync(path.join(dir,'intake/historical-editorial-batch.json')));
  assert.equal(result.candidates.length,15);
  assert.equal(result.counts.needsEditorialReview,24);
  assert(!result.candidates.some(x=>x.title==='Candidate 0'));
  assert(result.candidates.every(x=>x.editorialStatus!=='approved'&&x.nextAction.includes('Verify official')));
  assert(result.candidates.slice(0,7).every(x=>x.lastInspectedAt));
 }finally{fs.rmSync(dir,{recursive:true,force:true})}
});

test('opportunities precede tools when inspection rotation is otherwise equal',()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'radar-priority-'));
 try{
  fs.mkdirSync(path.join(dir,'intake'));
  const leads={tool:{url:'https://example.org/tool',title:'Tool',category:'tools',classification:'needs-editorial-review',editorialStatus:'unverified'},grant:{url:'https://example.org/grant',title:'Grant',category:'opportunities',classification:'needs-editorial-review',editorialStatus:'unverified'}};
  fs.writeFileSync(path.join(dir,'intake/lead-history-next.json'),JSON.stringify({leads}));
  fs.writeFileSync(path.join(dir,'intake/editorial-review.json'),JSON.stringify({candidates:[]}));
  fs.writeFileSync(path.join(dir,'intake/lead-evidence.json'),JSON.stringify({results:[]}));
  cp.execFileSync(process.execPath,[path.resolve('scripts/build-historical-review-batch.js')],{cwd:dir});
  const result=JSON.parse(fs.readFileSync(path.join(dir,'intake/historical-editorial-batch.json')));
  assert.equal(result.candidates[0].category,'opportunities');
 }finally{fs.rmSync(dir,{recursive:true,force:true})}
});

test('mixed review reserves urgent and nearly ready records and segregates exploration',()=>{
 const {buildHistoricalBatch}=require('../scripts/build-historical-review-batch');
 const now=new Date('2026-12-19T12:00:00Z');
 const as=(id,category,details={})=>({url:'https://example.org/'+id,title:id,category,
  firstSeen:'2026-10-01',classification:'needs-editorial-review',editorialStatus:'unverified',...details});
 const state={leads:{
  urgent:as('urgent','opportunities',{lastEditorialQueuedAt:'2026-12-19T11:00:00Z'}),
  ready:as('ready','datasets'), tool:as('tool','tools'),
  closed:as('closed','opportunities'),unknown:as('unknown','uncategorized'),
  approved:as('approved','opportunities',{editorialStatus:'approved'})
 }};
 const evidence={results:[
  {historicalId:'urgent',pageStatus:'html-fetched',structuredEvidence:{deadline:'2026-12-21'}},
  {historicalId:'closed',pageStatus:'html-fetched',structuredEvidence:{deadline:'2026-12-01'}},
  {historicalId:'ready',pageStatus:'html-fetched'}
 ]};
 const review={candidates:[{id:'ready',missing:['duplicateReviewed']}]};
 const batch=buildHistoricalBatch(state,review,evidence,10,now);
 assert.deepEqual(batch.candidates.map(r=>[r.id,r.stage]),[
  ['urgent','urgent'],['ready','nearly-complete'],['tool','verify-source'],['closed','verify-archive']
 ]);
 assert.equal(batch.counts.batchSize,batch.candidates.length);
 assert.equal(batch.counts.explorationSize,1);
 assert.equal(batch.exploration[0].id,'unknown');
 assert.equal(state.leads.urgent.editorialQueueCount,1);
 assert.equal(state.leads.approved.editorialStatus,'approved');
 assert.equal(state.leads.unknown.lastEditorialQueuedAt,undefined);
});
