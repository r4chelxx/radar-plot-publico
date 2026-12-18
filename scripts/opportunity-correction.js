'use strict';

const { cleanTitle, cleanSummary } = require('./editorial-text');
const { validDate, deadlinePassed } = require('../data/deadlines');

const fields = new Set([
  'title', 'summary', 'desc', 'scope', 'deadline', 'deadlineAt',
  'deadlineStatus', 'deadlineSource', 'status', 'rules', 'apply'
]);

function correctionValues(entry) {
  if (!entry.review?.correction) return null;
  const previous = entry.review.correction.previous;
  const record = entry.record;
  if (entry.category !== 'opportunities' || !previous || typeof previous !== 'object' ||
      Array.isArray(previous) || !Object.keys(previous).length) {
    throw Error('Opportunity correction requires previous field values');
  }
  const title = cleanTitle(record.title, record.org);
  const summary = cleanSummary(record.summary, title, record.org);
  const values = {};
  for (const [field, prior] of Object.entries(previous)) {
    const next = field === 'title' ? title : field === 'summary' || field === 'desc' ? summary : record[field];
    if (!fields.has(field) || !Object.hasOwn(record, field) ||
        ![prior, next].every(value => value === null || typeof value === 'string')) {
      throw Error('Invalid opportunity correction field: ' + field);
    }
    values[field] = next;
  }
  // A corrected call can later close naturally without invalidating the approval.
  if (values.status === 'aberta' && deadlinePassed(record)) values.status = 'encerrada';
  return values;
}

function correctedRecord(entry, current, released, values, today) {
  const { previous, previousPublic = previous } = entry.review.correction;
  if (!previousPublic || typeof previousPublic !== 'object' || Array.isArray(previousPublic) ||
      Object.keys(previousPublic).some(field => !Object.hasOwn(previous, field))) {
    throw Error('Invalid previous public correction fields');
  }
  for (const [field, value] of Object.entries(values)) {
    const publishedBefore = Object.hasOwn(previousPublic, field) ? previousPublic[field] : previous[field];
    if ((current[field] ?? null) !== previous[field] && (current[field] ?? null) !== value) {
      throw Error('Opportunity correction conflicts with current ' + field + ': ' + current.id);
    }
    if ((released[field] ?? null) !== publishedBefore && (released[field] ?? null) !== value) {
      throw Error('Opportunity correction conflicts with public ' + field + ': ' + current.id);
    }
  }
  const next = { ...current, ...values };
  if (next.deadline !== null && !validDate(next.deadline)) throw Error('Invalid corrected deadline');
  if (next.deadlineAt && (!next.deadline ||
      !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2})?(?:Z|[+-]\d{2}:\d{2})$/.test(next.deadlineAt) ||
      !next.deadlineAt.startsWith(next.deadline) || !Number.isFinite(Date.parse(next.deadlineAt)))) {
    throw Error('The correction must reconcile the deadline and exact closing time');
  }
  if (!validDate(entry.review.reviewedAt) || entry.review.reviewedAt > today) {
    throw Error('Opportunity correction requires a valid editorial review date');
  }
  return next;
}

function matchesCorrection(record, values) {
  return !values || Boolean(record && Object.entries(values).every(([field, value]) =>
    (record[field] ?? null) === value));
}

module.exports = { correctionValues, correctedRecord, matchesCorrection };
