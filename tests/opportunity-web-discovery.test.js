'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {extract,collect,queries}=require('../scripts/discover-opportunity-web');
test('accepts funding calls for journalism but excludes unrelated grants and datasets',()=>{
 const xml='<rss><channel>'+
 '<item><title>Investigative journalism grant applications open</title><link>https://example.org/journalism-grant</link></item>'+
 '<item><title>University physics research grant</title><link>https://example.org/physics</link></item>'+
 '<item><title>Open journalism dataset</title><link>https://example.org/data</link></item>'+
 '</channel></rss>';
 const leads=extract(xml);
 assert.equal(leads.length,1);
 assert.equal(leads[0].category,'opportunities');
 assert.equal(leads[0].editorialStatus,'unverified');
});
test('failed search query does not discard successful independent queries',async()=>{
 let i=0;
 const result=await collect(async url=>{i++;return i===1?{ok:false,status:429}:{ok:true,status:200,text:async()=>'<item><title>Journalism fellowship applications open</title><link>https://example.org/fellowship</link></item>'}});
 assert.equal(result.health.length,queries.length);
 assert.equal(result.health.filter(x=>x.status==='error').length,1);
 assert.equal(result.leads.length,1);
});


test('searches regional editions instead of sending every query to US English',async()=>{
 const locales=new Set(queries.map(x=>x.hl));
 for(const locale of ['en-US','en-GB','en-IN','en-CA','en-KE','en-AU','pt-BR','es-419','es-ES','fr-FR','de-DE'])assert.ok(locales.has(locale),locale);
 const urls=[];
 const result=await collect(async url=>{urls.push(url);return {ok:true,status:200,text:async()=>''}});
 assert.equal(result.health.length,queries.length);
 assert.ok(urls.some(url=>url.includes('hl=pt-BR')&&url.includes('gl=BR')&&url.includes('ceid=BR%3Apt-419')));
 assert.ok(urls.some(url=>url.includes('hl=es-419')&&url.includes('gl=MX')));
 assert.ok(urls.some(url=>url.includes('hl=fr-FR')&&url.includes('gl=FR')));
});
test('extracts relevant Portuguese, Spanish, French and German calls without broadening beyond journalism',()=>{
 const xml='<rss><channel>'+
 '<item><title>Beca de periodismo de investigación: convocatoria abierta</title><link>https://example.org/es</link></item>'+
 '<item><title>Bourse de journalisme — appel à candidatures</title><link>https://example.org/fr</link></item>'+
 '<item><title>Journalismus-Stipendium: Bewerbungen offen</title><link>https://example.org/de</link></item>'+
 '<item><title>University physics scholarship applications open</title><link>https://example.org/physics</link></item>'+
 '</channel></rss>';
 assert.deepEqual(extract(xml).map(x=>x.url),['https://example.org/es','https://example.org/fr','https://example.org/de']);
});

test('keeps isolated letters and prefers a publisher article URL from RSS description',()=>{
 const xml='<rss><channel>'+
 '<item><title>Investigative <r>eporting grant applications open</title>'+
 '<link>https://news.google.com/rss/articles/example-id</link>'+
 '<description>&lt;a href="https://newsroom.example.org/fellowship"&gt;Read the announcement&lt;/a&gt;</description>'+
 '<source url="https://newsroom.example.org">Example News</source></item>'+
 '</channel></rss>';
 const [lead]=extract(xml);
 assert.equal(lead.title,'Investigative reporting grant applications open');
 assert.equal(lead.url,'https://newsroom.example.org/fellowship');
 assert.equal(lead.discoveryUrl,'https://news.google.com/rss/articles/example-id');
 assert.match(lead.sourceEvidence,/still requires primary-source verification/);
 assert.match(lead.sourceName,/Example News/);
});
test('retains publisher attribution when the RSS does not expose a direct article link',()=>{
 const xml='<rss><channel><item>'+
 '<title>Journalism fellowship applications open</title>'+
 '<link>https://news.google.com/rss/articles/example-id</link>'+
 '<source url="https://newsroom.example.org">Example News</source>'+
 '</item></channel></rss>';
 const [lead]=extract(xml);
 assert.equal(lead.url,'https://news.google.com/rss/articles/example-id');
 assert.match(lead.sourceEvidence,/exact article URL was not resolved/);
});


test('preserves Google News single-letter title tokens in multilingual calls while stripping paired formatting tags',()=>{
 const xml='<rss><channel>'+
 '<item><title>Togo /UL : Appel à ca<n>didatures pou<r> une licence p<r>ofessionnelle e<n> journalisme - YOP L-FRII</title>'+
 '<link>https://news.google.com/rss/articles/example-french-id</link></item>'+
 '<item><title><b>Journalism</b> fellowship applications open</title>'+
 '<link>https://news.google.com/rss/articles/example-bold-id</link></item>'+
 '</channel></rss>';
 const leads=extract(xml);
 assert.equal(leads.length,2);
 assert.equal(leads[0].title,'Togo /UL : Appel à candidatures pour une licence professionnelle en journalisme - YOP L-FRII');
 assert.equal(leads[0].category,'opportunities');
 assert.equal(leads[1].title,'Journalism fellowship applications open');
});

test('discovers Portuguese calls with plural and accented funding terms',()=>{
 const xml='<rss><channel><item><title>Jornalismo: inscrições abertas para programa de formação</title><link>https://example.org/inscricoes</link></item><item><title>Jornalismo: editais para projetos investigativos</title><link>https://example.org/editais</link></item><item><title>Jornalismo: prêmios para reportagens independentes</title><link>https://example.org/premios</link></item><item><title>Jornalismo: edital para projetos de reportagem</title><link>https://example.org/edital</link></item></channel></rss>';
 assert.equal(extract(xml).length,4);
});

test('RSS origin hints ignore homepages, unrelated domains and ambiguous publisher links',()=>{
 const extractLinks=(links)=>extract('<rss><channel><item>'+
  '<title>Investigative journalism fellowship applications open</title>'+
  '<link>https://news.google.com/rss/articles/publisher-example</link>'+
  '<source url="https://newsroom.example.org/">Example News</source>'+
  '<description><![CDATA['+links.map(url=>'<a href="'+url+'">link</a>').join('')+']]></description>'+
  '</item></channel></rss>')[0];
 const homepage='https://newsroom.example.org/';
 const other='https://other.example.org/fellowship';
 const call='https://www.newsroom.example.org/programs/fellowship';
 assert.equal(extractLinks([homepage,other,call]).url,call);
 assert.equal(extractLinks([homepage,other]).url,'https://news.google.com/rss/articles/publisher-example');
 assert.equal(extractLinks([call,'https://newsroom.example.org/programs/another']).url,'https://news.google.com/rss/articles/publisher-example');
});
