const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');

test('multi-choice groups accept several alternatives and combine distinct criteria',()=>{
  const app=fs.readFileSync('app.js','utf8');
  const from=app.indexOf('function multiChoice('),to=app.indexOf('function opportunities(',from);
  const context={escHTML:value=>String(value)};
  vm.createContext(context);vm.runInContext(app.slice(from,to),context);
  const html=vm.runInContext("multiChoice('tema','Temas',['Saúde','Dados'])",context);
  assert.match(html,/type="checkbox" name="tema" value="Saúde"/);
  assert.match(html,/type="checkbox" name="tema" value="Dados"/);
  assert.equal(vm.runInContext("matchesAny(['Saúde','Dados'],['Dados'])",context),true);
  assert.equal(vm.runInContext("matchesAny(['Saúde','Dados'],['Clima'])",context),false);
  assert.match(app,/matchesAny\(types,\[opportunityTypeGroup\(o\.type\)\]\).*matchesAny\(themes,\(o\.themes\|\|\[\]\)\.map\(opportunityThemeGroup\)\)/);
  assert.match(app,/matchesAny\(k,\[d\.kind\]\).*matchesAny\(th,\(d\.themes\|\|\[\]\)\.map\(dataThemeGroup\)\)/);
});

test('tools page has search, one category filter, current link checks and card layout',()=>{
  const app=fs.readFileSync('app.js','utf8'),css=fs.readFileSync('styles.css','utf8');
  for(const marker of ['id="tq"','multiChoice("tkind"','id="tcount"','function toolCards','function toolsFilters','Link consultado em','linkCheckStatus'])assert.ok(app.includes(marker),marker);
  assert.doesNotMatch(app,/multiChoice\("torigin"/);
  assert.match(app,/matchesAny\(kinds,toolCategories\(t\)\)/);
  assert.match(app,/toolSources\(t\)/);
  assert.match(css,/\.toolgrid\{display:grid/);
  assert.match(css,/\.multifilter/);
  assert.match(css,/\.tooltoolbar\{display:grid/);
});

test('tools use a compact user-facing taxonomy instead of raw imported types',()=>{
  const app=fs.readFileSync('app.js','utf8');
  const from=app.indexOf('const TOOL_CATEGORY_RULES='),to=app.indexOf('function toolCards(',from);
  const context={normText:value=>String(value||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase()};
  vm.createContext(context);vm.runInContext(app.slice(from,to),context);
  const categories=vm.runInContext("toolCategories({name:'QGIS',kind:'análise geoespacial e cartografia',desc:'Software para cruzar camadas e produzir mapas.'})",context);
  assert.deepEqual(Array.from(categories),['Mapas e geodados']);
  assert.match(app,/D\.tools\.flatMap\(toolCategories\)/);
  assert.match(app,/matchesAny\(kinds,toolCategories\(t\)\)/);
});

test('opportunity types, themes and situation use normalized user-facing values',()=>{
  const app=fs.readFileSync('app.js','utf8');
  assert.match(app,/function opportunityTypeGroup\(/);
  assert.match(app,/function opportunityThemeGroup\(/);
  assert.match(app,/function opportunitySituation\(/);
  assert.match(app,/multiChoice\("oaction","Situação",situations\.map/);
  assert.match(app,/matchesAny\(situations,\[opportunitySituation\(o\)\]\)/);
  assert.match(app,/matchesAny\(themes,\(o\.themes\|\|\[\]\)\.map\(opportunityThemeGroup\)\)/);
});

test('dataset filters omit near-unique coverage choices and group duplicate theme labels',()=>{
  const app=fs.readFileSync('app.js','utf8');
  assert.match(app,/function dataThemeGroup\(/);
  assert.match(app,/multiChoice\("dtheme","Temas",m\.themes\)/);
  assert.doesNotMatch(app,/multiChoice\("dcoverage"/);
  assert.match(app,/map\(dataThemeGroup\)/);
});

test('tool catalog has unique URLs and verified link metadata, with fresh dates for new additions',()=>{
  const source=fs.readFileSync('data/tools.js','utf8'),context={window:{RADAR_PARTS:{}}};
  vm.createContext(context);vm.runInContext(source,context);
  const tools=context.window.RADAR_PARTS.tools,urls=tools.map(x=>new URL(x.url).href.replace(/\/$/,''));
  assert.equal(new Set(urls).size,tools.length,'duplicate tool URL');
  assert.ok(tools.every(x=>x.linkCheckedAt&&x.linkCheckStatus),'tool lacks link-check metadata');
  assert.ok(tools.filter(x=>x.addedAt==='2026-12-03').every(x=>x.linkCheckedAt==='2026-12-03'&&x.linkCheckStatus==='ok'),'new tool lacks same-day link verification');
  for(const name of ['Bellingcat OpenStreetMap Search','GeoHints','Bellingcat Shadow Finder','SunCalc','Spot'])assert.ok(tools.some(x=>x.name===name),name);
});
