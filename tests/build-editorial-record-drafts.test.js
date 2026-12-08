'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { buildDrafts } = require('../scripts/build-editorial-record-drafts');
const { reviewCandidate } = require('../scripts/review-editorial-evidence');
const { buildAutomaticPublications } = require('../scripts/build-automated-publications');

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
