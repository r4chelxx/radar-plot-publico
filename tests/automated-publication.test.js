'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),crypto=require('node:crypto');
const {buildAutomaticPublications}=require('../scripts/build-automated-publications');
test('opportunities closing today remain eligible until Bahia midnight rather than UTC midnight',()=>{
 const at='2026-11-17T02:00:00Z',source='https://official.example/grant';
 const draft={id:'grant',category:'opportunities',status:'draft_only',publicationReady:false,reviewDecision:'evidence_complete_for_record_draft',source:{url:source,httpStatus:200,contentType:'text/html',checkedAt:at},missingFields:[],evidence:{sourceExcerpt:'Applications are open for this journalism grant. Eligibility and the November 16 deadline are documented.',checks:{callSignal:true,eligibility:true}},recordDraft:{id:'grant',title:'Journalism grant',org:'Foundation',summary:'Funding for investigative reporting.',type:'Grant',scope:'Journalists worldwide.',deadline:'2026-11-16',deadlineStatus:'Confirmed on the official call.',eligibility:'parcial',status:'aberta',rules:source}};
 assert.equal(buildAutomaticPublications({drafts:[draft]},{approved:[]},new Date(at)).summary.automaticallyApproved,1);
 assert.equal(buildAutomaticPublications({drafts:[draft]},{approved:[]},new Date('2026-11-17T03:01:00Z')).summary.automaticallyApproved,0);
});
test('a discovery aggregator cannot stand in for the primary opportunity call',()=>{
 const at='2026-12-14T17:00:00Z',url='https://www.globalsouthopportunities.com/2026/09/03/faspe-2/';
 const draft={id:'faspe-2027',category:'opportunities',status:'draft_only',publicationReady:false,reviewDecision:'evidence_complete_for_record_draft',source:{url,httpStatus:200,contentType:'text/html',checkedAt:at},missingFields:[],evidence:{sourceExcerpt:'FASPE Journalism Fellowship 2027. Applications are open to journalists. Apply by January 3, 2027.',checks:{callSignal:true,eligibility:true,deadline:'2027-01-03'}},recordDraft:{id:'faspe-2027',title:'FASPE Journalism Fellowship 2027',org:'FASPE',summary:'The fellowship supports journalists in a programme on professional ethics.',type:'Fellowship',scope:'Journalists can apply.',deadline:'2027-01-03',deadlineStatus:'Deadline confirmed.',eligibility:'parcial',status:'aberta',rules:url}};
 const result=buildAutomaticPublications({drafts:[draft]},{approved:[]},new Date(at));
 assert.equal(result.summary.automaticallyApproved,0);
 assert.equal(result.summary.evidenceFailures['opportunity-needs-primary-source'],1);
 assert.equal(result.reviewNeeded.records[0].reason,'opportunity-needs-primary-source');
});
const now=new Date(),checkedAt=now.toISOString();
const complete={id:'complete-tool',category:'tools',status:'draft_only',publicationReady:false,reviewDecision:'evidence_complete_for_record_draft',source:{url:'https://example.org/tool',httpStatus:200,contentType:'text/html',checkedAt},evidence:{sourceExcerpt:'Official product page describes the data analysis tool and access details.',checks:{productSignal:true,function:true,access:true}},missingFields:[],recordDraft:{id:'complete-tool',name:'Research data tool',kind:'data analysis',url:'https://example.org/tool',desc:'Official product page describes the data analysis tool and how journalists can use it. Limitations are not stated; check official docs and license.'}};
test('J-Lab learning publications cannot be approved as software tools',()=>{
 const learning={...complete,source:{...complete.source,url:'https://j-lab.org/publications/new-media-makers-toolkit/'},recordDraft:{...complete.recordDraft,name:'New Media Makers',url:'https://j-lab.org/publications/new-media-makers-toolkit/',desc:'A learning module filled with original reporting and accompanying videos. Download the PDF.'},evidence:{...complete.evidence,sourceExcerpt:'This learning module is filled with original reporting. Publication Date: June 2, 2009. Download the pdf.'}};
 assert.equal(buildAutomaticPublications({drafts:[learning]},{approved:[]},now).summary.automaticallyApproved,0);
});
test('a product may mention its blog or community; editorial identities stay rejected',()=>{
 const tool={...complete,recordDraft:{...complete.recordDraft,name:'3D graphics library',desc:'A JavaScript library for creating interactive graphics, with documentation, community examples, a project blog and report exports.'}};
 assert.equal(buildAutomaticPublications({drafts:[tool]},{approved:[]},now).summary.automaticallyApproved,1);
 const blog={...tool,recordDraft:{...tool.recordDraft,name:'Maps Mania',desc:'Maps Mania is a blog dedicated to mapping tools and interactive graphics.'}};
 assert.equal(buildAutomaticPublications({drafts:[blog]},{approved:[]},now).summary.automaticallyApproved,0);
 const podcast={...tool,evidence:{...tool.evidence,structuredData:[{'@type':'PodcastSeries'}]}};
 assert.equal(buildAutomaticPublications({drafts:[podcast]},{approved:[]},now).summary.automaticallyApproved,0);
});
test('approves only fresh, complete, category-checked drafts and preserves item evidence',()=>{
 const stale={...complete,id:'stale-tool',recordDraft:{...complete.recordDraft,id:'stale-tool'},source:{...complete.source,checkedAt:new Date(now.getTime()-25*60*60*1000).toISOString()}};
 const incomplete={...complete,id:'incomplete-tool',recordDraft:{...complete.recordDraft,id:'incomplete-tool',desc:null},missingFields:['desc']};
 const failedCheck={...complete,id:'failed-tool',recordDraft:{...complete.recordDraft,id:'failed-tool'},evidence:{...complete.evidence,checks:{...complete.evidence.checks,function:false}}};
 const result=buildAutomaticPublications({drafts:[complete,stale,incomplete,failedCheck]},{approved:[]},now);
 assert.equal(result.summary.automaticallyApproved,1);
 assert.deepEqual(result.summary.byCategory,{opportunities:0,datasets:0,tools:1});
 assert.equal(result.summary.skipped.staleSource,1);
 assert.equal(result.summary.skipped.missingFields,1);
 assert.equal(result.summary.skipped.failedEvidenceChecks,1);
 const approval=result.manifest.approved[0];
 assert.equal(approval.review.reviewedBy,'Radar evidence gate v1');
 assert.equal(approval.review.officialUrl,complete.source.url);
 assert.equal(approval.review.evidenceHash,crypto.createHash('sha256').update(complete.evidence.sourceExcerpt).digest('hex'));
});
test('does not add a machine approval when a human approval already owns the same id or source',()=>{
 const human={category:'tools',record:{id:'complete-tool',url:'https://example.org/tool'},review:{decision:'approved'}};
 const result=buildAutomaticPublications({drafts:[complete]},{approved:[human]},now);
 assert.equal(result.summary.manualApproved,1);
 assert.equal(result.summary.automaticallyApproved,0);
 assert.equal(result.summary.skipped.duplicate,1);
});

