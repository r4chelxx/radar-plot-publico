// Daily source discovery: records leads for editorial verification, never publishes unverified opportunities.
// Publisher gate is validated in the same scheduled sweep.
const fs = require('node:fs');
const crypto = require('node:crypto');
const {normalizeLink}=require('./normalize-lead-link');
const {extractStructuredMetadata,metadataForLink}=require('./structured-lead-metadata');
const {extractLinks,selectExpansionLinks,relevant,directSourcePageLead}=require('./source-page-links');
// The previous 100 KB truncation cut off product cards on large official catalogs.
const MAX_SOURCE_HTML_CHARS=350000;
async function readSourceHtml(response){return (await response.text()).slice(0,MAX_SOURCE_HTML_CHARS)}

const {sources:unique,registryCount,invalidOrDuplicate}=require('./load-source-catalog').loadSources();
const {selectSourceSweep}=require('./select-source-sweep');
const historyPath='intake/lead-history-previous.json';
const previousCoverage=fs.existsSync(historyPath)?JSON.parse(fs.readFileSync(historyPath,'utf8')).sourceCoverage||{}:undefined;
const {limit,daily,rotating,selected,selectedSources,batchCount,batchIndex,stateful}=selectSourceSweep(unique,{limit:process.env.SOURCE_LIMIT,coverage:previousCoverage});
const dailyExpected=daily.length;
const concurrency=Math.max(1,Math.min(12,Number(process.env.SOURCE_CONCURRENCY||8)));
async function inspect(s) {return inspectSource(s);}
async function inspectSource(s,fetcher=fetch) {
  const controller = new AbortController();
  const timer = setTimeout(()=>controller.abort(),12000);
  const result={name:s.name,type:s.type||'',url:s.url,editorialStatus:'unverified',reviewRequired:true};
  try {
    const response = await fetcher(s.url,{signal:controller.signal,headers:{'user-agent':'RadarPLOT-monitor/1.0'}});
    if(!response.ok){
      try{await response.body?.cancel();}catch{/* Preserve the original HTTP status. */}
      return {...result,httpStatus:response.status,accessStatus:'http-error',
        extractionStatus:'http-error-page',leads:[],expansionAttempted:0,expansionFailures:0,
        checkedAt:new Date().toISOString()};
    }
    const body = await readSourceHtml(response);
    const title = (body.match(/<title[^>]*>([^<]{3,200})<\/title>/i)||[])[1] || '';
    const firstLinks=extractLinks(body,response.url);
    const expansionLimit=Math.min(8,Math.max(0,Number(process.env.SOURCE_EXPANSION_LIMIT||5)));
    const expansionUrls=selectExpansionLinks(firstLinks,response.url,expansionLimit);
    const pages=[{url:response.url,body}];
    let expansionFailures=0;
    for(const pageUrl of expansionUrls){
      try{
        const page=await fetcher(pageUrl,{signal:AbortSignal.timeout(4000),headers:{'user-agent':'RadarPLOT-monitor/1.0'}});
        if(page.ok && /(?:text\/html|application\/xhtml\+xml)/i.test(page.headers.get('content-type')||''))pages.push({url:page.url||pageUrl,body:(await readSourceHtml(page))});
        else expansionFailures++;
      }catch{expansionFailures++}
    }
    const structuredMetadata=pages.flatMap(page=>extractStructuredMetadata(page.body,page.url));
    const sourcePageLead=response.ok?directSourcePageLead(s,title,response.url||s.url):null;
    const allLinks=[...pages.flatMap(page=>extractLinks(page.body,page.url)),...(sourcePageLead?[sourcePageLead]:[])];
    const links=allLinks.map(x=>{try{return {...x,url:normalizeLink(x.url,response.url)}}catch{return null}}).filter(x=>x&&/^https?:/.test(x.url)&&x.label.length>=8);
    const toolCatalog=/tool|ferrament|product|produto/i.test(`${s.name||''} ${s.type||''}`);
    const leads=links.filter(x=>relevant(x.label,x.url,{includeToolCards:toolCatalog,attrs:x.attrs})).slice(0,200).map(x=>({...x,structuredEvidence:metadataForLink(structuredMetadata,x.url)}));
    return {name:s.name,type:s.type||'',url:s.url,leads,expansionAttempted:expansionUrls.length,expansionFailures,httpStatus:response.status,accessStatus:'accessible',extractionStatus:leads.length?'relevant-links-extracted':title?'html-title-only':'no-title',editorialStatus:'unverified',title:title.replace(/\s+/g,' ').trim(),fingerprint:crypto.createHash('sha256').update(body).digest('hex').slice(0,16),checkedAt:new Date().toISOString(),reviewRequired:true};
  } catch(error) {
    const timedOut=['AbortError','TimeoutError'].includes(error.name)||error.cause?.code==='UND_ERR_CONNECT_TIMEOUT';
    return {...result,accessStatus:'failed',extractionStatus:'not-attempted',error:String(error),networkCode:error.cause?.code||null,accessReason:timedOut?'timeout':'network-error',checkedAt:new Date().toISOString()};
  } finally {clearTimeout(timer);}
}
async function run(){
  const results=[];
  for(let i=0;i<selectedSources.length;i+=concurrency){
    results.push(...await Promise.all(selectedSources.slice(i,i+concurrency).map(inspect)));
  }
  fs.mkdirSync('intake',{recursive:true});
  const accessSummary=results.reduce((summary,item)=>{summary[item.accessStatus]=(summary[item.accessStatus]||0)+1;return summary;},{});
  const dailyResults=results.filter(item=>daily.some(source=>source.url===item.url));
  const dailyFailures=dailyResults.filter(item=>item.accessStatus!=='accessible').map(item=>({name:item.name,url:item.url,status:item.accessStatus,httpStatus:item.httpStatus||null,error:item.error||null,networkCode:item.networkCode||null}));
  const blockedSources=results.filter(item=>item.httpStatus===403||item.httpStatus===429).map(item=>({name:item.name,url:item.url,httpStatus:item.httpStatus,followUp:'manual-or-official-feed-review',editorialStatus:'unverified'}));
  const httpFailures=results.filter(item=>item.accessStatus==='http-error').map(item=>({name:item.name,url:item.url,httpStatus:item.httpStatus,followUp:item.httpStatus===403||item.httpStatus===429?'manual-or-official-feed-review':'retry-and-review',editorialStatus:'unverified'}));
  const networkFailures=results.filter(item=>item.accessStatus==='failed').map(item=>({name:item.name,url:item.url,error:item.error||null,networkCode:item.networkCode||null,followUp:'retry-and-review',editorialStatus:'unverified'}));
  const coverageGaps=results.filter(item=>item.accessStatus!=='accessible'||!item.leads?.length).map(item=>({name:item.name,url:item.url,accessStatus:item.accessStatus,extractionStatus:item.extractionStatus,reason:item.accessStatus==='http-error'?'http-'+item.httpStatus:item.accessReason||'no-relevant-static-links',coverageStatus:'partial',lastCheckedAt:item.checkedAt,followUp:'verify-official-sources-or-authorized-manual-import'}));
  const leadsFound=results.reduce((total,item)=>total+(item.leads||[]).length,0);
  fs.writeFileSync('intake/source-review.json',JSON.stringify({note:'Leads only: no opportunities or deadlines verified. HTTP success does not imply successful content extraction.',coverage:{totalSources:unique.length,registryCount,invalidOrDuplicate,batchIndex:stateful?null:batchIndex+1,batchCount,checked:results.length,unreviewed:unique.length-results.length,sourceSweepComplete:results.length===unique.length,scanMode:limit>=rotating.length?'full-catalog':(process.env.SOURCE_LIMIT?'diagnostic-rotation':'scheduled-rotation'),rotatingSourcesTotal:rotating.length,rotatingSelected:selected.length,dailySources:daily.map(s=>s.name),dailyExpected,dailySelected:dailyResults.length,dailyAccessible:dailyResults.filter(item=>item.accessStatus==='accessible').length,dailyFailures,blockedSources,httpFailures,networkFailures,coverageGaps,accessSummary,leadsFound,rotatingBatchSize:selected.length,prioritySources:daily.map(s=>s.name),limitations:'LinkedIn, JavaScript-rendered and paginated content may be inaccessible; HTTP success does not imply complete coverage'},results},null,2)+'\n');
  console.log('Sources inspected:',results.length,'of',unique.length,'batch',batchIndex+1,'of',batchCount);
  console.log('Coverage summary:',JSON.stringify({dailyExpected,dailySelected:dailyResults.length,dailyAccessible:dailyResults.filter(item=>item.accessStatus==='accessible').length,dailyFailures:dailyFailures.length,blockedSources:blockedSources.length,httpFailures:httpFailures.length,accessSummary,leadsFound}));
}
if(require.main===module)run().catch(e=>{console.error(e);process.exitCode=1});
module.exports={inspectSource};
