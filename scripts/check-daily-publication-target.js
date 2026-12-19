#!/usr/bin/env node
'use strict';
// Verify cumulative public catalog additions for the current Bahia calendar day.
const fs=require('node:fs');
const cp=require('node:child_process');
const vm=require('node:vm');
const {datasetIdentity}=require('../data/dataset-collections');
const {isSoftware}=require('../data/tool-resource-types');
const categories=['opportunities','tools','datasets'];
function parseCatalog(source,key){
 const context={window:{RADAR_PARTS:{}}};
 vm.createContext(context);
 vm.runInContext(source,context);
 return context.window.RADAR_PARTS[key]||[];
}
function addedCounts(before,after){
 return Object.fromEntries(categories.map(category=>{
  const identity=record=>category==='datasets'?datasetIdentity(record):String(record.id);
  const previous=before[category]||[];
  const known=new Set(previous.map(identity));
  const knownIds=new Set(previous.flatMap(record=>[record.id,...(record.aliases||[])]));
  const records=after[category]||[];
  const added=new Set();
  for(const record of category==='tools'?records.filter(isSoftware):records){
   if(known.has(identity(record))||[record.id,...(record.aliases||[])].some(id=>knownIds.has(id)))continue;
   added.add(identity(record));
  }
  return [category,added.size];
 }));
}
function publicationDeficits(counts,minimum=2){
 return Object.fromEntries(categories.map(category=>[
  category,Math.max(0,minimum-(Number(counts[category])||0))
 ]));
}
function targetMet(counts,minimum=2){
 return Object.values(publicationDeficits(counts,minimum)).every(value=>value===0);
}
function bahiaDate(now=new Date()){
 const parts=Object.fromEntries(new Intl.DateTimeFormat('en-US',{timeZone:'America/Bahia',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(now).filter(x=>x.type!=='literal').map(x=>[x.type,x.value]));
 return parts.year+'-'+parts.month+'-'+parts.day;
}
function catalogPath(category){return 'data/'+(category==='opportunities'?'public-opportunities':category)+'.js';}
function loadAt(commit,category){
 const source=cp.execFileSync('git',['show',commit+':'+catalogPath(category)],{encoding:'utf8',maxBuffer:20*1024*1024});
 return parseCatalog(source,category);
}
async function run(){
 const day=process.env.RADAR_BAHIA_DATE||bahiaDate();
 const midnightUtc=new Date(day+'T00:00:00-03:00').toISOString();
 let baseline='';
 try{baseline=cp.execFileSync('git',['rev-list','-1','--before='+midnightUtc,'origin/main'],{encoding:'utf8'}).trim()}catch{}
 if(!baseline)throw Error('Daily publication count is unavailable without the previous public catalog');
 const before=Object.fromEntries(categories.map(category=>[category,loadAt(baseline,category)]));
 const after=Object.fromEntries(categories.map(category=>[category,parseCatalog(fs.readFileSync(catalogPath(category),'utf8'),category)]));
 const counts=addedCounts(before,after);
 const {readDeployed}=require('./check-publication');
 const base=process.env.RADAR_PUBLIC_URL||'https://r4chelxx.github.io/radar-plot-publico/';
 const deployed=await readDeployed(base,day);
 const divergent=Object.entries(deployed.paths).some(([key,path])=>deployed.sources[key]!==fs.readFileSync(path,'utf8'));
 if(divergent||Object.values(deployed.categories).some(category=>category.missing.length)){
  throw Error('Daily publication count unavailable: deployed catalog or changelog differs from the evaluated revision.');
 }
 const automaticIds=Object.fromEntries(categories.map(category=>[
  category,new Set(deployed.categories[category].confirmed.filter(item=>item.origin==='automatica').map(item=>item.id))
 ]));
 const automaticCounts=addedCounts(before,Object.fromEntries(categories.map(category=>[
  category,after[category].filter(record=>automaticIds[category].has(record.id))
 ])));
 const previousDatasetIds=new Set(before.datasets.map(record=>String(record.id)));
 const rawDatasetAdditions=new Set(after.datasets.filter(record=>!previousDatasetIds.has(String(record.id))).map(record=>String(record.id))).size;
 const minimum=Number(process.env.RADAR_DAILY_MINIMUM||2);
 const deficits=publicationDeficits(automaticCounts,minimum);
 const met=targetMet(automaticCounts,minimum);
 const lines=['### Meta diária cumulativa — fuso de Salvador','- Data local: '+day,...categories.map(category=>'- '+category+': '+automaticCounts[category]+' automático(s) no site hoje de '+counts[category]+' registro(s) novo(s) no catálogo · faltam '+deficits[category]),'- Fichas de dados adicionadas: '+rawDatasetAdditions+'; coleções ou bases distintas novas: '+counts.datasets,'- Meta: pelo menos '+minimum+' por categoria','- Resultado: '+(met?'atingida':'não atingida')];
 fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY,lines.join('\n')+'\n');
 fs.appendFileSync(process.env.GITHUB_OUTPUT,'target_met='+met+'\ncounts='+JSON.stringify(automaticCounts)+'\ndate='+day+'\n');
 console.log(JSON.stringify({date:day,counts,automaticCounts,deficits,targetMet:met,baseline:baseline||null}));
 return {date:day,counts,automaticCounts,deficits,targetMet:met};
}
module.exports={addedCounts,targetMet,bahiaDate,parseCatalog,publicationDeficits};
if(require.main===module)run().catch(error=>{console.error(error.message);process.exitCode=1;});
