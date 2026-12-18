'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {projectLinkAudit}=require('../scripts/project-link-audit');

test('public link checks include exact public URLs and preserve inconclusive states',()=>{
 const current='https://example.org/tool';
 const audit={checkedAt:'2026-12-18T02:59:00Z',results:[
  {url:current,class:'blocked',persistent:true,networkCode:'INTERNAL_DIAGNOSTIC'},
  {url:'https://example.org/old',class:'ok'},
  {url:'https://example.org/internal',class:'ok'},
  {url:'https://example.org/call',class:'network'}
 ]};
 const catalog={tools:[{id:'current',url:current},{id:'moved',url:'https://example.org/new'}],opportunities:[{id:'call',rules:'https://example.org/call'}],datasets:[]};
 const {checkedAt,links}=projectLinkAudit(audit,catalog);
 assert.equal(checkedAt,'2026-12-17');
 assert.deepEqual(links.tools,{current:[current,'blocked',true]});
 assert.deepEqual(links.opportunities.call,['https://example.org/call','network',false]);
 assert(!JSON.stringify(links).match(/INTERNAL_DIAGNOSTIC|\/internal|\/old/));
});
