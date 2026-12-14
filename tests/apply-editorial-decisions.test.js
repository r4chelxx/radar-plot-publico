const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),cp=require('node:child_process');
const {identity}=require('../scripts/lead-identity');
test('approved audited decision creates a publication manifest entry when absent',()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'radar-approval-bridge-'));
 try{
  fs.mkdirSync(path.join(dir,'scripts'));fs.mkdirSync(path.join(dir,'data'));fs.mkdirSync(path.join(dir,'intake'));
  for(const file of ['scripts/apply-editorial-decisions.js','scripts/lead-identity.js'])fs.copyFileSync(file,path.join(dir,file));
  for(const file of ['data/opportunities.js','data/datasets.js','data/tools.js'])fs.copyFileSync(file,path.join(dir,file));
  const url='https://official.example.org/grant',id=identity(url).id;
  fs.writeFileSync(path.join(dir,'intake/lead-history-next.json'),JSON.stringify({schemaVersion:1,leads:{[id]:{id,url,title:'New grant',classification:'needs-editorial-review',editorialStatus:'unverified'}}}));
  fs.writeFileSync(path.join(dir,'intake/approved-publications.json'),JSON.stringify({policy:'test',approved:[]}));
  fs.writeFileSync(path.join(dir,'intake/historical-decisions.json'),JSON.stringify({decisions:[{url,status:'approved',category:'opportunities',officialUrl:url,reviewedBy:'Test reviewer',reviewedAt:'2026-11-06',reason:'Fonte oficial, prazo, elegibilidade e duplicidade verificadas com evidência suficiente para publicação.',record:{id:'new-grant',title:'New grant',rules:url,apply:'https://official.example.org/apply',deadline:'2026-12-01',deadlineStatus:'confirmado',eligibility:'elegível',status:'aberta',summary:'Oportunidade de teste com ficha editorial completa.',type:'Grant',scope:'Internacional',value:'US$ 1.000',duration:'2027',modality:'Bolsa',documents:[],restrictions:['Jornalistas'],desc:'Descrição editorial completa da oportunidade de teste.'}}]}));
  cp.execFileSync(process.execPath,['scripts/apply-editorial-decisions.js'],{cwd:dir,stdio:'pipe'});
  const out=JSON.parse(fs.readFileSync(path.join(dir,'intake/approved-publications-next.json')));
  assert.equal(out.approved.length,1);assert.equal(out.approved[0].record.id,'new-grant');assert.equal(out.approved[0].review.decision,'approved');
 }finally{fs.rmSync(dir,{recursive:true,force:true})}
});

test('repeated decisions for the same official record keep one approval and mark later leads duplicate',()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'radar-duplicate-approval-'));
 try{
  fs.mkdirSync(path.join(dir,'scripts'));fs.mkdirSync(path.join(dir,'data'));fs.mkdirSync(path.join(dir,'intake'));
  for(const file of ['scripts/apply-editorial-decisions.js','scripts/lead-identity.js'])fs.copyFileSync(file,path.join(dir,file));
  for(const file of ['data/opportunities.js','data/datasets.js','data/tools.js'])fs.copyFileSync(file,path.join(dir,file));
  const officialUrl='https://official.example.org/grant';
  const firstUrl='https://discovery.example.org/source-a',secondUrl='https://discovery.example.org/source-b';
  const firstId=identity(firstUrl).id,secondId=identity(secondUrl).id;
  fs.writeFileSync(path.join(dir,'intake/lead-history-next.json'),JSON.stringify({schemaVersion:1,leads:{[firstId]:{id:firstId,url:firstUrl},[secondId]:{id:secondId,url:secondUrl}}}));
  fs.writeFileSync(path.join(dir,'intake/approved-publications.json'),JSON.stringify({policy:'test',approved:[]}));
  const decision=(url)=>({url,status:'approved',category:'opportunities',officialUrl,reviewedBy:'Test reviewer',reviewedAt:'2026-11-27',reason:'Fonte oficial verificada com ficha completa e aprovação segura para publicação.',record:{id:'same-grant',title:'Grant',org:'Official',summary:'A complete opportunity description.',rules:officialUrl,deadline:'2026-12-01',eligibility:'elegível',status:'aberta'}});
  fs.writeFileSync(path.join(dir,'intake/historical-decisions.json'),JSON.stringify({decisions:[decision(firstUrl),decision(secondUrl)]}));
  cp.execFileSync(process.execPath,['scripts/apply-editorial-decisions.js'],{cwd:dir,stdio:'pipe'});
  const manifest=JSON.parse(fs.readFileSync(path.join(dir,'intake/approved-publications-next.json')));
  const history=JSON.parse(fs.readFileSync(path.join(dir,'intake/lead-history-next.json')));
  assert.equal(manifest.approved.length,1);
  assert.equal(history.leads[firstId].editorialStatus,'approved');
  assert.equal(history.leads[secondId].editorialStatus,'duplicate');
  assert.equal(history.leads[secondId].duplicateOf,'same-grant');
 }finally{fs.rmSync(dir,{recursive:true,force:true})}
});

