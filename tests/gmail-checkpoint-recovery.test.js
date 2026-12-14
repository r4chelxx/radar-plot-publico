const test=require('node:test'),assert=require('node:assert/strict');
const crypto=require('node:crypto');
const {reconcile}=require('../scripts/reconcile-gmail-checkpoint');
const hash=i=>crypto.createHash('sha256').update(String(i)).digest('hex');
const historical={labelName:'Radar PLOT.',processedIdHashes:Array.from({length:2277},(_,i)=>hash(i))};
test('archives historical hashes without hiding them from a newer extractor',()=>{
 const active=[hash('current')];
 const current={labelName:'Radar PLOT.',pageToken:'next',extractionVersion:6,processedIdHashes:active,processed:1,processedIdHashesByVersion:{'5':[hash('older')]}};
 const merged=reconcile(current,historical);
 assert.equal(merged.processedIdHashesByVersion.legacy.length,2277);
 assert.deepEqual(merged.processedIdHashes,active);
 assert.equal(merged.pageToken,'next');
 assert.deepEqual(merged.processedIdHashesByVersion['5'],[hash('older')]);
 assert.deepEqual(reconcile(merged,historical),merged);
 assert.deepEqual(current.processedIdHashesByVersion,{'5':[hash('older')]});
});
test('rejects a truncated history or a different Gmail label before writing',()=>{
 assert.throws(()=>reconcile({}, {processedIdHashes:[hash(1)]}),/incomplete/);
 assert.throws(()=>reconcile({labelName:'Another'},historical),/labels differ/);
 assert.throws(()=>reconcile({processedIdHashes:['bad']},historical),/Current/);
});
