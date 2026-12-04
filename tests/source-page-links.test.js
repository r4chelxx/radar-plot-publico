const test=require('node:test'),assert=require('node:assert/strict');
const {extractLinks,selectExpansionLinks,relevant,directSourcePageLead}=require('../scripts/source-page-links');
test('extracts same-page links and selects bounded pagination',()=>{
 const html='<a href="/grants?page=2" rel="next">Next</a><a href="https://other.example/x">More</a><a href="/grant">Grant</a>';
 const links=extractLinks(html,'https://official.example/');
 assert.equal(links.length,3);assert.deepEqual(selectExpansionLinks(links,'https://official.example/',2),['https://official.example/grants?page=2']);assert.equal(relevant('Open grant'),true);
});
test('recognizes relevant URL slugs even when link label is generic',()=>{
 assert.equal(relevant('Read more','https://official.example/opportunities/cega-visiting-fellowship-2027'),true);
 assert.equal(relevant('Read more','https://official.example/about'),false);
});
test('generic page-chrome labels do not become leads from topical URLs',()=>{
 for(const label of ['Search site','Skip to main content','Skip to primary navigation','Next page','Cookie settings']){
  assert.equal(relevant(label,'https://official.example/opportunities/global-journalism-fellowship-2027'),false,label);
 }
});
test('generic journalism and program navigation labels do not create leads',()=>{
 for(const label of ['Journalism','Programs','Programme','Tools','Resources','Apply','Read more']){
  assert.equal(relevant(label,'https://official.example/'),false,label);
 }
 assert.equal(relevant('Global Journalism Fellowship 2027','https://official.example/fellowship'),true);
 assert.equal(relevant('Journalism data tool for investigations','https://official.example/tool'),true);
});

test('does not follow external or unrelated links',()=>{
 const links=extractLinks('<a href="https://evil.example/x">Next</a><a href="/about">About</a>','https://official.example/');
 assert.deepEqual(selectExpansionLinks(links,'https://official.example/'),[]);
});

test('extracts cards with whitespace before closing tags and keeps accessible product names',()=>{
 const html='<a class="glue-card__outer" data-tracking="card_select" href="/pinpoint" aria-label="Pinpoint"  >Analyze documents</a\n >';
 const [link]=extractLinks(html,'https://journaliststudio.google.com/');
 assert.equal(link.url,'https://journaliststudio.google.com/pinpoint');
 assert.match(link.label,/Pinpoint/);
 assert.equal(relevant(link.label,link.url,{includeToolCards:true,attrs:link.attrs}),true);
 assert.equal(relevant(link.label,'https://example.org/pinpoint'),false,'non-editorial product cards should require a known tool catalog');
});

test('removes script noise from anchor labels and ignores last-page expansion links',()=>{
 const html='<a title="tool > analysis" href="/tool"><script>PrimeFaces.cw("widget")</script>Open tool</a><a href="/dataverse?page=241">Last Page »</a><a href="/dataverse?page=2" rel="next">Next Page</a>';
 const links=extractLinks(html,'https://official.example/');
 assert.equal(links.length,3);
 assert.match(links[0].label,/tool > analysis/);
 assert.doesNotMatch(links[0].label,/PrimeFaces/);
 assert.deepEqual(selectExpansionLinks(links,'https://official.example/',5),['https://official.example/dataverse?page=2']);
});

test('direct source pages become leads only when explicitly opted in',()=>{
 const source={url:'https://example.org/opportunity',sourcePageAsLead:true};
 assert.deepEqual(directSourcePageLead(source,'Current Fellowship','https://example.org/opportunity/'),{
  url:'https://example.org/opportunity/',label:'Current Fellowship',attrs:'data-radar-source-page="true"',sourcePageAsLead:true
 });
 assert.equal(directSourcePageLead({url:source.url},'Current Fellowship',source.url),null);
 assert.equal(directSourcePageLead({url:source.url,sourcePageAsLead:true,sourcePageLabel:'CatchLight Global Fellowship'},'CatchLight Global | CatchLight',source.url).label,'CatchLight Global Fellowship');
 assert.equal(directSourcePageLead(source,'',source.url),null);
});

test('recognizes specific Spanish opportunity labels but filters generic category links',()=>{
 assert.equal(relevant('Beca Michael Jacobs de crónica viajera 2027','https://fundaciongabo.org/es/convocatorias/beca-michael-jacobs'),true);
 assert.equal(relevant('Premio Gabo 2026','https://fundaciongabo.org/es/convocatorias/premio-gabo-2026'),true);
 assert.equal(relevant('7.ª edición del Fondo para Nuevas Narrativas sobre Drogas','https://fundaciongabo.org/es/convocatorias/fondo-nuevas-narrativas'),true);
 for(const label of ['Premios','Becas','Convocatorias','Concursos','Fondos','Awards','Funding opportunities']){
  assert.equal(relevant(label,'https://fundaciongabo.org/es/convocatorias'),false,label);
 }
});

test('does not follow pagination when the expansion limit is zero',()=>{
 const links=extractLinks('<a href="/grants?page=2">Next</a>','https://official.example/');
 assert.deepEqual(selectExpansionLinks(links,'https://official.example/',0),[]);
});

test('follows the next page labeled in Portuguese',()=>{
 const links=extractLinks('<a href="/editais?page=2">Próxima página</a>','https://official.example/');
 assert.deepEqual(selectExpansionLinks(links,'https://official.example/',2),['https://official.example/editais?page=2']);
});

test('uses descriptive text when an image link appears before the same article link',()=>{
 const links=extractLinks('<a href="/opportunity/2027"><img src="x.jpg"></a><a href="/opportunity/2027">International Journalism Fellowship 2027</a>','https://official.example/');
 assert.equal(links.length,1);
 assert.equal(links[0].label,'International Journalism Fellowship 2027');
 assert.equal(relevant(links[0].label,links[0].url),true);
});

test('article read-more links do not exhaust pagination slots',()=>{
 const html='<a href="/fellowship-2027">Read more</a><a href="/page/2" rel="next">2</a>';
 const links=extractLinks(html,'https://official.example/');
 assert.deepEqual(selectExpansionLinks(links,'https://official.example/',1),['https://official.example/page/2']);
});

test('decodes HTML-escaped query separators in source links',()=>{
 const [link]=extractLinks('<a href="/page?category=grants&amp;page=2">Next</a>','https://official.example/');
 assert.equal(link.url,'https://official.example/page?category=grants&page=2');
 assert.deepEqual(selectExpansionLinks([link],'https://official.example/',1),[link.url]);
});