test('does not auto-approve a tool when source evidence lacks access terms',()=>{
 const unsupported={...complete,evidence:{...complete.evidence,sourceExcerpt:'Official product page describes a data analysis tool that lets researchers create interactive charts from public records.'}};
 const result=buildAutomaticPublications({drafts:[unsupported]},{approved:[]},now);
 assert.equal(result.summary.automaticallyApproved,0);
 assert.equal(result.summary.skipped.failedEvidenceChecks,1);
});

test('accepts explicit phone or PC access paths as access evidence',()=>{
 const mobile={...complete,evidence:{...complete.evidence,sourceExcerpt:'Official data analysis software lets users explore public records on your phone or PC.'}};
 const result=buildAutomaticPublications({drafts:[mobile]},{approved:[]},now);
 assert.equal(result.summary.automaticallyApproved,1);
});

test('accepts verified XHTML pages and rejects unrelated content types',()=>{
 const xhtml={...complete,source:{...complete.source,contentType:'application/xhtml+xml; charset=utf-8'}};
 assert.equal(buildAutomaticPublications({drafts:[xhtml]},{approved:[]},now).summary.automaticallyApproved,1);
 const json={...complete,source:{...complete.source,contentType:'application/json'}};
 assert.equal(buildAutomaticPublications({drafts:[json]},{approved:[]},now).summary.automaticallyApproved,0);
});


