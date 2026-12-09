#!/usr/bin/env node
// Public pages are discovery leads, never proof of an open application.
const fs=require('node:fs');
const {canonical}=require('./lead-identity');
const {isRelevant}=require('./public-feed-relevance');
const sources=[
 {name:'Grants for Journalists',url:'https://grantsforjournalists.com/all-grants/'},
 {name:'GFMD funding',url:'https://gfmd.info/fundings/',fallback:'https://gfmd.info/find-funding/',additionalFallback:'https://gfmd.info/type_fund/fellowship/'},
 {name:'Opportunity Desk',url:'https://opportunitydesk.org/latest-posts/',fallback:'https://opportunitydesk.org/category/fellowships/'},
 {name:'NewsFuel',url:'https://newsfuel.org/opportunities',fallback:'https://newsfuel.org/opportunities?type=Grant'},
 {name:'Pulitzer Center',url:'https://pulitzercenter.org/opportunities/grants-fellowships',fallback:'https://pulitzercenter.org/grants',directPrograms:[
  {slug:'data-journalism-grants',title:'Data Journalism Reporting Grant'},
  {slug:'global-reporting-grants',title:'Global Reporting Grant'},
  {slug:'gender-equality-grant',title:'Gender Equality Reporting Grant'}
 ]},
 {name:'Informed',url:'https://informedstories.org/en/opportunities/',fallback:'https://informedstories.org/en/earth/opportunities/'}
];
function decode(s){return String(s||'').replace(/<[^>]*>/g,' ').replace(/&amp;/g,'&').replace(/&quot;/g,'"').replace(/&#39;/g,"'").replace(/\s+/g,' ').trim()}
function extract(html,base,name){
 const seen=new Set(),leads=[];
 for(const match of html.matchAll(/<a\b([^>]*?)>([\s\S]*?)<\/a>/gi)){
  const href=match[1].match(/\bhref\s*=\s*["']([^"']+)["']/i)?.[1];
  let title=decode(match[2]).slice(0,220);
  if(!href)continue;
  try{
   const url=canonical(new URL(href,base).toString());
   const host=new URL(url).hostname;
   const path=new URL(url).pathname;
   if(name==='Grants for Journalists'&&['grantsforjournalists.com','www.grantsforjournalists.com'].includes(host)&&/^\/grant\/[^/]+\/?$/.test(path)&&/^(?:view details|details)$/i.test(title)){
    const preceding=html.slice(Math.max(0,match.index-2200),match.index);
    const headings=[...preceding.matchAll(/<h[1-6]\b[^>]*>([\s\S]*?)<\/h[1-6]>/gi)];
    title=decode(headings.at(-1)?.[1]||'').slice(0,220)||decodeURIComponent(path.split('/').filter(Boolean).at(-1)).replace(/-/g,' ');
   }
   if(name==='GFMD funding'&&host==='gfmd.info'&&/^\/(?:fundings|find-funding)\/?$/.test(path))continue;
   // Category/directory navigation is not an individual funding opportunity.
   if(name==='Grants for Journalists'&&['grantsforjournalists.com','www.grantsforjournalists.com'].includes(host)&&['/grants-for-journalists','/all-grants','/grants-for-journalists/','/all-grants/'].includes(path))continue;
   const isOpportunityDeskDetail=name==='Opportunity Desk'&&['opportunitydesk.org','www.opportunitydesk.org'].includes(host)&&/^\/20\d{2}\/\d{2}\/\d{2}\/[^/]+\/?$/.test(path);
   if(name==='Opportunity Desk'&&!isOpportunityDeskDetail)continue;
   if(name==='NewsFuel'&&!(['newsfuel.org','www.newsfuel.org'].includes(host)&&/^\/opportunit(?:y|ies)\/[^/]+\/?$/.test(path)))continue;
   if(name==='Informed'&&!(/^(?:www\.)?informedstories\.org$/.test(host)&&/^\/en\/(?:(?:informed-)?earth\/)?opportunities\/[^/]+\/?$/.test(path)&&!/\/(?:category|tag|page|search)\/?$/.test(path)))continue;
   const pulitzerStandaloneGrant=path.replace(/\/$/,'')==='/transparency-governance-reporting-grants';
   if(name==='Pulitzer Center'&&!(['pulitzercenter.org','www.pulitzercenter.org'].includes(host)&&(pulitzerStandaloneGrant||/\/opportunities\/(?:reporting-grants-fellowships|grants-fellowships)\/[^/]+\/?$/.test(path)||/\/grants-fellowships\/(?:opportunities-journalists\/)?[^/]+\/?$/.test(path))))continue;
   if(name==='Pulitzer Center'&&/^\/grants-fellowships\/opportunities-journalists\/?$/.test(path))continue;
   const isGfmdDetail=name==='GFMD funding'&&host==='gfmd.info'&&/^\/fundings\/[^/]+\/?$/.test(path);
   if(!isRelevant(title)&&!(isGfmdDetail&&title.length>=12)&&!(['NewsFuel','Pulitzer Center'].includes(name)&&title.length>=12))continue;
   if(/^(?:home|about(?: us)?|contact|sign in|log in|register|subscribe|privacy|terms|browse|view all|learn more|read more|next|previous)$/i.test(title))continue;
   if(/(?:^|\.)(?:linkedin\.com|facebook\.com|instagram\.com|x\.com|twitter\.com)$/.test(host))continue;
   if(seen.has(url))continue;
   seen.add(url);leads.push({url,title,category:'opportunities',sourceName:name,editorialStatus:'unverified'});
  }catch{}
  if(leads.length>=60)break;
 }
 return leads;
}
function extractGfmdEmbeddedPaths(html){
 const leads=[],seen=new Set();
 for(const m of html.matchAll(/(?:https?:\/\/(?:www\.)?gfmd\.info)?\/fundings\/([a-z0-9][a-z0-9-]{7,})\/?/gi)){
  const slug=m[1].toLowerCase();
  if(seen.has(slug)||/^(?:archive|category|search|page|fundings)$/.test(slug))continue;
  seen.add(slug);
  const url=canonical('https://gfmd.info/fundings/'+slug+'/');
  leads.push({url,title:slug.replace(/-/g,' '),category:'opportunities',sourceName:'GFMD funding',editorialStatus:'unverified'});
  if(leads.length>=60)break;
 }
 return leads;
}
function uniqueLeads(leads){const seen=new Set();return leads.filter(item=>{if(seen.has(item.url))return false;seen.add(item.url);return true})}
function programSources(registry){
 return registry.filter(x=>/oportunidad/i.test(x.category||'')&&/^(?:programa (?:de )?(?:fellowship|bolsas?|financiamento)|pr[eê]mio|edital)/i.test(x.type||''));
}
async function collectDirectPrograms(source,fetcher){
 const programs=source.directPrograms||[];
 return (await Promise.all(programs.map(async program=>{
  const url='https://pulitzercenter.org/grants-fellowships/opportunities-journalists/'+program.slug;
  try{
   const res=await fetcher(url,{signal:AbortSignal.timeout(12000),headers:{'user-agent':'Radar-PLOT-Discovery/1.0',accept:'text/html'}});
   if(!res.ok||!/^text\/html\b/i.test(res.headers?.get('content-type')||''))return null;
   if(canonical(res.url||url)!==canonical(url))return null;
   return {url:canonical(url),title:program.title,category:'opportunities',sourceName:source.name,
    editorialStatus:'unverified',verificationStatus:'official-program-source'};
  }catch{return null;}
 }))).filter(Boolean);
}
async function collect(fetcher=fetch,officialPrograms=[]){
 const leads=[],health=[];
 for(const source of [...sources,...officialPrograms.map(x=>({...x,individualProgram:true}))]){
  try{
   let response,primaryError=null;
   try{response=await fetcher(source.url,{signal:AbortSignal.timeout(12000),headers:{'user-agent':'Radar-PLOT-Discovery/1.0','accept':'text/html'}})}catch(error){primaryError=error}
   if(!response||!response.ok){
    let found=[],fallbackReachable=false;
    for(const fallback of [source.fallback,source.additionalFallback].filter(Boolean)){
     try{
      const alternate=await fetcher(fallback,{signal:AbortSignal.timeout(12000),headers:{'user-agent':'Radar-PLOT-Discovery/1.0','accept':'text/html'}});
      if(!alternate.ok)continue;
      fallbackReachable=true;
      const alternateHtml=(await alternate.text()).slice(0,1200000);
      found=extract(alternateHtml,alternate.url||fallback,source.name);
      if(source.name==='GFMD funding')found=uniqueLeads([...found,...extractGfmdEmbeddedPaths(alternateHtml)]);
      if(found.length)break;
     }catch{}
    }
    if(!found.length)found=await collectDirectPrograms(source,fetcher);
    if(fallbackReachable||found.length){
     leads.push(...found);
     health.push({source:source.name,status:'fallback',items:found.length,coverageStatus:found.length?'partial':'no-relevant-static-links',fallbackStatus:response?'primary-http-'+response.status:'primary-network-error',primaryHttpStatus:response?.status||null,primaryError:primaryError?String(primaryError.message||primaryError).slice(0,160):null,extractionStatus:found.length?'candidate-links':'fallback-no-relevant-static-links',followUp:found.length?null:'review-official-fallback-content',needsReview:found.length===0});
     continue;
    }
    throw primaryError||Error('HTTP '+response.status);
   }
   const html=(await response.text()).slice(0,1200000);
   let found=source.individualProgram?[{url:canonical(response.url||source.url),title:source.name.replace(/\s*[-–—]\s*fonte oficial$/i,''),category:'opportunities',sourceName:source.name,editorialStatus:'unverified',verificationStatus:'official-program-source'}]:extract(html,response.url||source.url,source.name);
   if(source.name==='GFMD funding')found=uniqueLeads([...found,...extractGfmdEmbeddedPaths(html)]);
   const staticAnchorCount=[...html.matchAll(/<a\b[^>]*\bhref\s*=/gi)].length;
   const primaryExtractionStatus=found.length?'candidate-links':staticAnchorCount?'no-relevant-static-links':'no-static-links';
   const followUp=found.length?null:staticAnchorCount?'review-link-structure-and-relevance':'review-javascript-rendering-or-official-feed';
   let fallbackStatus='not-needed';
   // A page may contain generic relevant links but no individual GFMD funding detail.
   const hasGfmdDetail=found.some(item=>{
    const u=new URL(item.url);
    return u.hostname==='gfmd.info'&&new RegExp('^/fundings/[^/]+/?$').test(u.pathname);
   });
   if(source.fallback&&(source.name==='GFMD funding'?!hasGfmdDetail:found.length===0)){
    try{
     const alternate=await fetcher(source.fallback,{signal:AbortSignal.timeout(12000),headers:{'user-agent':'Radar-PLOT-Discovery/1.0','accept':'text/html'}});
     if(!alternate.ok)throw Error('HTTP '+alternate.status);
     const alternateHtml=(await alternate.text()).slice(0,1200000);
     const alternateLeads=extract(alternateHtml,alternate.url||source.fallback,source.name);
     if(source.name==='GFMD funding')alternateLeads.push(...extractGfmdEmbeddedPaths(alternateHtml));
     found=uniqueLeads([...found,...alternateLeads]);
     fallbackStatus=alternateLeads.length?'found-candidates':'no-relevant-static-links';
    }catch(error){fallbackStatus='error: '+String(error.message||error).slice(0,100)}
   }
   if(source.additionalFallback&&!found.some(item=>{try{const u=new URL(item.url);return u.hostname==='gfmd.info'&&u.pathname.startsWith('/fundings/')&&u.pathname.split('/').filter(Boolean).length===2}catch{return false}})){
    try{
     const extra=await fetcher(source.additionalFallback,{signal:AbortSignal.timeout(12000),headers:{'user-agent':'Radar-PLOT-Discovery/1.0','accept':'text/html'}});
     if(extra.ok){
      const extraHtml=(await extra.text()).slice(0,1200000);
      const additionalLeads=extract(extraHtml,extra.url||source.additionalFallback,source.name);
      additionalLeads.push(...extractGfmdEmbeddedPaths(extraHtml));
      found=uniqueLeads([...found,...additionalLeads]);
      fallbackStatus=additionalLeads.length?'official-fellowship-taxonomy':'official-fellowship-taxonomy-empty';
     }
    }catch(error){fallbackStatus='official-fellowship-taxonomy-error: '+String(error.message||error).slice(0,80)}
   }
   if(!found.length&&source.directPrograms){
    found=await collectDirectPrograms(source,fetcher);
    if(found.length)fallbackStatus='official-program-pages';
   }
   leads.push(...found);
   health.push({source:source.name,status:fallbackStatus==='official-program-pages'?'fallback':'ok',items:found.length,coverageStatus:found.length?'partial':'no-relevant-static-links',fallbackStatus,extractionStatus:found.length?'candidate-links':primaryExtractionStatus,staticAnchorCount,followUp:found.length?null:followUp,needsReview:found.length===0});
  }catch(e){health.push({source:source.name,status:'error',items:0,coverageStatus:'partial',reason:String(e.message||e).slice(0,160),followUp:'review-official-access-or-alternate-public-source',needsReview:true})}
 }
 return {source:'web',leads,health};
}
if(require.main===module){
 collect(fetch,programSources(require('./load-source-catalog').loadSources().sources)).then(result=>{
  fs.mkdirSync('intake',{recursive:true});
  fs.writeFileSync('intake/public-funding-pages.json',JSON.stringify({source:result.source,leads:result.leads},null,2)+'\n');
  fs.writeFileSync('intake/public-funding-health.json',JSON.stringify({generatedAt:new Date().toISOString(),health:result.health},null,2)+'\n');
  console.log(JSON.stringify({candidates:result.leads.length,productiveSources:result.health.filter(x=>x.items>0).length,emptySources:result.health.filter(x=>x.items===0&&x.status!=='error').map(x=>x.source),failedSources:result.health.filter(x=>x.status==='error').map(x=>({source:x.source,reason:x.reason})),health:result.health}));
 }).catch(e=>{console.error(e);process.exitCode=1});
}
module.exports={extract,extractGfmdEmbeddedPaths,collect,programSources};
