'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),crypto=require('node:crypto');
const {encrypt,decrypt,enqueue,mergeFresh}=require('../scripts/deferred-publication-queue');
const key=crypto.randomBytes(32).toString('base64');
const item={category:'opportunities',record:{id:'case-a',rules:'https://example.org/call',summary:'confidential content'},review:{evidence:'private source'}};
test('queue ciphertext does not expose source content and cannot be changed or decrypted with a wrong key',()=>{
 const state=enqueue({}, {records:[{entry:item,reason:'translation needed'}]});const payload=encrypt(state,key);
 assert.doesNotMatch(JSON.stringify(payload),/confidential content|private source|example.org/);assert.deepEqual(decrypt(payload,key),state);
 assert.throws(()=>decrypt(payload,crypto.randomBytes(32).toString('base64')));assert.throws(()=>decrypt({...payload,tag:Buffer.alloc(16).toString('base64')},key));
});
test('only fresh new evidence can mark a deferred record for reprocessing, never the old approval',()=>{
 const now=new Date('2026-12-07T12:00:00Z'),state=enqueue({}, {records:[{entry:item,reason:'translation needed'}]},now);
 assert.equal(mergeFresh(state,{approved:[item]},now).eligible,0);
 const fresh={...item,review:{decision:'approved',reviewPolicyVersion:'radar-evidence-v1',checkedAt:now.toISOString()}};
 assert.equal(mergeFresh(state,{approved:[fresh]},now).eligible,1);
 assert.equal(mergeFresh(state,{approved:[{...fresh,review:{...fresh.review,checkedAt:'2026-12-05T12:00:00Z'}}]},now).eligible,0);
 const rejected=enqueue({}, {records:[{entry:item,reason:'explicit editorial rejection by canonical URL'}]},now);
 assert.equal(mergeFresh(rejected,{approved:[fresh]},now).eligible,0);
});
test('repeated filtering is idempotent by category and record id',()=>{
 const rows={records:[{entry:item,reason:'translation needed'}]},first=enqueue({},rows,new Date('2026-12-05T00:00:00Z'));
 const second=enqueue(first,rows,new Date('2026-12-07T00:00:00Z'));assert.equal(second.items.length,1);assert.equal(second.items[0].firstSeen,'2026-12-05T00:00:00.000Z');
});
