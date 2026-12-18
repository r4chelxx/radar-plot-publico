#!/usr/bin/env node
'use strict';

const fs=require('node:fs');
const vm=require('node:vm');

const catalogs={
  opportunities:'data/public-opportunities.js',
  tools:'data/tools.js',
  datasets:'data/datasets.js'
};

function publishedApprovals(approved,catalog,aliases=[]){
  const ids=Object.fromEntries(Object.entries(catalogs).map(([category])=>[
    category,new Map((catalog[category]||[]).map(record=>[record.id,record]))
  ]));
  const aliasById=new Map(aliases.map(record=>[record.id,record.primaryId]));
  return approved.filter(entry=>{
    const record=entry.record;
    const match=ids[entry.category]?.get(record?.id);
    if(!match)return entry.category==='opportunities'&&ids.opportunities.has(aliasById.get(record?.id));
    if(entry.review?.renewal&&match.deadline!==record.deadline)return false;
    return true;
  });
}

if(require.main===module){
  const combined=JSON.parse(fs.readFileSync(process.argv[2],'utf8'));
  const context={window:{RADAR_PARTS:{}}};
  vm.createContext(context);
  for(const file of Object.values(catalogs))vm.runInContext(fs.readFileSync(file,'utf8'),context,{filename:file,timeout:2000});
  const aliasPath='intake/publication-aliases.json';
  const aliases=fs.existsSync(aliasPath)?JSON.parse(fs.readFileSync(aliasPath,'utf8')).aliases:[];
  const target='intake/approved-publications.json';
  const current=JSON.parse(fs.readFileSync(target,'utf8'));
  const approved=publishedApprovals(combined.approved,context.window.RADAR_PARTS,aliases);
  if(JSON.stringify(current.approved)!==JSON.stringify(approved)){
    fs.writeFileSync(target,JSON.stringify({...current,approved},null,2)+'\n');
  }
  console.log(JSON.stringify({catalogVerified:approved.length,withoutCatalog:combined.approved.length-approved.length}));
}
module.exports={publishedApprovals};
