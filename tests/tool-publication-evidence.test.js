'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { hasDocumentedToolFunction, isEditorialPage, hasGenericToolIdentity } = require('../scripts/tool-publication-evidence');

test('official software documentation describing APIs and data workflows counts as product function evidence', () => {
  assert.equal(hasDocumentedToolFunction('High-level APIs offer a shallow learning curve. Interoperable data formats support processing and analysis.'), true);
});

test('generic page chrome and directory labels do not establish software function', () => {
  assert.equal(hasDocumentedToolFunction('Reporting Tools. Read more. Download a PDF.'), false);
});

test('generic software metadata, API mentions and documentation links do not prove a function',()=>{
  assert.equal(hasDocumentedToolFunction('A productivity application with API access and documentation. Features and capabilities are listed.'),false);
  assert.equal(hasDocumentedToolFunction('An interactive geospatial analysis and data visualization platform.'),true);
  assert.equal(hasDocumentedToolFunction('The product lets users query public datasets and inspect source links.'),true);
});

test('function evidence supports Portuguese, Spanish and French descriptions',()=>{
  assert.equal(hasDocumentedToolFunction('Ferramenta de visualização de dados que permite criar mapas interativos.'),true);
  assert.equal(hasDocumentedToolFunction('Herramienta para analizar datos y crear mapas interactivos.'),true);
  assert.equal(hasDocumentedToolFunction('Outil de cartographie et de visualisation de données.'),true);
});

test('a press release page cannot pass as a software product', () => {
  const record = {
    name: 'Warren, Balint, Colleagues Demand Answers from McDonald’s on Whether AI Pricing Tools Are Raising Prices and Facilitating Collusion',
    url: 'https://www.warren.senate.gov/newsroom/press-releases/warren-balint-colleagues-demand-answers-from-mcdonalds-on-whether-ai-pricing-tools-are-raising-prices-and-facilitating-collusion/'
  };
  assert.equal(isEditorialPage(record, {}), true);
});

test('article structured data is recognized on an otherwise generic URL', () => {
  assert.equal(isEditorialPage(
    { name: 'Research update', url: 'https://example.org/item/123' },
    { evidence: '{"@type":"NewsArticle"}' }
  ), true);
});

test('dated reporting about a product or several AI products is not the product itself',()=>{
 assert.equal(isEditorialPage({name:'Running Datasette in the browser',url:'https://simonwillison.net/2026/Nov/17/datasette-lite/'},{}),true);
 assert.equal(isEditorialPage({name:'Singapore is turning to AI',url:'https://restofworld.org/2025/singapore-ai-eldercare-tools/'},{}),true);
 assert.equal(isEditorialPage({name:'Datasette Lite',url:'https://lite.datasette.io/'},{}),false);
});

test('a Datawrapper email edition is editorial content, even when it discusses data tools',()=>{
 assert.equal(isEditorialPage({name:'Weekly Chart 465: AI is watching you',url:'https://email.datawrapper.de/r7a1k9i9k8/123/txt/',kind:'plataforma de análise de dados'},{}),true);
});

test('a Reuters Institute Digital News Report chapter cannot pass as a software tool', () => {
  const record = {
    name: 'From broadcast news to streaming and platforms',
    url: 'https://reutersinstitute.politics.ox.ac.uk/digital-news-report/2026/broadcast-streaming-platforms-changing-landscape-news-video'
  };
  assert.equal(isEditorialPage(record, { evidence: 'Explore the data. Analysis by market. Download PDF Report.' }), true);
});

test('a direct software product and documentation page remains eligible for review', () => {
  assert.equal(isEditorialPage(
    { name: 'Data Explorer', url: 'https://example.org/products/data-explorer' },
    { evidence: 'The application provides filters, exports CSV, and documents its API.' }
  ), false);
});



test('books and guides are not promoted as software even when they discuss tools', () => {
  assert.equal(isEditorialPage({name:'Análise de dados educacionais (e-book)',kind:'guia',url:'https://example.org/ebook.pdf'},{}),true);
  assert.equal(isEditorialPage({name:'International Research Guide',url:'https://example.org/resource/research'},{}),true);
  assert.equal(isEditorialPage({name:'Spatial Data Science',url:'https://example.org/book/'},{evidence:'This book introduces spatial data.'}),true);
  assert.equal(isEditorialPage({name:'Untitled',url:'https://example.org/work'},{evidence:'{"@type":"Book"}'}),true);
  assert.equal(isEditorialPage({name:'Report Composer',url:'https://example.org/report-composer'},{}),false);
});


test('generic marketing titles and company profiles do not identify the product',()=>{
 const {hasGenericToolIdentity}=require('../scripts/tool-publication-evidence');
 assert.equal(hasGenericToolIdentity({name:'Data Visualization & Report Automation Software'}),true);
 assert.equal(hasGenericToolIdentity({name:'Derivative',desc:'Derivative is a software company that offers TouchDesigner, a visual development platform.'}),true);
 assert.equal(hasGenericToolIdentity({name:'Datylon',desc:'Software para criar gráficos e relatórios.'}),false);
 assert.equal(hasGenericToolIdentity({name:'Report Composer',desc:'Ferramenta para produzir relatórios.'}),false);
});

test('a mapping collective and its training programme are not published as software',()=>{
 const record={name:'Indigenous Maps',desc:'A collective offering mapping workshops and training for Indigenous mappers.'};
 const proof={evidence:'We have rebranded. We are now known as the Indigenous Mapping Collective. The Indigenous Mapping Workshop is only one part of our global collective. We provide training and connect members.'};
 assert.equal(hasGenericToolIdentity(record,proof),true);
});

test('the Onibaku article about four tools is not the identity of a single product',()=>{
 const page={name:'How the UK public data tools work',url:'https://apps.onibaku.co.uk/uk-public-data/how-it-works/'};
 assert.equal(hasGenericToolIdentity(page),true);
 assert.equal(hasGenericToolIdentity({...page,url:'https://apify.com/onibaku/uk-food-hygiene-ratings'}),false);
});

test('recognizes a course storefront and a documentation homepage without blocking the product',()=>{
 const {isEditorialPage,hasGenericToolIdentity}=require('../scripts/tool-publication-evidence');
 assert.equal(isEditorialPage({name:'Investigating Platform and AI Safety Failures',url:'https://journalismcourses.org/product/investigating-platform-and-ai-safety-failures/'}),true);
 assert.equal(hasGenericToolIdentity({name:'Apify Documentation',url:'https://docs.apify.com/'}),true);
 assert.equal(hasGenericToolIdentity({name:'Apify',url:'https://apify.com/'}),false);
});

test('an investigative newsroom homepage cannot borrow product evidence from its reporting',()=>{
 const outlet={name:'Lighthouse Reports',url:'https://www.lighthousereports.com/',
  desc:'We work with leading media to deliver deeply reported, public interest journalism.'};
 assert.equal(isEditorialPage(outlet,{evidence:'Our investigations use data analysis and an open source library.'}),true);
 assert.equal(isEditorialPage({
  name:'Data Explorer',url:'https://tool.example.org/',desc:'A platform lets newsrooms query and export public data.'
 }),false);
 assert.equal(isEditorialPage({
  name:'Independent news publisher data library',url:'https://example.org/products/library',desc:'We are an investigative nonprofit newsroom. This is a Python library.'
 }),false);
});
