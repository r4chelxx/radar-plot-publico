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

test('verified corrections update the existing public ficha and reject conflicting edits',()=>{
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'radar-correction-'));
 const file='intake/approved-publications.json';
 const mockPath=path.join(root,'fetch.cjs');
 const previous={
  id:'bolsa-revisao',title:'Bolsa de reportagem local',org:'Fundação Exemplo',
  summary:'A bolsa financia reportagens locais produzidas por equipes independentes e oferece acompanhamento editorial.',
  type:'Bolsa',scope:'Jornalistas de redações locais podem concorrer com uma proposta de investigação.',
  deadline:'2099-02-01',deadlineStatus:'Prazo confirmado na fonte oficial.',status:'aberta',
  rules:'https://example.org/bolsa-antiga',eligibility:'parcial',fit:9,privateNote:'simulação'
 };
 const {eligibility,fit,privateNote,...publicRecord}=previous;
 const stale={...publicRecord,scope:'Requisito registrado anteriormente no catálogo público.'};
 const record={...previous,title:'Bolsa de reportagem investigativa local',
  scope:'Jornalistas independentes e equipes de redações locais podem concorrer com propostas de investigação.',
  deadline:'2099-02-02',rules:'https://example.org/bolsa-atual'};
 const entry={category:'opportunities',record,review:{decision:'approved',reviewedBy:'Editorial QA',
  reviewedAt:'2026-12-18',officialUrl:record.rules,
  evidence:'O regulamento oficial confirma o nome da bolsa, o público, o endereço da ficha e o prazo corrigido.',
  correction:{previous:{title:previous.title,scope:previous.scope,deadline:previous.deadline,rules:previous.rules},
   previousPublic:{scope:stale.scope}}}};
 const write=(file,key,items)=>fs.writeFileSync(path.join(root,'data',file+'.js'),
  'window.RADAR_PARTS.'+key+'='+JSON.stringify(items)+';');
 const read=(file,key)=>{
  const ctx={window:{RADAR_PARTS:{}}};
  vm.runInNewContext(fs.readFileSync(path.join(root,'data',file+'.js'),'utf8'),ctx);
  return JSON.parse(JSON.stringify(ctx.window.RADAR_PARTS[key]));
 };
 const run=(script,...args)=>JSON.parse(cp.execFileSync(process.execPath,[path.resolve('scripts',script),...args],
  {cwd:root,encoding:'utf8',stdio:['ignore','pipe','pipe']}));
 const verify=()=>cp.execFileSync(process.execPath,['--require',mockPath,path.resolve('scripts/verify-published-records.js')],
  {cwd:root,env:{...process.env,RADAR_DEPLOY_RETRIES:'1'},encoding:'utf8',stdio:['ignore','pipe','pipe']});
 try{
  fs.mkdirSync(path.join(root,'data'));fs.mkdirSync(path.join(root,'intake'));
  for(const key of ['tools','datasets','changelog'])write(key,key,[]);
  write('opportunities','opportunities',[previous]);
  write('public-opportunities','opportunities',[{...stale,scope:'Outra revisão mais recente.'}]);
  fs.writeFileSync(path.join(root,file),JSON.stringify({approved:[entry]}));
  fs.writeFileSync(mockPath,"global.fetch=async()=>({ok:true,text:async()=>require('node:fs').readFileSync('data/public-opportunities.js','utf8')});");
  const conflicting=run('publish-approved.js');
  assert.match(conflicting.rejected[0].reason,/conflicts with public scope/);
  assert.equal(conflicting.corrected,0);
  assert.deepEqual(read('opportunities','opportunities'),[previous]);
  assert.throws(verify,/outdated:bolsa-revisao/);

  write('public-opportunities','opportunities',[stale]);
  const corrected=run('publish-approved.js');
  assert.deepEqual(corrected.rejected,[]);
  assert.equal(corrected.published,0);
  assert.equal(corrected.corrected,1);
  assert.deepEqual(read('opportunities','opportunities'),[record]);
  assert.deepEqual(read('public-opportunities','opportunities'),
   [{...publicRecord,title:record.title,scope:record.scope,deadline:record.deadline,rules:record.rules}]);
  assert.equal(read('changelog','changelog')[0].type,'retificacao-oportunidade');
  assert.equal(run('record-published-approvals.js',file).catalogVerified,1);
  assert.match(verify(),/contains all approved records/);
  const repeated=run('publish-approved.js');
  assert.equal(repeated.corrected,0);
  assert.equal(repeated.published,0);
  assert.deepEqual(repeated.rejected,[]);
  assert.equal(read('changelog','changelog').length,1);
 }finally{fs.rmSync(root,{recursive:true,force:true})}
});
