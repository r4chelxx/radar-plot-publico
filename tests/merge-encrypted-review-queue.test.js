'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),crypto=require('node:crypto');
const {merge}=require('../scripts/merge-encrypted-review-queue');
const {decrypt}=require('../scripts/deferred-publication-queue');
test('stores complete review data as ciphertext, merges repeated entries and refuses wrong keys',()=>{
 const key=crypto.randomBytes(32).toString('base64'),row={reason:'translation needed',entry:{category:'opportunities',record:{id:'case-1',summary:'Private newsletter text',rules:'https://example.org/private'},review:{evidence:'Private evidence'}}};
 const first=merge(null,{records:[row]},key),second=merge(first.payload,{records:[row]},key);
 assert.equal(second.count,1);assert.doesNotMatch(JSON.stringify(second.payload),/Private newsletter|Private evidence|example.org/);
 assert.equal(decrypt(second.payload,key).items[0].entry.record.summary,'Private newsletter text');
 assert.throws(()=>merge(second.payload,{records:[]},crypto.randomBytes(32).toString('base64')));
});
test('a later automated retry cannot undo an editorial rejection',()=>{
 const key=crypto.randomBytes(32).toString('base64'),entry={category:'tools',record:{id:'x'}};
 const first=merge(null,{records:[{entry,reason:'explicit editorial rejection by canonical URL'}]},key);
 const second=merge(first.payload,{records:[{entry,reason:'translation needed'}]},key);
 assert.equal(decrypt(second.payload,key).items[0].status,'editorially-rejected');
});
test('rejects malformed or noncanonical encryption keys',()=>{
 const valid=crypto.randomBytes(32).toString('base64');
 assert.throws(()=>merge(null,{records:[]},'!'+valid),/32 bytes/);
 assert.throws(()=>merge(null,{records:[]},'short'),/32 bytes/);
});
