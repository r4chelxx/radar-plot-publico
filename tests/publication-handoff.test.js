'use strict';

const test=require('node:test');
const assert=require('node:assert/strict');
const {mergePending}=require('../scripts/merge-pending-source-decisions');
const {publishedApprovals}=require('../scripts/record-published-approvals');

test('staging keeps the newest evidence for each candidate and drops expired snapshots',()=>{
 const now=Date.parse('2026-12-18T15:00:00Z');
 const from=(id,checkedAt)=>({category:'tools',status:'approved',record:{id},publicationReviewV1:{decision:'approved',reviewPolicyVersion:'radar-evidence-v1',checkedAt}});
 const current=[from('tool','2026-12-18T12:00:00Z'),from('expired','2026-12-01T12:00:00Z')];
 const incoming=[from('tool','2026-12-17T12:00:00Z'),from('new','2026-12-18T14:00:00Z')];
 assert.deepEqual(mergePending({decisions:current},{decisions:incoming},now).decisions,[current[0],incoming[1]]);
});

test('only approvals with a matching public record or verified alias join the public manifest',()=>{
 const entry=(id,category='opportunities',extra={})=>({category,record:{id,deadline:'2027-01-01'},review:extra});
 const approved=[entry('hidden'),entry('public'),entry('tool','tools'),entry('old-edition','opportunities',{renewal:{previousDeadline:'2026-12-01'}}),entry('alias')];
 const catalog={opportunities:[{id:'public'},{id:'old-edition',deadline:'2026-12-01'}],tools:[{id:'tool'}]};
 const aliases=[{id:'alias',primaryId:'public'}];
 assert.deepEqual(publishedApprovals(approved,catalog,aliases).map(e=>e.record.id),['public','tool','alias']);
});
