'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {interleaveByHost,classify,withHistory,shouldRetry}=require('../scripts/link-audit-policy');

test('interleaves links so one host cannot dominate a request burst',()=>{
 const links=[
  {url:'https://a.example/1'},{url:'https://a.example/2'},{url:'https://a.example/3'},
  {url:'https://b.example/1'},{url:'https://b.example/2'},{url:'https://c.example/1'}
 ];
 assert.deepEqual(interleaveByHost(links).map(x=>x.url),[
  'https://a.example/1','https://b.example/1','https://c.example/1',
  'https://a.example/2','https://b.example/2','https://a.example/3'
 ]);
});

test('keeps access blocks and network errors inconclusive',()=>{
 assert.equal(classify({status:403},null),'blocked');
 assert.equal(classify({status:null},null),'network');
 assert.equal(classify({status:503},null),'server');
 assert.equal(shouldRetry({status:503}),true);
 assert.equal(shouldRetry({status:403}),false);
});

test('records persistent inconclusive streak without calling a live URL broken',()=>{
 const second=withHistory({class:'network'},{class:'network',streak:1});
 const third=withHistory({class:'network'},{class:'network',streak:2});
 assert.equal(second.streak,2);assert.equal(second.persistent,false);
 assert.equal(third.streak,3);assert.equal(third.persistent,true);
 assert.equal(third.class,'network');
});

test('requires repeated definitive 404 before declaring a link broken',()=>{
 assert.equal(classify({status:404},null),'suspect');
 assert.equal(classify({status:404},{class:'suspect'}),'broken');
 assert.equal(classify({status:200},{class:'suspect'}),'ok');
});


test('serializes each host while processing independent hosts concurrently and preserving result order',async()=>{
 const {mapByHost}=require('../scripts/link-audit-policy');
 const active=new Set();let peak=0,running=0;
 const items=['a','a','b','b','c'].map((host,i)=>({url:'https://'+host+'.example/'+i,index:i}));
 const result=await mapByHost(items,async item=>{
  const host=new URL(item.url).hostname;
  assert.equal(active.has(host),false);
  active.add(host);running++;peak=Math.max(peak,running);
  await new Promise(resolve=>setImmediate(resolve));
  active.delete(host);running--;return item.index;
 },2);
 assert.equal(peak,2);
 assert.deepEqual(result,[0,1,2,3,4]);
});
test('host scheduler handles empty input and propagates worker errors',async()=>{
 const {mapByHost}=require('../scripts/link-audit-policy');
 assert.deepEqual(await mapByHost([],()=>{}),[]);
 await assert.rejects(mapByHost([{url:'https://a.example'}],()=>{throw Error('request failed')}),/request failed/);
 await assert.rejects(mapByHost([],()=>{},0),/Invalid concurrency/);
});
test('certificate errors remain inconclusive without redundant retries',()=>{
 for(const networkCode of ['CERT_HAS_EXPIRED','UNABLE_TO_VERIFY_LEAF_SIGNATURE','ERR_TLS_CERT_ALTNAME_INVALID']){
  const response={status:null,networkCode};
  assert.equal(shouldRetry(response),false);
  assert.equal(classify(response,null),'network');
 }
 assert.equal(shouldRetry({status:null,networkCode:'ECONNREFUSED'}),true);
});
