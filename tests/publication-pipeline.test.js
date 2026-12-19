'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const vm = require('node:vm');

test('two verified drafts reach the public catalog while a failed source stays in review', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'radar-publication-pipeline-'));
  const scripts = path.resolve(__dirname, '../scripts');
  const writeJson = (file, value) =>
    fs.writeFileSync(path.join(root, file), JSON.stringify(value));
  const readJson = file => JSON.parse(fs.readFileSync(path.join(root, file), 'utf8'));
  const run = (script, args, preload) => JSON.parse(execFileSync(
    process.execPath,
    [...(preload ? ['--require', path.join(root, preload)] : []), path.join(scripts, script), ...args],
    {
      cwd: root,
      encoding: 'utf8',
      env: { ...process.env, RADAR_TRANSLATION_URL: '', RADAR_ENABLE_AUTOMATIC_PUBLICATION: 'true' }
    }
  ));
  const readCatalog = file => {
    const context = { window: { RADAR_PARTS: {} } };
    vm.runInNewContext(fs.readFileSync(path.join(root, file), 'utf8'), context);
    return JSON.parse(JSON.stringify(context.window.RADAR_PARTS));
  };

  try {
    fs.mkdirSync(path.join(root, 'data'));
    fs.mkdirSync(path.join(root, 'intake'));
    fs.symlinkSync(scripts, path.join(root, 'scripts'), 'dir');
    for (const file of ['opportunities', 'public-opportunities', 'datasets', 'tools', 'changelog']) {
      const category = file.replace(/^public-/, '');
      fs.writeFileSync(path.join(root, 'data', file + '.js'),
        'window.RADAR_PARTS=window.RADAR_PARTS||{};\nwindow.RADAR_PARTS.' + category + '=[\n];\n');
    }
    const checkedAt = new Date().toISOString();
    const deadline = '2099-12-31';
    const description = 'A bolsa financia projetos de reportagem investigativa e a produção de séries jornalísticas de interesse público.';
    const scope = 'Podem se candidatar jornalistas independentes e equipes de redações de qualquer país.';
    const candidate = (id, title) => {
      const url = 'https://foundation.example/edital/' + id;
      return {
        id, title, url, category: 'opportunities',
        audit: {
          checkedAt, httpStatus: 200, contentType: 'text/html', finalUrl: url,
          pageTitle: title, pageDescription: description,
          evidenceText: 'Fundação Exemplo. Inscrições abertas. ' + description + ' ' + scope +
            ' Prazo de inscrição: 31 de dezembro de 2099.',
          structuredEvidence: { organization: 'Fundação Exemplo', eligibility: scope, eligibilityExplicit: true }
        }
      };
    };
    const candidates = [
      candidate('bolsa-reportagem', 'Bolsa Exemplo de Reportagem Investigativa'),
      candidate('bolsa-documentario', 'Bolsa Exemplo de Documentário'),
      candidate('bolsa-investigacao', 'Bolsa Exemplo de Investigação Ambiental')
    ];
    const reviews = candidates.map(({ id, category }) => ({
      id, category, publicationReady: false,
      decision: 'evidence_complete_for_record_draft',
      checks: { callSignal: true, eligibility: true, deadline }
    }));
    writeJson('queue.json', { candidates });
    writeJson('evidence.json', { records: reviews });
    const persisted = 'intake/approved-publications.json';
    const combined = 'combined.json';
    writeJson(persisted, { schemaVersion: 1, approved: [] });
    run('build-editorial-record-drafts.js', ['queue.json', 'evidence.json', 'drafts.json']);
    assert.equal(run('build-automated-publications.js',
      ['drafts.json', persisted, combined]).automaticallyApproved, 3);
    run('translate-editorial-drafts.js', [combined, '--defer-without-service']);
    const filter = run('filter-rejected-approvals.js', [combined]);
    assert.deepEqual(filter.rejected, []);

    // The publication preflight uses the real CLI with deterministic HTTP responses.
    fs.writeFileSync(path.join(root, 'http-fixture.cjs'), `
      global.fetch = async url => ({ status:
        url === ${JSON.stringify(candidates[0].url)} || url === ${JSON.stringify(candidates[2].url)} ? 200 :
        url === ${JSON.stringify(candidates[1].url)} ? 503 : 404 });
    `);
    const preflight = run('check-new-editorial-links.js', [combined], 'http-fixture.cjs');
    assert.equal(preflight.ready, 2);
    assert.deepEqual(preflight.retained.map(item => item.id), ['bolsa-documentario']);
    assert.match(readJson(combined + '.review-needed.json').records[0].reason, /source-access/);
    const published = run('publish-approved.js', [combined]);
    assert.equal(published.published, 2);
    assert.deepEqual(published.rejected, []);

    const catalog = readCatalog('data/public-opportunities.js').opportunities;
    assert.deepEqual(catalog.map(item => item.id), ['bolsa-reportagem','bolsa-investigacao']);
    assert.equal(catalog[0].scope, scope);
    assert.equal(catalog[0].deadline, deadline);
    const changelog = readCatalog('data/changelog.js').changelog;
    assert.deepEqual(changelog.flatMap(entry => entry.items.map(item => item.id)), ['bolsa-reportagem','bolsa-investigacao']);
    assert.equal(run('record-published-approvals.js', [combined]).catalogVerified, 2);
    assert.deepEqual(readJson(persisted).approved.map(entry => entry.record.id), ['bolsa-reportagem','bolsa-investigacao']);

    const repeated = run('build-automated-publications.js', ['drafts.json', persisted, combined]);
    assert.equal(repeated.skipped.duplicate, 2);
    assert.equal(run('check-new-editorial-links.js', [combined], 'http-fixture.cjs').ready, 2);
    assert.equal(run('publish-approved.js', [combined]).published, 0);
    assert.deepEqual(readCatalog('data/changelog.js').changelog, changelog);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});
