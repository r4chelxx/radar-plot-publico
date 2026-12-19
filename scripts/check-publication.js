'use strict';
const fs = require('node:fs');
const {bahiaDate,publicationDeficits} = require('./check-daily-publication-target');
const {datasetCollection} = require('../data/dataset-collections');
const {isSoftware,resourceType,labels} = require('../data/tool-resource-types');

const catalogs = {
  opportunities: {path:'data/public-opportunities.js', type:'nova-oportunidade', route:'oportunidade'},
  tools: {path:'data/tools.js', type:'ferramentas', route:'ferramentas'},
  datasets: {path:'data/datasets.js', type:'dados', route:'base'},
};

function parsePublicArray(source, key) {
  const marker = 'window.RADAR_PARTS.' + key + '=';
  const assignment = source.indexOf(marker);
  if (assignment < 0) throw new Error('Public asset lacks ' + key);
  const records = JSON.parse(source.slice(assignment + marker.length).trim().replace(/;$/, ''));
  if (!Array.isArray(records)) throw new Error('Public asset is not an array for ' + key);
  return records;
}

function reconcilePublications(day, changelog, assets, base) {
  const entries = changelog.filter(row => row.date === day);
  const result = {};
  for (const [category, config] of Object.entries(catalogs)) {
    const records = new Map(assets[category].map(record => [record.id, record]));
    const aliases = new Map(assets[category].flatMap(record => (record.aliases || []).map(id => [id, record.id])));
    const idsFor = rows => new Set(rows.filter(row => row.type === config.type).flatMap(row => row.items || []).map(item => item.id).filter(Boolean));
    const categoryEntries=entries.filter(row=>row.type===config.type);
    const mentioned = idsFor(categoryEntries);
    const origins=new Map(categoryEntries.flatMap(row=>(row.items||[]).map(item=>[item.id,item.origin||row.origin||'não informada'])));
    const previouslyAnnounced = idsFor(changelog.filter(row => row.date < day));
    const missing = [], confirmed = [], reannounced = [], consolidated = [];
    for (const id of mentioned) {
      const record = records.get(id);
      if (!record) {
        if (aliases.has(id)) consolidated.push({id, primaryId:aliases.get(id)});
        else missing.push(id);
        continue;
      }
      if ([id,...(record.aliases||[])].some(previous=>previouslyAnnounced.has(previous))) {reannounced.push(id); continue;}
      const collection = category === 'datasets' ? datasetCollection(record) : null;
      confirmed.push({id, title:record.title || record.name, origin:origins.get(id), ...(category==='tools'&&!isSoftware(record)?{referenceType:resourceType(record)}:{}), url:base + '#' + config.route + '/' + encodeURIComponent(id), ...(collection ? {collection:collection.label,collectionKey:collection.key} : {})});
    }
    const eligible=confirmed.filter(item=>!item.referenceType);
    result[category] = {confirmed, missing, reannounced, consolidated, distinctResources:new Set(eligible.map(item => item.collectionKey || item.id)).size,
      automaticResources:new Set(eligible.filter(item=>item.origin==='automatica').map(item=>item.collectionKey||item.id)).size};
  }
  return result;
}

async function readDeployed(base, day, request = fetch) {
  const root = new URL(base.replace(/\/?$/, '/'));
  async function get(url) {
    const response = await request(url, {signal:AbortSignal.timeout(20000), cache:'no-store'});
    if (!response.ok) throw new Error(url.pathname + ' HTTP ' + response.status);
    return response.text();
  }
  const index = await get(new URL('index.html', root));
  const scripts = [...index.matchAll(/<script\b[^>]*\bsrc=["']([^"']+)["']/gi)].map(match => new URL(match[1], root));
  const paths = {changelog:'data/changelog.js', ...Object.fromEntries(Object.entries(catalogs).map(([key, config]) => [key, config.path]))};
  const assets = {}, sources = {};
  await Promise.all(Object.entries(paths).map(async ([key, path]) => {
    const expected = new URL(path, root);
    const url = scripts.find(script => script.origin === expected.origin && script.pathname === expected.pathname);
    if (!url) throw new Error('Public index lacks ' + path);
    sources[key] = await get(url);
    assets[key] = parsePublicArray(sources[key], key);
  }));
  return {date:day, checkedAt:new Date().toISOString(), categories:reconcilePublications(day, assets.changelog, assets, root.href),
    latestChangelogDate:assets.changelog.map(row => row.date).filter(Boolean).sort().at(-1), sources, paths};
}

