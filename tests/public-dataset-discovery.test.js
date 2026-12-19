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

test('official item APIs carry Recife and EU records from inspection through evidence approval',async()=>{
 const {inspect}=require('../scripts/inspect-lead-pages');
 const {inspect:auditQueue}=require('../scripts/audit-editorial-queue');
 const {reviewCandidate}=require('../scripts/review-editorial-evidence');
 const {buildDrafts}=require('../scripts/build-editorial-record-drafts');
 const {buildAutomaticPublications}=require('../scripts/build-automated-publications');
 const date=new Date();
 const records=[
  { id:'gastos-municipais',url:'https://dados.recife.pe.gov.br/dataset/gastos-municipais',
   endpoint:'https://dados.recife.pe.gov.br/api/3/action/package_show?id=gastos-municipais',organization:'Prefeitura do Recife',
   file:'https://dados.recife.pe.gov.br/download/gastos-2025.csv',
   response:{success:true,result:{name:'gastos-municipais',state:'active',private:false,title:'Gastos municipais do Recife',
    notes:'Registros de despesas do município do Recife, no Brasil, de 2024 a 2025. O levantamento acompanha pagamentos efetuados por órgãos da prefeitura.',
    organization:{title:'Prefeitura do Recife'},author_email:'ignored@example.test',
    resources:[{name:'Dicionário de dados',format:'JSON',url:'https://dados.recife.pe.gov.br/download/dicionario.json'},
     {name:'Pagamento de 2025',format:'CSV',url:'https://dados.recife.pe.gov.br/download/gastos-2025.csv'}]}}},
  { id:'serie-ferroviaria',url:'https://data.europa.eu/data/datasets/serie-ferroviaria',
   endpoint:'https://data.europa.eu/api/hub/search/datasets/serie-ferroviaria',organization:'Eurostat',
   file:'https://ec.europa.eu/eurostat/api/data/rail?format=tsv',
   response:{result:{id:'serie-ferroviaria',type:{id:'STATISTICAL',resource:'http://publications.europa.eu/resource/authority/dataset-type/STATISTICAL'},title:{pt:'Transporte ferroviário de passageiros'},
    description:{pt:'A série reúne registros de transporte ferroviário em países europeus entre 2020 e 2025. As séries contam viagens realizadas em cada país.'},
    publisher:{name:'Eurostat'},temporal:[{gte:'2020-01-01T00:00:00Z',lte:'2025-12-31T00:00:00Z'}],
    spatial_resource:[{label:'França'},{label:'Portugal'}],
    distributions:[{format:{id:'TSV'},download_url:['https://ec.europa.eu/eurostat/api/data/rail?format=tsv']}]} }}
 ];
 const candidates=[],decisions=[];
 for(const item of records){
  const lead={id:item.id,url:item.url,category:'datasets',classification:'needs-editorial-review'};
  const calls=[];
  const get=async url=>{
   calls.push(String(url));
   if(String(url)===item.url)return new Response('<html><title>Portal oficial de dados</title></html>',{headers:{'content-type':'text/html'}});
   if(String(url)===item.endpoint)return new Response(JSON.stringify(item.response),{headers:{'content-type':'application/json'}});
   throw Error('Unexpected request '+url);
  };
  const audit=await inspect(lead,{fetcher:get});
  const queue=await auditQueue(lead,true,get);
  assert.deepEqual(calls,[item.url,item.endpoint,item.url,item.endpoint]);
  for(const key of ['structuredData','structuredEvidence','resourceLinks','pageTitle','pageDescription','evidenceText']){
   assert.deepEqual(queue.audit[key],audit[key]);
  }
  assert.equal(audit.structuredData[0].catalogMetadataUrl,item.endpoint);
  assert.equal(audit.structuredData[0].distribution[0].contentUrl,item.file);
  assert.equal(audit.editoriallyVerified,false);
  assert.doesNotMatch(JSON.stringify(audit),/ignored@example.test/);
  const candidate={...lead,audit};
  candidates.push(candidate);
  const decision=reviewCandidate(candidate,date);
  assert.equal(decision.decision,'evidence_complete_for_record_draft',JSON.stringify(decision));
  decisions.push(decision);
 }
 const drafts=buildDrafts({candidates},{records:decisions});
 assert.equal(drafts.drafts.length,2);
 for(const [i,draft] of drafts.drafts.entries()){
  assert.equal(draft.recordDraft.org,records[i].organization);
  assert.equal(draft.recordDraft.kind,'dataset');
  assert.equal(draft.recordDraft.api,records[i].file);
  assert.deepEqual(draft.missingFields,[]);
 }
 const built=buildAutomaticPublications(drafts,{approved:[]},new Date());
 assert.equal(built.summary.automaticallyApproved,2,JSON.stringify(built.summary));
});

test('an unrelated or inaccessible official metadata record cannot validate a portal page',async()=>{
 const {inspect}=require('../scripts/inspect-lead-pages');
 const url='https://data.europa.eu/data/datasets/unrelated';
 for(const payload of [{result:{id:'different',type:'dataset'}}, {result:{id:'unrelated',type:'catalog'}}]){
  const result=await inspect({url,category:'datasets'},{fetcher:async address=>String(address)===url
   ?new Response('<html><title>Portal oficial de dados</title></html>',{headers:{'content-type':'text/html'}})
   :new Response(JSON.stringify(payload),{headers:{'content-type':'application/json'}})});
  assert.equal(result.structuredData.length,0);
  assert.equal(result.editoriallyVerified,false);
 }
});
