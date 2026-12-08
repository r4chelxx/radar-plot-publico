'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const {collect,validate}=require('../scripts/review-retry-index');
const {identity}=require('../scripts/lead-identity');
test('only hashed source identifiers for translation retries are persisted',()=>{
 const url='https://example.org/secret?access_token=abc',retained={records:[{reason:'texto precisa de tradução',entry:{category:'opportunities',record:{id:'private-id',rules:url,summary:'private newsletter'},review:{officialUrl:url,evidence:'private evidence'}}}]};
 const result=collect(retained);assert.equal(result.matched,1);assert.equal(result.index.items.length,1);assert.equal(result.index.items[0].id,identity(url).id);
 assert.doesNotMatch(JSON.stringify(result.index),/example|private|access_token|abc/);validate(result.index);
});
test('keeps existing pending hashes and does not retry explicit editorial rejections',()=>{
 const item={id:'a'.repeat(64),category:'tools',firstSeen:'2026-12-01',lastSeen:'2026-12-01'};
 const rejected={records:[{reason:'explicit editorial rejection by canonical URL',entry:{category:'tools',record:{url:'https://example.org'}}}]};
 assert.deepEqual(collect(rejected,{schemaVersion:1,items:[item]}).index.items,[item]);
 assert.throws(()=>validate({schemaVersion:1,items:[{...item,url:'https://secret.example'}]}),/Unsafe/);
});
