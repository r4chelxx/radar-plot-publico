'use strict';
const {cleanText}=require('./editorial-text');
function decode(value){
 return String(value||'')
  .replace(/<script\b[\s\S]*?<\/script>/gi,' ')
  .replace(/<style\b[\s\S]*?<\/style>/gi,' ')
  .replace(/<noscript\b[\s\S]*?<\/noscript>/gi,' ')
  .replace(/<(?:header|nav|footer|aside)\b[^>]*>[\s\S]*?<\/(?:header|nav|footer|aside)\s*>/gi,' ')
  .replace(/<!--[\s\S]*?-->/g,' ')
  .replace(/<[^>]+>/g,' ')
  .replace(/&(?:amp|and);/gi,'&').replace(/&quot;/gi,'"').replace(/&#39;|&apos;/gi,"'")
  .replace(/&nbsp;|&#160;/gi,' ').replace(/&lt;/gi,'<').replace(/&gt;/gi,'>')
  .replace(/&#(\d+);/g,(_,n)=>String.fromCodePoint(Number(n)))
  .replace(/&#x([\da-f]+);/gi,(_,n)=>String.fromCodePoint(parseInt(n,16)))
  .replace(/\s+/g,' ').trim();
}
function isoDate(raw){
 const s=String(raw||'').trim();let m=s.match(/\b(20\d{2})[-\/.](\d{1,2})[-\/.](\d{1,2})\b/);
 if(m)return validDate(+m[1],+m[2],+m[3]);
 m=s.match(/\b(\d{1,2})[-\/.](\d{1,2})[-\/.](20\d{2})\b/);
 if(m){
  const first=+m[1],second=+m[2];
  // Numeric day/month order varies internationally; ambiguous values need context.
  if(first<=12&&second<=12)return null;
  return first>12?validDate(+m[3],second,first):validDate(+m[3],first,second);
 }
 const months={january:1,february:2,march:3,april:4,may:5,june:6,july:7,august:8,september:9,october:10,november:11,december:12,jan:1,feb:2,mar:3,apr:4,jun:6,jul:7,aug:8,sep:9,sept:9,oct:10,nov:11,dec:12,janeiro:1,fevereiro:2,'março':3,marco:3,abril:4,maio:5,junho:6,julho:7,agosto:8,setembro:9,outubro:10,novembro:11,dezembro:12,enero:1,febrero:2,marzo:3,mayo:5,junio:6,julio:7,septiembre:9,octubre:10,noviembre:11,diciembre:12,janvier:1,'février':2,mars:3,avril:4,mai:5,juin:6,juillet:7,'août':8,septembre:9,octobre:10,novembre:11,'décembre':12};
 const named=/(?:\b([\p{L}]+)\.?\s+(\d{1,2})(?:st|nd|rd|th)?,?\s+(20\d{2})\b)|(?:\b(\d{1,2})(?:er)?\s+(?:de\s+)?([\p{L}]+)(?:\s+de)?\s+(20\d{2})\b)/giu;
 for(const match of s.matchAll(named)){
  const month=months[String(match[1]||match[5]).toLowerCase()];
  if(month)return validDate(Number(match[3]||match[6]),month,Number(match[2]||match[4]));
 }
 return null;

}
function validDate(year,month,day){
 const d=new Date(Date.UTC(year,month-1,day));
 return d.getUTCFullYear()===year&&d.getUTCMonth()===month-1&&d.getUTCDate()===day
  ? [String(year),String(month).padStart(2,'0'),String(day).padStart(2,'0')].join('-'):null;
}
function todayBahia(now=new Date()){
 const parts=Object.fromEntries(new Intl.DateTimeFormat('en-US',{timeZone:'America/Bahia',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(now).map(x=>[x.type,x.value]));
 return parts.year+'-'+parts.month+'-'+parts.day;
}
function visibleFactText(html){
 let source=String(html||'').slice(0,500000)
  .replace(/<script\b[\s\S]*?<\/script>/gi,' ')
  .replace(/<style\b[\s\S]*?<\/style>/gi,' ')
  .replace(/<noscript\b[\s\S]*?<\/noscript>/gi,' ')
  .replace(/<(?:header|nav|footer|aside)\b[^>]*>[\s\S]*?<\/(?:header|nav|footer|aside)\s*>/gi,' ')
  .replace(/<!--[\s\S]*?-->/g,' ');
 const sections=[];
 const stack=[];
 for(const tag of source.matchAll(/<(\/?)(article|main)\b[^>]*>/gi)){
  const name=tag[2].toLowerCase();
  if(!tag[1])stack.push({name,start:tag.index+tag[0].length});
  else if(stack.at(-1)?.name===name){
   const section=stack.pop();
   if(!stack.length)sections.push(source.slice(section.start,tag.index));
  }
 }
 return cleanText(decode(sections.length?sections.join(' '):source),20000);
}
function explicitPageFacts(html,now=new Date()){
 const text=visibleFactText(html).replace(/\bU\.S\.(?:A\.)?(?=[^\p{L}]|$)/gu,'US').replace(/\bU\.K\.(?=\s|$)/g,'UK');
 // Opening dates, publication dates and general program dates do not close a call.
 const deadlineCue=/(?:\b(?:deadline(?:\s+(?:to\s+apply|for\s+(?:applications?|submissions?|entries?)))?|closing date|prazo(?: final)?|fecha l[ií]mite(?: de (?:inscripci[oó]n|postulaci[oó]n))?|plazo (?:final|de (?:inscripci[oó]n|postulaci[oó]n))|date limite(?: de candidature| d['’]inscription)?)(?:\s*[:–—-]\s*|\s+(?:is|é|es|est)\s+)|\b(?:apply|submit|enter)\s+by\s+|\b(?:applications?|submissions?|entries?)\s+(?:close(?:s|d)?|end(?:s|ed)?|are due)\s+|\b(?:inscri[cç][oõ]es|candidaturas)\s+(?:(?:v[ãa]o|abertas|podem ser (?:feitas|enviadas))\s+)?at[ée]\s+|\b(?:inscripciones|postulaciones)\s+(?:hasta|cierran)\s+|\bcandidatures?\s+(?:jusqu['’]au|cl[oô]tur[ée]es? le)\s+)([^!?]{0,100})/gi;
 const deadlineText=text.replace(/\b([ap])\.m\./gi,'$1m')
  .replace(/\b(jan|feb|mar|apr|jun|jul|aug|sep|sept|oct|nov|dec)\.(?=\s+\d)/gi,'$1');
 let deadline=null;
 for(const match of deadlineText.matchAll(deadlineCue)){
  // A later sentence should never supply a date for this deadline label.
  const context=match[1].split(/\.\s+/)[0];
  if(/\b(?:rolling|ongoing|a definir|to be announced|to be determined|fluxo cont[ií]nuo)\b/i.test(context))continue;
  deadline=isoDate(context);
  if(deadline)break;
 }
 const eligibilityContext=text.match(/\b(?:journalists?|reporters?|newsrooms?|media organizations?|researchers?)[^.]{0,240}\b(?:can|may|are eligible|qualify)\b[^.]{0,120}/i)
  ||text.match(/\b(?:jornalistas?|repórteres?|redações?|pesquisadores?)[^.]{0,240}\b(?:podem|poderão|são elegíveis|estão habilitados)\b[^.]{0,120}/i);
 const eligibilityMatch=text.match(/(?:eligib(?:ility|le)|who\s+(?:can|may)\s+apply|who\s+is\s+eligible\s+to\s+apply|eligible\s+applicants?|elegibilidade|quem\s+pod(?:e|em)\s+(?:se\s+inscrever|participar)|open\s+to|available\s+to)([^.!?]{0,320})/i);
 const eligibilityAnswer=text.match(/\bquem\s+pod(?:e|em)\s+(?:se\s+inscrever|participar)\s*\?\s*([^.?!]{20,250})/i)?.[1];
 const restrictedAudience=text.match(/\b(?:categoria|bolsa|pr[eê]mio|edital)\b[^.!?]{0,75}\s(?:é|será)\s+exclusiv[oa]\s+para\s+([^.?!]{20,250})/i)?.[1];
 const headingAnswer=text.match(/\b(?:eligibility requirements|eligibility criteria|who is eligible to apply)\s*:?\s*((?:any|all|applicants?|journalists?|reporters?|editors?|newsrooms?|students?|organizations?)[^.!?]{20,900})/i)?.[1];
 const eligibility=restrictedAudience||headingAnswer||eligibilityContext||eligibilityAnswer|| (eligibilityMatch&&/\b(?:for|open to|available to|eligible|eligibility|who|jornalistas?|repórteres?|redações?|pesquisadores?)\b/i.test(eligibilityMatch[0])?eligibilityMatch[0]:null);
 const organizationLeadMatch=text.match(/\b((?:[A-Z][\p{L}\p{M}\d&.'’\-]*|\([A-Z\d&.'’\-]+\)|of|the|and|de|da|der|van|von)(?:\s+(?:[A-Z][\p{L}\p{M}\d&.'’\-]*|\([A-Z\d&.'’\-]+\)|of|the|and|de|da|der|van|von)){1,8})\s+will\s+(?:once again\s+)?(?:invite|host|offer|administer|provide)\b/u);
 const organizationMatch=text.match(/\b(?:organized|organised|administered|hosted|offered|provided|published|produced|maintained|managed|run|held)\s+by\s+((?:the\s+)?[\p{L}][\p{L}\d&.'’\-]*(?:\s+[\p{L}][\p{L}\d&.'’\-]*){1,6}?)(?=\s+(?:annually|since|for|in|on|to|which|that)\b|[,.!?]|$)/iu);
 const organizationCandidate=organizationLeadMatch?.[1]?.trim().replace(/[.,!?;:]+$/,'')||organizationMatch?.[1]?.trim().replace(/[.,!?;:]+$/,'')||null;
 const organization=organizationCandidate&&/[A-Z]/.test(organizationCandidate.replace(/^the\s+/i,''))?organizationCandidate:null;
 const openMatch=text.match(/\b(?:applications?|submissions?|entries?|inscrições|inscricoes)\s+(?:are\s+)?(?:now\s+)?open\b|\b(?:call|fellowship|grant|award|edital|bolsa)\s+(?:is\s+)?open\b/i);
 const closedMatch=text.match(/\b(?:applications?|submissions?|entries?|inscrições|inscricoes)\s+(?:are\s+)?closed\b|\b(?:call|fellowship|grant|award|edital|bolsa)\s+(?:is\s+)?closed\b/i);
 const pastDeadline=Boolean(deadline&&deadline<todayBahia(now));
 const status=closedMatch||pastDeadline?'encerrada':openMatch||deadline?'aberta':null;
 const requirement=text.match(/\bapplicants? must (?:have|be)\s+[^.!?]{15,120}/i)?.[0];
 const scope=eligibility?decode(eligibility).replace(/^eligibility\s*:?\s*/i,''):null;
 return {deadline:deadline||null,eligibility:scope?[scope,requirement].filter(Boolean).join('. '):null,eligibilityExplicit:Boolean(scope),organization,status};
}
module.exports={isoDate,todayBahia,visibleFactText,explicitPageFacts};
