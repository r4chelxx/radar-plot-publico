const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),cp=require('node:child_process');
const script=path.resolve('scripts/load-persisted-editorial-queue.js');
test('loads valid persisted queue with provenance',()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'radar-queue-'));
 try{
  const input=path.join(dir,'in.json'),out=path.join(dir,'out.json');
  fs.writeFileSync(input,JSON.stringify({schemaVersion:1,updatedAt:'2026-10-29T12:00:00Z',candidates:[{id:'a',status:'pending'}]}));
  cp.execFileSync(process.execPath,[script,input,out]);
  const result=JSON.parse(fs.readFileSync(out));
  assert.equal(result.source,'radar-state');assert.equal(result.candidates.length,1);
 }finally{fs.rmSync(dir,{recursive:true,force:true})}
});
test('missing persisted queue is flagged unavailable, not mistaken for empty',()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'radar-queue-'));
 try{
  const out=path.join(dir,'out.json');
  cp.execFileSync(process.execPath,[script,path.join(dir,'missing.json'),out]);
  assert.equal(JSON.parse(fs.readFileSync(out)).source,'unavailable');
 }finally{fs.rmSync(dir,{recursive:true,force:true})}
});

test('daily workflow reloads the confirmed remote queue rather than the main checkout',()=>{
 const yaml=fs.readFileSync(path.resolve('.github/workflows/unified-web-intake.yml'),'utf8');
 const step=yaml.split('      - name: Reload current persisted editorial queue for reporting')[1]?.split('      - name: Summarize collector reliability')[0]||'';
 assert.match(step,/git fetch --depth=1 origin radar-state/);
 assert.match(step,/git show FETCH_HEAD:intake\/editorial-queue\.json/);
 assert.doesNotMatch(step,/node scripts\/load-persisted-editorial-queue\.js intake\/editorial-queue\.json/);
});


test('daily persistence copies every local dependency of its temporary review scripts',()=>{
 const yaml=fs.readFileSync(path.resolve('.github/workflows/unified-web-intake.yml'),'utf8');
 const step=yaml.split('      - name: Persist candidates on radar-state branch')[1]?.split('      - name: Reload current persisted editorial queue')[0]||'';
 for(const script of ['lead-identity','lead-category','editorial-page-evidence','html-scripts','editorial-text','structured-lead-metadata','tool-publication-evidence']){
  assert.match(step,new RegExp('cp scripts/'+script+'\\.js /tmp/'+script+'\\.js'));
 }
});


test('unified intake runs on schedule or manual dispatch, not on code push',()=>{
 const yaml=fs.readFileSync(path.resolve('.github/workflows/unified-web-intake.yml'),'utf8');
 const nl=String.fromCharCode(10);
 assert.equal(yaml.includes(nl+'  push:'+nl),false);
 assert.equal(yaml.includes(nl+'  workflow_dispatch:'+nl),true);
 assert.equal(yaml.includes(nl+'  schedule:'+nl),true);
});

test('the workflow passes newly discovered public leads to the actual inspection selector',()=>{
 const vm=require('node:vm');
 const {selectBacklog}=require('../scripts/select-historical-backlog');
 const yaml=fs.readFileSync(path.resolve('.github/workflows/unified-web-intake.yml'),'utf8');
 const step=yaml.split('      - name: Inspect rotating editorial backlog')[1].split('      - name: Prepare editorial review sample')[0];
 const js=step.split("node - <<'NODE'\n")[1].split('\n          NODE')[0];
 const lead={url:'https://example.org/call',title:'Journalism Fellowship',category:'opportunities',classification:'needs-editorial-review'};
 let triage;
 vm.runInNewContext(js,{require:()=>({
  readFileSync:()=>JSON.stringify({review:[lead,{...lead,classification:'catalog-match'}]}),
  writeFileSync:(_,body)=>{triage=JSON.parse(body);}
 }),console:{log(){}}});
 const {selected}=selectBacklog(null,triage.leads,40);
 assert.equal(selected.length,1);
 assert.equal(selected[0].url,lead.url);
 assert.equal(selected[0].origin,'new');
});
