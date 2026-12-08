'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),cp=require('node:child_process'),crypto=require('node:crypto');
const {decrypt}=require('../scripts/deferred-publication-queue');
test('persisted encrypted queue merges full records without exposing newsletter text',()=>{
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'radar-encrypted-'));try{
  fs.mkdirSync(root+'/scripts');fs.mkdirSync(root+'/bin');
  for(const name of ['persist-encrypted-review-queue.sh','merge-encrypted-review-queue.js','deferred-publication-queue.js'])fs.copyFileSync('scripts/'+name,root+'/scripts/'+name);
  const git=`#!/usr/bin/env node\nconst fs=require('fs'),a=process.argv.slice(2),p=process.env.FAKE_STATE;if(a[0]==='fetch')process.exit(0);if(a[0]==='cat-file')process.exit(fs.existsSync(p)?0:1);if(a[0]==='show'){process.stdout.write(fs.readFileSync(p));process.exit(0)}if(a[0]==='rev-parse'){process.stdout.write('fake-sha');process.exit(0)}process.exit(1);\n`;
  const gh=`#!/usr/bin/env node\nconst fs=require('fs'),a=process.argv.slice(2),body=JSON.parse(fs.readFileSync(a[a.indexOf('--input')+1]));fs.writeFileSync(process.env.FAKE_STATE,Buffer.from(body.content,'base64'));\n`;
  fs.writeFileSync(root+'/bin/git',git,{mode:0o755});fs.writeFileSync(root+'/bin/gh',gh,{mode:0o755});
  const entry={category:'opportunities',record:{id:'entry-one',summary:'Confidential newsletter content'},review:{evidence:'Confidential evidence'}};
  fs.writeFileSync(root+'/retained.json',JSON.stringify({records:[{entry,reason:'translation needed'}]}));
  const key=crypto.randomBytes(32).toString('base64'),env={...process.env,PATH:root+'/bin:'+process.env.PATH,GITHUB_REPOSITORY:'example/radar',FAKE_STATE:root+'/remote.json',RADAR_REVIEW_QUEUE_KEY:key};
  for(let i=0;i<2;i++)cp.execFileSync('bash',['scripts/persist-encrypted-review-queue.sh','retained.json'],{cwd:root,env,encoding:'utf8'});
  const raw=fs.readFileSync(root+'/remote.json','utf8');assert.doesNotMatch(raw,/Confidential newsletter|Confidential evidence|entry-one/);const state=decrypt(JSON.parse(raw),key);assert.equal(state.items.length,1);assert.equal(state.items[0].entry.record.summary,'Confidential newsletter content');
 }finally{fs.rmSync(root,{recursive:true,force:true})}
});
test('without configured key no data is written',()=>{
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'radar-unconfigured-'));try{const retained=root+'/retained.json';fs.writeFileSync(retained,'{"records":[]}');const env={...process.env};delete env.RADAR_REVIEW_QUEUE_KEY;delete env.GITHUB_REPOSITORY;
 const output=cp.execFileSync('bash',[path.resolve('scripts/persist-encrypted-review-queue.sh'),retained],{cwd:root,env,encoding:'utf8'});assert.match(output,/not configured/);assert.equal(fs.existsSync(root+'/remote.json'),false);
 }finally{fs.rmSync(root,{recursive:true,force:true})}
});
