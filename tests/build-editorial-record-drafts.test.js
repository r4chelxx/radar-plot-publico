'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { buildDrafts, opportunityPresentation } = require('../scripts/build-editorial-record-drafts');
const { reviewCandidate } = require('../scripts/review-editorial-evidence');
const { buildAutomaticPublications } = require('../scripts/build-automated-publications');

test('removes source navigation and promotional headline from evidenced opportunity drafts', () => {
 const jeduca=opportunityPresentation('https://jeduca.org.br/noticia/abertas-as-inscricoes-para-a-categoria-estudante-do-8-edital-de-jornalismo-de-educacao',
  'Abertas as inscrições para a Categoria Estudante do 8º Edital de Jornalismo de Educação',
  'Este site usa cookies e dados pessoais. OK ASSOCIE-SE LOGIN ASSOCIADO Editais Abertas as inscrições. Até 29 de janeiro, estudantes universitários recém-formados podem inscrever seus TCCs sobre jornalismo de educação para concorrer a prêmios de até R$ 4,5 mil 16/11/2026 Redação Jeduca.');
 assert.match(jeduca.summary,/^Até 29 de janeiro, estudantes/);
 assert.doesNotMatch(jeduca.summary,/cookies|LOGIN|Redação Jeduca/);
 const faspe=opportunityPresentation('https://www.globalsouthopportunities.com/2026/09/03/faspe-2/',
  'How to Apply for the FASPE Journalism Fellowship 2027: Fully Funded Two-Week Ethics and Leadership Program for Journalists - Global South Opportunities',
  'The FASPE Journalism Fellowship 2027 is now open for applications. The program includes a two-week ethics seminar for journalists.');
 assert.equal(faspe.title,'FASPE Journalism Fellowship 2027');
});

test('attributes CVM CKAN dataset pages to the agency and removes the portal suffix', () => {
  const id = 'cvm-dataset-fixture';
  const url = 'https://dados.cvm.gov.br/dataset/adm_fii-cad';
  const page = {
    id, title: 'Administradores de FII: Informação Cadastral',
    url, source: 'CVM — Dados Abertos',
    audit: {
      finalUrl: url,
      pageTitle: 'Administradores de FII: Informação Cadastral - Portal Dados Abertos CVM',
      pageDescription: 'Dados cadastrais de Administradores de Fundos de Investimento Imobiliário.',
      evidenceText: 'CVM — Portal Dados Abertos. Dados cadastrais de Administradores de Fundos de Investimento Imobiliário. Dados e recursos CSV. Periodicidade de atualização diária. A base não inclui os registros de administradores sem cadastro ativo.',
      checkedAt: '2026-11-27T19:25:38.018Z',
      httpStatus: 200,
      contentType: 'text/html; charset=utf-8',
      tabularData: [{ rows: 9, columns: 2 }],
      resourceLinks: [],
      structuredData: []
    }
  };
  const checks = {
    datasetSignal: true, directResource: true, webAccess: true,
    format: true, coverage: true
  };
  const result = buildDrafts(
    { candidates: [page] },
    { records: [{ id, category: 'datasets', decision: 'evidence_complete_for_record_draft', publicationReady: false, checks }] }
  );
  assert.equal(result.drafts.length, 1);
  assert.equal(result.drafts[0].recordDraft.org, 'Comissão de Valores Mobiliários (CVM)');
  assert.equal(result.drafts[0].recordDraft.name, 'Administradores de FII: Informação Cadastral');
  assert.deepEqual(result.drafts[0].missingFields, []);
});


test('uses explicit applicant-group sentence as opportunity scope', () => {
  const id = 'taz-rest-resilience-scope';
  const url = 'https://taz.de/taz-panterstiftung/rest-resilience-fellowship/';
  const page = {
    id, title: 'Rest & Resilience Fellowship 2027', url, category: 'opportunities',
    audit: {
      finalUrl: url,
      pageTitle: 'The Rest & Resilience Fellowship 2027',
      pageDescription: 'A fellowship for journalists at risk from abroad.',
      evidenceText: 'The Rest & Resilience Fellowship 2027. Journalists at risk from abroad can apply for the program. Application deadline: December 6, 2026.',
      checkedAt: '2026-11-29T12:00:00.000Z',
      httpStatus: 200, contentType: 'text/html; charset=utf-8',
      structuredData: [], resourceLinks: [], tabularData: []
    }
  };
  const result = buildDrafts(
    { candidates: [page] },
    { records: [{ id, category: 'opportunities', decision: 'evidence_complete_for_record_draft', publicationReady: false, checks: { callSignal: true, eligibility: true, deadline: '2026-12-06' } }] }
  );
  assert.equal(result.drafts.length, 1);
  assert.equal(result.drafts[0].recordDraft.scope, 'Journalists at risk from abroad can apply for the program.');
  assert.equal(result.drafts[0].recordDraft.eligibility, 'parcial');
  assert.ok(!result.drafts[0].missingFields.includes('scope'));
});

