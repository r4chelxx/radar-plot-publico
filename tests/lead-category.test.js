const test=require('node:test');const assert=require('node:assert/strict');const {classifyLead}=require('../scripts/lead-category');
for(const [title,url,expected] of [
 ['2.3 Applying patches','https://www.mediawiki.org/wiki/Manual:Applying_patches','uncategorized'],
 ['Call for Applications: Global Investigative Journalism Fellowship','https://example.org/fellowship','opportunities'],
 ['Open grant round 2027','https://example.org/funding-opportunities/2027','opportunities'],
 ['Skip to content','https://grantsforjournalists.org/','uncategorized'],
 ['Research Group (5)','https://example.org/research','uncategorized'],
 ['Open Data Catalog','https://example.org/data','datasets'],
 ['Pandas','https://pandas.pydata.org/','uncategorized'],
 ['Data visualization tool','https://example.org/tool','tools']
])test(title,()=>assert.equal(classifyLead({title,url}),expected));
test('classifies descriptive cards from a registered product catalogue as tools',()=>{
 for(const title of ['Fact Check Explorer, Search fact check results from the web','Google Trends, Use real-time search data','Pinpoint, Upload and analyze large numbers of documents']){
  assert.equal(classifyLead({title,url:'https://tools.example/product',officialToolCard:true}),'tools');
 }
});
test('does not infer tool category from a source name alone',()=>{
 assert.equal(classifyLead({title:'Fact Check Explorer, Search fact check results from the web',url:'https://tools.example/product'}),'uncategorized');
});


test('recognizes active journalism calls in French, Spanish and Portuguese',()=>{
 for(const title of [
  'Côte d’Ivoire : l’École de Journalisme lance un appel à candidatures 2027',
  'Convocatoria abierta: becas para periodistas de investigación',
  'Prêmio de jornalismo investigativo 2027'
 ]){
  assert.equal(classifyLead({title,url:'https://example.org/appel'}),'opportunities',title);
 }
});
test('keeps award winner announcements outside the opportunity category across languages',()=>{
 for(const title of [
  'Les lauréats du prix de journalisme 2026',
  'Ganadoras del premio de periodismo',
  'Journalism award winners announced'
 ]){
  assert.equal(classifyLead({title,url:'https://example.org/awards'}),'uncategorized',title);
 }
});


test('previous winners and unrelated permissions do not hide an open grant',()=>{
 assert.equal(classifyLead({title:'Investigative journalism grant 2027',url:'https://example.org/grants',evidenceText:'Applications are open. Previous winners and finalists are listed below. The license grants access to the website.'}),'opportunities');
 assert.equal(classifyLead({title:'Website privacy policy',evidenceText:'This license grants access to the service.'}),'uncategorized');
});
