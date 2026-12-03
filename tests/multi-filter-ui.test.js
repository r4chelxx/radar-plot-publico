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
