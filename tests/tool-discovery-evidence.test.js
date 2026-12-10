'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {reviewCandidate}=require('../scripts/review-editorial-evidence');
const {buildDrafts}=require('../scripts/build-editorial-record-drafts');
const {buildAutomaticPublications}=require('../scripts/build-automated-publications');
const {hasDocumentedToolFunction,isEditorialPage,hasGenericToolIdentity}=require('../scripts/tool-publication-evidence');

test('specific functions qualify a real tool, while a sign-in page alone does not',()=>{
 const checkedAt='2026-11-27T19:00:00.000Z';
 const examples=[
  {
   id:'reverse-image-search',url:'https://decopy.ai/reverse-image',
   title:'Reverse Image Search - Find Similar Photos & Images Online',
   description:'Reverse Image Search lets you search by image on your phone or PC to find sources, similar images, faces, places, and more in seconds on Google, Bing, and more.'
  },
  {
   id:'planet-satellite-explorer',url:'https://ai.planet.com/signin',
   title:"Planet's agentic AI — Satellite Imagery Explorer",
   description:"Planet's agentic AI — explore, search, and analyze high-resolution satellite imagery on an interactive map."
  }
 ];
 const candidates=examples.map(x=>({
  id:x.id,category:'tools',status:'pending',title:x.title,url:x.url,
  audit:{finalUrl:x.url,httpStatus:200,contentType:'text/html; charset=utf-8',checkedAt,
   pageTitle:x.title,pageDescription:x.description,evidenceText:x.description,
   structuredData:[],structuredEvidence:{organization:x.id==='planet-satellite-explorer'?"Planet's agentic AI":'Decopy'}}
 }));
 const reviewed=candidates.map(reviewCandidate);
 assert.deepEqual(reviewed.map(x=>x.category),['tools','tools']);
 assert.deepEqual(reviewed.map(x=>x.decision),['evidence_complete_for_record_draft','pending_more_evidence']);
 assert.ok(reviewed[1].missing.includes('condições de acesso minimamente descritas'));
 const drafts=buildDrafts({candidates},{records:reviewed},checkedAt);
 assert.equal(drafts.drafts.length,1);
 const decopy=drafts.drafts[0];
 assert.equal(decopy.recordDraft.name,'Reverse Image Search');
 assert.equal(decopy.recordDraft.kind,'Pesquisa reversa de imagens');
 assert.deepEqual(decopy.missingFields,[]);
 assert.equal(hasDocumentedToolFunction(decopy.recordDraft.desc),true);
 assert.equal(isEditorialPage(decopy.recordDraft,{evidence:decopy.evidence.sourceExcerpt}),false);
 const now=new Date('2026-11-27T19:01:00.000Z');
 const published=buildAutomaticPublications(drafts,{approved:[]},now);
 assert.equal(published.summary.automaticallyApproved,1);
});

test('a genuine software product is not rejected merely because its page mentions training or membership',()=>{
 for(const category of ['tools','uncategorized']){
  const url='https://example.org/products/chartmaker';
  const audit={pageTitle:'ChartMaker',pageDescription:'ChartMaker is a software tool to create interactive charts and maps.',evidenceText:'ChartMaker is a software tool to create interactive charts and maps. Download the application for free. Optional training courses and membership plans are available.',httpStatus:200,contentType:'text/html',checkedAt:new Date().toISOString(),structuredData:[{'@type':'SoftwareApplication',name:'ChartMaker',description:'Creates interactive charts and maps.',offers:{price:'0'}}]};
  const reviewed=reviewCandidate({id:'chartmaker',url,category,status:'pending',audit});
  assert.equal(reviewed.category,'tools',JSON.stringify(reviewed));assert.equal(reviewed.decision,'evidence_complete_for_record_draft',JSON.stringify(reviewed));
 }
});

test('a newsroom article and a generic documentation heading cannot identify software products',()=>{
 const checkedAt='2026-12-09T19:00:00.000Z';
 const pages=[
  {url:'https://cyberscoop.com/example-reporter-story/',name:'I used software to investigate a story'},
  {url:'https://wordpress.org/documentation/',name:'Documentation'}
 ];
 const description='Software tools for data visualization and creating interactive graphs. Free online access and documentation.';
 for(const page of pages){
  assert(isEditorialPage(page)||hasGenericToolIdentity(page));
  for(const category of ['tools','uncategorized']){
   const audit={pageTitle:page.name,pageDescription:description,evidenceText:description,
    finalUrl:page.url,httpStatus:200,contentType:'text/html',checkedAt,structuredData:[]};
   const result=reviewCandidate({id:page.name,title:page.name,url:page.url,category,audit});
   assert.equal(result.decision,'pending_more_evidence');
  }
 }
});

test('a documented product is not replaced by the first generic documentation link',async()=>{
 const {inspect}=require('../scripts/inspect-lead-pages');
 const url='https://research.example/chartbuilder';
 const metadata={ '@type':'SoftwareApplication',name:'Chartbuilder',description:'Build interactive charts online in the browser.',operatingSystem:'Web' };
 const html='<title>Chartbuilder</title><a href="/docs">Documentation</a><script type="application/ld+json">'+JSON.stringify(metadata)+'</script>';
 const requests=[];
 const result=await inspect({url,category:'tools'},{fetcher:async target=>{
  requests.push(target);
  const res=new Response(html,{headers:{'content-type':'text/html'}});
  Object.defineProperty(res,'url',{value:target});
  return res;
 }});
 assert.deepEqual(requests,[url]);
 assert.equal(result.finalUrl,url);
});
