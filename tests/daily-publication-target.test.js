'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {addedCounts,targetMet,bahiaDate}=require('../scripts/check-daily-publication-target');
test('daily target aggregates additions across publication windows',()=>{
 const before={opportunities:[{id:'old-o'}],tools:[{id:'old-t'}],datasets:[{id:'old-d'}]};
 const after={opportunities:[{id:'old-o'},{id:'new-o1'},{id:'new-o2'}],tools:[{id:'old-t'},{id:'new-t1'},{id:'new-t2'}],datasets:[{id:'old-d'},{id:'new-d1'},{id:'new-d2'}]};
 const counts=addedCounts(before,after);
 assert.deepEqual(counts,{opportunities:2,tools:2,datasets:2});
 assert.equal(targetMet(counts),true);
});
test('target fails only for categories below two',()=>{
 assert.equal(targetMet({opportunities:8,tools:2,datasets:1}),false);
});
test('only unique catalog IDs count toward the daily target',()=>{
 const counts=addedCounts({opportunities:[],tools:[],datasets:[]},{opportunities:[{id:'x'},{id:'x'}],tools:[],datasets:[]});
 assert.equal(counts.opportunities,1);
 assert.equal(targetMet(counts),false);
});
test('new locations of an existing education aid collection do not fulfill the dataset target',()=>{
 const api=country=>'https://api.worldbank.org/v2/country/'+country+'/indicator/5.1.8_'+country+'.TOTA.AID.UNICEF?source=34&format=json';
 const before={opportunities:[],tools:[],datasets:[{id:'aid-laos',api:api('LAO')}]};
 const after={...before,datasets:[...before.datasets,{id:'aid-niger',api:api('NER')},{id:'aid-ghana',api:api('GHA')},{id:'other-source'}]};
 assert.equal(addedCounts(before,after).datasets,1);
 assert.equal(targetMet({opportunities:2,tools:2,datasets:addedCounts(before,after).datasets}),false);
 assert.equal(addedCounts({...before,datasets:[]},{...after,datasets:after.datasets.slice(0,3)}).datasets,1,'first publication of a collection counts once');
});
test('Bahia date follows its local calendar across UTC midnight',()=>{
 assert.equal(bahiaDate(new Date('2026-11-10T01:30:00Z')),'2026-11-09');
});

test('deployed audit counts IDs once and flags an announcement missing from the served catalog',async()=>{
 const {readDeployed}=require('../scripts/check-publication');
 const date='2026-12-10', asset=(key,data)=>'window.RADAR_PARTS.'+key+'='+JSON.stringify(data)+';';
 const files={
  'index.html':['changelog','public-opportunities','tools','datasets'].map(name=>'<script src="data/'+name+'.js?v=served"></script>').join(''),
  'data/changelog.js':asset('changelog',[{date,type:'nova-oportunidade',items:[{id:'public'},{id:'hidden'},{id:'public'}]},
   {date:'2026-12-09',type:'nova-oportunidade',items:[{id:'previous'}]}]),
  'data/public-opportunities.js':asset('opportunities',[{id:'public',title:'Open call'},{id:'previous',title:'Old call'}]),
  'data/tools.js':asset('tools',[]),'data/datasets.js':asset('datasets',[])
 };
 const report=await readDeployed('https://example.org/radar',date,async url=>{
  const key=url.pathname.replace('/radar/','');
  if(key!=='index.html')assert.equal(url.searchParams.get('v'),'served');
  return {ok:true,text:async()=>files[key]};
 });
 assert.equal(report.categories.opportunities.confirmed.length,1);
 assert.equal(report.categories.opportunities.confirmed[0].url,'https://example.org/radar/#oportunidade/public');
 assert.deepEqual(report.categories.opportunities.missing,['hidden']);
});

test('public reconciliation separates automatic inclusions from manual entries and retifications',()=>{
 const {reconcilePublications}=require('../scripts/check-publication');
 const day='2026-12-18';
 const catalog={opportunities:[],datasets:[],tools:[
  {id:'manual',name:'Manual'},
  {id:'robot',name:'Automatic'},
  {id:'corrected',name:'Corrected'}
 ]};
 const changelog=[
  {date:day,type:'ferramentas',origin:'manual',items:[{id:'manual'}]},
  {date:day,type:'ferramentas',items:[{id:'robot',origin:'automatica'}]},
  {date:day,type:'retificacao',items:[{id:'corrected'}]}
 ];
 const {tools}=reconcilePublications(day,changelog,catalog,'https://example.org/');
 assert.equal(tools.confirmed.length,2);
 assert.equal(tools.automaticResources,1);
 assert.equal(tools.confirmed.find(item=>item.id==='manual').origin,'manual');
});

