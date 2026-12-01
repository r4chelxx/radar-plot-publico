#!/usr/bin/env node
'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {extractEvidence}=require('../scripts/editorial-page-evidence');
const sample=`<html><header>Top menu</header><nav>Navigation links</nav><main>
<title>Ignored by visible text extractor</title>
<h1>Open Data Catalog</h1><p>Download annual CSV files about municipal services.</p><a href="/datasets/municipal.csv">Download municipal dataset</a>
<script type="application/ld+json">{"@type":"Dataset","name":"Municipal Services","description":"Annual public-service records","license":"https://creativecommons.org/publicdomain/zero/1.0/","distribution":{"@type":"DataDownload","contentUrl":"https://example.org/data.csv","encodingFormat":"text/csv"},"temporalCoverage":"2020/2025","spatialCoverage":"Example country"}</script>
<script type="application/ld+json">not valid json</script>
<footer>Footer menu</footer></main></html>`;
const result=extractEvidence(sample,'https://example.org/catalog');
assert.match(result.evidenceText,/Open Data Catalog/);
assert.match(result.evidenceText,/Download annual CSV/);
assert.doesNotMatch(result.evidenceText,/Top menu|Navigation links|Footer menu|not valid json/);
assert.equal(result.structuredData.length,1);
assert.equal(result.structuredData[0]['@type'],'Dataset');
assert.equal(result.structuredData[0].distribution.contentUrl,'https://example.org/data.csv');
assert.equal(result.structuredData[0].distribution.encodingFormat,'text/csv');
assert.equal(result.structuredData[0].license,'https://creativecommons.org/publicdomain/zero/1.0/');
assert.deepEqual(result.resourceLinks,[{url:'https://example.org/datasets/municipal.csv',label:'Download municipal dataset'}]);
const malformed=extractEvidence('<script type="application/ld+json">{bad}</script><p>Still readable &amp; safe</p>');
const files=extractEvidence('<a href="/results.xlsx">Planilhas</a><a href="/maps.tif">Raster</a><a href="/boundaries.gpkg">Limites</a>','https://official.example/');
assert.equal(files.resourceLinks.length,3);
assert.equal(malformed.structuredData.length,0);
assert.match(malformed.evidenceText,/Still readable & safe/);
const oversized=extractEvidence('<p>'+('x'.repeat(25000))+'</p>');
assert.equal(oversized.evidenceText.length,20000);
console.log('Primary-source evidence extraction regression passed');

const {cleanText}=require('../scripts/editorial-text');
const cutResponse='<h1>Fact Check Explorer</h1><p>Search fact-check results from the web.</p><script>this.gbar_=this.gbar_||{};(function(){ function broken(){';
assert.match(cleanText(cutResponse),/Fact Check Explorer Search fact-check results/);
assert.doesNotMatch(cleanText(cutResponse),/this\.gbar_|function broken/);
const truncated=extractEvidence(cutResponse,'https://toolbox.google.com/factcheck/explorer');
assert.match(truncated.evidenceText,/Search fact-check results/);
assert.doesNotMatch(truncated.evidenceText,/this\.gbar_|function broken/);


const frameworkMarkup='<main><div :class="[isLarge ? (dpr > 1.5 ? \'zoom-200\' : \'zoom\') : \'\']" data-pageId="source-123"><h1>Rest &amp; Resilience Fellowship</h1><p>Journalists at risk from abroad can apply.</p><script>window.internalState = true;</script></div></main>';
const frameworkText=extractEvidence(frameworkMarkup,'https://example.org/call').evidenceText;
assert.match(frameworkText,/Rest & Resilience Fellowship/);
assert.match(frameworkText,/Journalists at risk from abroad can apply/);
assert.doesNotMatch(frameworkText,/dpr|zoom-200|data-pageId|internalState/);

test('extracts JSON-LD evidence when attributes contain a greater-than sign',()=>{
 const url='https://data.example/catalog';
 const html='<script data-component="widget > dataset" type="application/ld+json">'+JSON.stringify({'@type':'Dataset',name:'Municipal Data',publisher:{'@type':'Organization',name:'Example Data Office'},description:'Annual records.'})+'</script>';
 const result=extractEvidence(html,url);
 assert.equal(result.structuredData.length,1);
 assert.match(JSON.stringify(result.structuredData[0]),/Example Data Office/);
});
