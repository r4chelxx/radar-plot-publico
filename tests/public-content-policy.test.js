const test=require('node:test');
const assert=require('node:assert/strict');
const {publicContentIssues}=require('../scripts/public-content-policy');

test('rejects review logs and copied navigation but permits other source languages',()=>{
  assert(publicContentIssues('datasets',{coverage:'Ficha de descoberta: página conferida nesta revisão e exportação não testada.',limitations:'Consulte a fonte para saber mais.'}).length);
  assert.deepEqual(publicContentIssues('tools',{desc:'The tool provides data and search information for your online investigation with free access. It lets reporters review records and export results.'}),[]);
  assert.deepEqual(publicContentIssues('tools',{desc:'Search fact-check results from the web about a person. Consulte a fonte original antes de publicar qualquer conclusão.'}),[]);
  assert.deepEqual(publicContentIssues('opportunities',{summary:'The fellowship supports journalists developing an independent reporting project. Applicants receive mentorship and a stipend during the program.'}),[]);
  assert(publicContentIssues('opportunities',{summary:'Back to all fundings. Create account and log in to apply for this program.'}).length);
  assert(publicContentIssues('opportunities',{summary:'Facebook X LinkedIn WhatsApp Telegram Share via Email Print A bolsa permite participar de uma conferência de jornalismo investigativo e de seus cursos.'}).length);
  assert(publicContentIssues('tools',{desc:'Procurando por SpiderFoot online? Acesse nossas ferramentas grátis agora e descubra novas informações em poucos segundos.'}).length);
});

test('accepts direct, concrete and user-oriented text in Portuguese',()=>{
  assert.deepEqual(publicContentIssues('tools',{desc:'Consulta registros DNS de domínios e permite copiar a resposta em JSON. Os resultados técnicos devem ser confirmados com outras fontes.'}),[]);
  assert.deepEqual(publicContentIssues('datasets',{coverage:'Reúne registros municipais de contratos, fornecedores, valores e datas de pagamento na Bahia.',limitations:'A fonte não informa licença de reutilização nem frequência de atualização.'}),[]);
});

test('blocks roundup pages, FAQ pages, SEO titles and scraped opportunity lists',()=>{
  assert(publicContentIssues('opportunities',{title:'Deadlines Approaching',summary:'Desafio de impacto e outras chamadas publicadas em uma lista semanal com vários prazos.'}).length);
  assert(publicContentIssues('opportunities',{title:'SEJ Awards: FAQs',summary:'A página responde dúvidas sobre várias categorias e datas.'}).length);
  assert(publicContentIssues('opportunities',{title:'Knight Science Journalism Fellowship for Journalists worldwide ($USD $87,500 Stipend)',summary:'Bolsa para jornalistas científicos com residência acadêmica e apoio financeiro durante o programa.'}).length);
  assert(publicContentIssues('opportunities',{title:'Prêmio individual',summary:'Jude Ogar 13 de novembro de 2026 África, América, Ásia, Austrália e Oceania, Concursos, Europa Prazo: 10 de dezembro de 2026. A chamada apoia jornalistas.'}).length);
});

test('blocks truncated summaries, generic verification placeholders and raw indicator codes in opportunity titles',()=>{
  assert(publicContentIssues('opportunities',{title:'Bolsa de reportagem',summary:'Apoio para jornalistas desenvolverem uma investigação. O programa oferece mentoria […]'}).some(x=>x.includes('truncado')));
  assert(publicContentIssues('opportunities',{title:'Bolsa de reportagem',summary:'A chamada oficial informa público elegível, apoio e calendário da edição.'}).some(x=>x.includes('genérico')));
  assert(publicContentIssues('opportunities',{title:'5.1.AMeanIncGr.B40 — oportunidade',summary:'Programa de apoio a jornalistas que desenvolvam reportagens de interesse público, com candidatura individual e orientação editorial.'}).some(x=>x.includes('código técnico')));
  assert.deepEqual(publicContentIssues('opportunities',{title:'Ajuda à educação — UNICEF · Gana',summary:'Série histórica sobre desembolsos de ajuda à educação, publicada com cobertura por país e ano.'}),[]);
});

test('cleans remuneration and promotional suffixes at extraction without changing the opportunity identity',()=>{
 const {cleanTitle}=require('../scripts/editorial-text');
 assert.equal(cleanTitle('Knight Science Journalism Fellowship 2027 ($87,500 Stipend)'), 'Knight Science Journalism Fellowship 2027');
 assert.equal(cleanTitle('Bolsa de reportagem 2027 — apoio de R$ 10.000'), 'Bolsa de reportagem 2027');
 assert.equal(cleanTitle('Fellowship 2027 — Apply now'), 'Fellowship 2027');
 assert.equal(cleanTitle('Prêmio 100 Anos de Jornalismo (2027)'), 'Prêmio 100 Anos de Jornalismo (2027)');
 assert.equal(cleanTitle('Fellowship (Latin America)'), 'Fellowship (Latin America)');
});

test('prevents an abbreviated eligibility fragment from reaching the public catalog',()=>{
 const {assertPublicationContent}=require('../scripts/public-content-policy');
 assert.throws(()=>assertPublicationContent('opportunities',{id:'test',title:'Bolsa de reportagem',summary:'A bolsa oferece apoio financeiro e mentoria para a produção de reportagens investigativas.',scope:'Requisitos Qualquer U'}),/requisito truncado/);
});

test('a calendar or fellowship Q&A cannot inherit one deadline as a new opportunity',()=>{
 const {assertPublicationContent}=require('../scripts/public-content-policy');
 const base={id:'candidate',summary:'Página reúne chamadas de bolsas de jornalismo e suas datas de inscrição.',deadline:'2027-01-31',scope:'Jornalistas profissionais'};
 assert.throws(()=>assertPublicationContent('opportunities',{...base,title:'Calendar',rules:'https://www.sej.org/calendar/list/Workshops'}),/página genérica|agenda/);
 assert.throws(()=>assertPublicationContent('opportunities',{...base,title:'Nieman Fellowship Q&As for prospective applicants',rules:'https://nieman.harvard.edu/nieman-fellowship-qa-for-prospective-applicants/'}),/perguntas|genérica/);
 assert.throws(()=>assertPublicationContent('opportunities',{...base,title:'Will Work For Impact (October 2026)',rules:'https://poynter.org/shop/oct-2026/',deadline:'2027-01-22'}),/edição datada/);
});
