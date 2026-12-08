'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {filterRejected}=require('../scripts/filter-rejected-approvals');
test('explicit editorial URL rejections remove stale approvals even when the live catalog entry is absent',()=>{
 const {removeExplicitEditorialRejections}=require('../scripts/filter-rejected-approvals');
 const url='https://reutersinstitute.politics.ox.ac.uk/digital-news-report/2026/broadcast-streaming-platforms-changing-landscape-news-video';
 const result=removeExplicitEditorialRejections([
  {category:'tools',record:{id:'stale-report',url:url+'?utm_source=newsletter'},review:{officialUrl:url}},
  {category:'tools',record:{id:'valid-tool',url:'https://example.org/tool'}}
 ],[{status:'rejected',url,officialUrl:url}]);
 assert.equal(result.removed.length,1);
 assert.equal(result.removed[0].record.id,'stale-report');
 assert.equal(result.approved.length,1);
 assert.equal(result.approved[0].record.id,'valid-tool');
});
test('filters only manifest entries rejected by the production publication gate',()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'radar-filter-test-'));
 try{
  const file=path.join(dir,'manifest.json');
  const bad={category:'unknown',record:{id:'legacy-invalid'},review:{decision:'approved'}};
  const manifest={approved:[bad]};
  fs.writeFileSync(file,JSON.stringify(manifest));
  const result=filterRejected(file,path.resolve('.'));
  assert.equal(result.removed,1);
  assert.equal(result.remaining,0);
  assert.equal(result.rejected[0].id,'legacy-invalid');
  assert.deepEqual(JSON.parse(fs.readFileSync(file,'utf8')).approved,[]);
  const retained=JSON.parse(fs.readFileSync(file+'.review-needed.json','utf8'));
  assert.equal(retained.records[0].entry.record.id,'legacy-invalid');
  assert.ok(retained.records[0].reason);
 }finally{fs.rmSync(dir,{recursive:true,force:true})}
});


test('failed translations leave the publishable manifest and remain available for editorial review',()=>{
 const {removeNeedsReviewTranslations}=require('../scripts/filter-rejected-approvals');
 const failed={category:'opportunities',record:{id:'rsf-berlin'},translation:{status:'needs_review',field:'scope',reason:'numbers or URLs changed'}};
 const ready={category:'tools',record:{id:'real-tool'},translation:{status:'translated'}};
 const result=removeNeedsReviewTranslations([failed,ready]);
 assert.deepEqual(result.approved,[ready]);
 assert.deepEqual(result.removed,[failed]);
});
