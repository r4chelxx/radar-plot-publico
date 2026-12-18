#!/usr/bin/env node
'use strict';
// Apply only the already-recorded deadline to published statuses. Discovering
// extensions or new application rounds still requires a fresh source review.
const fs=require('node:fs'),vm=require('node:vm');
const {validDate,deadlinePassed}=require('../data/deadlines');
function updateStatuses(records,now=new Date()){
 const changed=[];
 const result=records.map(record=>{
  if (['encerrada','descartada'].includes(record.status) || !deadlinePassed(record,now)) return record;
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
