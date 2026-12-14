const test=require('node:test'),assert=require('node:assert/strict');
const {explicitPageFacts,visibleFactText,todayBahia}=require('../scripts/primary-page-facts');
test('reads eligibility from explicit primary-page body wording',()=>{
 const facts=explicitPageFacts('<main><h1>Fellowship</h1><p>Journalists at risk from abroad can apply for this program.</p></main>');
 assert.match(facts.eligibility,/Journalists at risk from abroad can apply/i);
 assert.equal(facts.eligibilityExplicit,true);
});
test('ignores navigation and footer text when extracting eligibility',()=>{
 const html='<nav><a>Eligibility: only registered members</a></nav><main><p>Applications open in May.</p></main><footer>Eligible applicants include staff only.</footer>';
 const facts=explicitPageFacts(html);
 assert.equal(facts.eligibility,null);
});
test('extracts organization stated in the primary source narrative',()=>{
 const facts=explicitPageFacts('<main><p>The program has been held by the taz Panter Foundation annually since 2015.</p></main>');
 assert.equal(facts.organization,'the taz Panter Foundation');
});
test('matches daily cutoff in Bahia local date',()=>{
 const now=new Date('2026-11-28T02:30:00Z');
 assert.equal(todayBahia(now),'2026-11-27');
 assert.equal(explicitPageFacts('<main><p>Apply by November 27, 2026.</p></main>',now).deadline,'2026-11-27');
});
test('rejects impossible ISO dates',()=>assert.equal(require('../scripts/primary-page-facts').isoDate('2026-02-31'),null));
test('a topical mention alone does not count as eligibility',()=>{
 const facts=explicitPageFacts('<main><p>The tool is used by journalists. Applications open next month.</p></main>');
 assert.equal(facts.eligibility,null);
 assert.equal(facts.eligibilityExplicit,false);
});

test('extracts dataset publisher from explicit primary-page attribution',()=>{
 const facts=explicitPageFacts('<main><h1>Municipal indicators</h1><p>Published by National Statistical Institute.</p></main>');
 assert.equal(facts.organization,'National Statistical Institute');
});
test('extracts data maintainer from explicit primary-page attribution',()=>{
 const facts=explicitPageFacts('<main><p>Data maintained by Coastal Research Agency.</p></main>');
 assert.equal(facts.organization,'Coastal Research Agency');
});

test('an expired call deadline overrides unrelated open rolling text elsewhere on the page',()=>{
 const html='<main><p>Online Journalism Awards deadline: May 21, 2026.</p><p>Applications are now open on a rolling basis for a separate awards fund.</p></main>';
 const facts=explicitPageFacts(html,new Date('2026-12-02T12:00:00Z'));
 assert.equal(facts.deadline,'2026-05-21');
 assert.equal(facts.status,'encerrada');
});

test('does not guess the order of ambiguous numeric dates across countries',()=>{
 const {isoDate}=require('../scripts/primary-page-facts');
 assert.equal(isoDate('12/01/2026'),null);
 assert.equal(isoDate('31/12/2026'),'2026-12-31');
 assert.equal(isoDate('12/31/2026'),'2026-12-31');
 assert.equal(isoDate('2026-12-01'),'2026-12-01');
});
test('parses an explicit Spanish deadline date',()=>{
 assert.equal(require('../scripts/primary-page-facts').isoDate('4 de diciembre de 2026'),'2026-12-04');
});

test('extracts a deadline labeled in Spanish from the primary page',()=>{
 const facts=explicitPageFacts('<main><p>Fecha límite: 4 de diciembre de 2026.</p></main>',new Date('2026-12-02T12:00:00Z'));
 assert.equal(facts.deadline,'2026-12-04');
});

test('an opening date does not become a deadline for the application',()=>{
 const facts=explicitPageFacts('<main><p>Applications open on January 8, 2099.</p><p>The program starts on March 12, 2099.</p></main>');
 assert.equal(facts.deadline,null);
});
test('extracts explicitly labeled Portuguese and French submission deadlines',()=>{
 for(const [notice,expected] of [
  ['Inscrições até 1 de março de 2099.','2099-03-01'],
  ['Date limite de candidature : 1er décembre 2099.','2099-12-01'],
  ['Application deadline: Feb. 4, 2099.','2099-02-04']
 ]){
  assert.equal(explicitPageFacts('<main><p>'+notice+'</p></main>').deadline,expected);
 }
});
test('does not fill an unannounced deadline with a date in the next sentence',()=>{
 const facts=explicitPageFacts('<main><p>Application deadline: to be announced. The programme begins February 4, 2099.</p></main>');
 assert.equal(facts.deadline,null);
});

test('recognizes US-based local reporters after eligibility heading without truncating at periods',()=>{
 const facts=explicitPageFacts('<main><h2>Eligibility Requirements</h2><p>Any U.S.-based local or regional journalist working on staff or freelancing for a U.S. media outlet that has a research university in their coverage area is invited to apply.</p></main>');
 assert.match(facts.eligibility,/US-based local or regional journalist/);
 assert.match(facts.eligibility,/research university/);
});
test('distinguishes the organizer from a financial sponsor',()=>{
 const facts=explicitPageFacts('<main><p>Reporters Without Borders (RSF) Germany will once again invite journalists to Berlin for our fellowship.</p><p>The program is funded by the Berlin Senate Department.</p></main>');
 assert.equal(facts.organization,'Reporters Without Borders (RSF) Germany');
 assert.equal(explicitPageFacts('<main><p>The program is funded by the Berlin Senate Department.</p></main>').organization,null);
});
