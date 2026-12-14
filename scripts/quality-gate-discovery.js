#!/usr/bin/env node
// Non-publishing quality report for live discovery, with catalog URL matching.
const fs=require('node:fs');
const {loadCatalogIndex,findCatalogMatch}=require('./public-catalog-index');
const catalog=loadCatalogIndex();
const queue=JSON.parse(fs.readFileSync(process.argv[2]||'intake/unified-discovery.json','utf8'));
const report={generatedAt:new Date().toISOString(),policy:'Candidates are never automatically approved or published.',counts:{total:0,catalogMatches:0,needsReview:0,genericNavigation:0},review:[]};
const topical=/(?:grant|fellowship|funding|award|scholarship|prize|tool|software|platform|dataset|database|data source|open data|visualization|visualisation|map|chart|research|bolsa|edital|financiamento|ferramenta|dados abertos)/i;
const generic=/^(?:home|about|contact|privacy|terms|newsletter|blog|login|sign in|sign up|register|subscribe|read more|learn more|share|follow|donate|next|previous|more)$/i;
for(const item of queue.candidates||[]){
 const matchInfo=findCatalogMatch(catalog,item);
 const renewal=item.catalogRenewalHint===true||matchInfo?.editionNeedsReview===true;
 const match=matchInfo&&!renewal;
 const nav=generic.test(String(item.title||'').trim());
 const classification=match?'catalog-match':nav?'generic-navigation':'needs-editorial-review';
 report.counts.total++;report.counts[match?'catalogMatches':nav?'genericNavigation':'needsReview']++;
 report.review.push({id:item.id,url:item.url,title:item.title,category:item.category||'uncategorized',origins:item.origins,providers:item.providers||[],resourceLinks:item.resourceLinks||[],sourceEvidence:String(item.sourceEvidence||'').slice(0,1200),verificationStatus:item.verificationStatus||null,classification,...(matchInfo?{catalogMatch:matchInfo.record,catalogMatchReason:matchInfo.reason}:{}),...(renewal?{catalogRenewalHint:true}:{}),...(item.catalogUrlAmbiguous===true?{catalogUrlAmbiguous:true}:{}),reviewPriority:classification!=='needs-editorial-review'?'excluded':topical.test(String(item.title||''))?'high':'normal',publicationReady:false});
}
report.summary={highPriority:report.review.filter(x=>x.reviewPriority==='high').length,normalPriority:report.review.filter(x=>x.reviewPriority==='normal').length,excludedFromReview:report.review.filter(x=>x.reviewPriority==='excluded').length,byOrigin:{}};
for(const item of report.review)for(const origin of item.origins||[]){const key=typeof origin==='string'?origin:String(origin.source||'unknown');report.summary.byOrigin[key]=(report.summary.byOrigin[key]||0)+1;}
fs.mkdirSync('intake',{recursive:true});
fs.writeFileSync('intake/discovery-quality.json',JSON.stringify(report,null,2)+'\n');
console.log(JSON.stringify(report.counts));
