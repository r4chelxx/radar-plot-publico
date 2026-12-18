#!/usr/bin/env node
'use strict';
// Only anonymous counts may be uploaded from public workflows. Raw review
// records can contain newsletter text and remain confined to the runner.
const fs=require('node:fs');
function summarize(input){
 const counts={};
 for(const row of input.records||[]){
  const category=['opportunities','datasets','tools'].includes(row.entry?.category)?row.entry.category:'other';
  const reason=/^source-access:/.test(String(row.reason||''))?'source_access':/translat|tradu[çc]/i.test(String(row.reason||''))?'translation':/explicit editorial rejection/i.test(String(row.reason||''))?'editorial_rejection':/stale draft evidence/i.test(String(row.reason||''))?'stale_source':/incomplete draft fields/i.test(String(row.reason||''))?'missing_fields':/invalid draft organization/i.test(String(row.reason||''))?'organization_evidence':'other_review';
  const key=category+':'+reason;counts[key]=(counts[key]||0)+1;
 }
 return {schemaVersion:1,total:Object.values(counts).reduce((a,b)=>a+b,0),counts};
}
if(require.main===module){const [input,output]=process.argv.slice(2);if(!input||!output)throw Error('Input and output are required');if(fs.existsSync(input))fs.writeFileSync(output,JSON.stringify(summarize(JSON.parse(fs.readFileSync(input,'utf8'))),null,2)+'\n');}
module.exports={summarize};
