'use strict';

// A direct press/article path is strong evidence. "newsroom" alone is not:
// usable products can serve newsrooms without being editorial pages.
const editorialPath = /\/(?:press-releases?|articles?|blog|posts?)(?:\/|$)/i;
const editorialReportRoute = /\/digital-news-report\/20\d{2}(?:\/|$)/i;
const articleStructuredData = /["']@type["']\s*:\s*["'](?:NewsArticle|Article|BlogPosting|Report|ScholarlyArticle)["']/i;
const editorialReportHeadline = /\b(?:news|research) report\s+20\d{2}\b/i;
const outletProfilePath = /^\/(?:about(?:-us)?|how-we-work|sobre|quem-somos)?\/?$/i;
const outletIdentity = /\b(?:investigative nonprofit newsroom|nonprofit investigative newsroom|pioneering collaborative journalism|we (?:work|partner) with (?:leading )?media to (?:deliver|produce)\b[^.!?]{0,110}\b(?:public interest journalism|investigative (?:journalism|reporting)))\b|\b(?:somos uma reda[cç][aã]o (?:de jornalismo )?investigativ[ao]|site de jornalismo investigativo)\b/i;
const editorialStoryData = /globalContent\s*=\s*\{[\s\S]{0,1400}?["']type["']\s*:\s*["']story["'][\s\S]{0,300}?["']subtype["']\s*:\s*["']news["']/i;

function isEditorialPage(record, proof = {}) {
  const url = String(record?.url || record?.rules || '');
  try {
    const parsed = new URL(url);
    const path = decodeURIComponent(parsed.pathname);
    if (/(^|\.)journalismcourses\.org$/i.test(parsed.hostname) && /^\/(?:product|courses?)\//i.test(path)) return true;
    if (/^(?:www\.)?simonwillison\.net$/i.test(parsed.hostname) && /^\/20\d{2}\/[A-Za-z]+\/\d{1,2}\//.test(path)) return true;
    if (/^(?:www\.)?restofworld\.org$/i.test(parsed.hostname) && /^\/20\d{2}\//.test(path)) return true;
    if (/^(?:email\.)?datawrapper\.de$/i.test(parsed.hostname) && /^\/r\/[^/]+\//.test(path)) return true;
    if (/^(?:www\.)?cyberscoop\.com$/i.test(parsed.hostname) && /^\/[^/]+\/?$/.test(path)) return true;
    const bookEvidence = [record?.name, record?.desc, proof?.evidence].join(' ');
    const affiliation = [record?.kind, String(record?.desc || '').slice(0, 500)].join(' ');
    if (outletProfilePath.test(path) && outletIdentity.test(affiliation)) return true;
    if (/\/(?:book|books)\/?$/i.test(path) && /\b(?:this book|book introduces|preface|chapters|table of contents)\b/i.test(bookEvidence)) return true;
    if (editorialPath.test(decodeURIComponent(parsed.pathname)) || editorialReportRoute.test(decodeURIComponent(parsed.pathname))) return true;
  } catch {}

  const evidence = String(proof?.evidence || '');
  const title = String(record?.name || record?.title || '').trim();
  if (/^weekly chart\s+\d+:/i.test(title)) return true;
  // A guide or book may mention software but is itself an editorial resource.
  // Require an explicit identity cue, rather than banning product names containing 'report'.
  if (/\b(?:e-?book|handbook|livro|guide|guia metodol[oó]gico)\b/i.test(title) ||
      /["']@type["']\s*:\s*["']Book["']/i.test(evidence)) return true;
  if (/\b(?:e-?book|livro|guia metodol[oó]gico)\b/i.test(String(record?.kind || ''))) return true;
  if (articleStructuredData.test(evidence) || editorialStoryData.test(evidence) ||
      editorialReportHeadline.test(title + ' ' + evidence)) return true;

  const newsroomPressReleaseNav = /newsroom\s*(?:\||›|»|-)\s*press releases?|press releases?\s*(?:\||›|»|-)\s*newsroom/i.test(evidence);
  const headlineAppears = title.length >= 20 && evidence.toLowerCase().includes(title.toLowerCase());
  const publishedDate = /\b(?:January|February|March|April|May|June|July|August|September|October|November|December)\s+\d{1,2},\s+20\d{2}\b/i.test(evidence);
  return newsroomPressReleaseNav && headlineAppears && publishedDate;
}

function hasDocumentedToolFunction(value) {
  const text=String(value||'');
  return /(?:percentage (?:increase or decrease|change between (?:two|2) (?:numbers|values))|varia[cç][aã]o percentual entre (?:dois|2) valores|reverse image search|search by image|find (?:similar )?(?:images|photos)|satellite imagery explorer|explore,?\s*search,?\s*and\s+analy[sz]e.{0,120}\bsatellite imagery|interactive mapping software|mapping software|theme editor|write(?:s)? (?:the )?theme files?|programming language|statistical computing|statistical analysis|data analytics|business intelligence|query language|(?:search|query|filter|compare|export)\b[^.!?]{0,60}\b(?:public )?(?:datasets?|data|records|indicators|sources)|(?:busca|consultar|filtrar|comparar|exportar)\b[^.!?]{0,60}\b(?:dados|bases?|registros|indicadores|fontes)|(?:buscar|consultar|filtrar|comparar|exportar)\b[^.!?]{0,60}\b(?:datos|conjuntos de datos|registros|indicadores|fuentes)|(?:rechercher|filtrer|comparer|exporter)\b[^.!?]{0,60}\b(?:données|jeux de données|archives|indicateurs|sources)|geospatial analysis|spatial analysis|web scraping|scrape (?:websites|data)|data cleaning|data processing|data analysis|data matching|record linkage|text analysis|network analysis|data visualization|data visuali[sz]ation|visualiza[cç][aã]o de dados|mapeamento interativo|an[aá]lise geoespacial|raspagem de dados|permite criar (?:mapas|gr[aá]ficos|pain[eé]is)|(?:create|build|generate) (?:interactive )?(?:maps|charts|dashboards)|(?:lets|enables) users? (?:create|design|analy[sz]e|visuali[sz]e)|(?:interoperable )?data formats?.{0,50}(?:support|enable).{0,50}(?:processing|analysis)|collaborative design|design platform|prototype|vector graphics|illustration|visual development|interactive (?:maps|charts|dashboards)|dashboard|pdf (?:processing|extraction)|machine learning|open source library|package for R|biblioteca (?:JavaScript|Python|R)|plataforma de an[aá]lise|an[aá]lisis de datos|visualizaci[oó]n de datos|herramienta para (?:crear|analizar|mapear)|cartographie|visualisation de donn[eé]es|analyse g[eé]ospatiale|outil de (?:cartographie|visualisation|analyse)|file,? track and share public records requests|browser automation tool|automates browsers|(?:headless )?graphics framework|javascript 3d library|create responsive graphics|screen.scraping HTML|HTML parsing|parsing HTML|parse tree)/i.test(text);
}

function hasGenericToolIdentity(record, proof={}) {
  const title=String(record?.name||'').trim(), description=String(record?.desc||'');
  const context=[title,description,String(proof?.evidence||'')].join(' ');
  // This article documents four distinct products. It has no product of its own.
  try {
    const url=new URL(record?.url);
    if (/^(?:docs|documentation)\./i.test(url.hostname) && /^\/?$/.test(url.pathname) && /\b(?:documentation|docs|documenta[cç][aã]o|documentaci[oó]n)$/i.test(title)) return true;
    if(url.hostname==='apps.onibaku.co.uk'&&/^\/uk-public-data\/how-it-works\/?$/i.test(url.pathname))return true;
  } catch {}
  // Generic marketing descriptions and company profiles do not identify a product.
  const generic=/^(?:documentation|docs|documenta[cç][aã]o|documentaci[oó]n|data visualization (?:and|&) report automation software|data visualization software|report automation software|software for data visualization|ferramenta de visualiza[cç][aã]o de dados)$/i.test(title);
  const company=/\b(?:is a software company that (?:offers|provides)|[eé] uma empresa de software que (?:oferece|fornece))\b/i.test(description);
  // A collective's workshops and membership describe an organization, not the software it teaches.
  const collective=/\b(?:collective|coletiv[oa])\b/i.test(context);
  const training=/\b(?:workshop|oficina|training|treinamento|membership|members|mappers|mapeadores)\b/i.test(context);
  const organizationProfile=/\b(?:only one part|apenas uma parte|we(?:['’]ve| have) rebranded|we are now known as|building indigenous-led capacity|capacity building)\b/i.test(context);
  return generic||company||(collective&&training&&organizationProfile);
}

module.exports = { hasDocumentedToolFunction, isEditorialPage, hasGenericToolIdentity };

