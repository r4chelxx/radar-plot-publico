'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {extract,extractGfmdEmbeddedPaths,collect}=require('../scripts/discover-public-funding-pages');
test('configured individual programs are discovered directly when aggregators are blocked',async()=>{
 const program={name:'Education Journalism Fellowship — fonte oficial',url:'https://official.example/about',category:'oportunidades/financiamento',type:'Programa de fellowship para jornalistas'};
 const selected=require('../scripts/discover-public-funding-pages').programSources([program,{name:'Directory',url:'https://directory.example/',category:'oportunidades',type:'Agregador de oportunidades'}]);
 assert.deepEqual(selected,[program]);
 const result=await collect(async url=>({ok:url===program.url,status:url===program.url?200:403,url,text:async()=>'<main>Applications are open to journalists.</main>'}),selected);
 assert.equal(result.leads.length,1);assert.equal(result.leads[0].url,program.url);
 assert.equal(result.leads[0].verificationStatus,'official-program-source');assert.equal(result.leads[0].editorialStatus,'unverified');
});
test('extracts relevant public links without claiming editorial approval',()=>{
 const html='<a href="/funding/grant-2026">Journalism funding grant for investigations</a><a href="/about">About us</a><a href="javascript:alert(1)">Open call for journalists</a>';
 const leads=extract(html,'https://gfmd.info/fundings/','GFMD funding');
 assert.equal(leads.length,1);
 assert.equal(leads[0].url,'https://gfmd.info/funding/grant-2026');
 assert.equal(leads[0].editorialStatus,'unverified');
});
test('reports blocked pages without claiming full coverage',async()=>{
 const result=await collect(async()=>({ok:false,status:403}));
 assert.equal(result.leads.length,0);
 assert.equal(result.health.length,6);
 assert.ok(result.health.every(x=>x.status==='error'&&x.coverageStatus==='partial'));
});

test('GFMD funding detail pages are candidates even when title omits generic funding terms',()=>{
 const leads=extract('<a href="/fundings/international-nieman-2027/">International Nieman Programme 2027</a><a href="/fundings/">Browse all funding</a>','https://gfmd.info/fundings/','GFMD funding');
 assert.equal(leads.length,1);
 assert.equal(leads[0].url,'https://gfmd.info/fundings/international-nieman-2027');
});
test('GFMD fallback is attempted when archive has no relevant static links',async()=>{
 const requested=[];
 const result=await collect(async url=>{
  requested.push(url);
  return {ok:true,status:200,url,text:async()=>url.endsWith('/find-funding/')?'<a href="/fundings/international-nieman-2027/">International Nieman Programme 2027</a>':'<a href="/about/">About us</a>'};
 });
 assert(requested.includes('https://gfmd.info/find-funding/'));
 assert(!requested.includes('https://gfmd.info/type_fund/fellowship/'));
 assert.equal(result.leads.length,1);
 assert.equal(result.health[1].fallbackStatus,'found-candidates');
});

test('Grants for Journalists category navigation is not treated as an individual grant',()=>{
 const html='<a href="/grants-for-journalists/">FIND A GRANT</a><a href="/all-grants/">View All Fellowships/Grants</a><a href="/opportunities/investigative-fellowship-2027/">Investigative Journalism Fellowship 2027</a>';
 const leads=extract(html,'https://grantsforjournalists.com/grants-for-journalists/','Grants for Journalists');
 assert.equal(leads.length,1);
 assert.equal(leads[0].url,'https://grantsforjournalists.com/opportunities/investigative-fellowship-2027');
});

test('GFMD fallback runs when archive has only generic relevant links',async()=>{
 const requested=[];
 const result=await collect(async url=>{
  requested.push(url);
  return {ok:true,status:200,url,text:async()=>url.endsWith('/find-funding/')?'<a href="/fundings/specific-reporting-2027/">Specific Reporting Programme 2027</a>':'<a href="/about/">Journalism funding information and resources</a>'};
 });
 assert(requested.includes('https://gfmd.info/find-funding/'));
 assert(!requested.includes('https://gfmd.info/type_fund/fellowship/'));
 assert.equal(result.leads.filter(x=>x.url==='https://gfmd.info/fundings/specific-reporting-2027').length,1);
 assert.equal(result.health[1].fallbackStatus,'found-candidates');
});

