'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const {translateDrafts}=require('../scripts/translate-editorial-drafts');
const input={drafts:[{id:'fellowship',category:'opportunities',source:{url:'https://example.org'},evidence:{sourceExcerpt:'Original evidence 2027'},recordDraft:{title:'Fellowship',summary:'The program supports journalists with reporting projects until 2027.',scope:'Journalists with at least 3 years of professional experience may apply.'}}]};
test('translates public prose while preserving source, identity and evidence',async()=>{
 const request=async (url,opts)=>{const q=JSON.parse(opts.body).q;return {ok:true,json:async()=>({detectedLanguage:{language:'en'},translatedText:q.startsWith('The program')?'O programa apoia jornalistas em projetos de reportagem até 2027.':'Jornalistas com pelo menos 3 anos de experiência profissional podem se candidatar.'})}};
 const result=await translateDrafts(input,{endpoint:'https://translation.example/',request});
 assert.equal(result.summary.translated,1);assert.equal(result.drafts.drafts[0].recordDraft.title,'Fellowship');assert.equal(result.drafts.drafts[0].evidence.sourceExcerpt,'Original evidence 2027');assert.match(result.drafts.drafts[0].recordDraft.scope,/3 anos/);assert.match(input.drafts[0].recordDraft.summary,/The program/);
});
test('failed or altered numeric facts leave the complete draft unchanged',async()=>{
 const request=async()=>({ok:true,json:async()=>({detectedLanguage:{language:'en'},translatedText:'O programa apoia jornalistas em projetos de reportagem até 2028.'})});
 const r=await translateDrafts(input,{endpoint:'https://translation.example/',request});assert.equal(r.summary.failed,1);assert.deepEqual(r.drafts.drafts[0].recordDraft,input.drafts[0].recordDraft);assert.match(r.summary.failures[0].reason,/numbers/);
});
test('without a configured service no draft is dropped or changed',async()=>{const r=await translateDrafts(input,{});assert.equal(r.summary.unconfigured,true);assert.deepEqual(r.drafts,input)});
test('translates automated manifest without modifying the review evidence',async()=>{
 const record=structuredClone(input.drafts[0].recordDraft);
 const manifest={approved:[{category:'opportunities',record,review:{reviewPolicyVersion:'radar-evidence-v1',evidence:'Original evidence 2027',evidenceHash:'digest'}}]};
 const request=async (_url,opts)=>({ok:true,json:async()=>({detectedLanguage:{language:'en'},translatedText:JSON.parse(opts.body).q.startsWith('The program')?'O programa apoia jornalistas em projetos de reportagem até 2027.':'Jornalistas com pelo menos 3 anos de experiência profissional podem se candidatar.'})});
 const result=await translateDrafts(manifest,{endpoint:'https://translation.example/',request});
 assert.equal(result.summary.translated,1);assert.equal(result.drafts.approved[0].review.evidence,'Original evidence 2027');assert.equal(result.drafts.approved[0].review.evidenceHash,'digest');assert.match(result.drafts.approved[0].record.summary,/O programa/);
});
test('already Portuguese text stays unchanged even when service rewrites it',async()=>{
 const draft={drafts:[{id:'p',category:'tools',recordDraft:{desc:'Uma ferramenta para criar gráficos e mapas interativos a partir de dados públicos.'}}]};
 const request=async()=>({ok:true,json:async()=>({detectedLanguage:{language:'pt'},translatedText:'Uma versão modificada do texto em português.'})});
 const result=await translateDrafts(draft,{endpoint:'https://translation.example/',request});assert.equal(result.summary.unchanged,1);assert.equal(result.drafts.drafts[0].recordDraft.desc,draft.drafts[0].recordDraft.desc);
});
test('English source evidence can produce a Portuguese publication through the complete gate',async()=>{
 const fs=require('node:fs'),os=require('node:os'),path=require('node:path'),cp=require('node:child_process'),crypto=require('node:crypto'),vm=require('node:vm');
 const now=new Date().toISOString(),evidence='This software provides data analysis functions. Install instructions and open source license details are documented on the official product page.';
 const record={id:'test-product',name:'Example Product',kind:'análise de dados',url:'https://example.org/product',desc:'This software provides documented data analysis functions and is available for installation with an open source license.'};
 const manifest={approved:[{category:'tools',record,review:{decision:'approved',reviewedBy:'Radar evidence gate v1',reviewPolicyVersion:'radar-evidence-v1',checkedAt:now,reviewedAt:now.slice(0,10),officialUrl:record.url,evidence,evidenceHash:crypto.createHash('sha256').update(evidence).digest('hex'),sourceStatus:200,contentType:'text/html',evidenceChecks:{productSignal:true,function:true,access:true}}}]};
 const request=async()=>({ok:true,json:async()=>({detectedLanguage:{language:'en'},translatedText:'A ferramenta oferece funções de análise de dados e pode ser instalada sob uma licença de código aberto.'})});
 const translated=await translateDrafts(manifest,{endpoint:'https://translation.example/',request});
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'radar-translated-publish-'));
 try{
  fs.mkdirSync(root+'/data');fs.mkdirSync(root+'/intake');for(const type of ['tools','datasets','opportunities','changelog'])fs.writeFileSync(root+'/data/'+type+'.js','window.RADAR_PARTS.'+type+'=[];');
  fs.writeFileSync(root+'/intake/approved-publications.json',JSON.stringify(translated.drafts));
  const result=JSON.parse(cp.execFileSync(process.execPath,[path.resolve('scripts/publish-approved.js')],{cwd:root,encoding:'utf8'}));assert.equal(result.published,1,JSON.stringify(result.rejected));
  const ctx={window:{RADAR_PARTS:{}}};vm.createContext(ctx);vm.runInContext(fs.readFileSync(root+'/data/tools.js','utf8'),ctx);
  assert.match(ctx.window.RADAR_PARTS.tools[0].desc,/A ferramenta oferece/);assert.equal(translated.drafts.approved[0].review.evidence,evidence);
 }finally{fs.rmSync(root,{recursive:true,force:true})}
});
test('low confidence detection does not rewrite or publish a possibly unsupported language',async()=>{
 const request=async()=>({ok:true,json:async()=>({detectedLanguage:{language:'en',confidence:35},translatedText:'Uma tradução não confiável que não deve ser publicada.'})});
 const r=await translateDrafts(input,{endpoint:'https://translation.example/',request});assert.equal(r.summary.failed,1);assert.deepEqual(r.drafts.drafts[0].recordDraft,input.drafts[0].recordDraft);assert.match(r.summary.failures[0].reason,/confidence/);
});
test('does not translate stale published approvals but still processes fresh evidence and new entries',async()=>{
 const now=new Date('2026-12-08T12:00:00Z'),approved=[
  {category:'tools',record:{id:'old',desc:'This old software provides documented data analysis and can be downloaded online.'},review:{reviewPolicyVersion:'radar-evidence-v1',checkedAt:'2026-12-01T12:00:00Z'}},
  {category:'tools',record:{id:'fresh',desc:'This new software provides documented data analysis and can be downloaded online.'},review:{reviewPolicyVersion:'radar-evidence-v1',checkedAt:now.toISOString()}},
  {category:'tools',record:{id:'new',desc:'This software provides documented data analysis and can be downloaded online.'},review:{reviewPolicyVersion:'radar-evidence-v1',checkedAt:now.toISOString()}}
 ];
 let calls=0;const request=async()=>{calls++;return {ok:true,json:async()=>({detectedLanguage:{language:'en',confidence:90},translatedText:'Esta ferramenta oferece análise de dados e pode ser baixada pela internet.'})}};
 const r=await translateDrafts({approved},{endpoint:'https://translation.example/',request,now,publishedIds:new Set(['tools:old','tools:fresh'])});
 assert.equal(r.summary.skippedPublished,1);assert.equal(calls,2);assert.equal(r.drafts.approved[0].record.desc,approved[0].record.desc);assert.equal(r.summary.translated,2);
});

