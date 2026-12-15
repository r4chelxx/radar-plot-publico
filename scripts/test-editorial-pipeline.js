#!/usr/bin/env node
const assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),cp=require('node:child_process');
const {buildAutomaticPublications}=require('./build-automated-publications');
const {publicContentIssues}=require('./public-content-policy');
const {opportunityPresentation,knownOrganizationForUrl}=require('./build-editorial-record-drafts');
const root=fs.mkdtempSync(path.join(os.tmpdir(),'radar-editorial-'));
const run=(file,...args)=>{const output=cp.execFileSync(process.execPath,[path.resolve('scripts',file),...args],{cwd:root,encoding:'utf8'});if(file==='publish-approved.js'){const result=JSON.parse(output);if(result.rejected?.length)throw Error('Command failed: '+result.rejected.map(x=>x.reason).join('; '));return output;}return output;};
try{
 fs.mkdirSync(path.join(root,'data'));fs.mkdirSync(path.join(root,'intake'));
 for(const category of ['opportunities','datasets','tools','changelog'])fs.writeFileSync(path.join(root,'data',category+'.js'),'window.RADAR_PARTS=window.RADAR_PARTS||{};\nwindow.RADAR_PARTS.'+category+'=[\n];\n');
 const candidate={id:'example-verified-tool',name:'Verified Example',kind:'research',url:'https://example.org/tool',desc:'A ferramenta auxilia pesquisas de dados por meio de consultas documentadas. Os resultados devem ser conferidos nas fontes originais antes da publicação.'};
 const manifest={approved:[{category:'tools',record:candidate,review:{decision:'approved',reviewedBy:'editorial-reviewer',reviewedAt:'2026-10-23',officialUrl:'https://example.org/tool',evidence:'Official product documentation confirms that users can query public datasets and inspect source links. Access, scope and limitations were recorded.'}}]};
 const input=path.join(root,'intake','approved-publications.json');
 fs.writeFileSync(input,JSON.stringify(manifest));
 const first=JSON.parse(run('publish-approved.js',input));assert.equal(first.published,1);
 assert(fs.readFileSync(path.join(root,'data','tools.js'),'utf8').includes('example-verified-tool'));
 assert.equal((fs.readFileSync(path.join(root,'data','tools.js'),'utf8').match(/\"id\": \"example-verified-tool\"/g)||[]).length,1,'new tool must be inserted exactly once');
 assert(fs.readFileSync(path.join(root,'data','changelog.js'),'utf8').includes('example-verified-tool'));
 const second=JSON.parse(run('publish-approved.js',input));assert.equal(second.published,0);
 const badDataset={id:'generic-page-as-dataset',name:'Eventos',org:'Example',kind:'dataset',url:'https://example.org/events',coverage:'Ir para o conteúdo. Eventos institucionais.',limitations:'Sem evidência de dados.'};
 const badManifest={approved:[{category:'datasets',record:badDataset,review:{decision:'approved',reviewedBy:'editorial-reviewer',reviewedAt:'2026-10-23',officialUrl:'https://example.org/events',evidence:'Página oficial revisada.'}}]};
 fs.writeFileSync(input,JSON.stringify(badManifest));
 assert.throws(()=>run('publish-approved.js',input),/Command failed|Dataset evidence is insufficient/);
 const validCatalog={id:'verified-data-catalog',name:'Verified agency data catalog',org:'Example Agency',territoryTier:'Global',kind:'catalog',themes:['Public data'],coverage:'Registros de serviços municipais referentes ao período de 2020–2025.',frequency:'Monthly',format:'CSV and JSON downloads',period:'2020–2025',granularity:'Municipality',geoUnit:'Municipality',api:'https://example.org/api',docs:'https://example.org/datasets/municipal-services',limitations:'A cobertura varia por município e deve ser conferida nas notas do catálogo.',lastChecked:'2026-10-23',url:'https://example.org/datasets/municipal-services',description:'Catálogo oficial de registros sobre serviços municipais, disponível para consulta e download de dados.'};
 const validCatalogManifest={approved:[{category:'datasets',record:validCatalog,review:{decision:'approved',reviewedBy:'editorial-reviewer',reviewedAt:'2026-10-23',officialUrl:'https://example.org/datasets/municipal-services',evidence:'The official catalog documents its CSV and JSON downloads, covered years and monthly update frequency.'}}]};
 fs.writeFileSync(input,JSON.stringify(validCatalogManifest));
 assert.equal(JSON.parse(run('publish-approved.js',input)).published,1);
 assert(fs.readFileSync(path.join(root,'data','datasets.js'),'utf8').includes('verified-data-catalog'));
 assert.equal((fs.readFileSync(path.join(root,'data','datasets.js'),'utf8').match(/\"id\": \"verified-data-catalog\"/g)||[]).length,1,'new dataset must be inserted exactly once');

 const opportunityBase={id:'future-journalism-grant',title:'Future Journalism Grant',org:'Example Foundation',summary:'Financiamento para projetos de reportagem investigativa e produção jornalística de interesse público.',type:'Grant',themes:['Journalism'],scope:'Jornalistas e redações de diferentes países podem se candidatar.',deadline:'2099-12-31',deadlineStatus:'Prazo confirmado na chamada oficial: 31 de dezembro de 2099.',eligibility:'elegível',fit:8,status:'aberta',rules:'https://example.org/grant'};
 const opportunityProof={decision:'approved',reviewedBy:'editorial-reviewer',reviewedAt:'2026-10-23',officialUrl:'https://example.org/grant',evidence:'Official call confirms the grant function, eligibility, scope and deadline.'};
 const opportunityManifest=(record)=>({approved:[{category:'opportunities',record,review:opportunityProof}]});
 fs.writeFileSync(input,JSON.stringify(opportunityManifest({...opportunityBase,id:'expired-journalism-grant',deadline:'2020-01-01',deadlineStatus:'Prazo confirmado na chamada oficial: 1 de janeiro de 2020.'})));
 assert.throws(()=>run('publish-approved.js',input),/deadline has passed/);
 fs.writeFileSync(input,JSON.stringify(opportunityManifest({...opportunityBase,id:'bad-eligibility-status',eligibility:'maybe'})));
 assert.throws(()=>run('publish-approved.js',input),/eligibility must use a validated catalog status/);
 fs.writeFileSync(input,JSON.stringify(opportunityManifest({...opportunityBase,id:'open-rolling-journalism-grant',deadline:null,deadlineStatus:'Inscrições em fluxo contínuo, sem prazo final informado na página oficial.'})));
 assert.equal(JSON.parse(run('publish-approved.js',input)).published,1);
 const opportunityFile=path.join(root,'data','opportunities.js');
 const expiredExisting={...opportunityBase,id:'previously-published',deadline:'2020-01-01',verificationHistory:[{status:'aberta'}]};
 fs.writeFileSync(opportunityFile,'window.RADAR_PARTS.opportunities=[\n'+JSON.stringify(expiredExisting,null,2)+'\n];\n');
 fs.writeFileSync(input,JSON.stringify({approved:[]}));
 const expiry=JSON.parse(run('publish-approved.js',input));
 assert.equal(expiry.archived,1);
 assert.equal(expiry.published,0);
 assert.match(fs.readFileSync(opportunityFile,'utf8'),/^  "status": "encerrada"/m);
 assert.match(fs.readFileSync(opportunityFile,'utf8'),/^      "status": "aberta"/m);
 assert.equal(JSON.parse(run('publish-approved.js',input)).archived,0);
 const genericCall={id:'generic-how-to',title:'How To Apply',org:'The Pulitzer Center',summary:'The Pulitzer Center provides grants to cover reporting costs. Grants are open to journalists worldwide.',type:'Grant',scope:'Open to journalists worldwide.',deadlineStatus:'Rolling deadline confirmed on the official source.',eligibility:'parcial',status:'aberta',rules:'https://pulitzer.example/how-to-apply'};
 const genericCallReview={decision:'approved',reviewedBy:'editorial reviewer',reviewedAt:'2026-10-23',officialUrl:genericCall.rules,evidence:'The official page provides general grant application instructions for journalists.'};
 const genericPath=path.join(root,'intake','generic-call.json');fs.writeFileSync(genericPath,JSON.stringify({approved:[{category:'opportunities',record:genericCall,review:genericCallReview}]}));
 assert.throws(()=>run('publish-approved.js',genericPath),/specific named program/);
 const newsTool={id:'news-story-as-tool',name:'Google AI falsely links Auckland technician to convictions',kind:'driving convictions',url:'https://news.example/story/abc',desc:'The article reports a false association and a company response. This is editorial coverage, not a software product.'};
 const newsReview={decision:'approved',reviewedBy:'editorial reviewer',reviewedAt:'2026-10-23',officialUrl:newsTool.url,evidence:'globalContent={"type":"story","subtype":"news","template":"story"} Article text reports the incident and response.'};
 const newsPath=path.join(root,'intake','news-tool.json');fs.writeFileSync(newsPath,JSON.stringify({approved:[{category:'tools',record:newsTool,review:newsReview}]}));
 assert.throws(()=>run('publish-approved.js',newsPath),/news story or report, not a software product/);
 const falseToolPages=[
  {id:'who-tool-directory',name:'Tools and resources',kind:'mapeamento e cartografia',url:'https://www.who.int/data/inequality-monitor/tools-resources',desc:'Tools and resources for health inequality monitoring. Source note: verify documentation and license.'},
  {id:'world-bank-tool-index',name:'World Bank Open Data',kind:'mapeamento e cartografia',url:'https://data.worldbank.org/products/tools',desc:'Data Portals & Tools for development indicators. Source note: verify documentation and license.'},
  {id:'research-report-as-tool',name:'Generative AI and News Report 2026: From standalone tools to information infrastructure',kind:'software para análise de dados',url:'https://reutersinstitute.politics.ox.ac.uk/generative-ai-and-news-report-2026-standalone-tools-information-infrastructure',desc:'Report based on a survey in nine countries. Source note: verify documentation and license.'}
 ];
 for(const [n,record] of falseToolPages.entries()){
  const evidence=n===2?'Generative AI and News Report 2026: From standalone tools to information infrastructure. Report based on a survey.':'Tools and resources. Data Portals & Tools. Links to publications and training.';
  const file=path.join(root,'intake','false-tool-'+n+'.json');
  fs.writeFileSync(file,JSON.stringify({approved:[{category:'tools',record,review:{decision:'approved',reviewedBy:'editorial reviewer',reviewedAt:'2026-11-18',officialUrl:record.url,evidence}}]}));
  assert.throws(()=>run('publish-approved.js',file),n===2?/news story or report, not a software product/:/directory or index page, not a software product/);
 }

 const vagueToolManifest={approved:[{category:'tools',record:{...candidate,id:'vague-tool-candidate',name:'Vague tool',url:'https://example.org/vague-tool'},review:{decision:'approved',reviewedBy:'editorial-reviewer',reviewedAt:'2026-10-23',officialUrl:'https://example.org/vague-tool',evidence:'Official page reviewed; suitable for journalists and appears relevant.'}}]};
 fs.writeFileSync(input,JSON.stringify(vagueToolManifest));
 assert.throws(()=>run('publish-approved.js',input),/Tool evidence must describe a confirmed product function/);
 const missingDocs={...validCatalog,id:'dataset-without-docs',url:'https://example.org/datasets/without-docs'};delete missingDocs.docs;
 fs.writeFileSync(input,JSON.stringify({approved:[{category:'datasets',record:missingDocs,review:validCatalogManifest.approved[0].review}]}));
 assert.throws(()=>run('publish-approved.js',input),/requires official access documentation/);

 const weakFormat={id:'weak-format-dataset',name:'Household survey dataset',org:'Example Institute',kind:'dataset',url:'https://example.org/datasets/households',coverage:'Household indicators for 2020–2024.',format:'Não informado na fonte estruturada',limitations:'Coverage and definitions require review.'};
 const weakFormatManifest={approved:[{category:'datasets',record:weakFormat,review:{decision:'approved',reviewedBy:'editorial-reviewer',reviewedAt:'2026-10-23',officialUrl:'https://example.org/datasets/households',evidence:'The official catalog provides the dataset description and access page.'}}]};
 fs.writeFileSync(input,JSON.stringify(weakFormatManifest));
 assert.throws(()=>run('publish-approved.js',input),/Command failed|direct, usable resource/);
 const weakTool={...candidate,id:'blog-as-tool',name:'A guide to data visualization',kind:'ferramenta',url:'https://example.org/blog/data-visualization',desc:'A detailed guide discussing data visualization methods and examples for newsrooms.'};
 const weakToolManifest={approved:[{category:'tools',record:weakTool,review:{decision:'approved',reviewedBy:'editorial-reviewer',reviewedAt:'2026-10-23',officialUrl:'https://example.org/blog/data-visualization',evidence:'The official website contains a detailed article describing the subject and its uses.'}}]};
 fs.writeFileSync(input,JSON.stringify(weakToolManifest));
 assert.throws(()=>run('publish-approved.js',input),/Command failed|page is navigation/);
 const machineManifest={approved:[{category:'tools',record:candidate,review:{decision:'approved',reviewedBy:'Radar PLOT — auditoria automática conservadora',reviewedAt:'2026-10-23',officialUrl:'https://example.org/tool',evidence:'Official metadata confirms the fields on the source page and its apparent category.'}}]};
 fs.writeFileSync(input,JSON.stringify(machineManifest));
 assert.throws(()=>run('publish-approved.js',input),/Command failed|item-level editorial verification/);
 const checkedAt=new Date().toISOString();
 const autoDrafts={drafts:[{status:'draft_only',publicationReady:false,reviewDecision:'evidence_complete_for_record_draft',category:'tools',source:{url:'https://auto.example.org/tool',httpStatus:200,contentType:'text/html',checkedAt},evidence:{sourceExcerpt:'The official product page describes this research data software and its documented function. Install instructions and access details appear on the official page.',checks:{productSignal:true,function:true,access:true}},missingFields:[],recordDraft:{id:'example-auto-verified-tool',name:'Auto Verified Example',kind:'research data analysis software',url:'https://auto.example.org/tool',desc:'A ferramenta permite analisar dados de pesquisa com funções documentadas na fonte oficial. Consulte a documentação e a licença para conhecer as condições de uso.'}}, {status:'draft_only',publicationReady:false,reviewDecision:'evidence_complete_for_record_draft',category:'tools',source:{url:'https://www.powerui.com/',httpStatus:200,contentType:'text/html',checkedAt},evidence:{sourceExcerpt:'Power BI Theme Generator. Power UI writes the theme file for reports. Free plan available; no card required.',checks:{productSignal:true,function:true,access:true}},missingFields:[],recordDraft:{id:'power-ui-theme-generator',name:'Power BI Theme Generator',kind:'DesignApplication',url:'https://www.powerui.com/',desc:'O gerador cria arquivos de tema para relatórios no Power BI. Há plano gratuito e a documentação apresenta as condições de uso.'}}]};
 const automatic=buildAutomaticPublications(autoDrafts,{approved:[]});
 assert.equal(automatic.summary.automaticallyApproved,2);
 const courseDraft=JSON.parse(JSON.stringify(autoDrafts.drafts[0]));
 courseDraft.recordDraft={...courseDraft.recordDraft,id:'knight-course',name:'Investigating Platform and AI Safety Failures',kind:'Journalism Courses by Knight Center',url:'https://journalismcourses.org/product/investigating-platform-and-ai-safety-failures/'};
 courseDraft.source.url=courseDraft.recordDraft.url;
 const courseApproval=buildAutomaticPublications({drafts:[courseDraft]},{approved:[]});
 assert.equal(courseApproval.summary.automaticallyApproved,0,'a course must not enter the tool catalog');
 assert.equal(courseApproval.summary.evidenceFailures['tool-identity'],1);
 assert(publicContentIssues('tools',{desc:'Curso de jornalismo $95.00 Carrinho Entrar/Registar Adicionar ao Carrinho'}).some(issue=>issue.includes('navegação')));
 const grantUrl='https://grants.journalismfund.eu/en/grant-details-invisible-life';
 const grantPresentation=opportunityPresentation(grantUrl,'Grant details: The Invisible Life','Cross-border teams comprising of at least two journalists can investigate animal farm welfare.','Generic environmental journalism grant');
 assert.match(grantPresentation.title,/The Invisible Life — bolsa/);
 assert.match(grantPresentation.summary,/bem-estar de animais de produção/);
 assert.equal(knownOrganizationForUrl(grantUrl),'Journalismfund Europe');
 assert(publicContentIssues('opportunities',{title:'Grant details: The Invisible Life'}).some(issue=>issue.includes('title:')));
 fs.writeFileSync(input,JSON.stringify(automatic.manifest));
 const automaticResult=JSON.parse(run('publish-approved.js',input));assert.equal(automaticResult.published,2);
 const invalidAutomatic=JSON.parse(JSON.stringify(automatic.manifest));
 invalidAutomatic.approved[0].review.evidenceChecks.function=false;
 fs.writeFileSync(input,JSON.stringify(invalidAutomatic));
 assert.throws(()=>run('publish-approved.js',input),/Command failed|item-level editorial verification/);
 fs.writeFileSync(input,JSON.stringify(manifest));
 fs.writeFileSync(input,JSON.stringify(manifest));
 const duplicate=JSON.parse(JSON.stringify(manifest.approved[0]));duplicate.record.id='same-url-different-id';duplicate.record.url='https://example.org/tool/';
 manifest.approved.push(duplicate);fs.writeFileSync(input,JSON.stringify(manifest));
 assert.throws(()=>run('publish-approved.js',input),/Command failed|Official URL already published/);
 manifest.approved.pop();fs.writeFileSync(input,JSON.stringify(manifest));
 const workflow=fs.readFileSync(path.resolve('.github/workflows/editorial-publish.yml'),'utf8');
 assert(workflow.includes('  push:')&&workflow.includes('    branches: [main]'));
 assert(workflow.includes('intake/approved-publications.json'));
 assert(workflow.includes('cron: "0 14 * * *"'));
 assert(workflow.includes('PUBLICATION_SHORTFALL'));
 assert(workflow.includes("steps.changes.outputs.changed != 'true'"));
 manifest.approved[0].review.decision='pending';fs.writeFileSync(input,JSON.stringify(manifest));
 assert.throws(()=>run('publish-approved.js',input));
 const queueInput=path.join(root,'intake','quality.json'),queueOutput=path.join(root,'intake','editorial-queue.json');
 fs.writeFileSync(queueInput,JSON.stringify({review:[{id:'abc',title:'Potential dataset',url:'https://example.org/data',classification:'needs-editorial-review',providers:['Feed A'],reviewPriority:'high'}]}));
 run('merge-editorial-queue.js',queueInput,queueOutput);
 let q=JSON.parse(fs.readFileSync(queueOutput));assert.equal(q.candidates.length,1);assert.equal(q.candidates[0].status,'pending');
 q.candidates[0].status='rejected';fs.writeFileSync(queueOutput,JSON.stringify(q));
 run('merge-editorial-queue.js',queueInput,queueOutput);
 q=JSON.parse(fs.readFileSync(queueOutput));assert.equal(q.candidates[0].status,'rejected');
 console.log('Editorial queue and verified publication regression passed');
}finally{fs.rmSync(root,{recursive:true,force:true})}

