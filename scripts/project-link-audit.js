'use strict';

const fs=require('node:fs');
const vm=require('node:vm');

const fields={opportunities:'rules',datasets:'url',tools:'url'};
const allowed=new Set(['ok','blocked','network','server','suspect','broken','warning']);

function projectLinkAudit(audit,catalog){
 if(!Array.isArray(audit.results)||!Number.isFinite(Date.parse(audit.checkedAt)))throw Error('Invalid link audit report');
 const checkedAt=new Intl.DateTimeFormat('en-CA',{timeZone:'America/Bahia',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date(audit.checkedAt));
 const byUrl=new Map(audit.results.map(result=>[result.url,result]));
 const links={};
 for(const [category,field] of Object.entries(fields)){
  links[category]=Object.fromEntries((catalog[category]||[]).flatMap(record=>{
   const url=record[field];
   const result=byUrl.get(url);
   if(!result||!allowed.has(result.class))return [];
   return [[record.id,[url,result.class,result.persistent===true]]];
  }));
 }
 return {checkedAt,links};
}

function readPublicCatalog(){
 const context={window:{RADAR_PARTS:{}}};
 vm.createContext(context);
 for(const part of ['public-opportunities','datasets','tools']){
  const file='data/'+part+'.js';
  vm.runInContext(fs.readFileSync(file,'utf8'),context,{filename:file,timeout:2000});
 }
 return context.window.RADAR_PARTS;
}
if(require.main===module){
 const report=JSON.parse(fs.readFileSync(process.argv[2]||'audit/link-audit-latest.json','utf8'));
 const projection=projectLinkAudit(report,readPublicCatalog());
 const file='data/public-link-status.js';
 fs.writeFileSync(file,'window.RADAR_LINK_STATUS='+JSON.stringify(projection)+';\n');
 console.log(JSON.stringify({checkedAt:projection.checkedAt,links:Object.fromEntries(Object.entries(projection.links).map(([category,results])=>[category,Object.keys(results).length]))}));
}

module.exports={projectLinkAudit};