test('short public fields are translated and a second pass preserves translation proof',async()=>{
 const source={drafts:[{id:'short',category:'opportunities',recordDraft:{scope:'Journalists worldwide'}}]};
 let calls=0;
 const request=async()=>{calls++;return {ok:true,json:async()=>({detectedLanguage:{language:'en'},translatedText:'Jornalistas de todo o mundo'})}};
 const first=await translateDrafts(source,{endpoint:'https://translation.example/',request});
 assert.equal(first.drafts.drafts[0].recordDraft.scope,'Jornalistas de todo o mundo');
 const second=await translateDrafts(first.drafts,{endpoint:'https://translation.example/',request});
 assert.deepEqual(second.drafts.drafts[0].translation,first.drafts.drafts[0].translation);
 assert.equal(calls,1);
});
test('editing a translated field invalidates its cached proof and triggers translation again',async()=>{
 let calls=0;
 const request=async()=>{calls++;return {ok:true,json:async()=>({detectedLanguage:{language:'en'},translatedText:'Jornalistas de todo o mundo'})}};
 const first=await translateDrafts({drafts:[{category:'opportunities',recordDraft:{scope:'Journalists worldwide'}}]},{endpoint:'https://translation.example/',request});
 first.drafts.drafts[0].recordDraft.scope='Reporters worldwide';
 await translateDrafts(first.drafts,{endpoint:'https://translation.example/',request});
 assert.equal(calls,2);
});