test('World Bank geography and explicit collection identity are shared with the catalog list',()=>{
 const {groupDatasetRecords}=require('../data/dataset-collections');
 const indicator=(id,place,code,source)=>({id,api:'https://api.worldbank.org/v2/country/'+place+'/indicator/'+code+'?source='+source+'&format=json'});
 const existing=indicator('existing','bra','SP.POP.TOTL',2);
 const additions=[indicator('same-series','arg','SP.POP.TOTL',2),indicator('different-indicator','bra','SP.POP.GROW',2),indicator('different-method','bra','SP.POP.TOTL',57)];
 const before={opportunities:[],tools:[],datasets:[existing]};
 const after={...before,datasets:[existing,...additions]};
 assert.equal(addedCounts(before,after).datasets,2);
 assert.deepEqual(groupDatasetRecords(after.datasets).map(group=>group.records.length),[2,1,1]);
 const records=[
  {id:'sp',org:'IBGE',collection:{key:'demo-v1',label:'Série demonstrativa'}},
  {id:'rj',org:'IBGE',collection:{key:'demo-v1',label:'Série demonstrativa'}},
  {id:'rec',org:'Outra fonte',collection:{key:'demo-v1',label:'Outra série'}}
 ];
 assert.deepEqual(groupDatasetRecords(records).map(group=>group.records.length),[2,1]);
});

test('published guides and documentation remain visible without satisfying the software target',()=>{
 const day='2026-12-18';
 const assets={opportunities:[],datasets:[],tools:[
  {id:'software',name:'Software'},
  {id:'guide',name:'Guide',resourceType:'guide'},
  {id:'docs',name:'Documentation',resourceType:'documentation'}
 ]};
 const changelog=[{date:day,type:'ferramentas',items:assets.tools.map(record=>({id:record.id,origin:'automatica'}))}];
 const {tools}=require('../scripts/check-publication').reconcilePublications(day,changelog,assets,'https://example.org/');
 assert.equal(tools.confirmed.length,3);
 assert.equal(tools.automaticResources,1);
 assert.equal(tools.confirmed.find(item=>item.id==='guide').referenceType,'guide');
 assert.equal(addedCounts({tools:[]},assets).tools,1);
});

test('the daily monitor reports per-category shortfalls without treating manual work or pause as an outage',()=>{
 const {summarizeDelivery}=require('../scripts/check-publication');
 const categories={opportunities:{automaticResources:2},tools:{automaticResources:1},datasets:{automaticResources:0}};
 assert.deepEqual(summarizeDelivery(categories,'confirmed'),{
  status:'shortfall',counts:{opportunities:2,tools:1,datasets:0},deficits:{opportunities:0,tools:1,datasets:2}
 });
 assert.deepEqual(summarizeDelivery(categories,'confirmed',true),{
  status:'paused',counts:{opportunities:2,tools:1,datasets:0},deficits:null
 });
 assert.deepEqual(summarizeDelivery(null,'unavailable'),{status:'unavailable',counts:null,deficits:null});
});

test('a canonical ID replacing a historically announced alias is not a new resource',()=>{
 const before={opportunities:[{id:'old-call'}],tools:[{id:'old-tool'}],datasets:[{id:'old-data'}]};
 const after={opportunities:[{id:'new-call',aliases:['old-call']},{id:'genuine'}],tools:[{id:'new-tool',aliases:['old-tool']}],datasets:[{id:'new-data',aliases:['old-data']}]};
 assert.deepEqual(addedCounts(before,after),{opportunities:1,tools:0,datasets:0});
 const {reconcilePublications}=require('../scripts/check-publication');
 const changes=[
  {date:'2026-12-18',type:'ferramentas',items:[{id:'old-tool'}]},
  {date:'2026-12-19',type:'ferramentas',origin:'automatica',items:[{id:'new-tool'}]}
 ];
 const report=reconcilePublications('2026-12-19',changes,after,'https://example.org/').tools;
 assert.equal(report.automaticResources,0);
 assert.deepEqual(report.reannounced,['new-tool']);
});