test('Opportunity Desk accepts individual dated opportunity pages but excludes directories',()=>{
 const html='<a href="/2026/10/27/united-nations-journalism-fellowship-2027/">United Nations Journalism Fellowship 2027</a><a href="/category/fellowships/">Fellowships</a><a href="/2026/10/28/unrelated-post/">Unrelated post</a>';
 const leads=extract(html,'https://opportunitydesk.org/latest-posts/','Opportunity Desk');
 assert.equal(leads.length,1);
 assert.equal(leads[0].url,'https://opportunitydesk.org/2026/10/27/united-nations-journalism-fellowship-2027');
 assert.equal(leads[0].sourceName,'Opportunity Desk');
});
test('Opportunity Desk failure is reported separately and does not block other sources',async()=>{
 const result=await collect(async url=>({ok:!url.includes('opportunitydesk.org'),status:url.includes('opportunitydesk.org')?403:200,url,text:async()=>'<a href="/about/">About</a>'}));
 assert.equal(result.health.length,6);
 assert.equal(result.health[2].source,'Opportunity Desk');
 assert.equal(result.health[2].status,'error');
});

test('NewsFuel extracts individual opportunities and excludes listing navigation',()=>{
 const leads=extract('<a href="/opportunities/763">Tarbell Institutional Grants for AI Journalism</a><a href="/opportunities">Browse All Opportunities</a>','https://newsfuel.org/opportunities','NewsFuel');
 assert.equal(leads.length,1);
 assert.equal(leads[0].url,'https://newsfuel.org/opportunities/763');
});
test('Pulitzer Center extracts grant detail pages and excludes directories',()=>{
 const leads=extract('<a href="/opportunities/reporting-grants-fellowships/global-south-civil-society-microgrants">Global South Civil Society Microgrants</a><a href="/opportunities/grants-fellowships">Browse grants</a>','https://pulitzercenter.org/opportunities/grants-fellowships','Pulitzer Center');
 assert.equal(leads.length,1);
 assert.equal(leads[0].editorialStatus,'unverified');
});

test('blocked primary uses the official fallback without fabricating access',async()=>{
 const result=await collect(async url=>({ok:!url.endsWith('/latest-posts/'),status:url.endsWith('/latest-posts/')?403:200,url,text:async()=>url.includes('category/fellowships')?'<a href="/2026/10/28/journalism-fellowship-2027/">Journalism Fellowship 2027</a>':'<a href="/about">About us</a>'}));
 assert.equal(result.health[2].status,'fallback');
 assert.equal(result.health[2].fallbackStatus,'primary-http-403');
 assert.equal(result.leads.filter(x=>x.sourceName==='Opportunity Desk').length,1);
});
test('generic navigation on detail URLs is not treated as an opportunity',()=>{
 const leads=extract('<a href="/opportunities/123">Learn more</a><a href="/opportunities/124">Investigative Reporting Grant 2027</a>','https://newsfuel.org/opportunities','NewsFuel');
 assert.equal(leads.length,1);
});

test('empty accessible sources are flagged for editorial follow-up',async()=>{
 const result=await collect(async url=>({ok:true,status:200,url,text:async()=>'<a href="/about">About us</a>'}));
 assert.equal(result.health.length,6);
 assert.ok(result.health.every(x=>x.items===0&&x.needsReview===true));
});
test('fallback records primary HTTP error while preserving candidate provenance',async()=>{
 const result=await collect(async url=>({ok:!url.endsWith('/latest-posts/'),status:url.endsWith('/latest-posts/')?403:200,url,text:async()=>url.includes('category/fellowships')?'<a href="/2026/10/28/journalism-fellowship-2027/">Journalism Fellowship 2027</a>':'<a href="/about">About us</a>'}));
 assert.equal(result.health[2].primaryHttpStatus,403);
 assert.equal(result.health[2].needsReview,false);
 assert.equal(result.health[2].followUp,null);
});

test('diagnoses accessible HTML with no static links separately from irrelevant links',async()=>{
 const result=await collect(async url=>({ok:true,status:200,url,text:async()=>url.includes('newsfuel.org')?'<div id="app"></div>':'<a href="/about">About us</a>'}));
 assert.equal(result.health[3].source,'NewsFuel');
 assert.equal(result.health[3].extractionStatus,'no-static-links');
 assert.equal(result.health[3].staticAnchorCount,0);
 assert.equal(result.health[3].followUp,'review-javascript-rendering-or-official-feed');
 assert.equal(result.health[0].extractionStatus,'no-relevant-static-links');
 assert.equal(result.health[0].followUp,'review-link-structure-and-relevance');
});

