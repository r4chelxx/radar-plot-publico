'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { buildDrafts } = require('../scripts/build-editorial-record-drafts');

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
      evidenceText: 'CVM — Portal Dados Abertos. Dados cadastrais de Administradores de Fundos de Investimento Imobiliário. Dados e recursos CSV. Periodicidade de atualização diária.',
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