test('calendar-invalid deadlines and closed records cannot receive automatic approval',()=>{
 const at='2026-12-08T12:00:00Z',url='https://official.example/call';
 const draft={category:'opportunities',status:'draft_only',publicationReady:false,reviewDecision:'evidence_complete_for_record_draft',source:{url,httpStatus:200,contentType:'text/html',checkedAt:at},missingFields:[],evidence:{sourceExcerpt:'Applications for this journalism grant are open to journalists. Eligibility is documented.',checks:{callSignal:true,eligibility:true}},recordDraft:{id:'call',title:'Journalism grant',org:'Foundation',summary:'Reporting support.',type:'Grant',scope:'Journalists worldwide',deadline:'2027-02-30',deadlineStatus:'Confirmed',eligibility:'parcial',status:'aberta',rules:url}};
 assert.equal(buildAutomaticPublications({drafts:[draft]},{approved:[]},new Date(at)).summary.automaticallyApproved,0);
 draft.recordDraft.deadline='2027-03-01';
 assert.equal(buildAutomaticPublications({drafts:[draft]},{approved:[]},new Date(at)).summary.automaticallyApproved,1);
 draft.recordDraft.status='encerrada';
 assert.equal(buildAutomaticPublications({drafts:[draft]},{approved:[]},new Date(at)).summary.automaticallyApproved,0);
});

test('drafts retained before approval enter privacy-safe evidence retry processing',()=>{
 const {collect,validate}=require('../scripts/review-retry-index');
 const missing={...complete,recordDraft:{...complete.recordDraft,id:'missing',desc:null},missingFields:['desc']};
 const stale={...complete,recordDraft:{...complete.recordDraft,id:'stale',url:'https://example.org/stale'},source:{...complete.source,url:'https://example.org/stale',checkedAt:new Date(now.valueOf()-2*86400000).toISOString()}};
 const result=buildAutomaticPublications({drafts:[missing,stale]},{approved:[]},now);
 assert.equal(result.summary.automaticallyApproved,0);
 assert.equal(result.reviewNeeded.records.length,2);
 assert.match(result.reviewNeeded.records[0].reason,/incomplete draft fields.*desc/);
 assert.match(result.reviewNeeded.records[1].reason,/stale draft evidence/);
 const retry=collect(result.reviewNeeded);
 assert.equal(retry.index.items.length,2);
 assert.ok(retry.index.items.every(x=>x.kinds.includes('evidence')));
 validate(retry.index);
 assert.doesNotMatch(JSON.stringify(retry.index),/example.org|Official product/);
});
test('existing manual approvals do not create redundant retry pointers for stale drafts',()=>{
 const stale={...complete,source:{...complete.source,checkedAt:new Date(now.valueOf()-2*86400000).toISOString()}};
 const result=buildAutomaticPublications({drafts:[stale]},{approved:[{category:'tools',record:complete.recordDraft}]},now);
 assert.equal(result.reviewNeeded.records.length,0);
});

test('CLI persists pre-approval retention alongside the manifest for the existing retry workflow',()=>{
 const fs=require('node:fs'),os=require('node:os'),path=require('node:path'),cp=require('node:child_process');
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'radar-draft-retry-'));
 try{
  const draft={...complete,source:{...complete.source,checkedAt:new Date().toISOString()},recordDraft:{...complete.recordDraft,desc:null},missingFields:['desc']};
  fs.writeFileSync(root+'/drafts.json',JSON.stringify({drafts:[draft]}));
  fs.writeFileSync(root+'/manual.json',JSON.stringify({approved:[]}));
  cp.execFileSync(process.execPath,[path.resolve('scripts/build-automated-publications.js'),'drafts.json','manual.json','approved.json'],{cwd:root});
  assert.equal(JSON.parse(fs.readFileSync(root+'/approved.json')).approved.length,0);
  const retained=JSON.parse(fs.readFileSync(root+'/approved.json.review-needed.json'));
  assert.equal(retained.records.length,1);
  assert.match(retained.records[0].reason,/incomplete draft fields/);
 }finally{fs.rmSync(root,{recursive:true,force:true})}
});

test('published opportunity IDs and URLs prevent duplicate automatic approvals when absent from the approval manifest',()=>{
 const url='https://example.org/existing-call',published=[{id:'existing-call',rules:url}];
 const at=now.toISOString();
 const draft={category:'opportunities',status:'draft_only',publicationReady:false,reviewDecision:'evidence_complete_for_record_draft',source:{url,httpStatus:200,contentType:'text/html',checkedAt:at},missingFields:[],evidence:{sourceExcerpt:'Applications are open for this journalism fellowship. Eligibility and deadline details are on the official page.',checks:{callSignal:true,eligibility:true}},recordDraft:{id:'existing-call',title:'Journalism Fellowship',org:'Foundation',summary:'Support for journalism.',type:'Fellowship',scope:'Journalists worldwide.',deadline:'2027-02-01',deadlineStatus:'Confirmed on official call.',eligibility:'parcial',status:'aberta',rules:url}};
 const result=buildAutomaticPublications({drafts:[draft]},{approved:[]},now,published);
 assert.equal(result.summary.automaticallyApproved,0);
 assert.equal(result.summary.skipped.duplicate,1);
});

