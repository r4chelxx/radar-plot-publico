// Report partial outages, not only the complete absence of HTML.
function inspectionHealth(statusCounts={},inspected=0){
 const htmlFetched=statusCounts['html-fetched']||0;
 const failures=Math.max(0,inspected-htmlFetched);
 const successRate=inspected?Number((htmlFetched/inspected).toFixed(3)):null;
 const degraded=inspected>0&&(htmlFetched===0||successRate<0.5);
 const status=!inspected?'no-inspections':htmlFetched===0?'unavailable':degraded?'degraded':'healthy';
 return {htmlFetched,failures,successRate,degraded,status};
}
function inspectionBreakdown(results){
 const categories=['opportunities','tools','datasets','uncategorized'];
 const grouped=Object.fromEntries(categories.map(category=>[category,[]]));
 for(const row of results||[]){
  const label=row.recoveredCategory||row.category;
  grouped[Object.hasOwn(grouped,label)?label:'uncategorized'].push(row);
 }
 return Object.fromEntries(Object.entries(grouped).map(([category,rows])=>{
  const counts={};
  for(const row of rows)counts[row.pageStatus]=(counts[row.pageStatus]||0)+1;
  const catalogMatches=counts['catalog-match']||0;
  const inspected=rows.length-catalogMatches;
  return [category,{inspected,catalogMatches,...inspectionHealth(counts,inspected)}];
 }));
}
module.exports={inspectionHealth,inspectionBreakdown};
