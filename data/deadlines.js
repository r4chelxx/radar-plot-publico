// Shared closing rules for the public interface and the publishing scripts.
(function (root) {
  'use strict';

  const formatters = new Map();

  function calendarDay(now, timeZone = 'America/Bahia') {
    if (!formatters.has(timeZone)) {
      formatters.set(timeZone, new Intl.DateTimeFormat('en-CA', {
        timeZone, year: 'numeric', month: '2-digit', day: '2-digit'
      }));
    }
    return formatters.get(timeZone).format(now);
  }

  function validDate(value) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value || '')) return false;
    const date = new Date(value + 'T00:00:00Z');
    return Number.isFinite(date.valueOf()) && date.toISOString().startsWith(value);
  }

  function deadlinePassed(record, now = new Date()) {
    if (!validDate(record.deadline)) return false;
    const explicit = String(record.deadlineAt || '');
    if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2})?(?:Z|[+-]\d{2}:\d{2})$/.test(explicit) &&
        explicit.startsWith(record.deadline) && Number.isFinite(Date.parse(explicit))) {
      return now.getTime() >= Date.parse(explicit);
    }
    const label = String(record.deadlineStatus || '');
    const timeZone = /pac[ií]fico|pacific|\((?:PT|PST|PDT)\)/i.test(label) ? 'America/Los_Angeles'
      : /bras[ií]lia|bahia/i.test(label) ? 'America/Bahia'
      : /\b(?:ET|EDT|EST)\b|horário do leste/i.test(label) ? 'America/New_York'
      : /\b(?:CET|CEST)\b/i.test(label) ? 'Europe/Paris'
      : 'Etc/GMT+12';
    return record.deadline < calendarDay(now, timeZone);
  }

  function isClosed(record, now) {
    return ['encerrada', 'descartada'].includes(record.status) || deadlinePassed(record, now);
  }

  function isRolling(record) {
    return !record.deadline && /^(?:rolling)$|\b(?:fluxo cont[ií]nuo|prazo cont[ií]nuo|rolling deadline|rolling basis)\b/i.test(String(record.deadlineStatus || ''));
  }

  function daysUntil(value, now = new Date()) {
    return Math.round((Date.parse(value) - Date.parse(calendarDay(now))) / 86400000);
  }

  const api = {validDate, deadlinePassed, isClosed, isRolling, daysUntil};
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.RADAR_DEADLINES = api;
})(typeof window === 'object' ? window : globalThis);
