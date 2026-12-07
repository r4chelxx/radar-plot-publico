'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const {summarize}=require('../scripts/summarize-review-needed');
test('public report keeps counts while excluding identifiers and newsletter contents',()=>{
 const report=summarize({records:[{reason:'translation required',entry:{category:'opportunities',record:{id:'private-id',summary:'private newsletter text',url:'https://example.org/secret'}}}]});
 assert.equal(report.total,1);assert.equal(report.counts['opportunities:translation'],1);
 assert.doesNotMatch(JSON.stringify(report),/private-id|private newsletter text|example\.org/);
});
