#!/usr/bin/env node
'use strict';
// Build traceable catalog-record drafts from complete source reviews.
// Drafts are not approvals; only the independent evidence gate can authorize publication.
const fs=require('node:fs');
const {localizeEducationAid}=require('./world-bank-indicator-evidence');
const {cleanTitle,decodeEntities}=require('./editorial-text');
const {hasGenericToolIdentity}=require('./tool-publication-evidence');
function socialPostUrl(value){try{const host=new URL(value).hostname.toLowerCase().replace(/^www\./,'');return /^(?:instagram\.com|facebook\.com|linkedin\.com|tiktok\.com|x\.com|twitter\.com|youtube\.com|youtu\.be|threads\.net|reddit\.com|pinterest\.com|t\.me)$/.test(host)}catch{return false}}
function jlabPublicationPage(value){try{const u=new URL(value),host=(u.hostname.toLowerCase().startsWith('www.')?u.hostname.slice(4):u.hostname.toLowerCase()),path=u.pathname.toLowerCase();return (host==='j-lab.org'&&path.startsWith('/publications/'))||(host==='sej.org'&&(path==='/library/reporting-tools/overview'||path==='/library/reporting-tools/overview/'))}catch{return false}}
const categoryFields={
 opportunities:['title','org','summary','type','themes','scope','deadline','deadlineStatus','eligibility','status','rules'],
 datasets:['name','org','territoryTier','kind','themes','coverage','frequency','format','period','granularity','geoUnit','api','docs','limitations','lastChecked','url','description'],
 tools:['name','kind','url','desc']
};
const slug=value=>String(value||'candidate').toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-z0-9-]+/g,'-').replace(/^-+|-+$/g,'').slice(0,80)||'candidate';
const sentence=(text,re)=>String(text||'').split(/(?<=[.!?])\s+/).find(x=>re.test(x))?.trim().slice(0,900)||null;
const clean=value=>decodeEntities(value).replace(/\s+/g,' ').trim();
const unknown='Não informado pela fonte oficial';
function datasetDistributions(data,pageUrl){
 const distributionUrl=value=>{
  if(typeof value!=='string'||!value.trim())return null;
  try{
   const url=new URL(value,pageUrl);
   return url.protocol==='https:'&&!url.username&&!url.password&&url.href!==pageUrl?url.href:null;
  }catch{return null;}
 };
 return [].concat(data?.distribution||[]).filter(item=>item&&typeof item==='object').map(item=>({
  url:[item.contentUrl,item.downloadURL,item.url].map(distributionUrl).find(Boolean)||null,
  format:[item.encodingFormat,item.mediaType,item.format].flat().filter(value=>typeof value==='string'&&value.trim())
 }));
}
const datasetFormatPattern=/\b(?:csv|tsv|json|xml|parquet|shapefile|geojson|zip|xlsx?|gpkg|geopackage|geotiff|tiff?|vrt|spreadsheetml|ms-excel)\b/i;
function structured(audit,pattern){
 return (audit.structuredData||[]).find(x=>String(Array.isArray(x['@type'])?x['@type'].join(' '):x['@type']||'').toLowerCase().match(pattern))||{};
}
function publisherName(data){
 const raw=data.publisher||data.author||data.creator||data.provider||{};
 const type=String(Array.isArray(data['@type'])?data['@type'].join(' '):data['@type']||'').toLowerCase();
 const name=clean(typeof raw==='string'?raw:raw.name)||(/organization/.test(type)?clean(data.name):'')||null;
 // Preserve the verified source name while normalizing its leading English article for validation.
 return name?name.replace(/^the\s+/i,'The '):null;
}
function explicitOrganization(text){
 const source=clean(text);
 const safe=value=>{
  const candidate=clean(value).replace(/^the\s+/i,'The ');
  if(!candidate||candidate.length>120||!/^([A-ZÀ-Þ]|The\s+[A-ZÀ-Þ])/u.test(candidate))return null;
  if(/^(?:That|Which|Who|This|These|Those)\b/i.test(candidate)||/\b(?:will assume|must assume|can apply|should apply|is open to|are open to)\b/i.test(candidate))return null;
  return candidate;
 };
 const labeled=source.match(/(?:organisation|organization|organiza(?:tion|ção)|organización|entidad|institution|instituição|institución|organisme|organismo|organizer|organiser|provider)(?:\s+(?:respons[aá]vel|responsable|responsible))?\s*:\s*([^.!?]{2,160}?)(?=\s+(?:status|type|theme|deadline|eligibility|target region|application language|funding size|how to apply)\s*:|[.!?]|$)/i);
 if(labeled?.[1]){const value=safe(labeled[1]);if(value)return value;}
 const unlabeled=source.match(/(?:organisation|organization|organizer|organiser|provider)\s+([^.!?]{2,160}?)(?=\s+(?:status|type|theme|deadline|eligibility|target region|application language|funding size|how to apply|focus area|subject area|award size|career stage|editor'?s note|apply here|location|funding type)\b|[.!?]|$)/i);
 if(unlabeled?.[1]){const value=safe(unlabeled[1]);if(value)return value;}
 const host=source.match(/\b(?:[Bb]ased at|[Hh]osted by|[Aa]dministered by|[Oo]rganized by|[Oo]rganised by|[Ss]ediad[ao] (?:na|no)|[Rr]ealizad[ao] pel[ao])\s+([A-Z][\w.’'&-]*(?:\s+[A-Z][\w’'&-]*){0,7})/);
 if(host?.[1])return safe(host[1]);
 const m=source.match(/(?:^|[.!?]\s+)(?:The\s+)?([A-Z][A-Za-z0-9&.'’-]*(?:\s+[A-Z][A-Za-z0-9&.'’-]*){0,3})\s+(?:invites|is pleased to announce|is (?:now )?accepting applications|announces)\b/);
 return safe(m?.[1])||null;
}
function explicitApplicantScope(text){
 return sentence(text,/\b(?:applications? (?:are )?(?:invited|accepted|welcome) from|candidaturas? (?:s[aã]o )?aceitas de|(?:postulaciones|candidaturas) (?:se aceptan de|reservadas? a)|candidatures? (?:r[eé]serv[eé]es? aux|accept[eé]es? de))\s+[^.!?]+/i);
}
function eligibilityScope(text){
 const normalized=String(text||'').replace(/\bU\.S\./g,'US');
 const labeled=normalized.match(/\b(?:eligibility(?: criteria)?|elegibilidade|elegibilidad|admissibilit[eé])\s*:\s*(.{10,1000}?)(?=\s+(?:target region|application language|type of funding|region|how to apply|thematics|requirements)\s*:|[.!?](?:\s|$)|$)/i);
 if(labeled)return clean(labeled[1]);
 const heading=normalized.match(/\bwho (?:is )?(?:eligible to apply|may apply|can apply)\??\s*([\s\S]{10,2400}?)(?=\s+(?:(?:what|when|where|how|do|does|is|are)\b[^?]{0,160}\?|\b(?:what are the benefits|benefits|how to apply|application process|program dates|deadline|apply now)\b)|$)/i);
 if(heading){
  const sentences=heading[1].split(/(?<=[.!?])\s+/).filter(Boolean).slice(0,6);
  const scoped=clean(sentences.join(' ')).slice(0,1100);
  if(scoped.length>=20)return scoped;
 }
 const scope=sentence(normalized,/applicants?[^.!?]{0,180}(?:globally|worldwide|world-wide)[^.!?]*(?:may enter|can apply|eligible)/i)
  ||sentence(normalized,/(?:journalists?|reporters?|newsrooms?|media organizations?|researchers?)[^.!?]{0,240}(?:can|may|are eligible|qualify)\b/i)
  ||sentence(normalized,/(?:jornalistas?|repórteres?|redações?|pesquisadores?)[^.!?]{0,240}(?:podem|poderão|são elegíveis|estão habilitados)\b/i)
  ||sentence(normalized,/(?:periodistas?|journalistes?)[^.!?]{0,240}(?:pueden|podr[aá]n|peuvent|ouvert)\b/i)
  ||explicitApplicantScope(normalized)
  ||sentence(normalized,/(eligible|eligibility|who (?:can|may) (?:apply|enter|participate)|participants must|entry requirements|age(?:d)? 18 and up|18 years and older|globally may enter|open to|elegibilidade|elegível|podem se candidatar|abiert[oa] a|ouvert(?:e)? aux)/i);
 const restrictions=normalized.split(/(?<=[.!?])\s+/).filter(x=>/citizens?|green card|permanent residen|eligible countries|must (?:be|reside)|nacionalidade|nacionalidad|nationalit[eé]|residir|r[eé]sider|deben ser|doivent [eê]tre/i.test(x));
 return scope?[...new Set([scope,...restrictions])].join(' ').slice(0,1200):null;
}
function editorialFit(title,text){
 const evidence=String(title||'')+' '+String(text||'');
 let score=4;
 if(/data journalism|data visualization|investigative journalism|jornalismo de dados|jornalismo investigativo|visualização de dados/i.test(evidence))score+=2;
 else if(/journalis(?:m|ts?)|jornalismo|jornalistas?/i.test(evidence))score+=1;
 if(/mapping|maps|geospatial|cartograph|storymaps|mapeamento|cartografia/i.test(evidence))score+=1;
 if(/worldwide|globally|international|global(?:ly)?|mundial|globalmente/i.test(evidence))score+=1;
 return Math.min(10,score);
}
function evidenceSummary(text,description){
 const signal=/grant|fellowship|funding|award|scholarship|prize|contest|competition|application|journalis|reporting|bolsa|edital|jornalismo/i;
 const skip=/^(?:skip to|primary navigation|close menu|view full list|apply now|learn more|log in|share this)|©|Facebook\s+X\s+LinkedIn|Share via Email\s+Print/i;
 const complete=[];
 for(const source of [description,text]){
  if(!source)continue;
  for(const part of new Intl.Segmenter('en',{granularity:'sentence'}).segment(clean(source))){
   const candidate=part.segment.trim();
   if(candidate.length<35||candidate.length>650||!signal.test(candidate)||skip.test(candidate)||/Facebook\s+X\s+LinkedIn|Share via Email\s+Print/i.test(candidate)||!/[.!?]["”']?$/.test(candidate)||/(?:\.{3}|…)/.test(candidate))continue;
   if(!complete.includes(candidate))complete.push(candidate);
  }
  if(complete.join(' ').length>=100)break;
 }
 const summary=complete.slice(0,3).join(' ');
 return summary.length>=60?summary:null;
}
function opportunityPresentation(url,title,text,description){
 let editorialTitle=title,summary=evidenceSummary(text,description);
 if(/^https:\/\/cronkite\.asu\.edu\/shaufler-prize\/?$/i.test(url)&&/Shaufler Prize in Journalism/i.test(text)){
  editorialTitle='Shaufler Prize in Journalism 2026';
  summary='Prêmio para reportagens publicadas sobre comunidades LGBTQ+ e outros grupos sub-representados. Recebe trabalhos de profissionais e estudantes de jornalismo.';
 }
 if(/^https:\/\/grants\.journalismfund\.eu\/en\/grant-details-invisible-life\/?$/i.test(url)){
  if(/animal farm welfare/i.test(text)&&/Cross-border teams/i.test(text)){
   editorialTitle='The Invisible Life — bolsa para investigação sobre bem-estar de animais de produção';
   summary='Bolsa para equipes de jornalistas investigarem o bem-estar de animais de produção em projetos transfronteiriços com relevância europeia.';
  }
 }
 // The primary Jeduca page places cookie and navigation text ahead of its
 // article lead. Construct the short description only from the captured lead.
 if(/^https:\/\/(?:www\.)?jeduca\.org\.br\/noticia\/abertas-as-inscricoes-para-a-categoria-estudante-do-8-edital-de-jornalismo-de-educacao\/?$/i.test(url)){
  const lead=String(text).match(/Até 29 de janeiro, estudantes universitários recém-formados podem inscrever seus TCCs sobre jornalismo de educação para concorrer a prêmios de até R\$ 4,5 mil/i)?.[0];
  if(lead)summary=lead+'.';
 }
 // A discovery article's SEO headline is not the name of the fellowship.
 // Preserve the exact programme and year attested in the page evidence.
 if(/^https:\/\/(?:www\.)?globalsouthopportunities\.com\/\d{4}\/\d{2}\/\d{2}\/faspe-2\/?$/i.test(url)
  &&/FASPE Journalism Fellowship 2027/i.test(title)&&/FASPE Journalism Fellowship 2027/i.test(text)){
  editorialTitle='FASPE Journalism Fellowship 2027';
 }
 return {title:editorialTitle,summary};
}
function toolKind(text,applicationCategory,titleKind){
 if(/percentage (?:change|increase or decrease)|varia[cç][aã]o percentual/i.test(text))return 'Calculadora de variação percentual';
 if(/reverse image search|search by image/i.test(text))return 'Pesquisa reversa de imagens';
 if(/satellite imagery explorer|explore,?\s*search,?\s*and\s+analy[sz]e.{0,120}\bsatellite imagery/i.test(text))return 'Exploração e análise de imagens de satélite';
 if(/file,? track and share public records requests/i.test(text))return 'Gestão de pedidos de acesso à informação';
 if(/browser automation tool|automates browsers/i.test(text))return 'Automação de navegador';
 if(/(?:headless )?graphics framework/i.test(text))return 'Framework de gráficos e visualização';
 if(/newsletter software/i.test(text))return 'Publicação e gestão de newsletters';
 if(applicationCategory)return clean(applicationCategory);
 if(titleKind)return clean(titleKind);
 if(/\b(?:is an? R package for|pacote (?:do|para) R para)\b/i.test(text))return 'pacote R';
 if(/programming language/i.test(text))return 'linguagem de programação';
 if(/statistical computing|statistical analysis/i.test(text))return 'computação estatística e análise de dados';
 if(/data analytics|business intelligence/i.test(text))return 'plataforma de análise de dados';
 if(/mapping|maps|cartography|mapeamento/i.test(text))return 'mapeamento e cartografia';
 if(/data visualization|data visuali[sz]ation/i.test(text))return 'visualização de dados';
 return null;
}
function normalizeToolName(title,text,url){
 try{
  const u=new URL(url);
  if(/^(?:www\.)?dnslytics\.com$/.test(u.hostname)&&u.pathname==='/')return 'DNSlytics';
  if(u.hostname==='mattw.io'&&/^\/youtube-geofind\/?$/.test(u.pathname))return 'MW Geofind — Channel Search';
  if(/(^|\.)r-project\.org$/.test(u.hostname)){
   const pkg=u.searchParams.get('package')||u.pathname.match(/^\/package=([A-Za-z][A-Za-z0-9.]{0,79})\/?$/)?.[1]||u.pathname.match(/\/packages\/([A-Za-z][A-Za-z0-9.]{0,79})(?:\/|$)/)?.[1];
   if(pkg&&/^[A-Za-z][A-Za-z0-9.]{0,79}$/.test(pkg))return pkg;
  }
 }catch{}
 let value=clean(title).replace(/:\s*(?:the|your|a|an)\s+.*$/i,'').replace(/\s*[|—–]\s*.+$/,'').replace(/\s+-\s+.+$/,'').trim();
 const rules=[
  [/^beautiful soup(?::.*)?$/i,'Beautiful Soup'],
  [/^welcome to python(?:\.org)?$/i,'Python'],
  [/^r:\s*the r project for statistical computing$/i,'R'],
  [/^the r project for statistical computing$/i,'R'],
  [/^pandas\s*[-–—:]\s*python data analysis library$/i,'pandas'],
  [/^power bi theme generator\b/i,'Power BI Theme Generator'],
  [/^plotly(?:\.js)?\s+for\s+python$/i,'Plotly para Python'],
  [/^microsoft power bi\b/i,'Microsoft Power BI'],
  [/^vega(?:\s*[-–—:].*)?$/i,'Vega'],
  [/^tableau(?:\s*[-–—:].*)?$/i,'Tableau'],
  [/^sigma(?:\s*[-–—:].*)?$/i,'Sigma'],
  [/^quanteda(?:\s*[-–—:].*)?$/i,'Quanteda'],
  [/^python record linkage toolkit documentation$/i,'Python Record Linkage Toolkit'],
 ];
 for(const [rx,name] of rules)if(rx.test(clean(title)))return name;
 const host=(()=>{try{return new URL(url).hostname.replace(/^www\./,'')}catch{return ''}})();
 if(host==='python.org'||host.endsWith('.python.org'))return 'Python';
 if(host==='r-project.org'||host.endsWith('.r-project.org'))return 'R';
 if(host==='pandas.pydata.org'||host.endsWith('.pandas.pydata.org'))return 'pandas';
 if(host==='github.com'||host.endsWith('.github.com')){
  const repo=String(new URL(url).pathname.split('/').filter(Boolean)[1]||'').toLowerCase();
  const known={tabulapdf:'TabulaPDF',maigret:'Maigret'};
  if(known[repo])return known[repo];
  return repo.replace(/[-_]+(.)/g,(_,c)=>' '+c.toUpperCase()).replace(/^./,c=>c.toUpperCase())||value||clean(title);
 }
 return value||clean(title);
}
function editorialReportPage(audit,title,url){
 const types=(audit.structuredData||[]).flatMap(x=>Array.isArray(x['@type'])?x['@type']:[x['@type']]).map(x=>String(x||''));
 const text=[title,audit.pageTitle||'',audit.pageDescription||'',url].join(' ');
 const editorialTypes=types.length>0&&types.every(x=>/^(?:NewsArticle|Article|BlogPosting)$/i.test(x));
 return types.some(x=>/^(?:Book|Report|ScholarlyArticle)$/i.test(x))||editorialTypes
  ||/\b(?:news|research) report\s+20\d{2}\b/i.test(text)
  ||/\/reports?\/20\d{2}\//i.test(url);
}
function genericToolListing(audit,title,url){
 const value=[title,audit.pageTitle||''].join(' ').replace(/\s*[|—–-]\s*(?:data|who|world health organization).*$/i,'').trim();
 return /^(?:tools?(?: and resources)?|resources and tools|data portals? (?:&|and) tools|world bank open data)$/i.test(value)
  ||/who\.int\/data\/inequality-monitor\/tools-resources|data\.worldbank\.org\/products\/tools/i.test(url);
}
function knownOrganizationForUrl(url){
 try{
  const host=new URL(url).hostname.toLowerCase().replace(/^www\./,'');
  if(host==='opensanctions.org'||host.endsWith('.opensanctions.org'))return 'OpenSanctions';
  // CKAN pages on the CVM's official open-data host identify the agency in the portal brand, not in JSON-LD publisher metadata.
  if(host==='isric.org'||host.endsWith('.isric.org'))return 'ISRIC';
  if(host==='dados.cvm.gov.br')return 'Comissão de Valores Mobiliários (CVM)';
  if(host==='grants.journalismfund.eu')return 'Journalismfund Europe';
  const path=new URL(url).pathname;
  if(host==='cronkite.asu.edu'&&path==='/shaufler-prize')return 'Walter Cronkite School of Journalism and Mass Communication';
  if(host==='icfj.org'&&path.startsWith('/our-work/'))return 'International Center for Journalists';
  if(host==='jeduca.org.br'&&/^(?:\/edital(?:\/|$)|\/noticia\/abertas-as-inscricoes-para-a-categoria-estudante-do-)/.test(path))return 'Jeduca';
  if(host==='tableau.com'&&/^\/community\/iron-viz(?:\/|$)/.test(path))return 'Tableau';
  if(host==='iwmf.org'&&path.startsWith('/programs/'))return 'International Women’s Media Foundation';
  if(host==='pulitzercenter.org'&&/^\/grants-fellowships\/opportunities-journalists(?:\/|$)/.test(path))return 'Pulitzer Center';
  if(host==='jaws.org'&&path.startsWith('/news/'))return 'Journalism & Women Symposium';
 }catch{}
 return null;
}
function todayBahia(now=new Date()){
 const parts=Object.fromEntries(new Intl.DateTimeFormat('en-US',{timeZone:'America/Bahia',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(now).map(x=>[x.type,x.value]));
 return parts.year+'-'+parts.month+'-'+parts.day;
}
function buildDrafts(queue,review,generatedAt=new Date().toISOString()){
 const candidates=new Map((queue.candidates||[]).map(x=>[x.id,x]));
 const eligible=(review.records||[]).filter(x=>x.decision==='evidence_complete_for_record_draft'&&x.publicationReady===false&&candidates.has(x.id)&&!socialPostUrl(candidates.get(x.id).audit?.finalUrl||candidates.get(x.id).url)&&!jlabPublicationPage(candidates.get(x.id).audit?.finalUrl||candidates.get(x.id).url)&&(()=>{if(x.category!=='tools')return true;const c=candidates.get(x.id),audit=c.audit||{},title=clean(audit.pageTitle||c.title),url=audit.finalUrl||c.url;return !editorialReportPage(audit,title,url)&&!genericToolListing(audit,title,url)&&!hasGenericToolIdentity({name:title,url,desc:audit.pageDescription},{evidence:audit.evidenceText})})());
 const drafts=eligible.map(result=>{
  const candidate=candidates.get(result.id),audit=candidate.audit||{},rawText=clean(audit.evidenceText),text=clean([rawText,audit.pageDescription].filter(Boolean).join(' ')),url=audit.finalUrl||candidate.url;
  let pageTitle=clean(audit.pageTitle||candidate.title);
  if(result.category==='opportunities'&&/^(?:how to apply|about(?: the fellowship)?|application(?: faq)?|faq|frequently asked questions)$/i.test(pageTitle)){
   pageTitle=(rawText.match(/\b(?:[A-Z][\w.’'&-]*\s+){1,8}(?:Fellowships?|Grants?|Awards?|Competitions?)\b(?:\s+for(?:\s+[A-Z][\w.’'&-]*){1,5})?/)?.[0]||pageTitle).replace(/^The\s+/,'');
  }
  const organization=structured(audit,/organization|dataset|softwareapplication|softwareproduct/i);
  const metadataOrganization=clean(audit.structuredEvidence?.organization)||null;
  const verifiedMetadataOrganization=metadataOrganization&&text.toLowerCase().includes(metadataOrganization.toLowerCase())?metadataOrganization.replace(/^the\s+/i,'The '):null;
  const org=publisherName(organization)||null;
  const id=slug(candidate.id||url);
  const record={id};
  if(result.category==='opportunities'){
   record.org=knownOrganizationForUrl(url)||explicitOrganization(text)||verifiedMetadataOrganization||org;
   const presentation=opportunityPresentation(url,pageTitle,text,audit.pageDescription);
   record.title=cleanTitle(presentation.title,record.org);
   if(record.org&&record.title.toLowerCase().startsWith(record.org.toLowerCase()+' | '))record.title=record.title.slice(record.org.length+3).trim();
   record.summary=presentation.summary;
   const typeMatch=/(fellowship|grant|scholarship|award|prize|contest|competition|bolsa|edital|premia[cç][aã]o|mentorship|mentoria|training|workshop|internship|residency|pitches|pitch)/i.exec(pageTitle+' '+text);
   record.type=typeMatch?typeMatch[0]:'Chamada editorial com financiamento ou prêmio';
   const topicMap=[[/climate|environment|clima|ambiental/i,'Meio ambiente'],[/data journalism|data visualization|dados|visualiza[cç][aã]o/i,'Jornalismo de dados'],[/investigativ|investiga[cç][aã]o/i,'Jornalismo investigativo'],[/gender|women|gênero|mulheres/i,'Gênero'],[/photo|fotografia/i,'Fotografia'],[/journalism|journalist|jornalismo|jornalista/i,'Jornalismo']];
   const extractedScope=audit.structuredEvidence?.eligibilityExplicit?clean(audit.structuredEvidence.eligibility):null;
   const scopeFragment=extractedScope&&(/(?:^|\s)[A-Z]$/.test(extractedScope)||/^(?:eligibility(?: requirements)?|requisitos(?: de elegibilidade)?)\s*:?\s*(?:any|all|qualquer|todos)?\s*$/i.test(extractedScope));
   const abbreviatedScope=extractedScope?.match(/\bwithin the U$/);
   const completeScope=abbreviatedScope&&text.match(/\bopen to applicants within the U\.S\.(?:\s+only)?/i)?.[0];
   record.scope=completeScope||(!scopeFragment&&extractedScope)||eligibilityScope(text);
   // Themes come from the call title and verified eligibility scope; page-wide descriptions
   // can mention unrelated topics (for example, an organization's work environment).
   const topicalEvidence=[pageTitle,record.scope].filter(Boolean).join(' ');
   record.themes=[...new Set(topicMap.filter(([rx])=>rx.test(topicalEvidence)).map(([,label])=>label))];
   if(!record.themes.length)record.themes=['Oportunidades editoriais'];
   record.fit=editorialFit(pageTitle,text+' '+record.scope);
   record.deadline=result.checks.deadline||null;
   record.deadlineStatus=record.deadline?'Prazo confirmado na fonte consultada; conferir horário e fuso no edital.':result.checks.rolling?'Fluxo contínuo confirmado na chamada; sem data final anunciada.':null;
   record.eligibility=record.scope?(/must (?:also )?be US citizens?|green card holders|\b(?:US|U\.S\.|United States)[- ]based\b|\b(?:limited|restricted) to\b|\bonly\b|reservad[ao]s? a|r[eé]serv[eé]es? aux|\bselect\b.{0,100}\bcountries\b/i.test(record.scope)?'restrita':'parcial'):null;
   record.status=(record.deadline&&record.deadline>=todayBahia(new Date(generatedAt))||result.checks.rolling)&&result.checks.callSignal?'aberta':null;
   record.rules=url;record.apply=url;
  }else if(result.category==='datasets'){
   const data=structured(audit,/dataset/i);
   const distributions=datasetDistributions(data,url);
   const formats=[data.encodingFormat,...distributions.filter(item=>item.url).flatMap(item=>item.format)]
    .flat().filter(value=>typeof value==='string'&&datasetFormatPattern.test(value));
   const spatial=[].concat(data.spatialCoverage||[]).map(x=>typeof x==='string'?x:x?.name||x?.description||'').filter(Boolean).join('; ');
   record.name=pageTitle.replace(/\s*[|—–-]\s*Portal Dados Abertos CVM$/i,'').trim();record.org=(data.catalogMetadataUrl?publisherName(data):null)||explicitOrganization(text)||verifiedMetadataOrganization||org||knownOrganizationForUrl(url);
   // An institutional suffix is attributable only when structured organization
   // identity points to this official site's own section, not a discovery feed.
   if(!record.org&&organization.url){
    try{
     const owner=new URL(organization.url),page=new URL(url);
     const suffix=pageTitle.match(/\s+[—–|]\s+((?:Ministério|Secretaria|Instituto|Ministry|Department)\s+[^|—–]{3,100})$/i)?.[1];
     if(suffix&&owner.origin===page.origin&&(page.pathname===owner.pathname||page.pathname.startsWith(owner.pathname.replace(/\/$/,'')+'/')))record.org=suffix;
    }catch{}
   }
   if(record.org)for(const separator of [' — ',' – ',' | ',' - '])if(record.name.endsWith(separator+record.org))record.name=record.name.slice(0,-(separator+record.org).length).trim();
   // Administrative scale does not identify a country, state or city.
   record.territoryTier='Outros';
   record.kind=data.catalogMetadataUrl?'dataset':/catalog|catálogo/i.test(pageTitle+' '+text)?'catalog':/portal/i.test(pageTitle+' '+text)?'portal':/system/i.test(pageTitle+' '+text)?'system':'dataset';
   record.themes=['Dados abertos'];
   const hasStructuredDataset=Boolean(data.name||data.description||data.distribution);
   const scopedText=hasStructuredDataset?clean(data.description||audit.pageDescription):text;
   const structuredCoverage=[spatial,clean(data.temporalCoverage)].filter(Boolean).join(' · ');
   record.coverage=clean(data.coverageSample)||structuredCoverage||sentence(scopedText,/(?:\b20\d{2}\b|annual|monthly|municipal|national|global|covering|cobre|abrange)/i)||clean(audit.pageDescription)||null;
   const geography=[pageTitle,audit.pageDescription,JSON.stringify(data.spatialCoverage||''),data.coverageSample?null:record.coverage].filter(Boolean).join(' ');
   if(!/\b(global|worldwide)\b/i.test(geography))record.territoryTier=/\b(?:munic[ií]pio de Salvador|Salvador[, ]+(?:Bahia|\(?BA\)?))\b/i.test(geography)?'Salvador':/\bBahia\b/i.test(geography)?'Bahia':/\b(?:Brasil|Brazil)\b/i.test(geography)?'Brasil':'Outros';
   record.frequency=sentence(scopedText,/(?:update frequency|updated (?:daily|weekly|monthly|annually|quarterly)|monthly|annual|quarterly|atualiza[cç][aã]o (?:di[aá]ria|semanal|mensal|anual)|mensal|anual|trimestral)/i)||unknown;
   const fileFormat=/\.(csv|tsv|json|geojson|xml|parquet|zip|xlsx?|gpkg|geotiff|tiff?|vrt)(?:$|[?#])/i;
   const linkedFormats=[...new Set((audit.resourceLinks||[]).map(x=>String(x.url||'').match(fileFormat)?.[1]?.toUpperCase()).filter(Boolean))];
   const textFormats=[...new Set((text.match(/\b(?:csv|tsv|json|xml|parquet|shapefile|geojson|zip|xlsx?|gpkg|geotiff|tiff?|vrt)\b/gi)||[]).map(x=>x.toUpperCase()))];
   record.format=clean([...new Set(formats)].join(', '))||linkedFormats.join(', ')||textFormats.join(', ')||(/\bapi\b/i.test(text)?'API':null);
   record.period=clean(data.temporalCoverage)||sentence(scopedText,/\b20\d{2}\b.{0,30}\b20\d{2}\b/i)||unknown;
   record.granularity=sentence(scopedText,/(?:record-level|individual records|row-level|granular|microdata|microdados|nível de registro|spatial resolution|depth intervals)/i)||unknown;
   record.geoUnit=clean(spatial)||(!data.coverageSample&&sentence(scopedText,/\b(?:municipality|municipalities|city|cities|county|counties|province|provinces|countries|munic[ií]pios?|estados?|pa[ií]ses)\b/i))||unknown;
   const resources=(audit.resourceLinks||[]).filter(x=>/^https:\/\//i.test(x.url||''));
   const resource=resources.find(x=>fileFormat.test(x.url))||resources.find(x=>(/\/(?:api|download|data|datasets?)(?:\/|$)/i.test(new URL(x.url).pathname)||(/^api\./i.test(new URL(x.url).hostname)&&/\bAPI\b/i.test(x.label||'')))&&x.url!==url),distribution=distributions.find(x=>x.url&&x.format.some(value=>datasetFormatPattern.test(value)))||distributions.find(x=>x.url);
   record.api=distribution?.url||resource?.url||null;
   if(result.checks.webAccess&&!record.api)record.format='HTML — tabela pública consultável na página oficial';
   record.docs=url;
   const limitationEvidence=[...new Set(scopedText.split(/(?<=[.!?])\s+/).filter(x=>/(?:not updated|not covered|limited to|does not include|subject to|revisions?|prediction uncertainty|prediction interval|temporarily pause|beta stage|guarantee of uptime|reapresenta[cç][oõ]es|n[aã]o inclui|n[aã]o abrang|sem atualiza[cç][aã]o|limita[cç][oõ]es|restri[cç][oõ]es)/i.test(x)))].slice(0,5).join(' ').slice(0,1600);
   // A documented gap in the captured primary page is useful to readers, but
   // must not be phrased as a claim that the underlying dataset has no limits.
   const limitationGap='No trecho capturado da página oficial consultada, não há descrição de limitações específicas deste recurso. Confira a metodologia e a cobertura antes de usar os dados.';
   record.limitations=limitationEvidence||(
    audit.httpStatus===200&&/^text\/html\b/i.test(audit.contentType||'')&&result.checks.datasetSignal&&result.checks.directResource&&result.checks.coverage
     ?limitationGap
     :null
   );
   const checkedDate=new Date(audit.checkedAt||'');
   record.lastChecked=Number.isFinite(checkedDate.getTime())?todayBahia(checkedDate):null;
   record.url=url;record.description=clean(data.description)||clean(audit.pageDescription)||sentence(text,/(?:dataset|data|dados|records|statistics|estat[ií]sticas)/i)||null;
   Object.assign(record,localizeEducationAid(record));
  }else{
   const data=structured(audit,/softwareapplication|softwareproduct|software/i);
   const repositoryTitle=/^github\s*[-–—]\s+[^/]+\/[^:]+:/i.test(pageTitle);
   const titleKind=repositoryTitle?null:pageTitle.split(/\s+[-—–]\s+/).slice(1).join(' ').trim()||null;
   const sourceDescription=clean(data.description)||clean(audit.pageDescription)||(/javascript 3d library/i.test(pageTitle)?pageTitle:sentence(text,/\b(?:tool|software|application|library|platform|programming language|statistical computing|data analytics)\b/i));
   record.name=normalizeToolName(clean(data.name)||pageTitle,text,url);
   const repositoryKind=repositoryTitle&&/\bpython\s+\d/i.test(rawText)&&/\bpip install\b/i.test(rawText)?'Código em Python':null;
   record.kind=toolKind(text,data.applicationCategory,titleKind)||repositoryKind
     || (/record\s*linkage|matching two|un-linked data|linkage toolkit/i.test(text)?'record linkage e correspondência de dados':'software para análise de dados');
   record.url=url;
   const checkedDate=new Date(audit.checkedAt||'');
   if(audit.httpStatus===200&&Number.isFinite(checkedDate.getTime())&&checkedDate<=new Date(generatedAt)){
    record.linkCheckedAt=todayBahia(checkedDate);
    record.linkCheckStatus='ok';
   }
   const limitation=sentence(text,/\b(?:limitations?|restrictions?|rate limit|free tier|subscription|requires? an? account|limitações|restrições|requer cadastro)\b/i);
   record.desc=sourceDescription?[sourceDescription,limitation&&!sourceDescription.includes(limitation)?limitation:null].filter(Boolean).join(' ').slice(0,1600):null;
   // Some official meta descriptions are complete imperative sentences without
   // final punctuation. Restore punctuation only when the statement is intact;
   // short labels, clipped text and navigation fragments still require review.
   if(record.desc&&record.desc.length>=70&&!/[.!?]["”']?$/.test(record.desc)
     &&!/(?:…|\.\.\.|[,;:]$)/.test(record.desc)
     &&/^(?:use|calculate|create|compare|search|explore|generate|analy[sz]e|visuali[sz]e)\b/i.test(record.desc))record.desc+='.';
  }
  const missingFields=(categoryFields[result.category]||[]).filter(field=>{
   if(field==='deadline'&&result.category==='opportunities'&&result.checks.rolling)return false;
   if(field==='api'&&result.category==='datasets'&&result.checks.webAccess)return false;
   const value=record[field];return value==null||value===''||(Array.isArray(value)&&!value.length);
  });
  return {
   schemaVersion:1,id,category:result.category,status:'draft_only',publicationReady:false,
   source:{url,...(candidate.url&&candidate.url!==url?{discoveryUrl:candidate.url}:{}),discoveryProviders:(candidate.providers||[]).map(clean).filter(Boolean),pageTitle,checkedAt:audit.checkedAt||null,httpStatus:audit.httpStatus??null,contentType:audit.contentType||null},
   evidence:{checks:result.checks||{},sourceExcerpt:rawText,structuredData:audit.structuredData||[],tabularData:audit.tabularData||[],resourceLinks:audit.resourceLinks||[]},
   recordDraft:record,missingFields,reviewDecision:result.decision,
   note:'Ficha preliminar baseada no conteúdo capturado da página. Campos sem evidência permanecem ausentes; a aprovação depende do gate independente de publicação.'
  };
 });
 const byCategory={opportunities:0,datasets:0,tools:0};
 const missingFieldCounts={opportunities:{},datasets:{},tools:{}};
 const draftsWithMissingFields={opportunities:0,datasets:0,tools:0};
 for(const item of drafts){
  if(Object.hasOwn(byCategory,item.category))byCategory[item.category]++;
  if(!Object.hasOwn(missingFieldCounts,item.category))continue;
  if(item.missingFields.length)draftsWithMissingFields[item.category]++;
  for(const field of item.missingFields)missingFieldCounts[item.category][field]=(missingFieldCounts[item.category][field]||0)+1;
 }
 return {schemaVersion:1,generatedAt,sourceQueueUpdatedAt:queue.updatedAt||null,policy:'Evidence-complete drafts only; the separate deterministic evidence gate must independently approve before publication.',summary:{eligibleForDrafting:eligible.length,drafts:drafts.length,byCategory,publicationReady:0,draftsWithMissingFields,missingFieldCounts},drafts};
}
if(require.main===module){
 const queuePath=process.argv[2]||'intake/editorial-queue.json',reviewPath=process.argv[3]||'intake/editorial-evidence-review.json',outPath=process.argv[4]||'intake/publication-drafts.json';
 const result=buildDrafts(JSON.parse(fs.readFileSync(queuePath,'utf8')),JSON.parse(fs.readFileSync(reviewPath,'utf8')));
 fs.writeFileSync(outPath,JSON.stringify(result,null,2)+'\n');
 console.log(JSON.stringify(result.summary));
}
module.exports={buildDrafts,normalizeToolName,eligibilityScope,explicitApplicantScope,explicitOrganization,knownOrganizationForUrl,publisherName,datasetDistributions,datasetFormatPattern,opportunityPresentation};

