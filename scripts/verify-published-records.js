#!/usr/bin/env node
// Confirm approved records are actually served by the deployed public catalog.
const fs=require('node:fs');
const {parsePublicArray}=require('./check-publication');
const {correctionValues,matchesCorrection}=require('./opportunity-correction');
const base=process.env.RADAR_PUBLIC_URL||'https://r4chelxx.github.io/radar-plot-publico/';
const approved=JSON.parse(fs.readFileSync(process.env.RADAR_APPROVED_MANIFEST||'intake/approved-publications.json','utf8')).approved||[];
const aliasPath='intake/publication-aliases.json';
const aliases=fs.existsSync(aliasPath)?JSON.parse(fs.readFileSync(aliasPath,'utf8')).aliases||[]:[];
const resourceAliases=['tools','datasets'].flatMap(category=>parsePublicArray(fs.readFileSync('data/'+category+'.js','utf8'),category).flatMap(record=>(record.aliases||[]).map(id=>({id,primaryId:record.id,category}))));
const allAliases=[...aliases,...resourceAliases];
const aliasKey=(category,id)=>category+':'+id;
const aliasById=new Map(allAliases.map(x=>[aliasKey(x.category,x.id),x]));
const expected=approved.filter(x=>x.record?.id&&!aliasById.has(aliasKey(x.category,x.record.id))).map(x=>({id:x.record.id,category:x.category,correction:correctionValues(x),...(x.category==='opportunities'&&x.review?.renewal?{renewedDeadline:x.record.deadline}: {})}));
// The publisher writes this report during this run; aliases must be absent and their
// registered primary records present. Never waive an arbitrary missing approval.
for(const alias of aliases){
 if(alias.category!=='opportunities'||!alias.id||!alias.primaryId||alias.id===alias.primaryId)throw Error('Invalid publication alias');
 // The primary can predate this run; verify it in the deployed catalog even
 // when it is no longer part of the current approval manifest.
 expected.push({id:alias.primaryId,category:alias.category});
}
for(const alias of resourceAliases)expected.push({id:alias.primaryId,category:alias.category});
const retries=Math.min(12,Math.max(1,Number(process.env.RADAR_DEPLOY_RETRIES||8)));
const delay=Math.min(30000,Math.max(1000,Number(process.env.RADAR_DEPLOY_DELAY_MS||15000)));
const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms));
(async()=>{
 let missing=[];
 for(let i=1;i<=retries;i++){
  missing=[];
  for(const category of new Set(expected.map(x=>x.category))){
   const response=await fetch(new URL('data/'+(category==='opportunities'?'public-opportunities':category)+'.js?audit='+Date.now(),base),{headers:{'cache-control':'no-cache'},signal:AbortSignal.timeout(15000)});
   if(!response.ok)throw Error('Public '+category+' returned HTTP '+response.status);
   const deployed=new Map(parsePublicArray(await response.text(),category).map(record=>[record.id,record]));
   for(const record of expected.filter(x=>x.category===category)){
    const alias=aliasById.get(aliasKey(category,record.id));
    const actual=deployed.get(alias?.primaryId||record.id);
    if(!actual)missing.push(record.id);
    else if((record.renewedDeadline||record.correction)&&
     ((record.renewedDeadline&&actual.deadline!==record.renewedDeadline)||!matchesCorrection(actual,record.correction)))missing.push('outdated:'+record.id);
   }
   for(const alias of allAliases.filter(x=>x.category===category)){
    if(deployed.has(alias.id))missing.push('duplicate:'+alias.id);
    if(['tools','datasets'].includes(category)&&!deployed.get(alias.primaryId)?.aliases?.includes(alias.id))missing.push('alias:'+alias.id);
   }
  }
  console.log(JSON.stringify({attempt:i,expected:expected.length,missing}));
  if(!missing.length){console.log('Deployed public catalog contains all approved records');return}
  if(i<retries)await sleep(delay);
 }
 throw Error('Deployed site is missing approved records after '+retries+' checks: '+missing.join(', '));
})().catch(e=>{console.error(e.message);process.exitCode=1});