test('a repository description may mention a reporting series without changing its software category',()=>{
 const {buildDrafts}=require('../scripts/build-editorial-record-drafts');
 const url='https://github.com/documentedny-com/tiktok-content-reupload-tracker';
 const title='GitHub - documentedny-com/tiktok-content-reupload-tracker: Tools used in a reporting series';
 const description='Tools to track re-uploaded TikTok content, used in an investigative reporting series.';
 const candidate={id:'repository',url,audit:{checkedAt,httpStatus:200,contentType:'text/html',finalUrl:url,pageTitle:title,pageDescription:description,
  evidenceText:'The repository contains a video re-upload analysis pipeline. Requirements: Python 3.10. Setup: pip install -r requirements.txt. MIT License.'}};
 const review={id:candidate.id,category:'tools',decision:'evidence_complete_for_record_draft',publicationReady:false,checks:{productSignal:true,function:true,access:true}};
 const drafts=buildDrafts({candidates:[candidate]},{records:[review]},checkedAt);
 assert.equal(drafts.drafts[0].recordDraft.kind,'Código em Python');
 assert.equal(buildAutomaticPublications(drafts,{approved:[]},now).summary.automaticallyApproved,1);
 const unsupported={...complete,evidence:{...complete.evidence,sourceExcerpt:'This data analysis tool generates interactive charts from government statistics.'}};
 const rejected=buildAutomaticPublications({drafts:[unsupported]},{approved:[]},now);
 assert.equal(rejected.summary.evidenceFailures['tool-access-evidence'],1);
 assert.equal(rejected.reviewNeeded.records[0].reason,'tool-access-evidence');
 const {collect}=require('../scripts/review-retry-index');
 assert.equal(collect(rejected.reviewNeeded).matched,1);
});

test('a published World Bank aid series is recognized through its catalog or API alias',()=>{
 const code='5.1.2_GEO.TOTA.AID.UNICEF';
 const existing={id:'existing',url:'https://databank.worldbank.org/metadataglossary/global-partnership-for-education/series/'+code};
 const draft={status:'draft_only',publicationReady:false,reviewDecision:'evidence_complete_for_record_draft',category:'datasets',
  recordDraft:{id:'other',url:'https://data.worldbank.org/indicator/'+code}};
 const result=buildAutomaticPublications({drafts:[draft]},{approved:[]},now,[],{datasets:[existing]});
 assert.equal(result.summary.skipped.duplicate,1);
 assert.deepEqual(result.reviewNeeded.records,[]);
});

test('duplicate check reads the opportunity catalog actually served to the public',()=>{
 const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
 const {readPublishedOpportunityCatalogs}=require('../scripts/build-automated-publications');
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'radar-public-catalog-gate-'));
 try{
  const write=(file,records)=>fs.writeFileSync(path.join(dir,file),'window.RADAR_PARTS=window.RADAR_PARTS||{};window.RADAR_PARTS.opportunities='+JSON.stringify(records)+';');
  write('opportunities.js',[{id:'internal-only',rules:'https://example.org/hidden'}]);
  write('public-opportunities.js',[{id:'visible',rules:'https://example.org/visible'}]);
  assert.deepEqual(Array.from(readPublishedOpportunityCatalogs(dir),x=>x.id),['visible']);
  fs.rmSync(path.join(dir,'public-opportunities.js'));
  assert.deepEqual(Array.from(readPublishedOpportunityCatalogs(dir),x=>x.id),['internal-only']);
 }finally{fs.rmSync(dir,{recursive:true,force:true})}
});

test('a tool with unfinished public prose stays in review rather than counting as approved',()=>{
 const draft={...complete,recordDraft:{...complete.recordDraft,id:'unfinished-tool',desc:'Official product page describes the data analysis tool and how journalists can use it without a complete ending'}};
 const result=buildAutomaticPublications({drafts:[draft]},{approved:[]},new Date());
 assert.equal(result.summary.automaticallyApproved,0);
 assert.equal(result.summary.evidenceFailures['tool-description-incomplete'],1);
 assert.equal(result.reviewNeeded.records[0].reason,'tool-description-incomplete');
});
