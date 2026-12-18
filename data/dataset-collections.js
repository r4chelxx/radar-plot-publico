// The catalog, publisher and public monitor share the same resource identity.
(function(root) {
  'use strict';

  function datasetCollection(record) {
    if (record?.collection && /^[a-z0-9][a-z0-9.-]{1,99}$/.test(record.collection.key || '') &&
        typeof record.collection.label === 'string' && record.collection.label.trim() && record.org) {
      return {
        key: 'catalog:' + record.org.trim().toLowerCase() + ':' + record.collection.key,
        label: record.collection.label.trim()
      };
    }
    try {
      const api = new URL(record.api);
      const match = /^\/v2\/country\/[^/]+\/indicator\/([A-Z0-9_.-]+)\/?$/i.exec(api.pathname);
      if (api.protocol !== 'https:' || api.hostname !== 'api.worldbank.org' || !match) return null;
      const code = match[1].toUpperCase();
      const source = api.searchParams.get('source') || '';
      if (source === '34' && /^5\.[12]\.\d+_[A-Z]{3}\.(?:TOTA|BAS)\.AID\.[A-Z0-9_.-]+$/.test(code)) {
        return {key:'world-bank:34:education-aid',label:'Parceria Global para a Educação — séries de ajuda à educação'};
      }
      return {
        key:'world-bank:' + source + ':' + code,
        label:'Banco Mundial — indicador ' + code
      };
    } catch {
      return null;
    }
  }

  function datasetIdentity(record) {
    return datasetCollection(record)?.key || 'record:' + record.id;
  }

  function groupDatasetRecords(records) {
    const groups = new Map();
    for (const record of records) {
      const key = datasetIdentity(record);
      if (!groups.has(key)) groups.set(key,{collection:datasetCollection(record),records:[]});
      groups.get(key).records.push(record);
    }
    return [...groups.values()];
  }

  const api = {datasetCollection,datasetIdentity,groupDatasetRecords};
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.RADAR_DATASET_COLLECTIONS = api;
})(typeof window === 'object' ? window : globalThis);
