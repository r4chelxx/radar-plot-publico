'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {selectAuditBatch}=require('../scripts/audit-editorial-queue');
test('daily audit reserves slots for opportunities, datasets and tools',()=>{
 const items=[];
 for(const category of ['uncategorized','tools','opportunities','datasets'])for(let i=0;i<100;i++)items.push({id:category+i,category,firstSeen:new Date(i).toISOString()});
 const batch=selectAuditBatch(items,20);
 const counts=Object.fromEntries(['opportunities','datasets','tools'].map(category=>[category,batch.filter(x=>x.category===category).length]));
 for(const count of Object.values(counts))assert.ok(count>=4);
 assert.equal(batch.length,20);
});
test('balanced audit fills remaining capacity by oldest queue order',()=>{
 const items=[{id:'old',category:'uncategorized',firstSeen:'2020-01-01'},...['opportunities','datasets','tools'].map(c=>({id:c,category:c,firstSeen:'2025-01-01'}))];
 assert.deepEqual(selectAuditBatch(items,3).map(x=>x.category),['opportunities','datasets','tools']);
});
test('stale publication drafts get refreshed within their category quota',()=>{
 const items=Array.from({length:100},(_,i)=>({id:'old-'+i,category:'opportunities'}));
 items.push({id:'ready-call',category:'opportunities'},{id:'data',category:'datasets'},{id:'tool',category:'tools'});
 const batch=selectAuditBatch(items,3,new Set(['ready-call']));
 assert.deepEqual(batch.map(x=>x.id),['ready-call','data','tool']);
});

test('recently audited old links yield to items waiting longer for service',()=>{
 const old={id:'old',category:'tools',firstSeen:'2026-01-01',audit:{checkedAt:'2026-10-20'}};
 const waiting={id:'waiting',category:'tools',firstSeen:'2026-10-01'};
 assert.deepEqual(selectAuditBatch([old,waiting],1).map(x=>x.id),['waiting']);
});
test('inconclusive official search leads and missing pages get a cooldown',()=>{
 const {auditDue}=require('../scripts/audit-editorial-queue');
 const now=Date.parse('2026-12-09T12:00:00Z');
 const blocked={verificationStatus:'official-web-search',audit:{checkedAt:'2026-12-08T12:00:00Z',result:'inconclusive',httpStatus:403}};
 assert.equal(auditDue(blocked,now,1),false);
 assert.equal(auditDue(blocked,now+2*86400000,1),true);
 assert.equal(auditDue({audit:{...blocked.audit,httpStatus:404}},now+2*86400000,1),false);
 assert.equal(auditDue({audit:{checkedAt:'bad date'}},now,1),true);
});

test('dated rate limits defer inspection without downloading an unrelated binary resource',async()=>{
 const {auditDue,inspect}=require('../scripts/audit-editorial-queue');
 const url='https://example.org/resource';
 const limited=new Response('limit',{status:429,headers:{'retry-after':'432000'}});
 const blocked=await inspect({url,category:'tools'},true,async()=>limited);
 assert.equal(auditDue(blocked,Date.now()+4*86400000,1),false);
 assert.equal(auditDue(blocked,Date.now()+6*86400000,1),true);
 let downloaded=false;
 const resource={ok:true,status:200,url,headers:new Headers({'content-type':'image/png'}),text:async()=>{downloaded=true;return ''}};
 const item=await inspect({url,category:'tools'},true,async()=>resource);
 assert.equal(item.audit.result,'non_html_resource_candidate');
 assert.equal(downloaded,false);
});

test('pressure expands the audit and reserves turns for recent leads, imminent calls and older work',()=>{
 const {auditBatchLimit,selectAuditBatch}=require('../scripts/audit-editorial-queue');
 const asOf=new Date('2026-12-10T11:00:00Z');
 assert.equal(auditBatchLimit(1300,''),320);
 assert.equal(auditBatchLimit(50,''),150);
 assert.equal(auditBatchLimit(1300,'999'),360);
 const older=Array.from({length:80},(_,i)=>({id:'old-'+i,category:'opportunities',firstSeen:'2026-02-01'}));
 const urgent={id:'call',category:'opportunities',firstSeen:'2026-12-01',audit:{httpStatus:200,checkedAt:'2026-12-09T06:00:00Z',structuredEvidence:{deadline:'2026-12-12'}}};
 const recent={id:'recent',category:'opportunities',firstSeen:'2026-12-10'};
 const result=selectAuditBatch([...older,urgent,recent],40,new Set(),asOf);
 assert(result.slice(0,8).includes(urgent));
 assert(result.slice(0,8).includes(recent));
 assert(result.slice(0,8).some(x=>x.id.startsWith('old-')));
 assert.equal(result.length,40);
});

test('classified resources fill the audit batch ahead of uncategorized links',()=>{
 const items=[];
 for(let i=0;i<20;i++)items.push({id:'unclassified-'+i,category:'uncategorized',firstSeen:'2026-01-01'});
 for(const category of ['opportunities','datasets','tools'])for(let i=0;i<10;i++)items.push({id:category+i,category,firstSeen:'2026-09-01'});
 const batch=selectAuditBatch(items,20);
 assert.equal(batch.filter(x=>x.category==='uncategorized').length,0);
 assert.equal(batch.length,20);
});

test('queue audit follows an official call even when the aggregator states a deadline and eligibility',async()=>{
 const {inspect}=require('../scripts/audit-editorial-queue');
 const url='https://opportunitydesk.org/example-call/';
 const official='https://foundation.example.org/grants';
 const requests=[];
 const result=await inspect({url,category:'opportunities'},true,async target=>{
  requests.push(target);
  const body=target===url?'<main><p>Deadline: January 31, 2099.</p><p>Journalists worldwide can apply for this grant.</p><a href="'+official+'">Official website</a></main>':'<main><h1>Reporting grant</h1><p>Deadline: January 30, 2099.</p><p>Journalists worldwide can apply for this grant.</p></main>';
  return {ok:true,status:200,url:target,headers:new Headers({'content-type':'text/html'}),text:async()=>body};
 });
 assert.deepEqual(requests,[url,official]);
 assert.equal(result.audit.finalUrl,official);
 assert.equal(result.audit.structuredEvidence.deadline,'2099-01-30');
 assert.equal(result.sourceResolution.primaryUrl,official);
});
