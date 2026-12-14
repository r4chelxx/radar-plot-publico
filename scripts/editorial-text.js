'use strict';

const latinEntities={aacute:'á',agrave:'à',acirc:'â',atilde:'ã',auml:'ä',ccedil:'ç',eacute:'é',egrave:'è',ecirc:'ê',euml:'ë',iacute:'í',igrave:'ì',icirc:'î',iuml:'ï',ntilde:'ñ',oacute:'ó',ograve:'ò',ocirc:'ô',otilde:'õ',ouml:'ö',uacute:'ú',ugrave:'ù',ucirc:'û',uuml:'ü',ordm:'º',ordf:'ª'};
const namedEntities={amp:'&',lt:'<',gt:'>',quot:'"',apos:"'",nbsp:' ',ndash:'–',mdash:'—',hellip:'…',laquo:'«',raquo:'»',rsquo:'’',lsquo:'‘',ldquo:'“',rdquo:'”',trade:'™',copy:'©',reg:'®'};

function decodeEntities(value){
 return String(value||'').replace(/&\s*(#x[0-9a-f]+|#\d+|[a-z][a-z0-9]+);/gi,(match,code)=>{
  const lower=String(code).toLowerCase();
  if(lower[0]==='#'){
   const n=lower[1]==='x'?parseInt(lower.slice(2),16):parseInt(lower.slice(1),10);
   return Number.isFinite(n)?String.fromCodePoint(Math.min(n,0x10ffff)):match;
  }
  if(latinEntities[lower])return /^[A-Z]/.test(code)?latinEntities[lower].toUpperCase():latinEntities[lower];
  return Object.prototype.hasOwnProperty.call(namedEntities,lower)?namedEntities[lower]:match;
 });
}

function stripHtmlTags(value){
 const source=String(value||'');let output='',inTag=false,quote='';
 for(let i=0;i<source.length;i++){
  const ch=source[i];
  if(!inTag){
   if(ch==='<'&&/[A-Za-z/!?]/.test(source[i+1]||'')){inTag=true;quote='';}
   else output+=ch;
   continue;
  }
  if(quote){if(ch===quote)quote='';continue;}
  if(ch==='"'||ch==="'"){quote=ch;continue;}
  if(ch==='>'){inTag=false;output+=' ';}
 }
 return output;
}

function cleanText(value,max=4000){
 // Remove non-visible blocks first; scan tags with quote handling because framework attributes may contain >.
 const source=String(value||'')
  .replace(/<(script|style|noscript|template|svg)\b[^>]*>[\s\S]*?(?:<\/\1\s*>|$)/gi,' ')
  .replace(/<!--([\s\S]*?)(?:-->|$)/g,' ');
 return decodeEntities(stripHtmlTags(source).replace(/\s+/g,' ').trim()).slice(0,max);
}

function cleanTitle(value,organization=''){
 let title=cleanText(value,240);
 const org=cleanText(organization,120);
 if(org){
  const escapedOrg=org.replace(/[|\\{}()[\]^$+*?.-]/g,'\\$&');
  title=title.replace(new RegExp('\\s+[-–—|:]\\s*'+escapedOrg+'\\s*$','i'),'').trim();
 }
 title=title.replace(/\s*(?:[-–—|:]\s*)?(?:GFMD|Opportunity Desk|Arcmira|Arcimra)\s*$/i,'').trim();
 // Strip explicit remuneration/promotional suffixes without altering
 // the name, edition year, or numbers that belong to the official title.
 const money=/(?:US\s*\$|R\s*\$|USD\b|EUR\b|GBP\b|BRL\b|[$€£])\s*[\d.,]+|\b[\d.,]+\s*(?:USD|EUR|GBP|BRL|dollars?|euros?|reais)\b/i;
 const benefit=/\b(?:stipend|funding|award amount|prize money|bolsa de|apoio de|financiamento de|pr[eê]mio de|up to|at[eé])\b/i;
 title=title.replace(/\s*\(([^()]*)\)\s*$/,(match,tail)=>money.test(tail)&&benefit.test(tail)?'':match).trim();
 title=title.replace(/\s+[-–—|:]\s*([^–—|]+)$/,(match,tail)=>money.test(tail)&&benefit.test(tail)?'':match).trim();
 title=title.replace(/\s*(?:[-–—|:]\s*)?(?:applications? now open|apply now|inscri[cç][oõ]es abertas)\s*$/i,'').trim();
 return title.replace(/\s+[-–—|:]\s*$/,'').trim();
}

function cleanSummary(value,title,organization=''){
 const raw=cleanText(value,1600);
 const markers=[/\bclose menu\b/i,/\bskip to (?:content|main content)\b/i,/\bview full list\b/i,/\bhome conferences?\b/i];
 let text=raw;
 for(const marker of markers){const m=text.search(marker);if(m>0)text=text.slice(0,m).trim();}
 text=cleanText(text,900);
 const cleanedTitle=cleanTitle(title,organization);
 if(!text||text.length<60||/^(?:home|menu|in[ií]cio|skip to)/i.test(text))return cleanedTitle+'. Consulte a página oficial para verificar prazo, elegibilidade, financiamento e instruções de inscrição.';
 return text;
}

module.exports={decodeEntities,cleanText,cleanTitle,cleanSummary};
