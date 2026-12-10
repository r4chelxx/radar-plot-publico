'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),cp=require('node:child_process'),vm=require('node:vm');
const {buildAutomaticPublications}=require('../scripts/build-automated-publications');
const {mergeApprovedManifests}=require('../scripts/merge-approved-manifests');
const url='https://example.org/fellowship',at=new Date().toISOString();
const prior={id:'fellowship',title:'Journalism Fellowship 2098',org:'Foundation',summary:'A fellowship for investigative reporting.',type:'Fellowship',scope:'Journalists worldwide may apply.',deadline:'2098-10-01',deadlineStatus:'Prazo confirmado na fonte oficial.',eligibility:'parcial',status:'encerrada',rules:url,apply:url};
const next={...prior,id:'new-discovery-id',title:'Journalism Fellowship 2099',summary:'A new fellowship edition supports investigative reporters with funding and editorial mentoring for a year.',deadline:'2099-10-01',status:'aberta'};
const excerpt='Applications for Journalism Fellowship 2099 are open to journalists worldwide. Deadline October 1, 2099; eligibility and funding are documented on the official call.';
const draft={category:'opportunities',status:'draft_only',publicationReady:false,reviewDecision:'evidence_complete_for_record_draft',source:{url,httpStatus:200,contentType:'text/html',checkedAt:at},missingFields:[],evidence:{sourceExcerpt:excerpt,checks:{callSignal:true,eligibility:true,deadline:next.deadline}},recordDraft:next};
const oldApproval={category:'opportunities',record:prior,review:{decision:'approved',reviewedBy:'Editorial QA',reviewedAt:'2026-01-01',officialUrl:url,evidence:'The official source confirmed the earlier fellowship edition.'}};
function catalog(file,records,part=file){return 'window.RADAR_PARTS=window.RADAR_PARTS||{};window.RADAR_PARTS.'+part+'='+JSON.stringify(records)+';'}
function readCatalog(root,file,part=file){const context={window:{RADAR_PARTS:{}}};vm.createContext(context);vm.runInContext(fs.readFileSync(path.join(root,'data',file+'.js'),'utf8'),context);return context.window.RADAR_PARTS[part]}
test('a verified later deadline updates the same public record and changelog without a new inclusion',()=>{
 const built=buildAutomaticPublications({drafts:[structuredClone(draft)]},{approved:[oldApproval]},new Date(at),[prior]);
 assert.equal(built.summary.renewedOpportunities,1);
 assert.equal(built.summary.byCategory.opportunities,0);
 assert.equal(built.manifest.approved.length,1);
 const renewal=built.manifest.approved[0];assert.equal(renewal.record.id,prior.id);
 const merged=mergeApprovedManifests({approved:[oldApproval]},built.manifest);
 assert.equal(merged.approved.length,1);assert.equal(merged.approved[0].record.deadline,next.deadline);
 assert.deepEqual(mergeApprovedManifests(merged,built.manifest),merged);
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'radar-renewal-'));
 try{
  fs.mkdirSync(path.join(root,'data'));fs.mkdirSync(path.join(root,'intake'));
  for(const file of ['opportunities','public-opportunities','datasets','tools','changelog'])fs.writeFileSync(path.join(root,'data',file+'.js'),catalog(file,file==='opportunities'||file==='public-opportunities'?[prior]:[],file==='public-opportunities'?'opportunities':file));
  fs.writeFileSync(path.join(root,'intake/approved-publications.json'),JSON.stringify(merged));
  const run=()=>JSON.parse(cp.execFileSync(process.execPath,[path.resolve('scripts/publish-approved.js')],{cwd:root,encoding:'utf8'}));
  const result=run();assert.equal(result.published,0,JSON.stringify(result.rejected));assert.equal(result.renewed,1);
  assert.equal(readCatalog(root,'opportunities')[0].deadline,next.deadline);
  assert.equal(readCatalog(root,'public-opportunities','opportunities')[0].deadline,next.deadline);
  assert.equal(readCatalog(root,'public-opportunities','opportunities').length,1);
  assert.equal(readCatalog(root,'changelog')[0].type,'retificacao-oportunidade');
  assert.equal(run().renewed,0);
  assert.equal(readCatalog(root,'changelog').length,1);
  const preload=path.join(root,'mock-fetch.js');
  fs.writeFileSync(preload,"global.fetch=async()=>({ok:true,text:async()=>require('node:fs').readFileSync(process.env.RADAR_SERVE_CATALOG,'utf8')});");
  const verify=path.resolve('scripts/verify-published-records.js');
  const env={...process.env,RADAR_DEPLOY_RETRIES:'1',RADAR_SERVE_CATALOG:path.join(root,'data/public-opportunities.js')};
  assert.doesNotThrow(()=>cp.execFileSync(process.execPath,['--require',preload,verify],{cwd:root,env,stdio:'pipe'}));
  const outdated=path.join(root,'old-public.js');fs.writeFileSync(outdated,catalog('public-opportunities',[prior],'opportunities'));
  assert.throws(()=>cp.execFileSync(process.execPath,['--require',preload,verify],{cwd:root,env:{...env,RADAR_SERVE_CATALOG:outdated},stdio:'pipe'}),/Command failed/);
 }finally{fs.rmSync(root,{recursive:true,force:true})}
});
test('a changed date without a matching deadline check cannot renew an existing call',()=>{
 const stale=structuredClone(draft);stale.evidence.checks.deadline='2098-10-01';
 const result=buildAutomaticPublications({drafts:[stale]},{approved:[]},new Date(at),[prior]);
 assert.equal(result.summary.automaticallyApproved,0);
 assert.equal(result.summary.skipped.duplicate,1);
 const malicious={...oldApproval,record:{...next,id:prior.id},review:{...oldApproval.review,renewal:{previousDeadline:prior.deadline,previousTitle:prior.title},evidenceChecks:{deadline:next.deadline},reviewPolicyVersion:'radar-evidence-v1'}};
 assert.throws(()=>mergeApprovedManifests({approved:[oldApproval]},{approved:[malicious]}),/Conflicting approved/);
});
