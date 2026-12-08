'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const {selectBacklog}=require('../scripts/select-historical-backlog');
const {identity}=require('../scripts/lead-identity');
test('translation retries are inspected after one day without bypassing editorial decisions',()=>{
 const now=new Date('2026-12-08T12:00:00Z'),url='https://example.org/grant',id=identity(url).id;
 const lead={url,id,title:'Journalism Fellowship',category:'opportunities',classification:'needs-editorial-review',editorialStatus:'approved',lastInspectedAt:'2026-12-07T10:00:00Z'};
 const old={leads:{[id]:lead}},opts={retryIds:new Set([id])};
 assert.equal(selectBacklog(old,[],20,now,opts).selected.length,1);
 assert.equal(selectBacklog(old,[],20,now,{retryIds:new Set()}).selected.length,0);
 assert.equal(selectBacklog({leads:{[id]:{...lead,editorialStatus:'rejected'}}},[],20,now,opts).selected.length,0);
 assert.equal(selectBacklog({leads:{[id]:{...lead,lastInspectedAt:'2026-12-08T09:00:00Z'}}},[],20,now,opts).selected.length,0);
});
test('an unresolved news link selected for two reserves is inspected once',()=>{
 const now=new Date('2026-12-08T12:00:00Z'),url='https://news.google.com/rss/articles/example123',id=identity(url).id;
 const lead={url,id,title:'Journalism Fellowship',category:'opportunities',classification:'needs-editorial-review',lastInspectedAt:'2026-12-07T10:00:00Z'};
 const result=selectBacklog({leads:{[id]:lead}},[],30,now,{retryIds:new Set([id])});
 assert.equal(result.selected.filter(x=>x.id===id).length,1);
});