test('NewsFuel accepts real singular /opportunity/ detail paths',()=>{
 const leads=extract('<a href="/opportunity/data-journalism-grants/">Data Journalism Grants</a><a href="/opportunities">Browse all opportunities</a>','https://newsfuel.org/opportunities','NewsFuel');
 assert.equal(leads.length,1);
 assert.equal(leads[0].url,'https://newsfuel.org/opportunity/data-journalism-grants');
});

test('GFMD tries official fellowship taxonomy only after empty primary and fallback',async()=>{
 const calls=[];
 const result=await collect(async url=>{
  calls.push(url);
  return {ok:true,status:200,url,text:async()=>url.includes('/type_fund/fellowship/')?'<a href="/fundings/international-nieman-fellowship/">International Nieman Fellowship</a>':'<a href="/about">About us</a>'};
 });
 assert(calls.includes('https://gfmd.info/type_fund/fellowship/'));
 assert.equal(result.health[1].fallbackStatus,'official-fellowship-taxonomy');
 assert(result.leads.some(x=>x.url==='https://gfmd.info/fundings/international-nieman-fellowship'));
});

test('Grants for Journalists listing cards yield titled detail URLs instead of generic View Details',()=>{
 const html='<h2>The Open Notebook Early-Career Fellowship Program</h2><p>Deadline 10/31/2026</p><a href="/grant/the-open-notebook-early-career-fellowship-program/">View Details</a><a href="/all-grants/">View all grants</a>';
 const leads=extract(html,'https://grantsforjournalists.com/all-grants/','Grants for Journalists');
 assert.equal(leads.length,1);
 assert.equal(leads[0].title,'The Open Notebook Early-Career Fellowship Program');
 assert.equal(leads[0].url,'https://grantsforjournalists.com/grant/the-open-notebook-early-career-fellowship-program');
 assert.equal(leads[0].editorialStatus,'unverified');
});
test('public collector requests the actual grants listing, not the empty search form',async()=>{
 const requested=[];
 await collect(async url=>{requested.push(url);return {ok:true,status:200,url,text:async()=>'<a href="/about">About</a>'}});
 assert(requested.includes('https://grantsforjournalists.com/all-grants/'));
 assert(!requested.includes('https://grantsforjournalists.com/grants-for-journalists/'));
});

test('GFMD embedded funding detail paths are recovered without auto-approval',()=>{
 const html='<script type="application/json">{"url":"https://gfmd.info/fundings/international-nieman-fellowship-2027/"}</script><div data-url="/fundings/fault-lines-reporting-fund/"></div>';
 const leads=extractGfmdEmbeddedPaths(html);
 assert.equal(leads.length,2);
 assert(leads.some(x=>x.url==='https://gfmd.info/fundings/international-nieman-fellowship-2027'));
 assert(leads.every(x=>x.editorialStatus==='unverified'));
});

test('GFMD uses second official fallback if primary is blocked and first fallback is empty',async()=>{
 const result=await collect(async url=>({ok:url!=='https://gfmd.info/fundings/',status:url==='https://gfmd.info/fundings/'?403:200,url,text:async()=>url.includes('/type_fund/fellowship/')?'<a href="/fundings/international-reporting-fellowship/">International Reporting Fellowship</a>':'<a href="/about/">About us</a>'}));
 assert(result.leads.some(x=>x.url==='https://gfmd.info/fundings/international-reporting-fellowship'));
 assert.equal(result.health.find(x=>x.source==='GFMD funding').primaryHttpStatus,403);
});

test('GFMD tries another fallback after the first fallback fails',async()=>{
 for(const failsByThrow of [false,true]){
  const result=await collect(async url=>{
   if(url==='https://gfmd.info/find-funding/'&&failsByThrow)throw Error('network failure');
   const blocked=url==='https://gfmd.info/fundings/'||url==='https://gfmd.info/find-funding/';
   return {ok:!blocked,status:blocked?403:200,url,text:async()=>url.includes('/type_fund/fellowship/')?'<a href="/fundings/international-reporting-fellowship/">International Reporting Fellowship</a>':'<a href="/about/">About</a>'};
  });
  assert(result.leads.some(x=>x.url==='https://gfmd.info/fundings/international-reporting-fellowship'));
 }
});

test('GFMD uses an official fallback after the primary request throws a network error',async()=>{
 const result=await collect(async url=>{
  if(url==='https://gfmd.info/fundings/')throw Error('connection timed out');
  return {ok:true,status:200,url,text:async()=>url==='https://gfmd.info/find-funding/'?'<a href="/fundings/international-reporting-fellowship/">International Reporting Fellowship</a>':'<a href="/about/">About</a>'};
 });
 const health=result.health.find(x=>x.source==='GFMD funding');
 assert.equal(health.fallbackStatus,'primary-network-error');
 assert.match(health.primaryError,/timed out/);
 assert(result.leads.some(x=>x.url==='https://gfmd.info/fundings/international-reporting-fellowship'));
});

