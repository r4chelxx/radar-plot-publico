const test=require('node:test'),assert=require('node:assert/strict');
const {extractStructuredMetadata,metadataForLink}=require('../scripts/structured-lead-metadata');
test('official catalog dataset identity overrides truncated SEO metadata only for the matching dataset',()=>{
 const html='<meta property="og:title" content="Ethiopia - High Frequency Phone Survey - World Bank..."><script data-hydration="a > b" id="__NEXT_DATA__" type="application/json">'+JSON.stringify({props:{pageProps:{dataset:{dataset_unique_id:'0048099',identification:{title:'Ethiopia - High Frequency Phone Survey 2020-2024'}}}}})+'</script>';
 const url='https://datacatalog.worldbank.org/search/dataset/0048099/ethiopia';
 assert.equal(metadataForLink(extractStructuredMetadata(html,url),url).title,'Ethiopia - High Frequency Phone Survey 2020-2024');
 const other='https://datacatalog.worldbank.org/search/dataset/9999999/other';
 assert.notEqual(metadataForLink(extractStructuredMetadata(html,other),other).title,'Ethiopia - High Frequency Phone Survey 2020-2024');
});
test('extracts explicit JSON-LD deadline and eligibility without inventing fields',()=>{
 const html='<script type="application/ld+json">'+JSON.stringify({"@type":"Event",name:'Grant 2027',description:'Official call',endDate:'2027-02-03',organizer:{name:'Official Org'},eligibleRegion:'Brazil',url:'https://official.example/grant'})+'</script>';
 const all=extractStructuredMetadata(html,'https://official.example/');
 assert.ok(all.length>=1);const grant=metadataForLink(all,'https://official.example/grant');assert.equal(grant.deadline,'2027-02-03');assert.equal(grant.eligibility,'Brazil');assert.equal(grant.title,'Grant 2027');
});
test('extracts abbreviated month deadline from JSON-LD',()=>{
 const html='<script type="application/ld+json">'+JSON.stringify({"@type":"Event",name:'Grant',description:'Official call',endDate:'30 Nov 2027',organizer:{name:'Org'},url:'https://official.example/grant'})+'</script>';
 const all=extractStructuredMetadata(html,'https://official.example/');
 const grant=metadataForLink(all,'https://official.example/grant');
 assert.equal(grant.deadline,'2027-11-30');
});

test('ignores malformed or unrelated JSON-LD safely',()=>{
 const all=extractStructuredMetadata('<script type="application/ld+json">{bad</script><script type="application/ld+json">'+JSON.stringify({name:'Only title'})+'</script>','https://example.org');
 assert.equal(all.length,1);assert.equal(all[0].title,'Only title');assert.equal(all[0].deadline,null);
});

test('extracts OpenGraph metadata from the audited page root',()=>{
 const html='<meta property="og:title" content="Grant 2027"><meta property="og:description" content="Official opportunity description"><meta property="og:site_name" content="Official Org">';
 const all=extractStructuredMetadata(html,'https://official.example/grant');
 const page=metadataForLink(all,'https://official.example/grant');
 assert.equal(page.title,'Grant 2027');assert.equal(page.description,'Official opportunity description');assert.equal(page.organization,'Official Org');
});

test('extracts OpenGraph metadata when content appears before property',()=>{
 const html='<meta content="Grant 2027" property="og:title"><meta content="Official opportunity description" property="og:description"><meta content="Official Org" property="og:site_name">';
 const all=extractStructuredMetadata(html,'https://official.example/grant');
 const page=metadataForLink(all,'https://official.example/grant');
 assert.equal(page.title,'Grant 2027');assert.equal(page.description,'Official opportunity description');assert.equal(page.organization,'Official Org');
});

test('extracts JSON-LD metadata when a script attribute contains a greater-than sign',()=>{
 const url='https://data.example/datasets/municipal-records';
 const html='<script data-component="widget > dataset" type="application/ld+json">'+JSON.stringify({'@type':'Dataset',name:'Municipal Records',url,publisher:{'@type':'Organization',name:'Official Data Office'},description:'Annual municipal records.'})+'</script>';
 const metadata=metadataForLink(extractStructuredMetadata(html,url),url);
 assert.equal(metadata.title,'Municipal Records');
 assert.equal(metadata.organization,'Official Data Office');
});

test('attributes one URL-less Dataset JSON-LD node to its explicit publisher, not the portal brand',()=>{
 const url='https://catalog.example.org/dataset/annual-records';
 const html='<meta property="og:site_name" content="Catalog Platform"><script type="application/ld+json">'+JSON.stringify({'@graph':[{'@type':'Dataset',name:'Annual Records',description:'Annual statistical records.',publisher:{'@type':'Organization',name:'National Statistics Office'}}]})+'</script>';
 const metadata=metadataForLink(extractStructuredMetadata(html,url),url,'datasets');
 assert.equal(metadata.title,'Annual Records');
 assert.equal(metadata.organization,'National Statistics Office');
});
test('does not infer a dataset producer from portal branding when JSON-LD is absent or ambiguous',()=>{
 const url='https://catalog.example.org/dataset/annual-records';
 const portal=metadataForLink(extractStructuredMetadata('<meta property="og:site_name" content="Catalog Platform">',url),url,'datasets');
 assert.equal(portal.organization,null);
 const html='<script type="application/ld+json">'+JSON.stringify({'@graph':[
  {'@type':'Dataset',name:'Annual Records A',publisher:{'@type':'Organization',name:'Agency A'}},
  {'@type':'Dataset',name:'Annual Records B',publisher:{'@type':'Organization',name:'Agency B'}}
 ]})+'</script>';
 const ambiguous=metadataForLink(extractStructuredMetadata(html,url),url,'datasets');
 assert.equal(ambiguous?.organization||null,null);
});

test('resolves a dataset publisher linked by JSON-LD @id',()=>{
 const url='https://catalog.example.org/dataset/annual-records';
 const html='<script type="application/ld+json">'+JSON.stringify({'@graph':[
  {'@type':'Dataset',name:'Annual Records',url,publisher:{'@id':'#publisher-office'}},
  {'@type':'Organization','@id':'#publisher-office',name:'National Statistics Office'}
 ]})+'</script>';
 const metadata=metadataForLink(extractStructuredMetadata(html,url),url,'datasets');
 assert.equal(metadata.title,'Annual Records');
 assert.equal(metadata.organization,'National Statistics Office');
});
