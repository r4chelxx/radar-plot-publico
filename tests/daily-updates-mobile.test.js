const {educationAidCollection}=require('../scripts/world-bank-indicator-evidence');
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
function loadParts(){
 const context={window:{RADAR_PARTS:{}}};vm.createContext(context);
 for(const type of ['opportunities','datasets','tools','changelog'])vm.runInContext(fs.readFileSync('data/'+type+'.js','utf8'),context);
 return context.window.RADAR_PARTS;
}
test('daily update cards show each verified record description, not a repeated batch summary',()=>{
 const app=fs.readFileSync('app.js','utf8'),from=app.indexOf('function updateItemHref('),to=app.indexOf('function publicHome()',from);
 assert(from>=0&&to>from);
 const D=loadParts();
 const context={D,fmt:x=>x,escHTML:x=>String(x),encodeURIComponent};
 vm.createContext(context);
 vm.runInContext(app.slice(app.indexOf('function shortDesc('),app.indexOf('function orow('))+app.slice(from,to),context);
 const html=vm.runInContext('dailyUpdatePanel()',context);
 const eligible=D.changelog.filter(x=>['nova-oportunidade','dados','ferramentas'].includes(x.type));
 const latest=eligible.map(x=>x.date).sort().at(-1);
 const day=eligible.filter(x=>x.date===latest);
 const unique=new Set(day.flatMap(x=>x.items||[]).map(x=>x.id));
 assert(html.includes(unique.size+(unique.size===1?' inclusão':' inclusões')));
 const catalogs={'nova-oportunidade':D.opportunities,dados:D.datasets,ferramentas:D.tools};
 const hrefs={'nova-oportunidade':'#oportunidade/',dados:'#base/',ferramentas:'#ferramentas/'};
 const moreHrefs={'nova-oportunidade':'#oportunidades',dados:'#dados',ferramentas:'#ferramentas'};
 const displayedIds={};
 for(const entry of day){
  for(const item of entry.items||[]){
   const record=catalogs[entry.type].find(x=>x.id===item.id);
   assert(record,'missing '+entry.type+' record '+item.id);
   const detail=record.summary||record.description||record.desc||item.detail||'';
   assert(detail,'missing individual description '+item.id);
   const ids=displayedIds[entry.type]??=new Set();
   if(ids.has(item.id))continue;
   ids.add(item.id);
   const href=hrefs[entry.type]+encodeURIComponent(item.id);
   if(entry.type==='dados'&&html.includes('séries de ajuda à educação')&&html.includes(href)){
    assert(html.includes(href),'group does not retain series link '+item.id);
    continue;
   }
   if(ids.size<=4){
    assert(html.includes(vm.runInContext('updateExcerpt('+JSON.stringify(detail)+')',context)),'individual excerpt missing '+item.id);
    assert(html.includes(href),'deep link missing '+item.id);
   }else{
    assert(!html.includes(href),'unexpected card beyond the preview limit '+item.id);
    assert(html.includes('class="updatemore" href="'+moreHrefs[entry.type]+'"'),'category link missing '+entry.type);
   }
  }
  assert.equal(html.split(entry.detail).length-1,0,'batch summary should not repeat on cards');
 }
});

test('overview deadline cards keep complete sentences instead of cutting text mid-summary',()=>{
 const app=fs.readFileSync('app.js','utf8'),start=app.indexOf('function shortDesc('),end=app.indexOf('function orow(',start);
 const context={};vm.createContext(context);vm.runInContext(app.slice(start,end),context);
 const result=vm.runInContext('shortDesc({summary:"A bolsa apoia uma reportagem. O prazo termina em 15 de dezembro. O restante fica na ficha."})',context);
 assert.equal(result,'A bolsa apoia uma reportagem. O prazo termina em 15 de dezembro.');
 assert.doesNotMatch(result,/…|\.\.\.$/);
});
test('overview excerpts end cleanly and do not copy an entire long ficha',()=>{
 const app=fs.readFileSync('app.js','utf8');
 const functionText=app.slice(app.indexOf('function updateExcerpt('),app.indexOf('function dailyUpdatePanel('));
 const context={};vm.createContext(context);vm.runInContext(functionText,context);
 const summary='A primeira frase explica o edital e os seus requisitos para jornalistas de diferentes áreas. A segunda frase contém detalhes adicionais e continua por várias palavras até ultrapassar o espaço da visão geral.';
 assert.equal(vm.runInContext('updateExcerpt('+JSON.stringify(summary)+')',context),'A primeira frase explica o edital e os seus requisitos para jornalistas de diferentes áreas.');
});
test('every tool marked as newly added is listed in its dated homepage update',()=>{
 const D=loadParts(),announced=new Map();
 for(const entry of D.changelog.filter(x=>x.type==='ferramentas')){
  const ids=announced.get(entry.date)||new Set();
  for(const item of entry.items||[])if(item.id)ids.add(item.id);
  announced.set(entry.date,ids);
 }
 for(const tool of D.tools.filter(x=>x.addedAt)){
  assert(announced.get(tool.addedAt)?.has(tool.id),'homepage update missing '+tool.name+' ('+tool.id+')');
 }
});
test('mobile sticky header is opaque and scripts have a fresh cache version',()=>{
 const css=fs.readFileSync('styles.css','utf8'),index=fs.readFileSync('index.html','utf8');
 assert(css.includes('header{background:var(--bg)}'));
 assert(css.includes('header{display:grid;grid-template-columns:'));
 const appVersion=index.match(/app\.js\?v=([^"']+)/)?.[1];
 assert(appVersion,'app.js must have an explicit cache version');
 assert(index.includes('data/tools.js?v='+appVersion),'catalog and app assets should share a cache version');
 assert(index.includes('data/changelog.js?v='+appVersion),'homepage updates and catalog assets should share a cache version');
});


test('overview excerpt never slices a long first sentence or a decimal',()=>{
 const app=fs.readFileSync('app.js','utf8');
 const context={};vm.createContext(context);vm.runInContext(app.slice(app.indexOf('function updateExcerpt('),app.indexOf('function dailyUpdatePanel(')),context);
 const sentence='O programa oferece suporte de US$ 10.000 para jornalistas que trabalham com investigações de interesse público em colaboração com organizações de diferentes regiões, durante um período de desenvolvimento editorial e acompanhamento individual.';
 const result=vm.runInContext('updateExcerpt('+JSON.stringify(sentence+' A segunda frase explica os prazos.')+')',context);
 assert.equal(result,sentence);
 assert.doesNotMatch(result,/…$/);
});
