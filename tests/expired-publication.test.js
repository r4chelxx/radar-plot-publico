'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),cp=require('node:child_process'),vm=require('node:vm');

test('publisher archives expired calls with mixed catalog indentation and no new approvals',()=>{
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'radar-expired-publication-'));
 try{
  fs.mkdirSync(path.join(root,'data'));fs.mkdirSync(path.join(root,'intake'));
  const old=id=>({id,title:'Journalism Fellowship',org:'Foundation',summary:'Training for reporters.',scope:'Journalists worldwide',deadline:'2020-01-01',deadlineStatus:'Prazo confirmado na fonte oficial.',status:'aberta',rules:'https://example.org/'+id});
  const first=old('first'),second=old('second');
  const mixed='window.RADAR_PARTS=window.RADAR_PARTS||{};\nwindow.RADAR_PARTS.opportunities=[\n'+JSON.stringify(first,null,2)+',\n  '+JSON.stringify(second,null,2).replace(/\n/g,'\n  ')+'\n];';
  fs.writeFileSync(path.join(root,'data/opportunities.js'),mixed);
  fs.writeFileSync(path.join(root,'data/public-opportunities.js'),'window.RADAR_PARTS.opportunities='+JSON.stringify([first,second])+';');
  for(const name of ['datasets','tools','changelog','sources'])fs.writeFileSync(path.join(root,'data',name+'.js'),'window.RADAR_PARTS.'+name+'=[];');
  fs.writeFileSync(path.join(root,'intake/approved-publications.json'),'{"approved":[]}');
  const run=JSON.parse(cp.execFileSync(process.execPath,[path.resolve('scripts/publish-approved.js')],{cwd:root,encoding:'utf8'}));
  assert.equal(run.archived,2);
  for(const name of ['opportunities','public-opportunities']){
   const context={window:{RADAR_PARTS:{}}};vm.createContext(context);
   vm.runInContext(fs.readFileSync(path.join(root,'data',name+'.js'),'utf8'),context);
   assert.deepEqual(Array.from(context.window.RADAR_PARTS.opportunities,x=>x.status),['encerrada','encerrada']);
  }
 }finally{fs.rmSync(root,{recursive:true,force:true})}
});
