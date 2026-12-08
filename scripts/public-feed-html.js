'use strict';
const identityModule=require('./lead-identity.js');
const {canonical}=identityModule;
const relevance=require('./public-feed-relevance.js');
const {isRelevant}=relevance;
const decode=value=>String(value||'')
 .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g,'$1')
 .replace(/<[^>]*>/g,' ')
 .replace(/&amp;/g,'&').replace(/&quot;/g,'"').replace(/&#39;/g,"'")
 .replace(/&#(\d+);/g,(_,n)=>String.fromCodePoint(Number(n)))
 .replace(/&#x([\da-f]+);/gi,(_,n)=>String.fromCodePoint(parseInt(n,16)))
 .replace(/\s+/g,' ').trim();

function extractHtmlLeads({html,baseUrl,sourceName,limit=40}){
 const sourceHost=new URL(baseUrl).hostname.replace(/^www\./,'');
 const leads=[],seen=new Set();
 for(const match of String(html||'').slice(0,1000000).matchAll(/<a\b([^>]*?)>([\s\S]*?)<\/a>/gi)){
  const href=match[1].match(/\bhref\s*=\s*["']([^"']+)["']/i)?.[1];
  if(!href)continue;
  const title=decode(match[2]).slice(0,220);
  if(!isRelevant(title))continue;
  try{
   const url=canonical(new URL(href,baseUrl).toString());
   if(new URL(url).hostname.replace(/^www\./,'')!==sourceHost||seen.has(url))continue;
   seen.add(url);
   leads.push({url,title,category:'uncategorized',sourceName});
  }catch{/* invalid links are ignored; no candidate is verified here */}
  if(leads.length>=limit)break;
 }
 return leads;
}
module.exports={extractHtmlLeads};
