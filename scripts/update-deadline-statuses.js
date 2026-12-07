#!/usr/bin/env node
'use strict';
// Apply only the already-recorded deadline to published statuses. Discovering
// extensions or new application rounds still requires a fresh source review.
const fs=require('node:fs'),vm=require('node:vm');
const day=(date,zone)=>new Intl.DateTimeFormat('en-CA',{timeZone:zone,year:'numeric',month:'2-digit',day:'2-digit'}).format(date);
function validDate(value){if(!/^\d{4}-\d{2}-\d{2}$/.test(value||''))return false;const d=new Date(value+'T00:00:00Z');return !Number.isNaN(d.valueOf())&&d.toISOString().slice(0,10)===value;}
function updateStatuses(records,now=new Date()){
 const changed=[];
 const result=records.map(record=>{
  if(record.status!=='aberta'||!validDate(record.deadline))return record;
  const label=String(record.deadlineStatus||'');
  const zone=/(?:pac[ií]fico|pacific)/i.test(label)||/\((?:PT|PST|PDT)\)/.test(label)?'America/Los_Angeles':/(?:Bras[ií]lia|Bahia|hor[aá]rio de Bras[ií]lia)/i.test(label)?'America/Bahia':'Etc/GMT+12';
  if(record.deadline>=day(now,zone))return record;
  changed.push(record.id);return {...record,status:'encerrada'};
 });
 return {records:result,changed};
}
function updateFile(file,now=new Date()){
 const text=fs.readFileSync(file,'utf8'),ctx={window:{RADAR_PARTS:{}}};vm.createContext(ctx);vm.runInContext(text,ctx,{filename:file});
 const source=ctx.window.RADAR_PARTS.opportunities;if(!Array.isArray(source))throw Error('Invalid opportunity catalog '+file);
 const next=updateStatuses(source,now);if(next.changed.length){
  const temp=file+'.deadline-tmp';fs.writeFileSync(temp,'window.RADAR_PARTS=window.RADAR_PARTS||{};\nwindow.RADAR_PARTS.opportunities='+JSON.stringify(next.records,null,2)+';\n');fs.renameSync(temp,file);
 }
 return {file,total:source.length,changed:next.changed};
}
if(require.main===module){const now=new Date(),files=process.argv.slice(2);if(!files.length)throw Error('Provide opportunity catalog files');console.log(JSON.stringify(files.map(file=>updateFile(file,now))));}
module.exports={validDate,updateStatuses,updateFile};
