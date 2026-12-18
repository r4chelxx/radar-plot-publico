'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),cp=require('node:child_process');
test('run summary counts HTML-fetched pages as accessible inspections',()=>{
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'radar-run-summary-'));
 try{
  fs.mkdirSync(path.join(root,'intake'));
  const write=(name,value)=>fs.writeFileSync(path.join(root,'intake',name),JSON.stringify(value));
  write('source-review.json',{coverage:{},results:[]});
  write('candidate-triage.json',{summary:{}});
  write('editorial-review.json',{counts:{},historyPrioritization:{},candidates:[
   {pageStatus:'html-fetched'},{pageStatus:'html-fetched'},{pageStatus:'fetch-failed'},{pageStatus:'http-error'}
  ]});
  write('lead-history-delta.json',{summary:{stateLoaded:true}});
  write('lead-evidence.json',{archivedRechecks:0});
  write('lead-history-next.json',{leads:{}});
  cp.execFileSync(process.execPath,[path.resolve('scripts/write-run-summary.js')],{cwd:root,encoding:'utf8'});
  const summary=fs.readFileSync(path.join(root,'intake/run-summary.md'),'utf8');
  assert.match(summary,/\| Pistas com página acessível \| 2 \|/);
  assert.match(summary,/\| Pistas sem página acessível confirmada \| 2 \|/);
 }finally{fs.rmSync(root,{recursive:true,force:true})}
});

test('run summary separates new decisions from the cumulative approval manifest',()=>{
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'radar-summary-approval-count-'));
 try{
  fs.mkdirSync(path.join(root,'intake'));
  const write=(name,value)=>fs.writeFileSync(path.join(root,'intake',name),JSON.stringify(value));
  write('source-review.json',{coverage:{},results:[]});
  write('candidate-triage.json',{summary:{}});
  write('editorial-review.json',{counts:{},historyPrioritization:{},candidates:[]});
  write('lead-history-delta.json',{summary:{stateLoaded:true}});
  write('lead-evidence.json',{});
  write('lead-history-next.json',{leads:{}});
  write('auto-editorial-decisions.json',{decisions:[{status:'approved'}]});
  write('approved-publications-next.json',{approved:Array.from({length:145},(_,i)=>({id:i}))});
  cp.execFileSync(process.execPath,[path.resolve('scripts/write-run-summary.js')],{cwd:root});
  const summary=fs.readFileSync(path.join(root,'intake/run-summary.md'),'utf8');
  assert.match(summary,/Aprovações automáticas nesta rodada, antes da publicação \| 1 \|/);
  assert.match(summary,/Registros no manifesto acumulado de aprovação \| 145 \|/);
  assert.doesNotMatch(summary,/Aprovações novas nesta execução/);
 }finally{fs.rmSync(root,{recursive:true,force:true})}
});

test('backlog forecast uses first visits in the last 24 hours and preserves source names',()=>{
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'radar-run-throughput-'));
 try{
  fs.mkdirSync(path.join(root,'intake'));
  const write=(name,value)=>fs.writeFileSync(path.join(root,'intake',name),JSON.stringify(value));
  write('source-review.json',{coverage:{},results:[{name:'Funding Opportunities',accessStatus:'http-error',httpStatus:403}]});
  write('candidate-triage.json',{summary:{}});
  write('editorial-review.json',{counts:{},historyPrioritization:{},candidates:[]});
  write('lead-history-delta.json',{summary:{stateLoaded:true,inspectedHistorical:7}});
  write('lead-evidence.json',{archivedRechecks:0,capacity:{effective:600}});
  write('lead-history-next.json',{leads:Object.fromEntries(Array.from({length:77},(_,i)=>[String(i),{classification:'needs-editorial-review',editorialStatus:'unverified',...(i<7?{lastInspectedAt:new Date().toISOString(),inspectionCount:1}:{})}]))});
  cp.execFileSync(process.execPath,[path.resolve('scripts/write-run-summary.js')],{cwd:root,encoding:'utf8'});
  const summary=fs.readFileSync(path.join(root,'intake/run-summary.md'),'utf8');
  assert.match(summary,/Dias estimados para primeira passagem, sem novas entradas \| 10 \|/);
  assert.match(summary,/baseada em 7 primeiras visitas nas últimas 24 h \(capacidade configurada por execução: 600\)/);
  assert.match(summary,/Funding Opportunities — http-error HTTP 403/);
 }finally{fs.rmSync(root,{recursive:true,force:true})}
});

