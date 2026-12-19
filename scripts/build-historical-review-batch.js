'use strict';
// A review batch records what to check next and never changes editorial decisions.
const fs = require('node:fs');
const { identity } = require('./lead-identity');
const { deadlinePassed, daysUntil, validDate } = require('../data/deadlines');

const categories = ['opportunities', 'datasets', 'tools'];
const terminal = new Set(['published', 'rejected', 'duplicate', 'archived', 'approved']);

function buildHistoricalBatch(state, review, evidence, limit = 60, now = new Date()) {
  const byId = new Map((review.candidates || []).map(item => [item.id, item]));
  const byEvidence = new Map();
  for (const result of evidence.results || []) {
    try { byEvidence.set(result.historicalId || identity(result.url).id, result); } catch {}
  }
  const active = Object.entries(state.leads || {}).filter(([, lead]) =>
    lead.classification === 'needs-editorial-review' && !terminal.has(lead.editorialStatus));
  const editorial = [], exploratory = [];
  for (const [id, lead] of active) {
    const current = byId.get(id), technical = byEvidence.get(id);
    const category = categories.includes(technical?.recoveredCategory) ? technical.recoveredCategory : lead.category;
    const pageStatus = technical?.pageStatus || current?.pageStatus || lead.pageStatus || 'not-inspected';
    const checked = pageStatus === 'html-fetched';
    const facts = technical?.structuredEvidence || current?.structuredEvidence || {};
    const due = { deadline: facts.deadline, deadlineAt: facts.deadlineAt, deadlineStatus: facts.deadlineStatus };
    const hasDeadline = checked && category === 'opportunities' && validDate(due.deadline);
    const remaining = hasDeadline ? daysUntil(due.deadline, now) : null;
    const closed = checked && category === 'opportunities' &&
      (facts.status === 'encerrada' || (hasDeadline && deadlinePassed(due, now)));
    const urgent = hasDeadline && !closed && remaining <= 7;
    const missing = Array.isArray(current?.missing) ? current.missing : null;
    const nearComplete = checked && missing !== null && missing.length <= 2;
    const available = checked || (Boolean(lead.lastInspectedAt) && pageStatus === 'not-inspected');
    const stage = closed ? 'verify-archive' : urgent ? 'urgent' : nearComplete ? 'nearly-complete' :
      available ? 'source-reviewed' : 'verify-source';
    const candidate = {
      id, url: lead.url, title: lead.title, category, source: lead.source,
      firstSeen: lead.firstSeen, lastInspectedAt: lead.lastInspectedAt || null,
      lastEditorialQueuedAt: lead.lastEditorialQueuedAt || null,
      pageStatus, pageTitle: technical?.pageTitle || current?.pageTitle || null,
      dateMentionsUnclassified: technical?.dateMentionsUnclassified || current?.dateMentionsUnclassified || [],
      editorialStatus: lead.editorialStatus || 'unverified', reviewedAt: lead.reviewedAt || null,
      deadline: hasDeadline ? due.deadline : null, stage, pendingChecks: missing || ['primarySourceVerified', 'duplicateReviewed', 'editorialApproval'],
      nextAction: closed ? 'Verify official closure and document the archive decision.' :
        'Verify official source, deadline, eligibility, relevance and duplicates, then register the decision in historical-decisions.json.'
    };
    if (categories.includes(category)) editorial.push(candidate);
    else exploratory.push({ ...candidate, stage: 'classify-source', nextAction: 'Classify the primary page before sending the lead to editorial review.' });
  }

  const age = (a, b) => String(a.lastEditorialQueuedAt || '').localeCompare(String(b.lastEditorialQueuedAt || '')) ||
    String(a.firstSeen || '').localeCompare(String(b.firstSeen || '')) || a.id.localeCompare(b.id);
  const ranks = ['urgent', 'nearly-complete', 'source-reviewed', 'verify-source', 'verify-archive'];
  const ranked = editorial.sort((a, b) => ranks.indexOf(a.stage) - ranks.indexOf(b.stage) ||
    (a.stage === 'urgent' && b.stage === 'urgent' ? a.deadline.localeCompare(b.deadline) : 0) ||
    Number(a.category !== 'opportunities') - Number(b.category !== 'opportunities') || age(a, b));
  const selected = new Map();
  function take(pool, seats) {
    for (const row of pool) {
      if (seats <= 0 || selected.size >= limit) break;
      if (selected.has(row.id)) continue;
      selected.set(row.id, row);
      seats--;
    }
  }
  take(ranked.filter(row => row.stage === 'urgent'), Math.ceil(limit / 3));
  for (const category of categories) {
    const seats = Math.max(0, Math.ceil(limit / 6) - [...selected.values()].filter(row => row.category === category).length);
    take(ranked.filter(row => row.category === category && row.stage !== 'verify-archive'), seats);
  }
  take(ranked.filter(row => row.stage !== 'verify-archive'), limit - selected.size);
  take(ranked.filter(row => row.stage === 'verify-archive'), Math.min(limit - selected.size, Math.ceil(limit / 10)));

  const candidates = [...selected.values()].map(({ lastEditorialQueuedAt, ...row }) => row);
  const exploration = exploratory.sort(age).slice(0, Math.min(limit - candidates.length, Math.ceil(limit / 10)));
  for (const item of candidates) {
    const lead = state.leads[item.id];
    lead.lastEditorialQueuedAt = now.toISOString();
    lead.editorialQueueCount = (lead.editorialQueueCount || 0) + 1;
  }
  return {
    generatedAt: now.toISOString(),
    policy: 'Technical evidence does not constitute editorial approval.',
    counts: {
      totalHistorical: Object.keys(state.leads || {}).length, needsEditorialReview: active.length,
      technicalInspections: active.filter(([, row]) => row.lastInspectedAt).length,
      editorialDecisions: Object.values(state.leads || {}).filter(row => row.reviewedAt).length,
      batchSize: candidates.length, explorationSize: exploration.length
    },
    candidates, exploration
  };
}

if (require.main === module) {
  const statePath = process.argv[2] || 'intake/lead-history-next.json';
  const read = path => JSON.parse(fs.readFileSync(path, 'utf8'));
  const state = read(statePath);
  const limit = Math.min(100, Math.max(1, Number(process.env.EDITORIAL_BATCH_LIMIT) || 60));
  const batch = buildHistoricalBatch(state, read(process.argv[3] || 'intake/editorial-review.json'), read('intake/lead-evidence.json'), limit);
  fs.writeFileSync(statePath, JSON.stringify(state, null, 2) + '\n');
  fs.writeFileSync('intake/historical-editorial-batch.json', JSON.stringify(batch, null, 2) + '\n');
  const format = rows => rows.flatMap((row, i) => [
    (i + 1) + '. **' + row.title + '** (' + row.category + ')', '   - ' + row.url,
    '   - Inspeção ' + row.pageStatus + ' · etapa ' + row.stage, '   - ' + row.nextAction, ''
  ]);
  const markdown = ['# Lote editorial histórico', '', '## Revisão editorial', '', ...format(batch.candidates),
    '## Triagem exploratória', '', ...format(batch.exploration)].join('\n');
  fs.writeFileSync('intake/historical-editorial-batch.md', markdown + '\n');
  console.log(JSON.stringify(batch.counts));
}

module.exports = { buildHistoricalBatch };
