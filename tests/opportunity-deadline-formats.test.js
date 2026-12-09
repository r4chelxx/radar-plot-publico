'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {reviewCandidate}=require('../scripts/review-editorial-evidence');
function review(evidence,structuredData=[]){return reviewCandidate({id:'deadline',url:'https://example.org/call',category:'opportunities',audit:{httpStatus:200,contentType:'text/html',pageTitle:'Investigative journalism fellowship',evidenceText:'Applications for the journalism fellowship are open to journalists. Eligibility: open to journalists. '+evidence,structuredData}},new Date('2026-12-08T12:00:00Z'))}
for(const [evidence,expected] of [
 ['Application deadline: November 30 2099.','2099-11-30'],
 ['Apply by November 30th, 2099.','2099-11-30'],
 ['Application deadline: 1-12-2099.','2099-12-01'],
 ['Inscrições até 1 de março de 2099.','2099-03-01'],
 ['Fecha límite de inscripción: 1 de diciembre de 2099.','2099-12-01'],
 ["Date limite de candidature : 1er décembre 2099.",'2099-12-01']
])test('recognizes '+evidence,()=>assert.equal(review(evidence).checks.deadline,expected));
test('does not use an event end date as an application deadline',()=>{
 const r=review('The event ends after the fellowship.',[{'@type':'Event',endDate:'2099-12-31'}]);
 assert.equal(r.checks.deadline,null);
});
test('normalizes an explicit structured application deadline and rejects impossible dates',()=>{
 assert.equal(review('',[{'@type':'Event',applicationDeadline:'2099-1-3'}]).checks.deadline,'2099-01-03');
 assert.equal(review('',[{'@type':'Event',applicationDeadline:'2099-02-30'}]).checks.deadline,null);
});
test('does not infer a deadline from an unrelated date',()=>{
 assert.equal(review('The program starts on 1 de diciembre de 2099.').checks.deadline,null);
});
test('closed Spanish and French application notices prevent draft eligibility',()=>{
 for(const notice of ['Postulaciones cerradas.','Candidatures fermées.']){
  const r=review('Application deadline: 2099-12-31. '+notice);
  assert.ok(r.missing.includes('chamada explicitamente encerrada'),notice);
 }
});

test('does not read a date earlier in the sentence as an application deadline',()=>{
 assert.equal(review('The fellowship begins December 12, 2099 and its application deadline is to be announced.').checks.deadline,null);
});
test('an event date after the deadline is not used to reopen an expired call',()=>{
 const result=review('Application deadline: November 30, 2026; the program starts January 5, 2099.');
 assert.equal(result.checks.deadline,null);
 assert.ok(result.missing.includes('prazo explícito da chamada já passou'));
});

test('a Google News wrapper must have an inspected publisher page even if its own HTML has call text',()=>{
 const url='https://news.google.com/rss/articles/example';
 const publisher='https://example.org/journalism-fellowship';
 const c={id:'wrapper',url,category:'opportunities',audit:{httpStatus:200,contentType:'text/html',finalUrl:url,
  pageTitle:'Investigative Journalism Fellowship',evidenceText:'Applications are open to journalists globally. Apply by January 31, 2099.'}};
 const now=new Date('2026-12-09T12:00:00Z');
 assert.deepEqual(reviewCandidate(c,now).missing,['página original do link indireto ainda não confirmada']);
 const resolved={...c,sourceResolution:{discoveryUrl:url,primaryUrl:publisher}};
 assert.deepEqual(reviewCandidate(resolved,now).missing,['página original identificada, mas sem acesso HTTP 200 confirmado']);
 assert.equal(reviewCandidate({...resolved,audit:{...c.audit,finalUrl:publisher}},now).decision,'evidence_complete_for_record_draft');
});