test('reapplying a decision already present in the approved manifest is idempotent without a new record payload',()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'radar-existing-approval-'));
 try{
  fs.mkdirSync(path.join(dir,'scripts'));fs.mkdirSync(path.join(dir,'data'));fs.mkdirSync(path.join(dir,'intake'));
  for(const file of ['scripts/apply-editorial-decisions.js','scripts/lead-identity.js'])fs.copyFileSync(file,path.join(dir,file));
  for(const file of ['data/opportunities.js','data/datasets.js','data/tools.js'])fs.copyFileSync(file,path.join(dir,file));
  const url='https://official.example.org/grant',id=identity(url).id;
  const record={id:'known-grant',title:'Grant',org:'Official',summary:'An already approved opportunity.',rules:url};
  fs.writeFileSync(path.join(dir,'intake/lead-history-next.json'),JSON.stringify({schemaVersion:1,leads:{[id]:{id,url}}}));
  fs.writeFileSync(path.join(dir,'intake/approved-publications.json'),JSON.stringify({policy:'test',approved:[{category:'opportunities',record,review:{decision:'approved',officialUrl:url}}]}));
  fs.writeFileSync(path.join(dir,'intake/historical-decisions.json'),JSON.stringify({decisions:[{url,status:'approved',category:'opportunities',officialUrl:url,reviewedBy:'Test reviewer',reviewedAt:'2026-11-27',reason:'Fonte oficial e ficha já foram aprovadas em rodada anterior; decisão reapresentada para sincronização.'}]}));
  cp.execFileSync(process.execPath,['scripts/apply-editorial-decisions.js'],{cwd:dir,stdio:'pipe'});
  const manifest=JSON.parse(fs.readFileSync(path.join(dir,'intake/approved-publications-next.json')));
  assert.equal(manifest.approved.length,1);
 }finally{fs.rmSync(dir,{recursive:true,force:true})}
});

