'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {officialOpportunityTarget}=require('../scripts/opportunity-primary-target');

test('follows an official eligibility FAQ before a generic application button',()=>{
 const html='<a href="/apply">Apply now</a><a href="/become-a-fellow/faq">Application FAQ</a>';
 assert.equal(officialOpportunityTarget(html,'https://jsk.stanford.edu/become-a-fellow'),'https://jsk.stanford.edu/become-a-fellow/faq');
});

test('ignores a site-wide eligibility FAQ when choosing the call-specific target',()=>{
 const html='<header><nav><a href="/faq">Eligibility FAQ</a></nav></header><main><h1>Climate Journalism Fellowship</h1><a href="/fellowship/apply">Apply now</a></main>';
 assert.equal(officialOpportunityTarget(html,'https://example.org/fellowship'),'https://example.org/fellowship/apply');
});

test('does not follow social or document links as an opportunity evidence page',()=>{
 const html='<a href="https://facebook.com/example">Eligibility FAQ</a><a href="/guidelines.pdf">Application requirements</a><a href="/apply">Apply now</a>';
 assert.equal(officialOpportunityTarget(html,'https://example.org/fellowship'),'https://example.org/apply');
});

test('aggregator metadata does not substitute for an external official call',()=>{
 const {isOpportunityAggregator}=require('../scripts/opportunity-primary-target');
 const html='<main><a href="/eligibility">Application FAQ</a><a href="https://gfmd.info/fundings/other">Full details</a><a href="https://www.facebook.com/example">Official website</a><a href="https://foundation.example.org/grants">Official website</a></main>';
 const base='https://opportunitiesforafricans.com/a-call/';
 assert.equal(isOpportunityAggregator(base),true);
 assert.equal(officialOpportunityTarget(html,base,{externalOnly:true}),'https://foundation.example.org/grants');
});

test('a mirrored MIT call on MorrJobs must resolve to the organizer',()=>{
 const {isOpportunityAggregator}=require('../scripts/opportunity-primary-target');
 const base='https://morrjobs.com/jobs/knight-science-journalism-academic-year-fellowship';
 const html='<main><a href="https://ksj.mit.edu/fellowships/academic-year-fellowship/">Official website</a></main>';
 assert.equal(isOpportunityAggregator(base),true);
 assert.equal(officialOpportunityTarget(html,base,{externalOnly:true}),'https://ksj.mit.edu/fellowships/academic-year-fellowship/');
});