function summarizeDelivery(categories, status, paused=false, minimum=2) {
  if (status !== 'confirmed') return { status:'unavailable', counts:null, deficits:null };
  const counts=Object.fromEntries(Object.keys(catalogs).map(category=>[category,categories[category]?.automaticResources||0]));
  if (paused) return { status:'paused', counts, deficits:null };
  const deficits=publicationDeficits(counts,minimum);
  return { status:Object.values(deficits).some(x=>x>0)?'shortfall':'met', counts, deficits };
}

async function main() {
  const day = process.env.RADAR_BAHIA_DATE || bahiaDate();
  let report;
  try {
    if (!process.env.RADAR_URL) throw new Error('Configure RADAR_URL for this deployment');
    const {sources, paths, ...live} = await readDeployed(process.env.RADAR_URL, day);
    const differences = Object.entries(paths).filter(([key, path]) => sources[key] !== fs.readFileSync(path, 'utf8')).map(([, path]) => path);
    report = {...live, status:differences.length || Object.values(live.categories).some(category => category.missing.length) ? 'inconsistent' : 'confirmed', differences};
    report.delivery=summarizeDelivery(live.categories,report.status,process.env.RADAR_PRODUCTION_PAUSED==='true');
    const age = (Date.parse(day) - Date.parse(live.latestChangelogDate)) / 86400000;
    if (differences.length || report.status === 'inconsistent') process.exitCode = 1;
    if (age > 1 && process.env.FAIL_ON_EDITORIAL_STALE === 'true') process.exitCode = 2;
  } catch (error) {
    report = {date:day, status:'unavailable', reason:error.message, delivery:summarizeDelivery(null,'unavailable')};
    process.exitCode = 1;
  }
  console.log(JSON.stringify(report));
  if (!process.env.GITHUB_STEP_SUMMARY) return;
  const rows = ['## Radar publicado em ' + day + ' · Salvador'];
  if (!report.categories) rows.push('Publicação não confirmada: ' + report.reason);
  else {
    for (const [category, data] of Object.entries(report.categories)) {
      rows.push('### ' + category + ' · ' + data.confirmed.length + ' confirmado(s)');
      rows.push(...data.confirmed.map(item => '- [' + item.title.replace(/[\[\]\r\n]/g, ' ') + '](' + item.url + ')' + (item.collection ? ' · ' + item.collection : '')+(item.referenceType?' · '+labels[item.referenceType]:'')));
      if (category === 'datasets') rows.push('- Coleções ou bases distintas: ' + data.distinctResources);
      if (data.reannounced.length) rows.push('- Fichas já anunciadas antes: ' + data.reannounced.length);
      if (data.consolidated.length) rows.push('- IDs consolidados em fichas existentes: ' + data.consolidated.length);
      if (data.missing.length) rows.push('- IDs no changelog ausentes no catálogo: ' + data.missing.join(', '));
    }
    if (report.delivery?.status==='paused') rows.push('Meta automática suspensa durante as correções.');
    if (report.delivery?.deficits) {
      rows.push('### Meta automática cumulativa');
      for (const [category, missing] of Object.entries(report.delivery.deficits)) {
        rows.push('- ' + category + ' · ' + report.delivery.counts[category] + ' confirmada(s), faltam ' + missing);
      }
    }
    if (report.differences.length) rows.push('Arquivos servidos diferem do checkout: ' + report.differences.join(', '));
  }
  fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, rows.join('\n') + '\n');
}

if (require.main === module) main();
module.exports = {readDeployed, reconcilePublications, parsePublicArray, summarizeDelivery};
