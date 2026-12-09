'use strict';

// The decoding protocol follows the MIT-licensed approach documented at
// https://github.com/dariandanciu/google-news-url-decoder.
// Google News RSS links are opaque. Resolve only within the per-run budget in
// inspect-lead-pages.js. This endpoint is undocumented; failures stay unverified.
const BATCHEXECUTE='https://news.google.com/_/DotsSplashUi/data/batchexecute';
const GOOGLE_NEWS_COOKIE='CONSENT=YES+cb; SOCS=CAI';
const USER_AGENT='Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36';

function articleIdFromGoogleNewsUrl(value){
 try{
  const u=new URL(String(value||''));
  if(u.hostname!=='news.google.com')return null;
  return u.pathname.match(/\/(?:rss\/)?(?:articles|read)\/([\w-]+)/)?.[1]||null;
 }catch{return null}
}
function decodeParams(html){
 const source=String(html||'');
 const sg=source.match(/data-n-a-sg="([^"]+)"/)?.[1];
 const ts=source.match(/data-n-a-ts="([^"]+)"/)?.[1];
 return sg&&ts?{sg,ts:Number(ts)}:null;
}
function batchexecuteBody(articleId,{sg,ts}){
 const inner=JSON.stringify([
  'garturlreq',
  [['X','X',['X','X'],null,null,1,1,'US:en',null,1,null,null,null,null,null,0,1],'X','X',1,[1,1,1],1,1,null,0,0,null,0],
  articleId,ts,sg
 ]);
 return 'f.req='+encodeURIComponent(JSON.stringify([[['Fbv4je',inner,null,'generic']]]));
}
function parseBatchexecute(text){
 for(const line of String(text||'').split('\n')){
  if(!line.startsWith('[['))continue;
  let rows;try{rows=JSON.parse(line)}catch{continue}
  for(const row of rows){
   if(row[1]!=='Fbv4je'||typeof row[2]!=='string')continue;
   try{
    const url=JSON.parse(row[2])?.[1];
    if(typeof url==='string'&&/^https:\/\//i.test(url))return url;
   }catch{}
  }
 }
 return null;
}
async function resolveGoogleNewsLinkFromPage(inputUrl,html,{fetch:fetchImpl=globalThis.fetch,signal}={}){
 const articleId=articleIdFromGoogleNewsUrl(inputUrl);
 if(!articleId)return null;
 let params=decodeParams(html);
 if(!params){
  // Some responses omit the signed attributes on /rss/articles/. Retry the
  // canonical article route once; keep the same abort signal and request budget.
  const fallbackUrl=new URL('/articles/'+encodeURIComponent(articleId), 'https://news.google.com');
  fallbackUrl.search='?hl=en-US&gl=US&ceid=US:en';
  const response=await fetchImpl(fallbackUrl.href,{
   headers:{
    'user-agent':USER_AGENT,
    'accept-language':'en-US,en;q=0.9',
    'accept':'text/html,application/xhtml+xml;q=0.9,*/*;q=0.8',
    'cookie':GOOGLE_NEWS_COOKIE,
    'referer':inputUrl
   },
   redirect:'follow',
   ...(signal?{signal}:{})
  });
  if(!response.ok)throw new Error('Google News canonical article fallback HTTP '+response.status);
  params=decodeParams(await response.text());
 }
 if(!params)throw new Error('Google News article routes lacked data-n-a-sg/data-n-a-ts (consent or block page possible)');
 const response=await fetchImpl(BATCHEXECUTE,{
  method:'POST',
  headers:{
   'user-agent':USER_AGENT,
   'accept-language':'en-US,en;q=0.9',
   'content-type':'application/x-www-form-urlencoded;charset=UTF-8',
   'cookie':GOOGLE_NEWS_COOKIE,
   'referer':'https://news.google.com/'
  },
  body:batchexecuteBody(articleId,params),
  redirect:'follow',
  ...(signal?{signal}:{})
 });
 if(!response.ok)throw new Error('Google News URL resolution HTTP '+response.status);
 const url=parseBatchexecute(await response.text());
 if(!url)throw new Error('Google News URL resolution returned no publisher URL');
 return url;
}
function storedPublisherUrl(item){
 if(!articleIdFromGoogleNewsUrl(item.url))return null;
 // The historical inspector owns publisher resolution under a separate budget.
 // Use a previously verified publisher destination, or defer the wrapper.
 const resolved=item.sourceResolution?.discoveryUrl===item.url?item.sourceResolution.primaryUrl:null;
 const target=resolved||(item.audit?.httpStatus===200?item.audit.finalUrl:null);
 try{
  const url=new URL(target);
  if(url.protocol==='https:'&&!url.username&&!url.password&&!url.port
   &&!/(?:^|\.)google\.com$/i.test(url.hostname)
   &&url.hostname!=='localhost'&&!/\.(?:local|internal)$/i.test(url.hostname)
   &&!/^\d+\.\d+\.\d+\.\d+$/.test(url.hostname)&&!url.hostname.includes(':'))return url.href;
 }catch{}
 return null;
}
module.exports={storedPublisherUrl,articleIdFromGoogleNewsUrl,decodeParams,batchexecuteBody,parseBatchexecute,resolveGoogleNewsLinkFromPage,GOOGLE_NEWS_COOKIE};
