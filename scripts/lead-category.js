'use strict';
// Classify from the lead itself; a product-card flag is allowed only when
// extracted from a registered tool catalogue's actual card markup.
function normalize(value){return String(value||'').normalize('NFKD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim()}
function classifyLead({title='',url='',pageTitle='',evidenceText='',officialToolCard=false}={}){
 const text=normalize([title,pageTitle,evidenceText].join(' '));
 let path='';try{path=normalize(new URL(url).pathname)}catch{}
 const own=(text+' '+path).replace(/\bgrants? (?:broad|permission|permissions|access|rights|authority|powers?)\b/g,' ');
 const identity=normalize([title,pageTitle].join(' '));
 // Discovery spans English, Portuguese, French, and Spanish. This is only a
 // candidate category; eligibility and publication still require source review.
 const opportunity=/\b(?:grants?|fellowships?|scholarships?|funding|stipends?|bolsas?|editais?|financiamento|awards?|prizes?|premios?|contests?|competitions?|opportunities|residencies|bourses?|subventions?|financements?|prix|concours|convocatorias?|becas?|subvenciones?|financiacion|financiamiento|ayudas?)\b|\bcall for (?:applications?|proposals?|entries|nominations?)\b|\bopen calls?\b|\bapplications? (?:are )?open\b|\bappel(?:s)? a (?:candidatures?|projets?|propositions?)\b|\b(?:inscricoes|candidaturas) abertas\b/.test(own);
 const completed=/\b(?:conference|webinar|podcast|interview|guide|report|news|announces? winners?|selected for|awarded to|award winning|winners?|finalists?|gagnants?|laureats?|finalistes?|ganadores?|ganadoras?|finalistas?|premiados?)\b/.test(identity);
 if(opportunity&&!completed)return 'opportunities';
 if(officialToolCard)return 'tools';
 if(/\b(?:datasets?|databases?|data catalogs?|data catalogues?|open data|microdata|microdados|dados abertos|base de dados)\b/.test(own))return 'datasets';
 if(/\b(?:tools?|software|platforms?|data visualization|data visualisation|mapping|charting|plugins?|extensions?|libraries|frameworks|ferramentas|plataformas|aplicativos|toolkit)\b/.test(own))return 'tools';
 return 'uncategorized';
}
module.exports={classifyLead};

