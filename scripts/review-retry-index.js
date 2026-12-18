#!/usr/bin/env node
'use strict';
// Public state holds only URL identity hashes, category and time.
// It never stores newsletter text, complete records, URLs or query parameters.
const fs=require('node:fs');
const {identity}=require('./lead-identity');
const categories=new Set(['opportunities','datasets','tools']);
function retryKind(reason){
 const text=String(reason||'');
 if(/explicit editorial rejection|not a software product|not a named product|directory or index|already published|deadline has passed|not an individual call/i.test(text))return null;
 if(/^source-access:/.test(text))return 'evidence';
 if(/translat|tradu[çc]/i.test(text))return 'translation';
 if(/^(?:source-proof-incomplete|category-evidence-checks|education-aid-targets-only|tool-access-evidence|tool-url-or-description|publication-url-mismatch)$/.test(text))return 'evidence';
 if(/incomplete draft fields|stale draft evidence|invalid draft organization|missing item-level editorial verification|must describe a confirmed product function|must record access, license or availability|requires official access documentation|deadline state is not evidenced by the primary source/i.test(text))return 'evidence';
 return null;
}

function collect(retained,previous={schemaVersion:1,items:[]},now=new Date(),queue=[]){
 if(previous.schemaVersion!==1||!Array.isArray(previous.items))throw Error('Invalid retry index');
 const terminal=new Set(['published','duplicate','rejected','archived']);
 const resolved=new Set(queue.filter(item=>terminal.has(item.status)).map(item=>item.id));
 const items=new Map(previous.items.filter(x=>!resolved.has(x.id)).map(x=>[x.id,x]));
 const removedResolved=previous.items.length-items.size;
 let matched=0,unmatched=0;
 for(const row of retained.records||[]){
  const kind=retryKind(row.reason);if(!kind)continue;
  const entry=row.entry||{},r=entry.record||{},category=entry.category;
  if(!categories.has(category)){unmatched++;continue;}
  let found=false;
  for(const value of [entry.source?.discoveryUrl,entry.review?.discoveryUrl,r.discoveryUrl,r.url,r.rules,r.apply,entry.officialUrl,entry.review?.officialUrl]){
   if(!value)continue;
   try{const {id}=identity(value),old=items.get(id);if(resolved.has(id))continue;items.set(id,{id,category,firstSeen:old?.firstSeen||now.toISOString(),lastSeen:now.toISOString(),kinds:[...new Set([...(old?.kinds||[]),kind])].sort()});found=true}catch{}
  }
  if(found)matched++;else unmatched++;
 }
 return {index:{schemaVersion:1,items:[...items.values()]},matched,unmatched,removedResolved};
}
function validate(index){if(index.schemaVersion!==1||!Array.isArray(index.items))throw Error('Invalid retry index');for(const x of index.items){if(!/^[a-f0-9]{64}$/.test(x.id)||!categories.has(x.category)||Object.keys(x).some(k=>!['id','category','firstSeen','lastSeen','kinds'].includes(k)))throw Error('Unsafe retry item');if(x.kinds&&(!Array.isArray(x.kinds)||x.kinds.some(k=>!['translation','evidence'].includes(k))))throw Error('Invalid retry kind');}return index;}
if(require.main===module){
 const [before,retained,out,queuePath]=process.argv.slice(2);if(!before||!retained||!out)throw Error('Usage: review-retry-index.js CURRENT RETAINED OUTPUT');
 const current=fs.existsSync(before)?JSON.parse(fs.readFileSync(before,'utf8')):{schemaVersion:1,items:[]};
 const rows=fs.existsSync(retained)?JSON.parse(fs.readFileSync(retained,'utf8')):{records:[]};
 const queue=queuePath&&fs.existsSync(queuePath)?JSON.parse(fs.readFileSync(queuePath,'utf8')).candidates||[]:[];
 const result=collect(rows,validate(current),new Date(),queue);validate(result.index);fs.writeFileSync(out,JSON.stringify(result.index,null,2)+'\n');
 console.log(JSON.stringify({total:result.index.items.length,matched:result.matched,unmatched:result.unmatched,removedResolved:result.removedResolved}));
}
module.exports={collect,validate,retryKind};
