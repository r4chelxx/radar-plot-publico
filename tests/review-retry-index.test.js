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
test('indexes recoverable evidence gaps without retrying unsuitable or expired records',()=>{
 const rows={records:[
  {reason:'Missing item-level editorial verification: a',entry:{category:'opportunities',record:{rules:'https://example.org/a'}}},
  {reason:'Tool evidence must record access, license or availability terms and limitations: b',entry:{category:'tools',record:{url:'https://example.org/b'}}},
  {reason:'Tool evidence identifies a news story or report, not a software product: c',entry:{category:'tools',record:{url:'https://example.org/c'}}},
  {reason:'Opportunity deadline has passed: d',entry:{category:'opportunities',record:{rules:'https://example.org/d'}}}
 ]};
 const result=collect(rows);assert.equal(result.index.items.length,2);assert(result.index.items.every(x=>x.kinds.includes('evidence')));validate(result.index);
});
test('previous indexes without a retry kind remain valid and are upgraded on recurrence',()=>{
 const url='https://example.org/a',id=identity(url).id,old={schemaVersion:1,items:[{id,category:'tools',firstSeen:'2026-12-01',lastSeen:'2026-12-01'}]};
 validate(old);const updated=collect({records:[{reason:'tradução necessária',entry:{category:'tools',record:{url}}}]},old);
 assert.deepEqual(updated.index.items[0].kinds,['translation']);assert.equal(updated.index.items[0].firstSeen,'2026-12-01');
});
test('retains a hashed pointer when the application link is the only source available',()=>{
 const url='https://example.org/apply',result=collect({records:[{reason:'translation required',entry:{category:'opportunities',record:{apply:url}}}]});
 assert.equal(result.index.items[0].id,identity(url).id);assert.doesNotMatch(JSON.stringify(result.index),/example\.org/);
});

test('retry pointers preserve a discovery alias and remove only resolved queue entries',()=>{
 const {identity}=require('../scripts/lead-identity');
 const {collect}=require('../scripts/review-retry-index');
 const origin='https://example.org/newsletter-link',primary='https://source.example/official';
 const retained={records:[{reason:'incomplete draft fields',entry:{category:'tools',record:{url:primary},source:{discoveryUrl:origin}}}]};
 const now=new Date('2026-12-10T12:00:00Z'),ids=[origin,primary].map(x=>identity(x).id);
 const first=collect(retained,undefined,now);
 assert.deepEqual(first.index.items.map(x=>x.id),ids);
 const next=collect(retained,first.index,now,[{id:ids[1],status:'published'}]);
 assert.equal(next.removedResolved,1);
 assert.deepEqual(next.index.items.map(x=>x.id),[ids[0]]);
});
