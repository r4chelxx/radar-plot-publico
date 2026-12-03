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
  assert.match(app,/matchesAny\(types,\[o\.type\]\).*matchesAny\(themes,o\.themes/);
  assert.match(app,/matchesAny\(k,\[d\.kind\]\).*matchesAny\(th,d\.themes/);
});

test('tools page has search, combined filters, result count and card layout',()=>{
  const app=fs.readFileSync('app.js','utf8'),css=fs.readFileSync('styles.css','utf8');
  for(const marker of ['id="tq"','multiChoice("tkind"','multiChoice("torigin"','id="tcount"','function toolCards','function toolsFilters'])assert.ok(app.includes(marker),marker);
  assert.match(css,/\.toolgrid\{display:grid/);
  assert.match(css,/\.multifilter/);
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
