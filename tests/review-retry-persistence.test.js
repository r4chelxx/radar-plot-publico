'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),cp=require('node:child_process');
test('persists only hashed retry pointers and merges on repeated simulated runs',()=>{
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'radar-retry-store-'));
 try{
  fs.mkdirSync(root+'/scripts');fs.mkdirSync(root+'/bin');
  for(const name of ['persist-review-retries.sh','review-retry-index.js','lead-identity.js'])fs.copyFileSync('scripts/'+name,root+'/scripts/'+name);
  const git=`#!/usr/bin/env node\nconst fs=require('fs'),a=process.argv.slice(2),p=process.env.FAKE_STATE;if(a[0]==='fetch')process.exit(0);if(a[0]==='cat-file')process.exit(fs.existsSync(p)?0:1);if(a[0]==='show'){process.stdout.write(fs.readFileSync(p));process.exit(0)}if(a[0]==='rev-parse'){process.stdout.write('fake-blob-sha');process.exit(0)}process.exit(1);\n`;
  const gh=`#!/usr/bin/env node\nconst fs=require('fs'),a=process.argv.slice(2),body=JSON.parse(fs.readFileSync(a[a.indexOf('--input')+1]));fs.writeFileSync(process.env.FAKE_STATE,Buffer.from(body.content,'base64'));\n`;
  fs.writeFileSync(root+'/bin/git',git,{mode:0o755});fs.writeFileSync(root+'/bin/gh',gh,{mode:0o755});
  const retained={records:[{reason:'translation required',entry:{category:'opportunities',record:{id:'secret-id',rules:'https://example.org/call',summary:'Private newsletter text'},review:{evidence:'Private evidence'}}}]};
  fs.writeFileSync(root+'/retained.json',JSON.stringify(retained));
  const env={...process.env,PATH:root+'/bin:'+process.env.PATH,GITHUB_REPOSITORY:'example/radar',FAKE_STATE:root+'/remote.json'};
  for(let i=0;i<2;i++)cp.execFileSync('bash',['scripts/persist-review-retries.sh','retained.json'],{cwd:root,env,encoding:'utf8'});
  const raw=fs.readFileSync(root+'/remote.json','utf8'),state=JSON.parse(raw);assert.equal(state.items.length,1);assert.doesNotMatch(raw,/secret-id|example\.org|Private newsletter|Private evidence/);
 }finally{fs.rmSync(root,{recursive:true,force:true})}
});
