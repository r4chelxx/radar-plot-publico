const test=require('node:test'),assert=require('node:assert/strict');
const {mergeApprovedManifests}=require('../scripts/merge-approved-manifests');
test('CLI persists the merged manifest and reports its count',()=>{
 const fs=require('node:fs'),os=require('node:os'),path=require('node:path'),cp=require('node:child_process');
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'radar-manifest-merge-'));
 try{
  const current=path.join(dir,'current.json'),incoming=path.join(dir,'incoming.json'),output=path.join(dir,'merged.json');
  fs.writeFileSync(current,JSON.stringify({approved:[]}));
  fs.writeFileSync(incoming,JSON.stringify({approved:[]}));
  const result=JSON.parse(cp.execFileSync(process.execPath,['scripts/merge-approved-manifests.js',current,incoming,output],{encoding:'utf8'}));
  assert.deepEqual(result,{current:0,incoming:0,merged:0,renewed:0});
  assert.deepEqual(JSON.parse(fs.readFileSync(output)),{approved:[]});
 }finally{fs.rmSync(dir,{recursive:true,force:true})}
});
const entry=(id,url)=>({category:'tools',record:{id,url},review:{decision:'approved',officialUrl:url,evidence:'Fonte oficial verificada com evidência editorial suficiente.'}});
test('preserves concurrent current approvals and adds incoming approval',()=>{
 const r=mergeApprovedManifests({approved:[entry('current','https://a.example/tool')]},{approved:[entry('incoming','https://b.example/tool')]});
 assert.deepEqual(r.approved.map(x=>x.record.id),['current','incoming']);
});
test('is idempotent for an identical incoming approval',()=>{
 const e=entry('same','https://same.example/tool');
 assert.equal(mergeApprovedManifests({approved:[e]},{approved:[e]}).approved.length,1);
});
test('an old title snapshot preserves the current correction but cannot change evidence or facts',()=>{
 const current={...entry('same','https://same.example/tool'),record:{id:'same',url:'https://same.example/tool',name:'Complete official name'}};
 const old={...current,record:{...current.record,name:'Old title...'}};
 assert.equal(mergeApprovedManifests({approved:[current]},{approved:[old]}).approved[0].record.name,'Complete official name');
 assert.throws(()=>mergeApprovedManifests({approved:[current]},{approved:[{...old,review:{...old.review,evidence:'Different evidence'}}]}),/Conflicting/);
 assert.throws(()=>mergeApprovedManifests({approved:[current]},{approved:[{...old,record:{...old.record,url:'https://other.example/'}}]}),/Conflicting/);
});
test('fails on conflicting approval with same official URL',()=>{
 const a=entry('one','https://same.example/tool'),b={...entry('two','https://same.example/tool'),review:{...entry('two','https://same.example/tool').review,evidence:'Conflito'}};
 assert.throws(()=>mergeApprovedManifests({approved:[a]},{approved:[b]}),/Conflicting approved publication entry/);
});

test('drops a cross-ID approval when its official URL is already approved through record fields',()=>{
 const current={category:'opportunities',record:{id:'canonical',rules:'https://taz.de/fellowship/?v=verified'},review:{decision:'approved',evidence:'Official call independently checked.'}};
 const incoming={category:'opportunities',record:{id:'auto-alias',apply:'https://www.taz.de/fellowship/?v=verified#application'},review:{decision:'approved',officialUrl:'https://taz.de/fellowship/?v=verified',evidence:'Official call independently checked.'}};
 const result=mergeApprovedManifests({approved:[current]},{approved:[incoming]});
 assert.deepEqual(result.approved.map(x=>x.record.id),['canonical']);
});

test('the same source may hold distinct verified resources in different categories',()=>{
 const current=entry('software','https://example.org/project');
 const dataset={category:'datasets',record:{id:'table',url:'https://example.org/project'},review:{decision:'approved',officialUrl:'https://example.org/project',evidence:'Dataset verified independently.'}};
 const result=mergeApprovedManifests({approved:[current]},{approved:[dataset]});
 assert.deepEqual(result.approved.map(x=>x.category),['tools','datasets']);
});
