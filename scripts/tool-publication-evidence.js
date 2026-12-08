'use strict';

// A direct press/article path is strong evidence. "newsroom" alone is not:
// usable products can serve newsrooms without being editorial pages.
const editorialPath = /\/(?:press-releases?|articles?|blog|posts?)(?:\/|$)/i;
const editorialReportRoute = /\/digital-news-report\/20\d{2}(?:\/|$)/i;
const articleStructuredData = /["']@type["']\s*:\s*["'](?:NewsArticle|Article|BlogPosting|Report|ScholarlyArticle)["']/i;
const editorialReportHeadline = /\b(?:news|research) report\s+20\d{2}\b/i;
const editorialStoryData = /globalContent\s*=\s*\{[\s\S]{0,1400}?["']type["']\s*:\s*["']story["'][\s\S]{0,300}?["']subtype["']\s*:\s*["']news["']/i;

function isEditorialPage(record, proof = {}) {
  const url = String(record?.url || record?.rules || '');
  try {
    const parsed = new URL(url);
    const path = decodeURIComponent(parsed.pathname);
    const bookEvidence = [record?.name, record?.desc, proof?.evidence].join(' ');
    if (/\/(?:book|books)\/?$/i.test(path) && /\b(?:this book|book introduces|preface|chapters|table of contents)\b/i.test(bookEvidence)) return true;
    if (editorialPath.test(decodeURIComponent(parsed.pathname)) || editorialReportRoute.test(decodeURIComponent(parsed.pathname))) return true;
  } catch {}

  const evidence = String(proof?.evidence || '');
  const title = String(record?.name || record?.title || '').trim();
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
  return /(?:feature|function|capabilit|funcional|permite|provides|supports|\bAPIs?\b|data formats|documentation|documenta|generator|generates?|writes?|creates?|builds?|theme editor|reverse image search|search by image|satellite imagery|interactive map|programming language|statistical computing|statistical analysis|data analytics|business intelligence|query language|file,? track and share public records requests|browser automation tool|graphics framework|javascript 3d library)/i.test(String(value || ''));
}

function hasGenericToolIdentity(record, proof={}) {
  const title=String(record?.name||'').trim(), description=String(record?.desc||'');
  const context=[title,description,String(proof?.evidence||'')].join(' ');
  // Generic marketing descriptions and company profiles do not identify a product.
  const generic=/^(?:data visualization (?:and|&) report automation software|data visualization software|report automation software|software for data visualization|ferramenta de visualiza[cç][aã]o de dados)$/i.test(title);
  const company=/\b(?:is a software company that (?:offers|provides)|[eé] uma empresa de software que (?:oferece|fornece))\b/i.test(description);
  // A collective's workshops and membership describe an organization, not the software it teaches.
  const collective=/\b(?:collective|coletiv[oa])\b/i.test(context);
  const training=/\b(?:workshop|oficina|training|treinamento|membership|members|mappers|mapeadores)\b/i.test(context);
  const organizationProfile=/\b(?:only one part|apenas uma parte|we(?:['’]ve| have) rebranded|we are now known as|building indigenous-led capacity|capacity building)\b/i.test(context);
  return generic||company||(collective&&training&&organizationProfile);
}

module.exports = { hasDocumentedToolFunction, isEditorialPage, hasGenericToolIdentity };

