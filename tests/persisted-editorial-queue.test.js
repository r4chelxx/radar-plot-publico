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


test('daily persistence uses the source revision in a separate state worktree',()=>{
 const yaml=fs.readFileSync(path.resolve('.github/workflows/unified-web-intake.yml'),'utf8');
 const step=yaml.split('      - name: Persist candidates on radar-state branch')[1]?.split('      - name: Reload current persisted editorial queue')[0]||'';
 assert.match(step,/git worktree add --detach "\$state_dir" FETCH_HEAD/);
 assert.match(step,/cd "\$state_dir"/);
 for(const script of ['merge-editorial-queue','audit-editorial-queue','review-editorial-evidence','build-editorial-record-drafts','validate-editorial-record-drafts']){
  assert(step.includes('node "$main_dir/scripts/'+script+'.js"'));
 }
 assert.doesNotMatch(step,/cp scripts\//);
 assert.doesNotMatch(step,/git switch/);
 assert.match(step,/push origin HEAD:refs\/heads\/radar-state/);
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
