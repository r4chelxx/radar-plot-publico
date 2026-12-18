#!/usr/bin/env node
// Discover candidate datasets through public catalog APIs.
// This is a lead source only; each page is fetched and independently validated later.
const fs=require('node:fs');
const {canonical}=require('./lead-identity');

function localizedTitle(value){
 if(typeof value==='string')return value;
 if(!value||typeof value!=='object')return '';
 return [value.pt,value.en,value.es,...Object.values(value)].find(title=>typeof title==='string'&&title.trim())||'';
}

function catalogLinks(distributions){
 const rows=Array.isArray(distributions)?distributions:[];
 return rows.flatMap(row=>{
  const label=String(row.format?.label||row.format?.id||row.format||'Recurso');
  const urls=[row.url,...[].concat(row.download_url||[]),...[].concat(row.access_url||[])];
  return urls.filter(url=>typeof url==='string'&&/^https:\/\//i.test(url)).map(url=>({url,label}));
 }).slice(0,20);
}

function europeanRows(json){
 const rows=json?.result?.results;
 if(!Array.isArray(rows))throw Error('Expected European search result.results array');
 return rows.filter(row=>typeof row.id==='string'&&row.id.trim()&&(!row.type||row.type==='dataset')).map(row=>({
  url:/^https:\/\/data\.europa\.eu\/id\/dataset\//i.test(row.id)?row.id:'https://data.europa.eu/data/datasets/'+encodeURIComponent(row.id)+'?locale=pt',
  title:localizedTitle(row.title),
  resourceLinks:catalogLinks(row.distributions),
  sourceEvidence:row.publisher?.name?'Publicador no catálogo europeu: '+row.publisher.name+'.':''
 }));
}

function recifeRows(json){
 if(json?.success!==true||!Array.isArray(json?.result?.results))throw Error('Expected CKAN package_search response');
 return json.result.results.filter(row=>/^[a-z0-9_-]+$/i.test(row.name||'')&&row.private!==true&&row.state!=='deleted').map(row=>({
  url:'https://dados.recife.pe.gov.br/dataset/'+row.name,
  title:row.title,
  resourceLinks:catalogLinks(row.resources),
  sourceEvidence:row.organization?.title?'Organização no catálogo oficial do Recife: '+row.organization.title+'.':''
 }));
}

const sources=[
 {name:'World Bank Open Data',url:'https://api.worldbank.org/v2/indicator?format=json&per_page=25',parse:json=>{
   const rows=Array.isArray(json)?json[1]||[]:[];
   return rows.filter(x=>x&&typeof x.id==='string'&&x.id.trim()).map(x=>({url:'https://data.worldbank.org/indicator/'+encodeURIComponent(x.id),title:x.name||x.id,resourceLinks:[{url:'https://api.worldbank.org/v2/country/all/indicator/'+encodeURIComponent(x.id)+'?format=json&per_page=1000',label:'World Bank API'}],sourceEvidence:'Organization: World Bank. Dataset: official indicator catalog entry; indicator code '+x.id+'. Coverage, frequency and availability require verification for this indicator.'}));
 }},
 {name:'GBIF Dataset Search',url:'https://api.gbif.org/v1/dataset/search?limit=25',parse:json=>(json.results||[]).filter(x=>x&&typeof x.key==='string'&&x.key.trim()).map(x=>({url:'https://www.gbif.org/dataset/'+encodeURIComponent(x.key),title:x.title||x.key}))},
 {name:'Data.gov Catalog API',url:'https://api.gsa.gov/technology/datagov/v4/search?q=data&per_page=25',requiresApiKey:'DATA_GOV_API_KEY',parse:json=>(json.results||[]).filter(x=>x&&(x.landingPage||x.slug)).map(x=>({url:x.landingPage||('https://catalog.data.gov/dataset/'+encodeURIComponent(x.slug)),title:x.title||x.slug}))},
 {name:'European Data Portal',url:'https://data.europa.eu/api/hub/search/search?filter=dataset&limit=25',parse:europeanRows},
 {name:'Dados Abertos do Recife',url:'https://dados.recife.pe.gov.br/api/3/action/package_search?rows=25',parse:recifeRows}
];

// Rotate bounded API result pages daily so stable first pages do not monopolize discovery.
function discoveryUrl(source,now=new Date()){
 const url=new URL(source.url),day=Math.floor(now.getTime()/86400000),index=((day%20)+20)%20;
 if(source.name==='World Bank Open Data')url.searchParams.set('page',String(index+1));
 if(source.name==='GBIF Dataset Search')url.searchParams.set('offset',String(index*25));
 if(source.name==='European Data Portal')url.searchParams.set('q',['transport','housing','health','environment','education','budget'][((day%6)+6)%6]);
 if(source.name==='Dados Abertos do Recife')url.searchParams.set('start',String((index%4)*25));
 return url.toString();
}
async function collect(fetcher=fetch,now=new Date()){
 const leads=[],health=[];
 for(const source of sources){
  try{
   const headers={accept:'application/json','user-agent':'Radar-PLOT-Discovery/1.0'};
   if(source.requiresApiKey){
    const key=String(process.env[source.requiresApiKey]||'').trim();
    if(!key){health.push({source:source.name,status:'needs-configuration',items:0,reason:'Missing '+source.requiresApiKey});continue;}
    headers['X-Api-Key']=key;
   }
   const requestUrl=discoveryUrl(source,now);
   const r=await fetcher(requestUrl,{signal:AbortSignal.timeout(15000),headers});
   if(!r.ok)throw Error('HTTP '+r.status);
   const json=await r.json();
   const found=[];
   for(const item of (source.parse(json)||[]).slice(0,25)){
    try{const url=canonical(item.url);if(!/^https:\/\//.test(url)||found.some(x=>x.url===url))continue;found.push({url,title:String(item.title||'Dataset candidate').slice(0,220),category:'datasets',sourceName:source.name,editorialStatus:'unverified',resourceLinks:Array.isArray(item.resourceLinks)?item.resourceLinks.slice(0,20):[],sourceEvidence:String(item.sourceEvidence||'').slice(0,1200)});}catch{}
   }
   leads.push(...found);health.push({source:source.name,status:'ok',items:found.length,coverageStatus:found.length?'candidates':'empty',requestUrl});
  }catch(e){health.push({source:source.name,status:'error',items:0,reason:String(e.message||e).slice(0,140)})}
 }
 const unique=[...new Map(leads.map(x=>[x.url,x])).values()];
 return {source:'web',leads:unique,health};
}
if(require.main===module)collect().then(result=>{
 fs.mkdirSync('intake',{recursive:true});
 fs.writeFileSync('intake/public-dataset-discovery.json',JSON.stringify({source:result.source,leads:result.leads},null,2)+'\n');
 fs.writeFileSync('intake/public-dataset-health.json',JSON.stringify({generatedAt:new Date().toISOString(),health:result.health},null,2)+'\n');
 console.log(JSON.stringify({candidates:result.leads.length,health:result.health}));
 // A missing API key is not a successful source; fail when no catalog was usable.
 if(!result.health.some(x=>x.status==='ok'))process.exitCode=1;
}).catch(e=>{console.error(e);process.exitCode=1});
module.exports={collect,sources,discoveryUrl};
