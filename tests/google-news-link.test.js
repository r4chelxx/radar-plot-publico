'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {articleIdFromGoogleNewsUrl,decodeParams,batchexecuteBody,parseBatchexecute,resolveGoogleNewsLinkFromPage}=require('../scripts/google-news-link');
const ID='CBMiiwFBVV95cUxOTzZaM2JEbHNuaEZ2SmZSU29EZlA2QmthTEdJNWVScVN3VmVvYl9NNDZqb0tTcFU2S18zMHBLd2ozQXhTU1d5bGF4d2pJRENMc1ZyaXlp';

test('extracts Google News ids and rejects non-Google URLs',()=>{
 assert.equal(articleIdFromGoogleNewsUrl('https://news.google.com/rss/articles/'+ID+'?oc=5'),ID);
 assert.equal(articleIdFromGoogleNewsUrl('https://example.org/rss/articles/'+ID),null);
 assert.equal(articleIdFromGoogleNewsUrl('https://news.google.com/'),null);
});
test('parses the redirect signature and constructs the batchexecute request',()=>{
 const params=decodeParams('<div data-n-a-sg="signature" data-n-a-ts="1793082241"></div>');
 assert.deepEqual(params,{sg:'signature',ts:1793082241});
 const body=decodeURIComponent(batchexecuteBody(ID,params).slice('f.req='.length));
 const payload=JSON.parse(body);
 assert.equal(JSON.parse(payload[0][0][1])[0],'garturlreq');
 const result=[['wrb.fr','Fbv4je',JSON.stringify(['garturlres','https://publisher.example/story',1]),null]];
 assert.equal(parseBatchexecute(")]}'\\n"+JSON.stringify(result)),'https://publisher.example/story');
});
test('resolves directly from the already-fetched page using one POST',async()=>{
 const calls=[];
 const result=[['wrb.fr','Fbv4je',JSON.stringify(['garturlres','https://publisher.example/story',1]),null,null,null,'generic'],['di',20]];
 const resultText=")]}'\\n\\n"+JSON.stringify(result);
 const target=await resolveGoogleNewsLinkFromPage(
  'https://news.google.com/rss/articles/'+ID,
  '<div data-n-a-sg="sig" data-n-a-ts="123"></div>',
  {fetch:async(url,init)=>{calls.push({url,init});return {ok:true,text:async()=>resultText}}}
 );
 assert.equal(target,'https://publisher.example/story');
 assert.equal(calls.length,1);
 assert.equal(calls[0].init.method,'POST');
 assert.equal(calls[0].init.headers.cookie,'CONSENT=YES+cb; SOCS=CAI');
 assert.equal(calls[0].init.headers.referer,'https://news.google.com/');
 assert.match(calls[0].init.body,/^f\\.req=/);
});
test('retries a missing signature once through the canonical article route',async()=>{
 const calls=[];
 const result=[['wrb.fr','Fbv4je',JSON.stringify(['garturlres','https://publisher.example/fallback-story',1]),null]];
 const target=await resolveGoogleNewsLinkFromPage(
  'https://news.google.com/rss/articles/'+ID,
  '<html>RSS wrapper page</html>',
  {fetch:async(url,init)=>{
   calls.push({url,init});
   if(init.method==='POST')return {ok:true,text:async()=>"\\n"+JSON.stringify(result)};
   return {ok:true,text:async()=>'<div data-n-a-sg="fallback-sig" data-n-a-ts="456"></div>'};
  }}
 );
 assert.equal(target,'https://publisher.example/fallback-story');
 assert.equal(calls.length,2);
 assert.equal(calls[0].url,'https://news.google.com/articles/'+ID+'?hl=en-US&gl=US&ceid=US:en');
 assert.equal(calls[0].init.headers.cookie,'CONSENT=YES+cb; SOCS=CAI');
 assert.equal(calls[0].init.headers.referer,'https://news.google.com/rss/articles/'+ID);
 assert.equal(calls[1].init.method,'POST');
 const inner=JSON.parse(decodeURIComponent(calls[1].init.body.slice('f.req='.length)))[0][0][1];
 assert.equal(JSON.parse(inner)[4],'fallback-sig');
});
test('does not call Google for non-Google URLs and fails clearly if both article routes omit the signature',async()=>{
 let calls=0;
 assert.equal(await resolveGoogleNewsLinkFromPage('https://example.org/a','<html></html>',{fetch:async()=>{calls++}}),null);
 await assert.rejects(
  resolveGoogleNewsLinkFromPage('https://news.google.com/rss/articles/'+ID,'<html></html>',{fetch:async(url,init)=>{calls++;assert.equal(init.method,undefined);return {ok:true,text:async()=>'<html>consent page</html>'}}}),
  /article routes lacked data-n-a-sg\\/data-n-a-ts/
 );
 assert.equal(calls,1);
});