test('an XHTML software page traverses review, drafting, approval and the final publisher',()=>{
 const fs=require('node:fs'),os=require('node:os'),path=require('node:path'),cp=require('node:child_process');
 const {reviewCandidate}=require('../scripts/review-editorial-evidence');
 const {buildDrafts}=require('../scripts/build-editorial-record-drafts');
 const {buildAutomaticPublications}=require('../scripts/build-automated-publications');
 const now=new Date(),at=now.toISOString();
 const candidate={id:'xhtml-product',category:'tools',url:'https://example.org/product',audit:{httpStatus:200,contentType:'application/xhtml+xml; charset=utf-8',checkedAt:at,pageTitle:'AtlasMap',pageDescription:'A ferramenta permite criar mapas interativos e realizar análise de dados em uma plataforma disponível online.',evidenceText:'AtlasMap is a mapping software for data analysis. Available on your phone or PC. A ferramenta permite criar mapas interativos e realizar análise de dados.',structuredData:[{'@type':'SoftwareApplication',name:'AtlasMap',applicationCategory:'Análise de dados',description:'A ferramenta permite criar mapas interativos e realizar análise de dados em uma plataforma disponível online.'}]}};
 const review=reviewCandidate(candidate,now);
 assert.equal(review.decision,'evidence_complete_for_record_draft');
 const drafts=buildDrafts({candidates:[candidate]},{records:[review]},at);
 const result=buildAutomaticPublications(drafts,{approved:[]},now);
 assert.equal(result.summary.automaticallyApproved,1);
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'radar-xhtml-flow-'));
 try{
  fs.mkdirSync(root+'/data');fs.mkdirSync(root+'/intake');
  for(const part of ['tools','datasets','opportunities','changelog'])fs.writeFileSync(root+'/data/'+part+'.js','window.RADAR_PARTS.'+part+'=[];');
  fs.writeFileSync(root+'/intake/approved-publications.json',JSON.stringify(result.manifest));
  const published=JSON.parse(cp.execFileSync(process.execPath,[path.resolve('scripts/publish-approved.js')],{cwd:root,encoding:'utf8'}));
  assert.equal(published.published,1,JSON.stringify(published.rejected));
 }finally{fs.rmSync(root,{recursive:true,force:true})}
});

