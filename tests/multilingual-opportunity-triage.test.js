'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {reviewCandidate}=require('../scripts/review-editorial-evidence');
const make=(title,evidence)=>({id:'call',url:'https://example.org/program',title,audit:{httpStatus:200,contentType:'text/html',pageTitle:title,pageDescription:title,evidenceText:evidence,structuredData:[],structuredEvidence:{deadline:'2099-12-01'}}});
test('triages an open Spanish journalism fellowship using explicit source evidence',()=>{
 const result=reviewCandidate(make('Convocatoria abierta: becas para periodistas','Convocatoria abierta de becas para periodistas. Pueden postular periodistas de América Latina.'));
 assert.equal(result.category,'opportunities');
 assert.equal(result.checks.callSignal,true);
 assert.equal(result.checks.eligibility,true);
 assert.equal(result.checks.deadline,'2099-12-01');
});
test('triages an open French journalism fellowship using explicit source evidence',()=>{
 const result=reviewCandidate(make('Appel à candidatures : bourses pour journalistes','Appel à candidatures pour les bourses de journalistes. Les journalistes peuvent candidater.'));
 assert.equal(result.category,'opportunities');
 assert.equal(result.checks.callSignal,true);
 assert.equal(result.checks.eligibility,true);
});
test('does not treat a winner announcement as an open call',()=>{
 const result=reviewCandidate(make('Ganadoras del premio de periodismo','Las ganadoras del premio de periodismo fueron anunciadas.'));
 assert.notEqual(result.decision,'evidence_complete_for_record_draft');
});