test('legacy approval without category reuses only its unique existing manifest record',()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'radar-legacy-approval-'));
 try{
  for(const name of ['scripts','data','intake'])fs.mkdirSync(path.join(dir,name));
  for(const name of ['apply-editorial-decisions.js','lead-identity.js'])fs.copyFileSync(path.join('scripts',name),path.join(dir,'scripts',name));
  for(const name of ['opportunities.js','datasets.js','tools.js'])fs.copyFileSync(path.join('data',name),path.join(dir,'data',name));
  const url='https://example.org/old-path',officialUrl='https://example.org/tool',id=identity(url).id;
  fs.writeFileSync(path.join(dir,'intake/lead-history-next.json'),JSON.stringify({leads:{[id]:{id,url}}}));
  fs.writeFileSync(path.join(dir,'intake/approved-publications.json'),JSON.stringify({approved:[{category:'tools',record:{id:'known-tool',url:officialUrl},review:{decision:'approved',officialUrl}}]}));
  fs.writeFileSync(path.join(dir,'intake/historical-decisions.json'),JSON.stringify({decisions:[{url,status:'approved',officialUrl,reviewedBy:'Editor',reviewedAt:'2026-10-23',reason:'O registro oficial já tem uma ficha aprovada no manifesto e sua fonte foi conferida.'}]}));
  cp.execFileSync(process.execPath,['scripts/apply-editorial-decisions.js'],{cwd:dir});
  const manifest=JSON.parse(fs.readFileSync(path.join(dir,'intake/approved-publications-next.json')));
  assert.equal(manifest.approved.length,1);
  assert.equal(JSON.parse(fs.readFileSync(path.join(dir,'intake/lead-history-next.json'))).leads[id].editorialStatus,'approved');
  fs.writeFileSync(path.join(dir,'intake/approved-publications.json'),JSON.stringify({approved:[]}));
  assert.throws(()=>cp.execFileSync(process.execPath,['scripts/apply-editorial-decisions.js'],{cwd:dir,stdio:'pipe'}),/Command failed/);
 }finally{fs.rmSync(dir,{recursive:true,force:true})}
});


test('source-resolved automatic decisions update the original historical lead ID',()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'radar-resolved-approval-'));
 try{
  fs.mkdirSync(path.join(dir,'scripts'));fs.mkdirSync(path.join(dir,'data'));fs.mkdirSync(path.join(dir,'intake'));
  for(const file of ['scripts/apply-editorial-decisions.js','scripts/lead-identity.js'])fs.copyFileSync(file,path.join(dir,file));
  for(const file of ['data/opportunities.js','data/datasets.js','data/tools.js'])fs.copyFileSync(file,path.join(dir,file));
  const discoveryUrl='https://news.google.com/rss/articles/resolved-wrapper',officialUrl='https://www.globalsouthopportunities.com/2026/05/16/fund-28/',historicalId=identity(discoveryUrl).id;
  fs.writeFileSync(path.join(dir,'intake/lead-history-next.json'),JSON.stringify({schemaVersion:1,leads:{[historicalId]:{id:historicalId,url:discoveryUrl,sourceResolution:{discoveryUrl,primaryUrl:officialUrl}}}}));
  fs.writeFileSync(path.join(dir,'intake/approved-publications.json'),JSON.stringify({policy:'test',approved:[]}));
  const record={id:'resolved-grant',title:'Resolved Grant',org:'Official',summary:'A complete opportunity description for journalists.',rules:officialUrl,deadline:'2026-12-15',eligibility:'elegível',status:'aberta'};
  fs.writeFileSync(path.join(dir,'intake/historical-decisions.json'),JSON.stringify({decisions:[{url:officialUrl,historicalId,status:'approved',category:'opportunities',officialUrl,reviewedBy:'Test reviewer',reviewedAt:'2026-12-08',reason:'Fonte oficial conferida e registro editorial completo com dados confirmados na página primária.',record}]}));
  cp.execFileSync(process.execPath,['scripts/apply-editorial-decisions.js'],{cwd:dir,stdio:'pipe'});
  const history=JSON.parse(fs.readFileSync(path.join(dir,'intake/lead-history-next.json'))),manifest=JSON.parse(fs.readFileSync(path.join(dir,'intake/approved-publications-next.json')));
  assert.equal(history.leads[historicalId].editorialStatus,'approved');assert.equal(manifest.approved.length,1);assert.equal(manifest.approved[0].record.id,'resolved-grant');
 }finally{fs.rmSync(dir,{recursive:true,force:true})}
});

