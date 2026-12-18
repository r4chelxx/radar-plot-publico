#!/usr/bin/env node
'use strict';
const fs=require('node:fs'),os=require('node:os'),path=require('node:path'),cp=require('node:child_process');
const {canonical}=require('./lead-identity');

function removeNeedsReviewTranslations(approved){
 const kept=[],removed=[];
 for(const item of approved||[])(item?.translation?.status==='needs_review'?removed:kept).push(item);
 return {approved:kept,removed};
}
function removeExplicitEditorialRejections(approved,decisions){
 const rejected=new Set();
 for(const decision of decisions||[]){
  if(decision?.status!=='rejected')continue;
  for(const value of [decision.url,decision.officialUrl])if(value){try{rejected.add(canonical(value))}catch{}}
 }
 const kept=[],removed=[];
 for(const item of approved||[]){
  const record=item?.record||{};
  const urls=[record.url,record.rules,record.apply,item?.review?.officialUrl,item?.officialUrl].filter(Boolean);
  const isRejected=urls.some(value=>{try{return rejected.has(canonical(value))}catch{return false}});
  (isRejected?removed:kept).push(item);
 }
 return {approved:kept,removed};
}
function filterRejected(manifestPath,baseDir=process.cwd()){
 const absolute=path.resolve(baseDir,manifestPath),manifest=JSON.parse(fs.readFileSync(absolute,'utf8'));
 if(!Array.isArray(manifest.approved))throw Error('Approval manifest requires approved[]');
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'radar-filter-approvals-'));
 try{
  fs.mkdirSync(path.join(root,'data'));fs.mkdirSync(path.join(root,'intake'));
  for(const part of ['opportunities','public-opportunities','datasets','sources','tools','changelog']){
   const source=path.join(baseDir,'data',part+'.js');
   if(fs.existsSync(source))fs.copyFileSync(source,path.join(root,'data',part+'.js'));
  }
  const aliases='intake/publication-aliases.json';
  if(fs.existsSync(path.join(baseDir,aliases)))fs.copyFileSync(path.join(baseDir,aliases),path.join(root,aliases));
  const copy=path.join(root,'intake/approved-publications.json');
  fs.writeFileSync(copy,JSON.stringify(manifest));
  const publisher=path.join(baseDir,'scripts/publish-approved.js');
  const output=cp.execFileSync(process.execPath,[publisher],{cwd:root,encoding:'utf8'});
  const dryRun=JSON.parse(output),keys=new Set((dryRun.rejected||[]).map(x=>(x.category||'')+':'+(x.id||'')));
  const original=manifest.approved.slice(),before=original.length;
  const translation=removeNeedsReviewTranslations(original);
  manifest.approved=translation.approved.filter(x=>!keys.has((x.category||'')+':'+(x.record?.id||'')));
  const decisionsPath=path.join(baseDir,'intake/historical-decisions.json');
  const decisions=fs.existsSync(decisionsPath)?JSON.parse(fs.readFileSync(decisionsPath,'utf8')).decisions||[]:[];
  const editorial=removeExplicitEditorialRejections(manifest.approved,decisions);
  manifest.approved=editorial.approved;
  const result={removed:before-manifest.approved.length,remaining:manifest.approved.length,rejected:[...(dryRun.rejected||[]),...translation.removed.map(x=>({category:x.category,id:x.record?.id||x.recordDraft?.id||x.id,reason:'translation requires editorial review'+(x.translation?.field?' for '+x.translation.field:'')+': '+(x.translation?.reason||'not stated')})),...editorial.removed.map(x=>({category:x.category,id:x.record?.id,reason:'explicit editorial rejection by canonical URL'}))]};
  // Persist the full rejected record and proof before replacing the manifest.
  // A filtered item is not lost simply because text needs translation or review.
  if(result.removed){
   const reasons=new Map(result.rejected.map(x=>[(x.category||'')+':'+(x.id||''),x.reason]));
   const kept=new Set(manifest.approved.map(x=>(x.category||'')+':'+(x.record?.id||'')));
   const reviewPath=absolute+'.review-needed.json';
   const previous=fs.existsSync(reviewPath)?JSON.parse(fs.readFileSync(reviewPath,'utf8')):{records:[]};
   const records=Array.isArray(previous.records)?previous.records:[];
   for(const entry of original){const key=(entry.category||'')+':'+(entry.record?.id||'');if(kept.has(key))continue;
    records.push({reason:reasons.get(key)||'needs editorial review',retainedAt:new Date().toISOString(),entry});}
   const temp=reviewPath+'.tmp';fs.writeFileSync(temp,JSON.stringify({schemaVersion:1,records},null,2)+'\n');fs.renameSync(temp,reviewPath);
  }
  fs.writeFileSync(absolute,JSON.stringify(manifest,null,2)+'\n');
  console.log(JSON.stringify(result));
  return result;
 }finally{fs.rmSync(root,{recursive:true,force:true})}
}
if(require.main===module)filterRejected(process.argv[2]||'intake/approved-publications-next.json');
module.exports={filterRejected,removeExplicitEditorialRejections,removeNeedsReviewTranslations};

