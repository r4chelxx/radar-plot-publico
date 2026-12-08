'use strict';
const assert=require('node:assert/strict');
const {translateDrafts}=require('../scripts/translate-editorial-drafts');
(async()=>{
 const endpoint=process.env.RADAR_TRANSLATION_URL;if(!endpoint)throw Error('Translation URL missing');
 const inputs={drafts:[
  {id:'en',category:'tools',recordDraft:{desc:'This tool helps journalists create interactive maps and analyze public data.'}},
  {id:'es',category:'tools',recordDraft:{desc:'Esta herramienta ayuda a periodistas a crear mapas interactivos y analizar datos públicos.'}},
  {id:'pt',category:'tools',recordDraft:{desc:'Esta ferramenta ajuda jornalistas a criar mapas interativos e analisar dados públicos.'}}
 ]};
 const {drafts,summary}=await translateDrafts(inputs,{endpoint,timeout:60000});
 assert.equal(summary.failed,0,JSON.stringify(summary.failures));
 for(const item of drafts.drafts){
  assert.ok(item.recordDraft.desc.length>35,item.id);
  if(item.id!=='pt')assert.notEqual(item.recordDraft.desc,inputs.drafts.find(x=>x.id===item.id).recordDraft.desc,item.id);
 }
 assert.equal(drafts.drafts[2].recordDraft.desc,inputs.drafts[2].recordDraft.desc);
 console.log(JSON.stringify({integration:'ok',translated:summary.translated,unchanged:summary.unchanged}));
})().catch(e=>{console.error(e);process.exitCode=1});
