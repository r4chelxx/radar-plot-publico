'use strict';

const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const {identity}=require('./lead-identity');

const fields={
 opportunities:['rules','apply','url','discoveryUrl'],
 datasets:['url','docs','api','discoveryUrl'],
 tools:['url','discoveryUrl'],
};

function urlKey(url){
 try{
  const normalized=new URL(url);
  identity(url); // Apply the existing public URL restrictions.
  if(!/^#(?:!|\/)/.test(normalized.hash))normalized.hash='';
  normalized.pathname=normalized.pathname.replace(/\/+$/,'')||'/';
  for(const key of [...normalized.searchParams.keys()])if(/^(?:utm_[a-z]+|gclid|fbclid|mc_cid|mc_eid)$/i.test(key))normalized.searchParams.delete(key);
  normalized.searchParams.sort();
  return normalized.href;
 }catch{return null;}
}
function educationAidSeries(url){
 try{
  const parsed=new URL(url);
  if(!['data.worldbank.org','databank.worldbank.org','api.worldbank.org'].includes(parsed.hostname))return null;
  return /\/(?:indicator|series)\/(5\.1\.\d+_[A-Z]{3}\.TOTA\.AID\.[A-Z0-9_.-]+)\/?$/i.exec(parsed.pathname)?.[1].toUpperCase()||null;
 }catch{return null;}
}

const titleKey=title=>String(title||'').normalize('NFKD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();

function buildCatalogIndex(catalogs){
 const byUrl=new Map(),bySeries=new Map(),byTitle=new Map();
 function index(map,key,record){
  if(!key)return;
  const matches=map.get(key)||new Map();
  matches.set(record.category+':'+record.id,record);
  map.set(key,matches);
 }
 for(const [category,keys] of Object.entries(fields)){
  for(const raw of catalogs[category]||[]){
   if(!raw.id)continue;
   const record={id:raw.id,category,name:raw.title||raw.name||'',url:raw.rules||raw.url||raw.apply,deadline:raw.deadline||null};
   index(byTitle,titleKey(record.name),record);
   if(['tools','datasets'].includes(category))for(const url of raw.alternateUrls||[])index(byUrl,urlKey(url),record);
   for(const key of keys){
    index(byUrl,urlKey(raw[key]),record);
    if(category==='datasets')index(bySeries,educationAidSeries(raw[key]),record);
   }
  }
 }
 return {byUrl,bySeries,byTitle};
}
function loadCatalogIndex(dir='data'){
 const context={window:{RADAR_PARTS:{}}};
 vm.createContext(context);
 for(const category of Object.keys(fields)){
  const publicName=path.join(dir,'public-opportunities.js');
  const file=category==='opportunities'&&fs.existsSync(publicName)?publicName:path.join(dir,category+'.js');
  if(fs.existsSync(file))vm.runInContext(fs.readFileSync(file,'utf8'),context,{filename:file});
 }
 return buildCatalogIndex(context.window.RADAR_PARTS);
}
function latestYear(value){
 const years=String(value||'').match(/\b20[0-9]{2}\b/g);
 return years?.map(Number).sort((a,b)=>b-a)[0]||null;
}
function findCatalogMatch(index,item,now=new Date()){
 if(item.catalogUrlAmbiguous===true)return null;
 const url=item.url;
 const byUrl=index.byUrl.get(urlKey(url)),bySeries=index.bySeries.get(educationAidSeries(url));
 const candidates=byUrl||bySeries;
 // A shared landing page, application form or resource cannot identify a single record.
 if(!candidates||candidates.size!==1)return null;
 const [record]=candidates.values();
 const reason=byUrl?'exact-public-url':'same-world-bank-series';
 if(record.category==='opportunities'){
  const previousDeadline=record.deadline,observedDeadline=item.structuredEvidence?.deadline||item.deadline;
  const previousYear=latestYear(record.name)||latestYear(previousDeadline);
  const candidateYear=latestYear(item.title);
  const date=value=>/^\d{4}-\d{2}-\d{2}$/.test(String(value||''))?Date.parse(value+'T23:59:59-03:00'):NaN;
  const newerDeadline=date(observedDeadline)>date(previousDeadline)&&date(observedDeadline)>=now.getTime();
  const newerYear=previousYear&&candidateYear>previousYear&&candidateYear>=now.getUTCFullYear();
  if(newerDeadline||newerYear)return {record,reason,editionNeedsReview:true};
 }
 return {record,reason,editionNeedsReview:false};
}

function findCatalogTitles(index,title){
 return [...(index.byTitle.get(titleKey(title))?.values()||[])];
}

module.exports={buildCatalogIndex,loadCatalogIndex,findCatalogMatch,findCatalogTitles,urlKey};
