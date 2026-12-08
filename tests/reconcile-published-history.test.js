'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {reconcileHistory}=require('../scripts/reconcile-published-history');
test('exact public catalog matches reconcile publication status with traceable proof',()=>{
 const before={schemaVersion:1,updatedAt:'2026-11-09T00:00:00Z',leads:{
  tool:{url:'https://example.org/tool/',editorialStatus:'unverified',title:'Tool'},
  other:{url:'https://example.org/other',editorialStatus:'unverified',title:'Other'},
  rejected:{url:'https://example.org/rejected',editorialStatus:'rejected',title:'Rejected'}
 }};
 const catalogs={tools:[{id:'official-tool',url:'https://example.org/tool',name:'Tool'},{id:'rejected-tool',url:'https://example.org/rejected'}],opportunities:[],datasets:[]};
 const out=reconcileHistory(before,catalogs,'2026-11-09T12:00:00Z');
 assert.equal(out.history.leads.tool.editorialStatus,'published');
 assert.deepEqual(out.history.leads.tool.publicationVerification,{type:'observed-live-catalog-membership',category:'tools',recordId:'official-tool',officialUrl:'https://example.org/tool',observedAt:'2026-11-09T12:00:00Z'});
 assert.equal(out.history.leads.other.editorialStatus,'unverified');
 assert.equal(out.history.leads.rejected.editorialStatus,'rejected');
 assert.equal(out.summary.markedPublished,1);
 assert.equal(out.summary.conflicts.length,1);
});
test('already published records receive an observation proof without a fake editorial review',()=>{
 const before={leads:{x:{url:'https://example.org/dataset',editorialStatus:'published',reviewedBy:null,editorialEvidence:null}}};
 const out=reconcileHistory(before,{datasets:[{id:'d1',url:'https://example.org/dataset'}]},'2026-11-09T13:00:00Z');
 assert.equal(out.history.leads.x.editorialStatus,'published');
 assert.equal(out.history.leads.x.reviewedBy,null);
 assert.equal(out.history.leads.x.editorialEvidence,null);
 assert.equal(out.summary.proofRefreshed,1);
});
test('shared documentation and API roots do not prove dataset publication',()=>{
 const leads={dataset:{url:'https://example.org/dataset',editorialStatus:'unverified'},docs:{url:'https://example.org/docs',editorialStatus:'unverified'},api:{url:'https://example.org/api',editorialStatus:'unverified'}};
 const catalogs={datasets:[{id:'d1',url:leads.dataset.url,docs:leads.docs.url,api:leads.api.url}]};
 const result=reconcileHistory({leads},catalogs);
 assert.equal(result.summary.markedPublished,1);
 assert.equal(result.history.leads.dataset.editorialStatus,'published');
 assert.equal(result.history.leads.docs.editorialStatus,'unverified');
 assert.equal(result.history.leads.api.editorialStatus,'unverified');
});
test('readCatalogs uses the public opportunity catalog that the site serves',()=>{
 const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'radar-live-catalog-'));
 try{
  fs.writeFileSync(path.join(dir,'opportunities.js'),'window.RADAR_PARTS=window.RADAR_PARTS||{};window.RADAR_PARTS.opportunities=[{"id":"legacy-only","rules":"https://example.org/legacy"}];');
  fs.writeFileSync(path.join(dir,'public-opportunities.js'),'window.RADAR_PARTS=window.RADAR_PARTS||{};window.RADAR_PARTS.opportunities=[{"id":"visible","rules":"https://example.org/live"}];');
  fs.writeFileSync(path.join(dir,'datasets.js'),'window.RADAR_PARTS=window.RADAR_PARTS||{};window.RADAR_PARTS.datasets=[];');
  fs.writeFileSync(path.join(dir,'tools.js'),'window.RADAR_PARTS=window.RADAR_PARTS||{};window.RADAR_PARTS.tools=[];');
  const catalogs=require('../scripts/reconcile-published-history').readCatalogs(dir);
  assert.deepEqual([...catalogs.opportunities.map(x=>x.id)],['visible']);
 }finally{fs.rmSync(dir,{recursive:true,force:true})}
});
