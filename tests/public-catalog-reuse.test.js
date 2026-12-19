'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {buildCatalogIndex,findCatalogMatch,findCatalogTitles}=require('../scripts/public-catalog-index');
const {collect}=require('../scripts/discover-opportunity-web');
const {selectBacklog}=require('../scripts/select-historical-backlog');
const {inspect}=require('../scripts/inspect-lead-pages');
const {identity}=require('../scripts/lead-identity');

const url='https://example.org/fellowship';
const now=new Date('2026-12-10T12:00:00Z');
const opportunity={id:'grant-2026',title:'Journalism Fellowship 2026',rules:url,deadline:'2026-11-06'};
const catalog=buildCatalogIndex({opportunities:[opportunity]});

test('only unambiguous addresses retire discovery leads, preserving query variants and title hints',()=>{
 const known=findCatalogMatch(catalog,{url:url+'/?utm_source=newsletter#eligibility'},now);
 assert.equal(known.record.id,opportunity.id);
 assert.equal(known.editionNeedsReview,false);
 assert.equal(findCatalogMatch(catalog,{url:url+'?edition=2027'},now),null);
 assert.equal(findCatalogMatch(catalog,{url:url+'#/2027'},now),null);
 assert.equal(findCatalogMatch(catalog,{url,catalogUrlAmbiguous:true},now),null);
 assert.equal(findCatalogMatch(catalog,{url:url+'-other',title:opportunity.title},now),null);
 assert.equal(findCatalogTitles(catalog,opportunity.title)[0].id,opportunity.id);
 const shared=buildCatalogIndex({opportunities:[opportunity,{...opportunity,id:'second'}]});
 assert.equal(findCatalogMatch(shared,{url},now),null);
});

test('new editions on a reused URL can be inspected without reopening the published decision',()=>{
 assert.equal(findCatalogMatch(catalog,{url,title:'Journalism Fellowship 2027'},now).editionNeedsReview,true);
 assert.equal(findCatalogMatch(catalog,{url,structuredEvidence:{deadline:'2027-01-10'}},now).editionNeedsReview,true);
 const {id}=identity(url);
 const previous={leads:{[id]:{url,category:'opportunities',editorialStatus:'archived',archiveKind:'closed-opportunity',classification:'needs-editorial-review',lastInspectedAt:'2026-12-07'}}};
 const newEdition={url,title:'Journalism Fellowship 2027',category:'opportunities',classification:'needs-editorial-review',catalogRenewalHint:true};
 const result=selectBacklog(previous,[newEdition],1,now);
 assert.equal(result.selected[0].title,newEdition.title);
 assert.equal(result.selected[0].editorialStatus,'archived');
 assert.equal(result.selected.length,1);
});

test('World Bank aliases require an official URL and the complete same series code',()=>{
 const code='5.1.4_GHA.TOTA.AID.UNICEF';
 const index=buildCatalogIndex({datasets:[{id:'aid',url:'https://data.worldbank.org/indicator/'+code}]});
 const lookup=value=>findCatalogMatch(index,{url:value},now);
 assert.equal(lookup('https://databank.worldbank.org/series/'+code).reason,'same-world-bank-series');
 assert.equal(lookup('https://databank.worldbank.org/series/'+code.replace('GHA','GIN')),null);
 assert.equal(lookup('https://example.org/series/'+code),null);
});

test('already published search results do not consume the per-query cap',async()=>{
 const records=Array.from({length:31},(_,i)=>({id:String(i),rules:url+'/'+i}));
 const extra=url+'/new';
 const xml='<rss>'+[...records.map(x=>x.rules),extra].map(link=>'<item><title>Journalism Fellowship Applications</title><link>'+link+'</link></item>').join('')+'</rss>';
 const result=await collect(async()=>new Response(xml),buildCatalogIndex({opportunities:records}));
 assert.deepEqual(result.leads.map(x=>x.url),[extra]);
 assert.equal(result.health[0].alreadyInRadar,31);
});