test('workflow_run on main reports persistence through the separate persist job',()=>{
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'radar-run-summary-workflow-run-'));
 try{
  fs.mkdirSync(path.join(root,'intake'));
  const write=(name,value)=>fs.writeFileSync(path.join(root,'intake',name),JSON.stringify(value));
  write('source-review.json',{coverage:{},results:[]});
  write('candidate-triage.json',{summary:{}});
  write('editorial-review.json',{counts:{},historyPrioritization:{},candidates:[]});
  write('lead-history-delta.json',{summary:{stateLoaded:true}});
  write('lead-evidence.json',{archivedRechecks:0});
  write('lead-history-next.json',{leads:{}});
  cp.execFileSync(process.execPath,[path.resolve('scripts/write-run-summary.js')],{
   cwd:root,encoding:'utf8',
   env:{...process.env,GITHUB_EVENT_NAME:'workflow_run',GITHUB_REF:'refs/heads/main'}
  });
  const summary=fs.readFileSync(path.join(root,'intake/run-summary.md'),'utf8');
  assert.ok(summary.includes('**Persistência:** gravação programada em job separado; confirmar sucesso do job persist.'));
  assert.ok(!summary.includes('**Persistência:** não gravada'));
 }finally{fs.rmSync(root,{recursive:true,force:true})}
});

test('push to main does not claim persistence when the persist job is skipped',()=>{
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'radar-run-summary-push-'));
 try{
  fs.mkdirSync(path.join(root,'intake'));
  const write=(name,value)=>fs.writeFileSync(path.join(root,'intake',name),JSON.stringify(value));
  write('source-review.json',{coverage:{},results:[]});
  write('candidate-triage.json',{summary:{}});
  write('editorial-review.json',{counts:{},historyPrioritization:{},candidates:[]});
  write('lead-history-delta.json',{summary:{stateLoaded:true}});
  write('lead-evidence.json',{archivedRechecks:0});
  write('lead-history-next.json',{leads:{}});
  cp.execFileSync(process.execPath,[path.resolve('scripts/write-run-summary.js')],{
   cwd:root,encoding:'utf8',
   env:{...process.env,GITHUB_EVENT_NAME:'push',GITHUB_REF:'refs/heads/main'}
  });
  const summary=fs.readFileSync(path.join(root,'intake/run-summary.md'),'utf8');
  assert.ok(summary.includes('**Persistência:** não gravada (execução de teste/PR).'));
 }finally{fs.rmSync(root,{recursive:true,force:true})}
});

test('source discovery hands off to one publisher after persistence and reports the manifest separately',()=>{
 const source=fs.readFileSync(path.resolve('.github/workflows/source-discovery.yml'),'utf8');
 const publisher=fs.readFileSync(path.resolve('.github/workflows/editorial-publish.yml'),'utf8');
 assert.doesNotMatch(source,/gh workflow run editorial-publish\.yml|actions: write/);
 assert.doesNotMatch(source,/Resultado de publicação: nenhuma publicação nova/);
 assert.match(source,/persist-pending-source-decisions\.sh/);
 assert.doesNotMatch(source,/contents\/intake\/approved-publications\.json/);
 assert.match(publisher,/record-published-approvals\.js/);
 assert.match(publisher,/workflow_run:\s*workflows: \["Radar source discovery"\]\s*types: \[completed\]\s*branches: \[main\]/);
 assert.match(publisher,/github\.event\.workflow_run\.conclusion == 'success'/);
 assert.match(publisher,/run-id: \$\{\{ github\.event\.workflow_run\.id \}\}/);
});
