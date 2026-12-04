const {URL}=require('node:url');
function clean(s){
 return String(s||'')
  .replace(/<!--[\s\S]*?-->/g,' ')
  .replace(/<(script|style|noscript|template)\b[^>]*>[\s\S]*?<\/\1\s*>/gi,' ')
  .replace(/<[^>]*>/g,' ')
  .replace(/&amp;/gi,'&').replace(/&quot;/gi,'"').replace(/&#39;|&apos;/gi,"'")
  .replace(/&nbsp;/gi,' ').replace(/\s+/g,' ').trim().slice(0,180);
}
function extractLinks(html,baseUrl){
 const out=[];const seen=new Map();
 const pattern=/<a\b((?:"[^"]*"|'[^']*'|[^'">])*)>([\s\S]*?)<\/a\s*>/gi;
 for(const m of String(html||'').matchAll(pattern)){
  try{
   const attrs=m[1],href=attrs.match(/\bhref\s*=\s*(["'])(.*?)\1/i)?.[2];
   if(!href)continue;
   const url=new URL(href.replace(/&amp;|&#38;|&#x26;/gi,'&'),baseUrl).toString();
   if(!/^https?:$/i.test(new URL(url).protocol))continue;
   const accessible=[...attrs.matchAll(/\b(?:aria-label|title)=["']([^"']+)["']/gi)].map(x=>clean(x[1])).join(' ');
   const label=clean(accessible+' '+m[2]),key=url.replace(/\/$/,'');
   if(!seen.has(key)){seen.set(key,out.length);out.push({url,label,attrs})}
   else if(label.length>out[seen.get(key)].label.length){out[seen.get(key)]={url,label,attrs}}
  }catch{}
 }
 return out;
}
function selectExpansionLinks(links,baseUrl,limit=3){
 if(limit<=0)return [];
 const base=new URL(baseUrl),out=[],seen=new Set();
 for(const x of links){
  try{
   const u=new URL(x.url);if(u.hostname!==base.hostname)continue;
   const label=String(x.label||'').trim().toLowerCase();
   const relNext=/\brel\s*=\s*['\"][^'\"]*\bnext\b[^'\"]*['\"]/i.test(String(x.attrs||''));
   const pagination=relNext||/^(?:next(?: page)?|older(?: posts| entries)?|load more|ver mais|mais oportunidades|próxima(?: página)?|próximo(?: página)?|seguinte)(?:\s*[»›→>])?$/i.test(label);
   if(!pagination||seen.has(u.toString()))continue;
   seen.add(u.toString());out.push(u.toString());if(out.length>=limit)break;
  }catch{}
 }
 return out;
}
function relevant(label,url='',options={}){
 const labelText=clean(label).toLowerCase();
 const text=labelText+' '+String(url||'');
 const toolCard=options.includeToolCards&&/glue-card|card[_-]select|tool-card|product-card/i.test(String(options.attrs||''));
 const explicitOpportunity=/grant|fellowship|bolsa|beca|financiamento|financiamiento|financiación|funding|opportunit(?:y|ies)|award|premio|prize|residen(?:cy|cies)|stipend|grantmak(?:er|ing)|competition|contest|concurso|open call|call for|convocatoria|fondo|chamada|edital|scholarship/i.test(text);
 const explicitDataset=/dataset|dados abertos|open data|data catalog|data portal|microdata|microdados|base de dados/i.test(text);
 const genericNavigation=/^(?:home|about|journalism|program(?:me)?s?|tools?|resources?|apply|application|read more|learn more|more|see all|view all|next|previous)$/i.test(labelText);
 const genericOpportunityLabel=/^(?:awards?|prizes?|premios?|becas?|scholarships?|convocatorias?|grants?|funding(?: opportunities)?|opportunities?|calls?(?: for applications?)?|concursos?|fondos?)$/i.test(labelText);
 const pageChrome=/^(?:next(?: page)?|previous(?: page)?|last page|search(?: site)?|skip to .*|menu|log in|sign in|register|contact|privacy|terms|cookie settings)$/i.test(labelText);
 const specificTool=!genericNavigation&&/tool|ferramenta|software|platform|application|library|framework|plugin|extension/i.test(text);
 if(pageChrome||genericOpportunityLabel)return false;
 return toolCard||explicitOpportunity||explicitDataset||specificTool;
}
function directSourcePageLead(source,title,pageUrl){
 if(source?.sourcePageAsLead!==true)return null;
 const label=clean(source.sourcePageLabel||title);
 if(label.length<8)return null;
 try{
  const url=new URL(pageUrl||source.url);
  if(!/^https?:$/i.test(url.protocol))return null;
  return {url:url.toString(),label,attrs:'data-radar-source-page="true"',sourcePageAsLead:true};
 }catch{return null}
}
module.exports={extractLinks,selectExpansionLinks,relevant,directSourcePageLead};