test('the backlog skips an exact public match before fetching, while redirects retain lead identity',async()=>{
 const known={url,category:'opportunities',classification:'needs-editorial-review'};
 const distinct={...known,url:url+'-new'};
 const selected=selectBacklog({leads:{}},[known,distinct],1,now,{knownCatalog:item=>findCatalogMatch(catalog,item,now)});
 assert.equal(selected.alreadyInCatalog,1);
 assert.deepEqual(selected.selected.map(item=>item.url),[distinct.url]);
 let fetchCount=0,bodyCanceled=false;
 const fetcher=async()=>{
  fetchCount++;
  return {url,body:{cancel:async()=>{bodyCanceled=true}}};
 };
 const match=await inspect(known,{fetcher,catalogIndex:catalog});
 assert.equal(match.pageStatus,'catalog-match');
 assert.equal(fetchCount,0);
 const redirect=await inspect(distinct,{fetcher,catalogIndex:catalog});
 assert.equal(redirect.pageStatus,'catalog-match');
 assert.equal(redirect.url,distinct.url);
 assert.equal(redirect.finalUrl,url);
 assert.equal(fetchCount,1);
 assert.equal(bodyCanceled,true);
});

test('consolidated tool URLs resolve to one public record and historical aliases keep their target',()=>{
 const {loadCatalogIndex}=require('../scripts/public-catalog-index');
 const {reconcilePublications}=require('../scripts/check-publication');
 const index=loadCatalogIndex();
 const pairs=[
  ['https://dnslytics.com/reverse-ip/?utm_source=toolkit','osint-vault-dnslytics'],
  ['https://www.elasnocongresso.com.br/ia-feminista','quiteria-azmina']
 ];
 for(const [url,id] of pairs)assert.equal(findCatalogMatch(index,{url}).record.id,id);
 assert.equal(findCatalogMatch(index,{url:'https://dnslytics.com/unrelated'}),null);
 const tool={id:'canonical',aliases:['previous']};
 const assets={opportunities:[],tools:[tool],datasets:[]};
 const entries=[
  {date:'2026-12-18',type:'ferramentas',items:[{id:'canonical'}]},
  {date:'2026-12-19',type:'ferramentas',origin:'automatica',items:[{id:'previous'},{id:'missing'}]}
 ];
 const report=reconcilePublications('2026-12-19',entries,assets,'https://example.org/').tools;
 assert.deepEqual(report.missing,['missing']);
 assert.deepEqual(report.consolidated,[{id:'previous',primaryId:'canonical'}]);
 assert.equal(report.automaticResources,0);
});

test('six historical education series retain their exact public destinations',()=>{
 const fs=require('node:fs');
 const {parsePublicArray,reconcilePublications}=require('../scripts/check-publication');
 const datasets=parsePublicArray(fs.readFileSync('data/datasets.js','utf8'),'datasets');
 const index=require('../scripts/public-catalog-index').loadCatalogIndex();
 const codes={
  'auto-ec4fb6c7d60ac7c7':'5.1.2_GEO.TOTA.AID.UNICEF',
  'auto-c8edffb844e0c9ee':'5.1.6_MOZ.TOTA.AID.DEU',
  'auto-e14c628b4d6e9e57':'5.1.5_MWI.TOTA.AID.GPE',
  'auto-edbf5f189707fffb':'5.1.6_BFA.TOTA.AID.NLD',
  'auto-2b830c2aa8a798c5':'5.1.6_GIN.TOTA.AID.ADPP.KFW',
  'auto-9ab76409e70984d0':'5.1.4_GHA.TOTA.AID.UNICEF'
 };
 for(const [id,code] of Object.entries(codes)){
  const record=datasets.find(x=>x.aliases?.includes(id));
  assert.ok(record);assert.equal(record.id.startsWith(id.slice(5)),true);
  assert.ok(record.api.includes('/indicator/'+code+'?source=34'));
  assert.equal(findCatalogMatch(index,{url:'https://data.worldbank.org/indicator/'+code}).record.id,record.id);
  assert.equal(datasets.some(x=>x.id===id),false);
 }
 const day='2026-12-12';
 const changes=[{date:day,type:'dados',items:Object.keys(codes).map(id=>({id}))}];
 const result=reconcilePublications(day,changes,{opportunities:[],tools:[],datasets},'https://example.org/').datasets;
 assert.equal(result.consolidated.length,6);assert.equal(result.missing.length,0);assert.equal(result.distinctResources,0);
});
