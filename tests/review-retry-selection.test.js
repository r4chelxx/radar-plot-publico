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
test('retry pointers respect longer cooldowns after HTTP errors and do not revive closed calls',()=>{
 const now=new Date('2026-12-08T12:00:00Z'),url='https://example.org/grant404',id=identity(url).id;
 const lead={url,id,title:'Journalism Fellowship',category:'opportunities',classification:'needs-editorial-review',editorialStatus:'approved',pageStatus:'http-error',httpStatus:404,lastInspectedAt:'2026-12-06T10:00:00Z'};
 const opts={retryIds:new Set([id])};
 assert.equal(selectBacklog({leads:{[id]:lead}},[],20,now,opts).selected.length,0);
 assert.equal(selectBacklog({leads:{[id]:{...lead,editorialStatus:'archived',archiveKind:'closed-opportunity'}}},[],20,now,opts).selected.length,0);
});
test('rotation does not bypass cooldown for a recent 404',()=>{
 const now=new Date('2026-12-08T12:00:00Z'),url='https://example.org/missing',id=identity(url).id;
 const lead={url,id,title:'Journalism Fellowship',category:'opportunities',classification:'needs-editorial-review',pageStatus:'http-error',httpStatus:404,lastInspectedAt:'2026-12-07T12:00:00Z'};
 assert.equal(selectBacklog({leads:{[id]:lead}},[],30,now,{rotate:true,retryIds:new Set([id])}).selected.length,0);
});
test('rotation does not reinspect a retry candidate before its daily interval',()=>{
 const now=new Date('2026-12-08T12:00:00Z'),url='https://example.org/short-interval',id=identity(url).id;
 const lead={url,id,title:'Journalism Fellowship',category:'opportunities',classification:'needs-editorial-review',pageStatus:'html-fetched',lastInspectedAt:'2026-12-08T09:00:00Z'};
 assert.equal(selectBacklog({leads:{[id]:lead}},[],30,now,{rotate:true,retryIds:new Set([id])}).selected.length,0);
});
test('a malformed inspection timestamp does not strand a candidate indefinitely',()=>{
 const now=new Date('2026-12-08T12:00:00Z'),url='https://example.org/invalid-timestamp',id=identity(url).id;
 const lead={url,id,title:'Journalism Fellowship',category:'opportunities',classification:'needs-editorial-review',pageStatus:'html-fetched',lastInspectedAt:'invalid'};
 assert.equal(selectBacklog({leads:{[id]:lead}},[],30,now,{retryIds:new Set([id])}).selected.length,1);
});

test('recoverable pending drafts regain their candidate category from retry metadata',()=>{
 const now=new Date('2026-12-08T12:00:00Z'),url='https://example.org/data',id=identity(url).id;
 const lead={id,url,title:'Global public dataset',category:'uncategorized',classification:'needs-editorial-review',lastInspectedAt:'2026-12-06T12:00:00Z'};
 const opts={retryIds:new Set([id]),retryCategories:new Map([[id,'datasets']])};
 const r=selectBacklog({leads:{[id]:lead}},[],3,now,opts);
 assert.equal(r.selected.length,1);assert.equal(r.selected[0].category,'datasets');
 assert.equal(lead.category,'uncategorized');
 for(const editorialStatus of ['rejected','published','duplicate'])assert.equal(selectBacklog({leads:{[id]:{...lead,editorialStatus}}},[],3,now,opts).selected.length,0);
});
test('small batches reserve a slot for due retries instead of repeatedly selecting other leads',()=>{
 const now=new Date('2026-12-08T12:00:00Z');
 const make=(name,category)=>{const url='https://example.org/'+name,id=identity(url).id;return {url,id,title:name,category,classification:'needs-editorial-review',lastInspectedAt:'2026-11-01T12:00:00Z'}};
 const other=make('Journalism Fellowship','opportunities'),retry=make('Public data','datasets');
 const result=selectBacklog({leads:{[other.id]:other,[retry.id]:retry}},[],1,now,{retryIds:new Set([retry.id])});
 assert.equal(result.selected[0].id,retry.id);
});

test('retained source hashes map to one discovery lead and preserve terminal or ambiguous outcomes',()=>{
 const {resolveRetryPointers}=require('../scripts/review-retry-index');
 const discovery='https://example.org/discovery/grant',source='https://publisher.example/call';
 const id=identity(discovery).id,primaryId=identity(source).id;
 const missing=identity('https://publisher.example/unresolved').id;
 const pointer={items:[{id:primaryId,category:'opportunities'},{id:missing,category:'opportunities'}]};
 const row={url:discovery,category:'uncategorized',classification:'needs-editorial-review',
  sourceResolution:{discoveryUrl:discovery,primaryUrl:source}};
 const result=resolveRetryPointers(pointer,{[id]:row});
 assert.deepEqual([...result.ids],[id]);
 assert.equal(result.categoriesById.get(id),'opportunities');
 assert.equal(result.counts.related,1);
 assert.deepEqual(result.waiting,[{id:missing,reason:'unmatched'}]);
 const terminal=resolveRetryPointers(pointer,{[id]:{...row,editorialStatus:'published'}});
 assert.equal(terminal.counts.terminal,1);
 assert.equal(terminal.ids.size,0);
 const second=identity('https://example.org/discovery/second').id;
 const ambiguous=resolveRetryPointers(pointer,{[id]:row,[second]:{...row,url:'https://example.org/discovery/second'}});
 assert.equal(ambiguous.ids.size,0);
 assert.equal(ambiguous.counts.ambiguous,1);
 const conflicting=resolveRetryPointers({items:[...pointer.items,{id,category:'tools'}]},{[id]:row});
 assert.equal(conflicting.ids.size,0);
 assert.equal(conflicting.counts.ambiguous,2);
});
