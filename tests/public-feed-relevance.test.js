'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {isRelevant}=require('../scripts/public-feed-relevance');
test('rejects unrelated news and generic navigation',()=>{assert.equal(isRelevant('I went looking for the source of one little statistic'),false);assert.equal(isRelevant('Read more'),false)});
test('accepts opportunities, datasets and tools in English and Portuguese',()=>{for(const title of ['Funding for investigative journalism','Open call for reporting fellows','Novo edital para bolsas de jornalismo','Open data research dataset'])assert.equal(isRelevant(title),true,title)});

test('accepts accented and multilingual calls without matching unrelated word fragments',()=>{
 for(const title of ['Prêmio de jornalismo investigativo','Convocatoria para periodistas','Beca de periodismo de datos','Appel à candidatures pour journalistes','Bourse de journalisme international','A reporting toolkit for journalists'])assert.equal(isRelevant(title),true,title);
 assert.equal(isRelevant('A landmark ruling on the toolshed industry'),false);
});

test('accepts prize, award and competition announcements from monitored feeds',()=>{
 for(const title of ['Journalism Award 2027','Investigative Reporting Prize','Data Journalism Competition'])assert.equal(isRelevant(title),true,title);
});
