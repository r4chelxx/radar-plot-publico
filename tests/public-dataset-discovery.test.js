'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {collect}=require('../scripts/discover-public-datasets');
test('dataset discovery emits only canonical dataset candidates from official APIs',async()=>{
 const previousKey=process.env.DATA_GOV_API_KEY;process.env.DATA_GOV_API_KEY='test-key';
 const fetcher=async (url,options={})=>{
  if(String(url).includes('worldbank'))return {ok:true,json:async()=>[{},[{id:'SP.POP.TOTL',name:'Population, total'}]]};
  if(String(url).includes('gbif'))return {ok:true,json:async()=>({results:[{key:'abc',title:'Biodiversity records',homepage:'https://example.org/gbif/abc'}]})};
  if(String(url).includes('api.gsa.gov')){assert.equal(options.headers['X-Api-Key'],'test-key');return {ok:true,json:async()=>({results:[{slug:'air-quality',title:'Air quality'}]})};}
  if(String(url).includes('data.europa.eu/api/hub/search/search'))return {ok:true,json:async()=>({result:{results:[{id:'abc',type:'dataset',title:{pt:'Qualidade do ar',en:'Air quality'},publisher:{name:'Eurostat'},distributions:[{format:{id:'CSV'},download_url:['https://example.org/air.csv']}]}]}})};
  if(String(url).includes('dados.recife'))return {ok:true,json:async()=>({success:true,result:{results:[{name:'diario-oficial',title:'Diário Oficial',organization:{title:'Prefeitura do Recife'},resources:[{format:'CSV',url:'https://dados.recife.pe.gov.br/diario.csv'}],author_email:'sample@example.org'},{name:'missing-permission',private:true}]}})};
  return {ok:true,json:async()=>({result:[]})};
 };
 const r=await collect(fetcher);
 if(previousKey===undefined)delete process.env.DATA_GOV_API_KEY;else process.env.DATA_GOV_API_KEY=previousKey;
 assert.equal(r.leads.length,5);
 assert(r.leads.every(x=>x.category==='datasets'&&x.editorialStatus==='unverified'));
 assert(r.leads.some(x=>x.url.includes('data.worldbank.org/indicator/SP.POP.TOTL')));
 const worldBank=r.leads.find(x=>x.url.includes('data.worldbank.org/indicator/SP.POP.TOTL'));
 assert.equal(worldBank.resourceLinks[0].label,'World Bank API');
 assert(worldBank.sourceEvidence.includes('SP.POP.TOTL'));
 const european=r.leads.find(x=>x.url.includes('data.europa.eu/data/datasets/abc'));
 assert.equal(european.title,'Qualidade do ar');
 assert.equal(european.resourceLinks[0].label,'CSV');
 assert(european.sourceEvidence.includes('Eurostat'));
 const recife=r.leads.find(x=>x.url==='https://dados.recife.pe.gov.br/dataset/diario-oficial');
 assert.equal(recife.title,'Diário Oficial');
 assert.equal(recife.resourceLinks.length,1);
 assert(!JSON.stringify(recife).includes('sample@example'));
 assert(!r.leads.some(x=>x.url.includes('missing-permission')));
 assert(r.leads.some(x=>x.url.includes('catalog.data.gov/dataset/air-quality')));
 assert(r.health.every(x=>x.status==='ok'));
});
test('dataset discovery reports a source failure without hiding healthy sources',async()=>{
 const fetcher=async url=>{
  if(String(url).includes('worldbank'))return {ok:false,status:503,json:async()=>({})};
  return {ok:true,json:async()=>({success:true,results:[],result:{results:[]}})};
 };
 const r=await collect(fetcher);
 assert.equal(r.health.find(x=>x.source==='World Bank Open Data').status,'error');
 assert(r.health.some(x=>x.status==='ok'));
});

test('Data.gov API discovery reports missing key without blocking other public catalogs',async()=>{
 const previousKey=process.env.DATA_GOV_API_KEY;delete process.env.DATA_GOV_API_KEY;
 const called=[];
 try{
  const r=await collect(async url=>{called.push(String(url));return {ok:true,json:async()=>({success:true,results:[],result:{results:[]}})};});
  assert.equal(called.some(url=>url.includes('api.gsa.gov/technology/datagov/v4/search')),false);
  assert.equal(r.health.find(x=>x.source==='Data.gov Catalog API').status,'needs-configuration');
  assert(r.health.some(x=>x.source==='European Data Portal'&&x.status==='ok'));
 }finally{if(previousKey===undefined)delete process.env.DATA_GOV_API_KEY;else process.env.DATA_GOV_API_KEY=previousKey}
});

test('preserves distinct GBIF datasets sharing a publisher homepage and ignores rows without identifiers',async()=>{
 const old=process.env.DATA_GOV_API_KEY;process.env.DATA_GOV_API_KEY='test-key';
 try{
  const result=await collect(async url=>({ok:true,json:async()=>String(url).includes('gbif')?{results:[{key:'one',title:'First',homepage:'https://publisher.example/'},{key:'two',title:'Second',homepage:'https://publisher.example/'},{title:'Missing key'}]}:String(url).includes('worldbank')?[{},[{name:'Missing id'}]]:{results:[{title:'Missing slug'}],result:[]}}));
  assert.deepEqual(result.leads.filter(x=>x.sourceName==='GBIF Dataset Search').map(x=>x.url),['https://www.gbif.org/dataset/one','https://www.gbif.org/dataset/two']);
  assert(!result.leads.some(x=>x.url.includes('/undefined')));
 }finally{if(old===undefined)delete process.env.DATA_GOV_API_KEY;else process.env.DATA_GOV_API_KEY=old}
});

test('dataset API pages rotate deterministically across days without changing page size',()=>{
 const {sources,discoveryUrl}=require('../scripts/discover-public-datasets');
 const first=new Date('2026-12-04T12:00:00Z'),next=new Date('2026-12-05T12:00:00Z');
 for(const name of ['World Bank Open Data','GBIF Dataset Search']){
  const source=sources.find(x=>x.name===name),a=new URL(discoveryUrl(source,first)),b=new URL(discoveryUrl(source,next));
  assert.notEqual(a.toString(),b.toString());
  assert.equal(discoveryUrl(source,first),discoveryUrl(source,first));
  assert.equal(a.searchParams.get(name==='GBIF Dataset Search'?'limit':'per_page'),'25');
 }
});