test('GFMD keeps the descriptive title when the same URL appears in embedded data',async()=>{
 const html='<a href="/fundings/international-reporting-fellowship/">International Reporting Fellowship 2027</a><script>{"url":"https://gfmd.info/fundings/international-reporting-fellowship/"}</script>';
 const result=await collect(async url=>({ok:true,status:200,url,text:async()=>url==='https://gfmd.info/fundings/'?html:'<a href="/about">About</a>'}));
 const lead=result.leads.find(x=>x.url==='https://gfmd.info/fundings/international-reporting-fellowship');
 assert.equal(lead.title,'International Reporting Fellowship 2027');
});

test('recognizes current Pulitzer journalist grant detail routes',()=>{
 const html='<a href="/grants-fellowships/opportunities-journalists/global-reporting-grants">Global Reporting Grant</a><a href="/grants-fellowships/opportunities-journalists">All Grants</a>';
 const leads=extract(html,'https://pulitzercenter.org/opportunities/grants-fellowships','Pulitzer Center');
 assert.deepEqual(leads.map(x=>x.url),['https://pulitzercenter.org/grants-fellowships/opportunities-journalists/global-reporting-grants']);
});
test('NewsFuel tries official filtered listing after an empty main listing',async()=>{
 const result=await collect(async url=>({ok:true,status:200,url,text:async()=>url.includes('newsfuel.org/opportunities?type=Grant')?'<a href="/opportunity/reporting-fellowship/">Reporting Fellowship</a>':'<a href="/about">About us</a>'}));
 const h=result.health.find(x=>x.source==='NewsFuel');
 assert.equal(h.fallbackStatus,'found-candidates');
 assert(result.leads.some(x=>x.url==='https://newsfuel.org/opportunity/reporting-fellowship'));
});

test('Informed accepts official detail routes and drops navigational and third-party links',()=>{
 const html='<a href="/en/earth/opportunities/reporting-fellowship/">Climate Reporting Fellowship</a><a href="/en/opportunities/category/fellowship/">All fellowships</a><a href="https://example.com/en/opportunities/copied/">Copy of fellowship</a>';
 const leads=extract(html,'https://informedstories.org/en/opportunities/','Informed');
 assert.deepEqual(leads.map(x=>x.url),['https://informedstories.org/en/earth/opportunities/reporting-fellowship']);
 assert.equal(leads[0].editorialStatus,'unverified');
});

test('Pulitzer recovers a linked standalone grant on an official alternate directory',async()=>{
 const result=await collect(async url=>{
  const blocked=url==='https://pulitzercenter.org/opportunities/grants-fellowships';
  return {ok:!blocked,status:blocked?403:200,url,text:async()=>url==='https://pulitzercenter.org/grants'?
   '<a href="/transparency-governance-reporting-grants">Transparency and Governance Reporting Grant</a><a href="/apply">How to apply</a>':'<a href="/about">About</a>'};
 });
 assert.equal(result.health.find(x=>x.source==='Pulitzer Center').primaryHttpStatus,403);
 assert.deepEqual(result.leads.filter(x=>x.sourceName==='Pulitzer Center').map(x=>x.url),
 ['https://pulitzercenter.org/transparency-governance-reporting-grants']);
});

test('Pulitzer uses inspected program endpoints when both directories fail',async()=>{
 const result=await collect(async url=>{
  const direct=url.endsWith('/data-journalism-grants');
  const redirected=url.endsWith('/global-reporting-grants');
  const blocked=url.includes('pulitzercenter.org')&&!direct&&!redirected;
  return {ok:!blocked,status:blocked?403:200,url:redirected?'https://pulitzercenter.org/':url,
   headers:new Headers({'content-type':'text/html'}),text:async()=>'<a href="/about">About us</a>'};
 });
 const leads=result.leads.filter(x=>x.sourceName==='Pulitzer Center');
 assert.equal(leads.length,1);
 assert.equal(leads[0].verificationStatus,'official-program-source');
 assert.equal(leads[0].editorialStatus,'unverified');
 const health=result.health.find(x=>x.source==='Pulitzer Center');
 assert.equal(health.status,'fallback');
 assert.equal(health.coverageStatus,'partial');
 assert.equal(health.primaryHttpStatus,403);
});