test('uses source-verified organization metadata for a dataset record', () => {
  const id = 'municipal-tree-data';
  const url = 'https://data.example.gov/dataset/municipal-trees';
  const page = {
    id, title: 'Municipal Tree Inventory', url, category: 'datasets',
    audit: {
      finalUrl: url,
      pageTitle: 'Municipal Tree Inventory',
      pageDescription: 'Annual tree inventory data for local planning.',
      evidenceText: 'Annual tree inventory data for local planning. Salvador Environmental Data Office.',
      structuredEvidence: { organization: 'Salvador Environmental Data Office' },
      checkedAt: '2026-11-29T12:00:00.000Z',
      httpStatus: 200, contentType: 'text/html; charset=utf-8',
      structuredData: [], resourceLinks: [], tabularData: []
    }
  };
  const checks = { datasetSignal: true, directResource: true, webAccess: true, format: true, coverage: true };
  const result = buildDrafts(
    { candidates: [page] },
    { records: [{ id, category: 'datasets', decision: 'evidence_complete_for_record_draft', publicationReady: false, checks }] }
  );
  assert.equal(result.drafts.length, 1);
  assert.equal(result.drafts[0].recordDraft.org, 'Salvador Environmental Data Office');
  assert.ok(!result.drafts[0].missingFields.includes('org'));
});


test('preserves an explicitly attributed lowercase brand in the Taz fellowship organization',()=>{
  const id='rest-resilience-2027';
  const url='https://taz.de/taz-panterstiftung/rest-resilience-fellowship/!v=fixture/';
  const checkedAt='2026-11-30T18:21:15.117Z';
  const text='The Rest & Resilience Fellowship 2027. Journalists at risk from abroad can apply for the program. The fellowship has been held by the taz Panter Foundation annually since 2015. The call for applications is now open for 2027. Application deadline: December 6, 2026, at 11:59 p.m. (CET). The newsroom describes a collaborative environment for its staff.';
  const candidate={id,category:'opportunities',status:'pending',title:'Rest & Resilience Fellowship 2027',url,audit:{finalUrl:url,httpStatus:200,contentType:'text/html; charset=utf-8',checkedAt,pageTitle:'Call for Applications — The Rest & Resilience Fellowship 2027 | taz.de',pageDescription:text,evidenceText:text,structuredData:[],structuredEvidence:{title:'Call for Applications — The Rest & Resilience Fellowship 2027',description:text,organization:'the taz Panter Foundation',deadline:'2026-12-06',eligibility:'Journalists at risk from abroad can apply for the program.',eligibilityExplicit:true,status:'aberta',sourceType:'Offer'},resourceLinks:[],tabularData:[]}};
  const review=reviewCandidate(candidate,new Date(checkedAt));
  assert.equal(review.decision,'evidence_complete_for_record_draft');
  const draft=buildDrafts({candidates:[candidate]},{records:[review]},checkedAt);
  assert.equal(draft.drafts[0].recordDraft.org,'The taz Panter Foundation');
  assert.deepEqual(draft.drafts[0].recordDraft.themes,['Jornalismo']);
  assert.deepEqual(draft.drafts[0].missingFields,[]);
  const publication=buildAutomaticPublications(draft,{approved:[]},new Date(checkedAt));
  assert.equal(publication.summary.automaticallyApproved,1);
});


test('preserves multilingual applicant scope and nationality restrictions in drafts',()=>{
 const {eligibilityScope}=require('../scripts/build-editorial-record-drafts');
 for(const text of ['Periodistas pueden postular de cualquier medio. Deben ser de nacionalidad colombiana.','Les journalistes peuvent candidater. Ils doivent être de nationalité française.']){
  const scope=eligibilityScope(text);
  assert.ok(scope,text);
  assert.match(scope,/nacionalidad|nationalité/);
 }
});

test('tool descriptions do not repeat a limitation already present in the source description',()=>{
 const description='A tool for data analysis and interactive maps. Requires an account.';
 const candidate={id:'tool-dedup',url:'https://example.org/tool',audit:{pageTitle:'Map software',pageDescription:description,evidenceText:description,httpStatus:200,contentType:'text/html',checkedAt:'2026-12-08T12:00:00Z',structuredData:[]}};
 const review={records:[{id:candidate.id,category:'tools',decision:'evidence_complete_for_record_draft',publicationReady:false,checks:{productSignal:true,function:true,access:true}}]};
 const result=buildDrafts({candidates:[candidate]},review,'2026-12-08T12:00:00Z');
 assert.equal(result.drafts[0].recordDraft.desc,description);
});

