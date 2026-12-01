'use strict';
const fs=require('node:fs'),vm=require('node:vm');
const PRIVATE_FIELDS=new Set(['fit','eligibility','story','investigation','user_id','owner_id','privateNote']);
function loadRecords(file,key='opportunities'){
 const context={window:{RADAR_PARTS:{}}};vm.createContext(context);
 vm.runInContext(fs.readFileSync(file,'utf8'),context,{filename:file});
 const records=context.window.RADAR_PARTS?.[key];
 if(!Array.isArray(records))throw Error('Missing '+key+' catalog in '+file);
 return JSON.parse(JSON.stringify(records));
}
function sanitizeOpportunity(record){
 const clean={...record};
 for(const field of PRIVATE_FIELDS)delete clean[field];
 return clean;
}
function projectPublicOpportunities(sourceRecords,publicRecords,changedIds=[],removedIds=[]){
 if(!Array.isArray(sourceRecords)||!Array.isArray(publicRecords))throw Error('Opportunity catalogs must be arrays');
 const sourceById=new Map(sourceRecords.map(record=>[String(record.id),record]));
 const result=[...publicRecords],indexById=new Map(result.map((record,index)=>[String(record.id),index]));
 for(const id of removedIds){const index=indexById.get(String(id));if(index!==undefined){result.splice(index,1);indexById.clear();result.forEach((record,i)=>indexById.set(String(record.id),i));}}
 for(const id of changedIds){
  const record=sourceById.get(String(id));if(!record)throw Error('Changed opportunity is missing from source catalog: '+id);
  const projected=sanitizeOpportunity(record),index=indexById.get(String(id));
  if(index===undefined){indexById.set(String(id),result.length);result.push(projected)}else result[index]=projected;
 }
 const ids=result.map(record=>String(record.id));
 if(new Set(ids).size!==ids.length)throw Error('Public opportunity catalog contains duplicate ids');
 for(const record of result)for(const field of PRIVATE_FIELDS)if(Object.prototype.hasOwnProperty.call(record,field))throw Error('Private field leaked to public catalog: '+field);
 return result;
}
function writePublicOpportunities(file,records){
 fs.writeFileSync(file,'window.RADAR_PARTS=window.RADAR_PARTS||{};\\nwindow.RADAR_PARTS.opportunities='+JSON.stringify(records,null,2)+';\\n');
}
module.exports={PRIVATE_FIELDS,loadRecords,sanitizeOpportunity,projectPublicOpportunities,writePublicOpportunities};
