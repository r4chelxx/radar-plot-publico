// Select an actionable editorial batch from the persistent historical state.
// Technical inspection is evidence only, never an editorial decision.
const fs=require('node:fs');
const {identity}=require('./lead-identity');
const state=JSON.parse(fs.readFileSync(process.argv[2]||'intake/lead-history-next.json','utf8'));
const review=JSON.parse(fs.readFileSync(process.argv[3]||'intake/editorial-review.json','utf8'));
const evidence=JSON.parse(fs.readFileSync('intake/lead-evidence.json','utf8'));
const byId=new Map((review.candidates||[]).map(x=>[x.id,x]));
const byEvidence=new Map((evidence.results||[]).flatMap(x=>{try{return [[x.historicalId||identity(x.url).id,x]]}catch{return []}}));
const limit=Math.min(100,Math.max(1,Number(process.env.EDITORIAL_BATCH_LIMIT||60)));
const leads=Object.entries(state.leads||{}).filter(([,x])=>x.classification==='needs-editorial-review'&&!['published','rejected','duplicate','archived'].includes(x.editorialStatus));
const categories=['opportunities','datasets','tools'];
const deadlineFor=([id])=>byEvidence.get(id)?.deadline||byId.get(id)?.deadline;
const isUrgent=row=>{
 const deadline=Date.parse(deadlineFor(row));
 return row[1].category==='opportunities'&&Number.isFinite(deadline)&&deadline>=Date.now()-86400000&&deadline<=Date.now()+7*86400000;
};
leads.sort((a,b)=>Number(isUrgent(b))-Number(isUrgent(a))||
 String(a[1].lastEditorialQueuedAt||'').localeCompare(String(b[1].lastEditorialQueuedAt||''))||
 Number(Boolean(b[1].lastInspectedAt))-Number(Boolean(a[1].lastInspectedAt))||
 Number(a[1].category!=='opportunities')-Number(b[1].category!=='opportunities')||
 String(a[1].lastInspectedAt||'').localeCompare(String(b[1].lastInspectedAt||''))||
 String(a[0]).localeCompare(String(b[0])));
const selected=new Map();
for (const row of leads.filter(isUrgent).slice(0,Math.ceil(limit/3))) selected.set(row[0],row);
for (const category of categories){
 const reserve=Math.min(limit-selected.size,Math.ceil(limit/6));
 for(const row of leads.filter(row=>row[1].category===category&&!selected.has(row[0])).slice(0,reserve)) selected.set(row[0],row);
}
for (const row of leads) {
 if(selected.size>=limit)break;
 if(categories.includes(row[1].category))selected.set(row[0],row);
}
const unknownLimit=Math.min(limit-selected.size,Math.ceil(limit/10));
for (const row of leads.filter(row=>!categories.includes(row[1].category)).slice(0,unknownLimit)) selected.set(row[0],row);
const candidates=[...selected.values()].map(([id,x])=>{
 const ev=byEvidence.get(id),r=byId.get(id);
 return {id,url:x.url,title:x.title,category:x.category,source:x.source,firstSeen:x.firstSeen,
 lastInspectedAt:x.lastInspectedAt||null,pageStatus:ev?.pageStatus||x.pageStatus||'not-inspected',
 pageTitle:ev?.pageTitle||r?.pageTitle||null,dateMentionsUnclassified:ev?.dateMentionsUnclassified||r?.dateMentionsUnclassified||[],
 editorialStatus:x.editorialStatus||'unverified',reviewedAt:x.reviewedAt||null,
 pendingChecks:r?.missing||['primarySourceVerified','duplicateReviewed','editorialApproval'],
 nextAction:'Verify official source, active deadline, eligibility, relevance and catalog duplicates; document decision in historical-decisions.json and approved-publications.json when applicable.'};
});
const queuedAt=new Date().toISOString();
for(const item of candidates){
 const lead=state.leads[item.id];
 if(lead){lead.lastEditorialQueuedAt=queuedAt;lead.editorialQueueCount=(lead.editorialQueueCount||0)+1}
}
fs.writeFileSync(process.argv[2]||'intake/lead-history-next.json',JSON.stringify(state,null,2)+'\n');
const counts={totalHistorical:Object.keys(state.leads||{}).length,needsEditorialReview:leads.length,
 technicalInspections:leads.filter(([,x])=>x.lastInspectedAt).length,
 editorialDecisions:Object.values(state.leads||{}).filter(x=>x.reviewedAt).length,
 batchSize:candidates.length};
const output={generatedAt:new Date().toISOString(),policy:'Technical inspection is not editorial approval. Human/assisted evidence review required.',counts,candidates};
fs.writeFileSync('intake/historical-editorial-batch.json',JSON.stringify(output,null,2)+'\n');
const md=['# Lote editorial histórico','',...Object.entries(counts).map(([k,v])=>'- '+k+': '+v),'',
...candidates.flatMap((x,i)=>[String(i+1)+'. **'+x.title+'** ('+x.category+')','   - '+x.url,'   - Inspeção: '+x.pageStatus+'; data: '+(x.lastInspectedAt||'não realizada'),'   - Decisão: '+x.editorialStatus,''])].join('\n');
fs.writeFileSync('intake/historical-editorial-batch.md',md+'\n');
console.log(JSON.stringify(counts));
