'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),cp=require('node:child_process'),vm=require('node:vm');
test('newly approved opportunities reach the public catalog without private fields',()=>{
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'radar-public-sync-'));
 try{
  fs.mkdirSync(root+'/data');fs.mkdirSync(root+'/intake');
  for(const key of ['opportunities','public-opportunities','datasets','tools','changelog'])fs.writeFileSync(root+'/data/'+key+'.js','window.RADAR_PARTS.'+(key==='public-opportunities'?'opportunities':key)+'=[];');
  const record={id:'bolsa-example',title:'Bolsa de jornalismo investigativo',org:'Fundação Exemplo',summary:'Bolsa de apoio para jornalistas desenvolverem projetos de investigação de interesse público com acompanhamento editorial.',type:'Bolsa',scope:'Jornalistas profissionais de todos os países podem se candidatar.',deadline:'2099-12-31',deadlineStatus:'Prazo confirmado na fonte oficial.',eligibility:'parcial',status:'aberta',rules:'https://example.org/bolsa',fit:9,privateNote:'segredo'};
  const review={decision:'approved',reviewedBy:'Editorial QA',reviewedAt:'2026-12-05',officialUrl:record.rules,evidence:'A fonte oficial confirma as regras de participação e o prazo para inscrições.'};
  fs.writeFileSync(root+'/intake/approved-publications.json',JSON.stringify({approved:[{category:'opportunities',record,review}]}));
  const run=()=>JSON.parse(cp.execFileSync(process.execPath,[path.resolve('scripts/publish-approved.js')],{cwd:root,encoding:'utf8'}));
  const first=run();assert.equal(first.published,1,JSON.stringify(first.rejected));
  const ctx={window:{RADAR_PARTS:{}}};vm.createContext(ctx);vm.runInContext(fs.readFileSync(root+'/data/public-opportunities.js','utf8'),ctx);
  const published=ctx.window.RADAR_PARTS.opportunities;assert.equal(published.length,1);assert.equal(published[0].id,record.id);assert.equal(published[0].summary,record.summary);assert.equal(published[0].fit,undefined);assert.equal(published[0].eligibility,undefined);assert.equal(published[0].privateNote,undefined);
  assert.equal(run().published,0);
  fs.writeFileSync(root+'/data/public-opportunities.js','window.RADAR_PARTS.opportunities=[];');
  assert.equal(run().published,0);
  const restored={window:{RADAR_PARTS:{}}};vm.createContext(restored);vm.runInContext(fs.readFileSync(root+'/data/public-opportunities.js','utf8'),restored);
  assert.equal(restored.window.RADAR_PARTS.opportunities.length,1);
  assert.equal(restored.window.RADAR_PARTS.opportunities[0].id,record.id);
  assert.equal(restored.window.RADAR_PARTS.opportunities[0].fit,undefined);
  assert.equal(restored.window.RADAR_PARTS.opportunities[0].privateNote,undefined);
 }finally{fs.rmSync(root,{recursive:true,force:true})}
});
