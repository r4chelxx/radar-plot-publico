// Deterministic inspection capacity that scales with persisted backlog pressure.
const {summarizeBacklog}=require('./backlog-health');
function auditCapacity(leads,now=new Date()){
 const m=summarizeBacklog(leads,now);
 const pressure=m.neverInspected+m.overdueRechecks;
 const limit=pressure>=250?600:pressure>=100?300:40;
 return {limit,pressure,metrics:m,policy:'pressure-scaled-backlog-capacity'};
}
module.exports={auditCapacity};
