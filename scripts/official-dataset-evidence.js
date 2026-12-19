'use strict';

const { cleanText } = require('./editorial-text');
const { canonical } = require('./lead-identity');
const { readBoundedEvidence } = require('./editorial-page-evidence');

const supportedFormat = /^(?:CSV|TSV|JSON|JSON-LD|GEOJSON|XML|PARQUET|ZIP|XLSX?|GPKG|GEOTIFF|TIFF?|SHP|SHAPEFILE|SDMX)$/i;
const supportingMaterial = /dicion[aá]rio|data dictionary|readme|metodolog|methodolog|^documentation\b/i;

function datasetSource(raw) {
  try {
    const url = new URL(raw);
    if (url.protocol !== 'https:' || url.username || url.password) return null;
    const id = url.pathname.match(url.hostname === 'data.europa.eu'
      ? /^\/(?:(?:data|id)\/datasets?)\/([a-z0-9_.-]{1,200})\/?$/i
      : /^\/(?:pt_BR\/)?dataset\/([a-z0-9_-]{1,160})\/?$/i)?.[1];
    if (!id) return null;
    if (url.hostname === 'data.europa.eu') {
      return { id, kind: 'eu', metadataUrl: url.origin + '/api/hub/search/datasets/' + encodeURIComponent(id) };
    }
    if (url.hostname === 'dados.recife.pe.gov.br') {
      return { id, kind: 'recife', metadataUrl: url.origin + '/api/3/action/package_show?id=' + encodeURIComponent(id) };
    }
  } catch {}
  return null;
}

function localized(value) {
  if (typeof value === 'string') return value;
  if (!value || typeof value !== 'object') return '';
  return [value.pt, value.en, value.es, ...Object.values(value)].find(text => typeof text === 'string' && text.trim()) || '';
}

function downloads(rows, kind) {
  if (!Array.isArray(rows)) return [];
  const files = new Map();
  for (const row of rows) {
    if (!row || supportingMaterial.test([localized(row.title), row.name].join(' ').trim())) continue;
    const format = String(row.format?.id || row.format?.label || row.format || '').toUpperCase().trim();
    if (!supportedFormat.test(format)) continue;
    const urls = kind === 'recife' ? [row.url] : [].concat(row.download_url || []);
    for (const raw of urls) {
      try {
        const url = new URL(raw);
        if (url.protocol !== 'https:' || /\/dataflow\//i.test(url.pathname)) continue;
        canonical(url.href);
        files.set(url.href, { '@type': 'DataDownload', contentUrl: url.href, encodingFormat: format });
      } catch {}
    }
    if (files.size >= 20) break;
  }
  return [...files.values()].slice(0, 20);
}

async function officialDatasetEvidence(landingUrl, request, signal) {
  const source = datasetSource(landingUrl);
  if (!source) return null;
  try {
    const response = await request(source.metadataUrl, { signal, redirect: 'error', headers: { accept: 'application/json' } });
    if (!response.ok || !/^application\/(?:[\w.+-]+\+)?json\b/i.test(response.headers.get('content-type') || '')) return null;
    const data = JSON.parse(await readBoundedEvidence(response));
    const row = data.result;
    if (!row) return null;
    const recife = source.kind === 'recife';
    if (recife) {
      if (data.success !== true || row.private === true || row.state !== 'active' ||
          ![row.id, row.name].includes(source.id)) return null;
    } else {
      const structuredType = /^(?:https?:\/\/publications\.europa\.eu\/resource\/authority\/dataset-type\/)/.test(row.type?.resource || '');
      if (row.id !== source.id || (row.type && row.type !== 'dataset' && !structuredType)) return null;
    }
    const name = cleanText(localized(row.title), 220);
    const description = cleanText(localized(recife ? row.notes : row.description), 1100);
    const publisher = cleanText(recife ? row.organization?.title : row.publisher?.name, 170);
    const distribution = downloads(recife ? row.resources : row.distributions, source.kind);
    if (!name || !description || !publisher || !distribution.length) return null;

    const date = value => String(value || '').match(/^\d{4}-\d{2}-\d{2}/)?.[0];
    const temporalCoverage = (Array.isArray(row.temporal) ? row.temporal : [])
      .flatMap(range => date(range?.gte) && date(range?.lte) ? [date(range.gte) + '/' + date(range.lte)] : []).slice(0, 5).join(', ');
    const spatialCoverage = (Array.isArray(row.spatial_resource) ? row.spatial_resource : [])
      .map(place => cleanText(localized(place?.label), 80)).filter(Boolean).slice(0, 45);
    return { '@type': 'Dataset', name, description, publisher: { name: publisher }, distribution,
      ...(temporalCoverage ? { temporalCoverage } : {}), ...(spatialCoverage.length ? { spatialCoverage } : {}),
      ...(recife && row.license_title ? { license: cleanText(row.license_title, 160) } : {}),
      catalogMetadataUrl: source.metadataUrl };
  } catch {
    return null;
  }
}

function datasetEvidenceFields(dataset) {
  return {
    pageTitle: dataset.name, pageDescription: dataset.description,
    evidenceText: [dataset.name, dataset.description, 'Responsável: ' + dataset.publisher.name + '.',
      'Metadados oficiais: ' + dataset.catalogMetadataUrl].join(' '),
    structuredEvidence: { title: dataset.name, description: dataset.description, organization: dataset.publisher.name },
    structuredData: [dataset], tabularData: [],
    resourceLinks: dataset.distribution.map(file => ({ url: file.contentUrl, label: file.encodingFormat }))
  };
}

module.exports = { officialDatasetEvidence, datasetEvidenceFields };
