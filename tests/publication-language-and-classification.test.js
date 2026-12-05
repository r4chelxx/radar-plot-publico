'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {assertPublicationContent}=require('../scripts/public-content-policy');
const {isEditorialPage}=require('../scripts/tool-publication-evidence');

test('a descrição pública é revisada em português, preservando nomes de produtos',()=>{
 const record={id:'datylon',desc:'Datylon reúne ferramentas para criar gráficos e modelos de relatórios, atualizar visualizações com novos dados e automatizar sua produção.'};
 assert.doesNotThrow(()=>assertPublicationContent('tools',record));
});

test('descrição em inglês aguarda tradução antes da publicação',()=>{
 const record={id:'datylon',desc:'Design pixel-perfect charts and reusable reports, update them with new data, or automate production through Excel, no-code workflows and APIs.'};
 assert.throws(()=>assertPublicationContent('tools',record),/tradução editorial/);
});

test('resumo e elegibilidade em outro idioma não passam para oportunidade pública',()=>{
 const record={id:'training',summary:'Want to sharpen your reporting skills? Poynter offers online journalism courses and professional development programs for journalists.',scope:'The program is open to journalists and reporters from all regions.',deadlineStatus:'Prazo confirmado na fonte oficial.'};
 assert.throws(()=>assertPublicationContent('opportunities',record),/tradução editorial/);
});

test('livro com evidência explícita não é identificado como ferramenta',()=>{
 assert.equal(isEditorialPage({url:'https://r-spatial.org/book/',name:'Spatial Data Science',desc:'This book introduces and explains the concepts underlying spatial data.'}),true);
 assert.equal(isEditorialPage({url:'https://example.org/book/',name:'Booking tool',desc:'Software for bookings'}),false);
});
