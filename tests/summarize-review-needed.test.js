'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const {summarize}=require('../scripts/summarize-review-needed');
test('public report keeps counts while excluding identifiers and newsletter contents',()=>{
 const report=summarize({records:[{reason:'translation required',entry:{category:'opportunities',record:{id:'private-id',summary:'private newsletter text',url:'https://example.org/secret'}}}]});
 assert.equal(report.total,1);assert.equal(report.counts['opportunities:translation'],1);
 assert.doesNotMatch(JSON.stringify(report),/private-id|private newsletter text|example\.org/);
});

test('public counts distinguish recoverable pre-approval bottlenecks without exposing field values',()=>{
 const records=['stale draft evidence; private source','incomplete draft fields: private field','invalid draft organization: private organization'].map(reason=>({reason,entry:{category:'datasets'}}));
 const report=summarize({records});
 assert.deepEqual(report.counts,{'datasets:stale_source':1,'datasets:missing_fields':1,'datasets:organization_evidence':1});
 assert.doesNotMatch(JSON.stringify(report),/private/);
});