test('multiple Dataset distributions carry download formats and named geography through drafting',()=>{
 const at='2026-12-08T12:00:00Z';
 const c={id:'multi',category:'datasets',url:'https://example.org/data',audit:{pageTitle:'Global municipal data',httpStatus:200,contentType:'text/html',checkedAt:at,evidenceText:'A dataset covering global municipal observations for 2025. The dataset does not include private services.',structuredData:[{'@type':'Dataset',name:'Global municipal data',description:'Annual municipal observations covering global public services.',publisher:{name:'Statistics Institute'},temporalCoverage:'2025',spatialCoverage:{'@type':'Place',name:'Brazil'},distribution:[{'@type':'DataDownload',contentUrl:'https://example.org/data.csv',encodingFormat:'text/csv'}]}]}};
 const review=reviewCandidate(c,new Date(at));
 assert.equal(review.checks.directResource,true);
 const draft=buildDrafts({candidates:[c]},{records:[review]},at).drafts[0];
 assert.ok(draft);
 assert.equal(draft.recordDraft.api,'https://example.org/data.csv');
 assert.equal(draft.recordDraft.format,'text/csv');
 assert.equal(draft.recordDraft.geoUnit,'Brazil');
 assert.equal(draft.missingFields.includes('api'),false);
 assert.equal(draft.missingFields.includes('format'),false);
 assert.equal(buildAutomaticPublications({drafts:[draft]},{approved:[]},new Date(at)).summary.automaticallyApproved,1);
});

test('SoilGrids keeps documented uncertainty, paused API and raster resolution through approval',()=>{
 const at='2026-12-07T01:19:41.972Z';
 const text='SoilGrids provides global soil maps. The outputs of SoilGrids are global soil property maps at six standard depth intervals at a spatial resolution of 250 meters. Prediction uncertainty is quantified by the lower and upper limits of a 90% prediction interval. Unfortunately, we are currently experiencing issues with the REST API for SoilGrids, and have decided to temporarily pause the service. It is still under active development (beta stage). WebDAV: download the complete global maps in VRT format. Last updated on 2025-12-18.';
 const c={id:'soilgrids',category:'datasets',url:'https://docs.isric.org/globaldata/soilgrids/index.html',audit:{httpStatus:200,contentType:'text/html',checkedAt:at,pageTitle:'SoilGrids global dataset',pageDescription:'Global soil property maps at 250 meters with uncertainty estimates.',evidenceText:text,structuredData:[],resourceLinks:[{url:'https://files.isric.org/soilgrids/latest/data/',label:'Official SoilGrids data files'}]}};
 const r=reviewCandidate(c,new Date(at)),drafts=buildDrafts({candidates:[c]},{records:[r]},at),d=drafts.drafts[0];
 assert.deepEqual(d.missingFields,[]);
 assert.equal(d.recordDraft.org,'ISRIC');
 assert.match(d.recordDraft.limitations,/temporarily pause/);
 assert.match(d.recordDraft.limitations,/prediction interval/);
 assert.match(d.recordDraft.granularity,/250 meters/);
 assert.doesNotMatch(d.recordDraft.frequency,/2025-12-18/);
 assert.equal(buildAutomaticPublications(drafts,{approved:[]},new Date(at)).summary.automaticallyApproved,1);
 // The historical snapshot cannot be promoted later without a new source check.
 assert.equal(buildAutomaticPublications(drafts,{approved:[]},new Date('2026-12-08T12:00:00Z')).summary.automaticallyApproved,0);
});
test('a Poynter directory mixing several calls does not become a complete opportunity',()=>{
 const r=reviewCandidate({id:'shop',url:'https://poynter.org/shop',audit:{httpStatus:200,contentType:'text/html',pageTitle:'Journalism, Media & Communication Training',evidenceText:'Journalism awards and training. Applications are open to journalists. Apply by January 8, 2099. Eligibility: open to journalists.',finalUrl:'https://www.poynter.org/shop/'}});
 assert.equal(r.category,'uncategorized');
 assert.equal(r.decision,'pending_more_evidence');
});

test('completes a source sentence for a calculator without turning a short label into prose',()=>{
 const url='https://www.thecalculatorsite.com/math/percentage-change.php';
 const sentence='Use this calculator to work out the percentage increase or decrease from one number to another';
 const candidate={id:'calculator-fixture',title:'Percentage Change Calculator',url,category:'tools',audit:{finalUrl:url,pageTitle:'Percentage Change Calculator',pageDescription:sentence,evidenceText:sentence+' Free online calculator with documented inputs and results.',httpStatus:200,checkedAt:new Date().toISOString(),structuredData:[]}};
 const review={records:[{id:candidate.id,category:'tools',decision:'evidence_complete_for_record_draft',publicationReady:false,checks:{productSignal:true,function:true,access:true}}]};
 const result=buildDrafts({candidates:[candidate]},review);
 assert.equal(result.drafts[0].recordDraft.desc,sentence+'.');
 const label={...candidate,id:'label-fixture',audit:{...candidate.audit,pageDescription:'Online chart maker',evidenceText:'Online chart maker'}};
 const other=buildDrafts({candidates:[label]},{records:[{...review.records[0],id:label.id}]});
 assert.equal(other.drafts[0].recordDraft.desc,'Online chart maker');
});
