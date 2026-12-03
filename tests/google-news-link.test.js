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
 assert.equal(parseBatchexecute(")]}'\n"+JSON.stringify(result)),'https://publisher.example/story');
});
test('resolves a publisher URL from the already-fetched Google page using one POST',async()=>{
 const calls=[];
 const result=[['wrb.fr','Fbv4je',JSON.stringify(['garturlres','https://publisher.example/story',1]),null,null,null,'generic'],['di',20]];
 const resultText=")]}'\n\n"+JSON.stringify(result);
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
 assert.match(calls[0].init.body,/^f\.req=/);
});
test('does not call Google when the URL or page signature is missing',async()=>{
 let calls=0;
 assert.equal(await resolveGoogleNewsLinkFromPage('https://example.org/a','<html></html>',{fetch:async()=>{calls++}}),null);
 await assert.rejects(resolveGoogleNewsLinkFromPage('https://news.google.com/rss/articles/'+ID,'<html></html>',{fetch:async()=>{calls++}}),/lacked data-n-a-sg\/data-n-a-ts/);
 assert.equal(calls,0);
});
