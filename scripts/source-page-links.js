const {URL}=require('node:url');
function clean(s){return String(s||'').replace(/<[^>]+>/g,' ').replace(/&amp;/g,'&').replace(/\s+/g,' ').trim().slice(0,180)}
function clean(s){
 return String(s||'')
  .replace(/<!--[\s\S]*?-->/g,' ')
  .replace(/<(script|style|noscript|template)\b[^>]*>[\s\S]*?<\/\1\s*>/gi,' ')
  .replace(/<[^>]*>/g,' ')
  .replace(/&amp;/gi,'&').replace(/&quot;/gi,'"').replace(/&#39;|&apos;/gi,"'")
  .replace(/&nbsp;/gi,' ').replace(/\s+/g,' ').trim().slice(0,180);
}
function extractLinks(html,baseUrl){
 const out=[];const seen=new Set();
 const pattern=/<a\b((?:"[^"]*"|'[^']*'|[^'">])*)>([\s\S]*?)<\/a\s*>/gi;
 for(const m of String(html||'').matchAll(pattern)){
  try{
   const attrs=m[1],href=attrs.match(/\bhref\s*=\s*(["'])(.*?)\1/i)?.[2];
   if(!href)continue;
   const url=new URL(href,baseUrl).toString();
   if(!/^https?:$/i.test(new URL(url).protocol))continue;
   const accessible=[...attrs.matchAll(/\b(?:aria-label|title)=["']([^"']+)["']/gi)].map(x=>clean(x[1])).join(' ');
   const label=clean(accessible+' '+m[2]),key=url.replace(/\/$/,'');
   if(!seen.has(key)){seen.add(key);out.push({url,label,attrs})}
  }catch{}
 }
 return out;
}
function selectExpansionLinks(links,baseUrl,limit=3){
 const base=new URL(baseUrl),out=[],seen=new Set();
 for(const x of links){
  try{
   const u=new URL(x.url);if(u.hostname!==base.hostname)continue;
   const text=(x.label+' '+x.attrs).toLowerCase();
   const pagination=/\\b(next|older|more|load more|ver mais|mais oportunidades|próxim|seguinte)\\b/i.test(text);
   if(!pagination||seen.has(u.toString()))continue;
   seen.add(u.toString());out.push(u.toString());if(out.length>=limit)break;
  }catch{}
 }
 return out;
}
function relevant(label,url='',options={}){
 const text=String(label||'')+' '+String(url||'');
 const path=String(url||'').replace(/^https?:\/\/[^/]+/i,'');
 const toolCard=options.includeToolCards&&/glue-card|card[_-]select|tool-card|product-card/i.test(String(options.attrs||''));
 return toolCard||/grant|fellowship|bolsa|financiamento|funding|opportunit(?:y|ies)|award|prize|residen(?:cy|cies)|stipend|grantmak(?:er|ing)|journalis(?:m|t)|program(?:me)?|competition|contest|open call|call for|chamada|edital|application|apply|dataset|dados abertos|open data|tool|ferramenta|award|prize|scholarship/i.test(text)||/(?:grant|fellowship|scholarship|funding|call-for|open-call|edital|bolsa|premio|prize)/i.test(path);
}
module.exports={extractLinks,selectExpansionLinks,relevant};