test('only the served public opportunity catalog establishes publication status',()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'radar-public-only-decision-'));
 try{
  for(const name of ['scripts','data','intake'])fs.mkdirSync(path.join(dir,name));
  for(const name of ['apply-editorial-decisions.js','lead-identity.js'])fs.copyFileSync(path.join('scripts',name),path.join(dir,'scripts',name));
  for(const name of ['datasets.js','tools.js'])fs.copyFileSync(path.join('data',name),path.join(dir,'data',name));
  const url='https://example.org/programme',id=identity(url).id;
  const source=records=>'window.RADAR_PARTS=window.RADAR_PARTS||{};window.RADAR_PARTS.opportunities='+JSON.stringify(records)+';';
  fs.writeFileSync(path.join(dir,'data/opportunities.js'),source([{id:'hidden',rules:url}]));
  fs.writeFileSync(path.join(dir,'data/public-opportunities.js'),source([]));
  fs.writeFileSync(path.join(dir,'intake/lead-history-next.json'),JSON.stringify({leads:{[id]:{url,editorialStatus:'unverified'}}}));
  fs.writeFileSync(path.join(dir,'intake/approved-publications.json'),JSON.stringify({approved:[]}));
  const decision={url,status:'approved',category:'opportunities',officialUrl:url,reviewedBy:'Editor',reviewedAt:'2026-12-10',reason:'A fonte oficial e os critérios da chamada foram conferidos para a publicação.',record:{id:'new',title:'Grant',rules:url}};
  fs.writeFileSync(path.join(dir,'intake/historical-decisions.json'),JSON.stringify({decisions:[decision]}));
  const run=()=>cp.execFileSync(process.execPath,['scripts/apply-editorial-decisions.js'],{cwd:dir});
  run();
  let history=JSON.parse(fs.readFileSync(path.join(dir,'intake/lead-history-next.json')));
  assert.equal(history.leads[id].editorialStatus,'approved');
  fs.writeFileSync(path.join(dir,'data/public-opportunities.js'),source([{id:'new',rules:url+'/'}]));
  run();
  history=JSON.parse(fs.readFileSync(path.join(dir,'intake/lead-history-next.json')));
  assert.equal(history.leads[id].editorialStatus,'published');
 }finally{fs.rmSync(dir,{recursive:true,force:true})}
});

test('approved tool and dataset from one official page retain separate identities',()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'radar-categories-decision-'));
 try{
  for(const name of ['scripts','data','intake'])fs.mkdirSync(path.join(dir,name));
  for(const name of ['apply-editorial-decisions.js','lead-identity.js'])fs.copyFileSync(path.join('scripts',name),path.join(dir,'scripts',name));
  for(const name of ['opportunities.js','datasets.js','tools.js'])fs.copyFileSync(path.join('data',name),path.join(dir,'data',name));
  const url='https://example.org/project',leadUrl='https://example.org/project/data',id=identity(leadUrl).id;
  fs.writeFileSync(path.join(dir,'intake/lead-history-next.json'),JSON.stringify({leads:{[id]:{url:leadUrl}}}));
  fs.writeFileSync(path.join(dir,'intake/approved-publications.json'),JSON.stringify({approved:[{category:'tools',record:{id:'software',url},review:{decision:'approved',officialUrl:url}}]}));
  fs.writeFileSync(path.join(dir,'intake/historical-decisions.json'),JSON.stringify({decisions:[{url:leadUrl,status:'approved',category:'datasets',officialUrl:url,reviewedBy:'Editor',reviewedAt:'2026-12-10',reason:'Recurso de dados conferido na fonte oficial com metadados específicos.',record:{id:'table',url,name:'Dataset'}}]}));
  cp.execFileSync(process.execPath,['scripts/apply-editorial-decisions.js'],{cwd:dir});
  const out=JSON.parse(fs.readFileSync(path.join(dir,'intake/approved-publications-next.json')));
  assert.deepEqual(out.approved.map(x=>x.category),['tools','datasets']);
 }finally{fs.rmSync(dir,{recursive:true,force:true})}
});