test('translation skip list reflects public opportunities rather than hidden internal records',()=>{
 const fs=require('node:fs'),os=require('node:os'),path=require('node:path'),cp=require('node:child_process');
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'radar-public-translation-'));
 try{
  fs.mkdirSync(root+'/data');
  fs.writeFileSync(root+'/data/opportunities.js','window.RADAR_PARTS.opportunities=[{id:"internal-only"},{id:"visible"}];');
  fs.writeFileSync(root+'/data/public-opportunities.js','window.RADAR_PARTS.opportunities=[{id:"visible"}];');
  const script='const {publishedCatalogIds}=require('+JSON.stringify(path.resolve('scripts/translate-editorial-drafts.js'))+');console.log(JSON.stringify([...publishedCatalogIds()]));';
  assert.deepEqual(JSON.parse(cp.execFileSync(process.execPath,['-e',script],{cwd:root,encoding:'utf8'})),['opportunities:visible']);
 }finally{fs.rmSync(root,{recursive:true,force:true})}
});

test('translates ordinal deadlines without treating English suffixes as changed numbers',async()=>{
 const manifest={approved:[{category:'opportunities',record:{id:'rsf-berlin',summary:'Apply online from November 15th, 2026 until December 15th, 2026.'},review:{reviewPolicyVersion:'radar-evidence-v1'}}]};
 const request=async(_url,opts)=>({ok:true,json:async()=>({detectedLanguage:{language:'en'},translatedText:'As inscrições vão de 15 de novembro de 2026 a 15 de dezembro de 2026.'})});
 const result=await translateDrafts(manifest,{endpoint:'https://translation.example/',request});
 assert.equal(result.summary.failed,0);
 assert.equal(result.drafts.approved[0].record.summary,'As inscrições vão de 15 de novembro de 2026 a 15 de dezembro de 2026.');
});

test('translation failures identify the record and prose field for review',async()=>{
 const manifest={approved:[{category:'opportunities',record:{id:'rsf-berlin',summary:'Apply by 2027.'},review:{reviewPolicyVersion:'radar-evidence-v1'}}]};
 const request=async()=>({ok:true,json:async()=>({detectedLanguage:{language:'en'},translatedText:'Inscrições até 2028.'})});
 const result=await translateDrafts(manifest,{endpoint:'https://translation.example/',request});
 assert.deepEqual(result.summary.failures[0],{id:'rsf-berlin',category:'opportunities',field:'summary',reason:'numbers or URLs changed'});
});

test('English dollar amounts may change separators, but never their currency or value',async()=>{
 const endpoint='https://translation.example';
 const draft={id:'jaws',category:'opportunities',recordDraft:{summary:'The 2027 fellowship provides a $4,000 stipend.'}};
 const run=translatedText=>translateDrafts({drafts:[draft]},{endpoint,request:async()=>({ok:true,json:async()=>({translatedText,detectedLanguage:{language:'en',confidence:100}})})});
 const accepted=await run('A bolsa de 2027 oferece uma ajuda de US$ 4.000.');
 assert.equal(accepted.summary.translated,1);
 for(const text of ['A bolsa de 2027 oferece R$ 4.000.','A bolsa de 2027 oferece US$ 5.000.','A bolsa de 2028 oferece US$ 4.000.','A bolsa de 2027 oferece US$ 4,00.']){
  const rejected=await run(text);
  assert.equal(rejected.summary.failed,1);
 }
});

test('a translator outage defers the English draft and leaves validated Portuguese prose eligible',async()=>{
 const {requiringTranslation}=require('../scripts/translate-editorial-drafts');
 const portuguese={id:'pt',category:'tools',recordDraft:{desc:'Esta ferramenta permite criar mapas com dados públicos e oferece opções para exportar os resultados.'}};
 const source={drafts:[portuguese,...input.drafts]};
 assert.equal(requiringTranslation({drafts:[portuguese]}),false);
 assert.equal(requiringTranslation(source),true);
 const r=await translateDrafts(source,{deferWhenUnavailable:true});
 assert.equal(r.drafts.drafts[0].translation.status,'unchanged');
 assert.equal(r.drafts.drafts[1].translation.status,'needs_review');
 assert.deepEqual(r.drafts.drafts[1].recordDraft,input.drafts[0].recordDraft);
});
