#!/usr/bin/env node
// Targeted public web search via Google News RSS; news links are leads, never verified grants.
const fs=require('node:fs');
const {canonical}=require('./lead-identity');
// Search several Google News editions. The old collector sent even its
// Portuguese queries to the US-English edition, which narrowed discovery to
// English-language and US-indexed results.
const queries=[
 {text:'"journalism grant" "apply" OR "applications"',hl:'en-US',gl:'US',ceid:'US:en'},
 {text:'"journalism fellowship" "applications open"',hl:'en-GB',gl:'GB',ceid:'GB:en'},
 {text:'"investigative journalism" "funding" OR "grant"',hl:'en-GB',gl:'GB',ceid:'GB:en'},
 {text:'"data journalism" "fellowship" OR "grant"',hl:'en-IN',gl:'IN',ceid:'IN:en'},
 {text:'"bolsa jornalismo" inscrições OR edital',hl:'pt-BR',gl:'BR',ceid:'BR:pt-419'},
 {text:'"financiamento reportagem" inscrições OR chamada',hl:'pt-BR',gl:'BR',ceid:'BR:pt-419'},
 {text:'"journalism climate reporting grant"',hl:'en-CA',gl:'CA',ceid:'CA:en'},
 {text:'beca periodismo convocatoria abierta',hl:'es-419',gl:'MX',ceid:'MX:es'},
 {text:'financiamiento periodismo de investigación convocatoria',hl:'es-ES',gl:'ES',ceid:'ES:es'},
 {text:'bourse journalisme appel à candidatures',hl:'fr-FR',gl:'FR',ceid:'FR:fr'},
 {text:'journalismus stipendium bewerbung förderung',hl:'de-DE',gl:'DE',ceid:'DE:de'},
 {text:'journalism grant fellowship Africa newsroom',hl:'en-KE',gl:'KE',ceid:'KE:en'},
 {text:'journalism fellowship grant Australia',hl:'en-AU',gl:'AU',ceid:'AU:en'}
];
const opportunity=/\b(?:journalis(?:m|t|ts|me|mus)|journalist(?:in|innen)?|report(?:er|ers|ing)|newsroom|media|jornalism[oa]|jornalista[s]?|reportagem|imprensa|periodismo|periodista[s]?|journalisme)\b/i;
const funding=/\b(?:grants?|fellowships?|funding|fund|awards?|scholarships?|open call|applications?|bolsas?|edital(?:is)?|financiamento|inscri[cç][aã]o|chamada|becas?|convocatorias?|premios?|financiamiento|bourses?|bourse|financement|appel(?:s)? à candidatures|candidatures? ouvertes|stipendium|stipendien|journalismuspreis|förderung|foerderung|ausschreibung|bewerbungen|preis(?:e)?)\b/i;
const decode=s=>String(s||'').replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g,'$1').replace(/<[^>]+>/g,' ').replace(/&amp;/g,'&').replace(/&quot;/g,'"').replace(/&#39;/g,"'").replace(/\s+/g,' ').trim();
function extract(xml){
 const leads=[],seen=new Set();
 for(const match of xml.matchAll(/<item\b[^>]*>([\s\S]*?)<\/item>/gi)){
  const body=match[1],title=decode(body.match(/<title>([\s\S]*?)<\/title>/i)?.[1]),raw=decode(body.match(/<link>([\s\S]*?)<\/link>/i)?.[1]);
  if(!opportunity.test(title)||!funding.test(title)||!raw)continue;
  try{
   const url=canonical(raw);
   if(!/^https?:\/\//.test(url)||seen.has(url))continue;
   seen.add(url);leads.push({url,title,category:'opportunities',sourceName:'Targeted public web search',editorialStatus:'unverified',verificationRequired:true});
  }catch{}
 }
 return leads;
}
async function collect(fetcher=fetch){
 const leads=[],health=[];
 for(const search of queries){
  const params=new URLSearchParams({q:search.text,hl:search.hl,gl:search.gl,ceid:search.ceid});
  const url='https://news.google.com/rss/search?'+params.toString();
  try{
   const response=await fetcher(url,{signal:AbortSignal.timeout(12000),headers:{'user-agent':'Radar-PLOT-Discovery/1.0','accept':'application/rss+xml'}});
   if(!response.ok)throw Error('HTTP '+response.status);
   const found=extract((await response.text()).slice(0,1000000)).slice(0,30);
   leads.push(...found);health.push({query:search.text,locale:search.hl,edition:search.ceid,status:'ok',items:found.length});
  }catch(e){health.push({query:search.text,locale:search.hl,edition:search.ceid,status:'error',items:0,reason:String(e.message||e).slice(0,120)})}
 }
 return {source:'web',leads:[...new Map(leads.map(x=>[x.url,x])).values()],health};
}
if(require.main===module)collect().then(r=>{
 fs.mkdirSync('intake',{recursive:true});
 fs.writeFileSync('intake/opportunity-web-discovery.json',JSON.stringify({source:r.source,leads:r.leads},null,2)+'\n');
 fs.writeFileSync('intake/opportunity-web-health.json',JSON.stringify({health:r.health,generatedAt:new Date().toISOString()},null,2)+'\n');
 console.log(JSON.stringify({opportunityCandidates:r.leads.length,queries:r.health.length,failedQueries:r.health.filter(x=>x.status==='error').length}));
}).catch(e=>{console.error(e);process.exitCode=1});
module.exports={extract,collect,queries};
