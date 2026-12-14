'use strict';
// Extract a bounded, auditable snapshot from a public page. This is evidence input,
// never an approval decision. Keep only fields relevant to category-specific review.
const {cleanText}=require('./editorial-text');
const {jsonLdScripts}=require('./html-scripts');
const FIELDS=['@type','name','description','url','license','publisher','author','creator','provider','organizer','distribution','datePublished','dateModified','startDate','endDate','validThrough','applicationDeadline','closingDate','deadline','temporalCoverage','spatialCoverage','encodingFormat','contentUrl','downloadURL','mediaType','format','applicationCategory','operatingSystem','offers','featureList','softwareVersion'];
function decode(text){return String(text||'').replace(/&nbsp;|&#160;/gi,' ').replace(/&amp;/gi,'&').replace(/&quot;/gi,'"').replace(/&#39;|&apos;/gi,"'").replace(/&lt;/gi,'<').replace(/&gt;/gi,'>').replace(/&#(\d+);/g,(_,n)=>String.fromCodePoint(Number(n))).replace(/&#x([\da-f]+);/gi,(_,n)=>String.fromCodePoint(parseInt(n,16)));}
function compact(value,depth=0){
 if(depth>3||value==null)return undefined;
 if(typeof value==='string'||typeof value==='number'||typeof value==='boolean')return String(value).slice(0,600);
 if(Array.isArray(value))return value.slice(0,8).map(x=>compact(x,depth+1)).filter(x=>x!==undefined);
 if(typeof value==='object'){
  const out={};
  for(const key of FIELDS)if(Object.prototype.hasOwnProperty.call(value,key)){
   const v=compact(value[key],depth+1);if(v!==undefined)out[key]=v;
  }
  return Object.keys(out).length?out:undefined;
 }
}
function extractEvidence(html,baseUrl=''){
 const source=String(html||'').slice(0,500000);
 const jsonLd=[];
 for(const body of jsonLdScripts(source)){
  try{
   const parsed=JSON.parse(decode(body).trim());
   const roots=Array.isArray(parsed)?parsed:[parsed];
   for(const root of roots){
    const values=[root,...(Array.isArray(root?.['@graph'])?root['@graph']:[])];
    for(const item of values){const clean=compact(item);if(clean)jsonLd.push(clean);if(jsonLd.length>=12)break;}
    if(jsonLd.length>=12)break;
   }
  }catch{/* malformed third-party structured data is recorded as absent */}
  if(jsonLd.length>=12)break;
 }
 const resourceLinks=[];
 for(const match of source.matchAll(/<a\b[^>]*href\s*=\s*['"]([^'"]+)['"][^>]*>([\s\S]*?)<\/a\s*>/gi)){
  const href=decode(match[1]).trim(),label=decode(match[2].replace(/<[^>]+>/g,' ').replace(/\s+/g,' ')).trim().slice(0,200);
  try{
   const url=new URL(href,baseUrl||undefined);
   if(url.protocol!=='https:')continue;
   if(/(?:\.(?:csv|tsv|json|geojson|xml|parquet|zip|xlsx?|gpkg|geotiff|tiff?|vrt)(?:$|[?#])|\/(?:api|download|dataset|datasets|data)(?:\/|$))/i.test(url.pathname+url.search)||/(?:download|dataset|data portal|api|csv|json|microdata|dados abertos|base de dados)/i.test(label)){
    resourceLinks.push({url:url.href,label});if(resourceLinks.length>=30)break;
   }
  }catch{/* invalid or relative links without a base URL are ignored */}
 }
 let visible=cleanText(source
  .replace(/<(header|footer|nav)\b[^>]*>[\s\S]*?(?:<\/\1\s*>|$)/gi,' '),20000);
 const tabularData=[];
 const tableSource=source.replace(/<(script|style|template)\b[^>]*>[\s\S]*?<\/\1\s*>/gi,' ');
 if(/<title\b[^>]*>[^<]*percentage change calculator/i.test(tableSource)){
  const calculator=[...tableSource.matchAll(/<form\b[^>]*>([\s\S]*?)<\/form>/gi)].some(([,form])=>
   /<input\b[^>]*\bname\s*=\s*["']startValue["']/i.test(form)
   &&/<input\b[^>]*\bname\s*=\s*["']endValue["']/i.test(form)
   &&/<button\b[^>]*>\s*Calculate\s*<\/button>/i.test(form));
  if(calculator)visible='Online percentage change calculator with fields for the initial and final values and a Calculate button. '+visible;
 }
 for(const table of tableSource.matchAll(/<table\b[^>]*>([\s\S]*?)<\/table>/gi)){
  const rows=[...table[1].matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/gi)];
  const columns=Math.max(0,...rows.map(r=>(r[1].match(/<(?:td|th)\b/gi)||[]).length));
  if(rows.length>=3&&columns>=2&&(table[1].match(/<th\b/gi)||[]).length>=2)tabularData.push({rows:rows.length,columns});
  if(tabularData.length>=5)break;
 }
 return {evidenceText:visible,structuredData:jsonLd,resourceLinks,tabularData};
}
function rollingApplicationEvidence(text){
 if(/\b(?:deadline|prazo)\s*:\s*(?:ongoing|rolling|continuous|fluxo cont[ií]nuo)\b/i.test(String(text||'')))return true;
 return String(text||'').split(/(?<=[.!?])\s+/).some(sentence=>
  /\b(?:applications?|apply|submissions?|proposals?|pitches|candidaturas?|inscri[cç][oõ]es)\b/i.test(sentence)
  &&(/\b(?:no (?:(?:fixed|specific) )?(?:application |closing )?(?:deadline|date)|sem (?:prazo|data) (?:final|limite)|fluxo cont[ií]nuo|(?:accepted|accepts?|open|recebidas?|abertas?)\b.{0,60}(?:year.round|todo o ano))\b/i.test(sentence)
   ||/\b(?:applications?|submissions?|proposals?|pitches)\b.{0,100}\b(?:accepted|accepting|reviewed|considered|received)\b.{0,40}\b(?:on a )?rolling basis\b(?![^.!?]*(?:until|through|before|by\s+\d))/i.test(sentence)
   ||/\baccepting (?:applications?|submissions?|proposals?|pitches)\b.{0,60}\bon a rolling basis\b(?![^.!?]*(?:until|through|before|by\s+\d))/i.test(sentence)));
}
// The Atlas panel renders in an iframe. Confirm the documented, public subset
// separately and label its actual scope rather than attributing the full Atlas to it.
async function enrichAtlasEvidence(pageUrl,html,evidence,fetcher,signal){
 let page;try{page=new URL(pageUrl)}catch{return null;}
 if(page.origin!=='https://atlas.jor.br'||!/^\/dados\/app\/?$/.test(page.pathname)||!/apps\.nucleo\.jor\.br/i.test(html))return null;
 const api='https://api.atlas.jor.br/api/v1/media/verified';
 try{
  const response=await fetcher(api,{signal,headers:{accept:'application/json'}});
  if(!response.ok)return null;
  const rows=await response.json();
  if(!Array.isArray(rows)||!rows.some(x=>x&&typeof x.nome==='string'&&typeof x.cidade==='string'&&/^[A-Z]{2}$/.test(x.estado)))return null;
  const title='Atlas da Notícia — veículos on-line verificados';
  const description='Recorte público do Atlas da Notícia com veículos jornalísticos on-line verificados por critérios de transparência. Os registros em JSON identificam veículo, município e estado no Brasil.';
  evidence.structuredData.unshift({'@type':'Dataset',name:title,publisher:{name:'Projor'},description,
   spatialCoverage:'Municípios do Brasil com veículos no recorte verificado',distribution:{contentUrl:api,encodingFormat:'application/json'}});
  evidence.resourceLinks.unshift({url:api,label:'Atlas da Notícia — API pública de veículos verificados'});
  evidence.evidenceText=description;
  return {title,description};
 }catch{return null;}
}
async function readBoundedEvidence(response,maxBytes=500000){
 if(!response.body?.getReader)return (await response.text()).slice(0,maxBytes);
 const reader=response.body.getReader(),decoder=new TextDecoder();
 let remaining=maxBytes,text='';
 try{
  while(remaining>0){
   const {done,value}=await reader.read();
   if(done)return text+decoder.decode();
   text+=decoder.decode(value.subarray(0,remaining),{stream:true});
   remaining-=value.byteLength;
  }
  return text+decoder.decode();
 }finally{
  if(remaining<=0)await reader.cancel().catch(()=>{});
  reader.releaseLock();
 }
}
function retryAfterAt(response,now=new Date()){
 if(![429,503].includes(response.status))return null;
 const header=response.headers?.get?.('retry-after');
 if(!header)return null;
 const from=now.getTime(),time=/^\d+$/.test(header)?from+Number(header)*1000:Date.parse(header);
 return Number.isFinite(time)&&time>from&&time<8640000000000000?new Date(time).toISOString():null;
}
module.exports={readBoundedEvidence,retryAfterAt,extractEvidence,rollingApplicationEvidence,enrichAtlasEvidence};
