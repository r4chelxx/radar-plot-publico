// Shared by the public filter and the daily publication target.
(function (root) {
  'use strict';

  const labels = Object.freeze({
    software: 'Software, biblioteca ou serviço',
    guide: 'Guia ou cartilha',
    documentation: 'Documentação',
    directory: 'Diretório ou catálogo',
    reference: 'Material de referência'
  });

  function resourceType(record) {
    return record.resourceType || 'software';
  }

  function isSoftware(record) {
    return resourceType(record) === 'software';
  }

  const api = { labels, resourceType, isSoftware };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.RADAR_TOOL_TYPES = api;
})(typeof window === 'object' ? window : globalThis);
