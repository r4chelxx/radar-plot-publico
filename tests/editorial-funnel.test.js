const test=require('node:test'),assert=require('node:assert/strict');
const {editorialFunnel}=require('../scripts/editorial-funnel');
test('reports pending aging without treating missing dates as old',()=>{const r=editorialFunnel({candidates:[{status:'pending',firstSeen:'2026-09-01'},{status:'pending',firstSeen:'2026-10-20'},{status:'pending'}]},{approved:[]},{},new Date('2026-11-03T12:00:00Z'));assert.deepEqual(r.pendingAging,{olderThan14Days:2,olderThan30Days:1,missingFirstSeen:1});});
test('distinguishes pending leads, approved manifest and confirmed publications',()=>{
 const r=editorialFunnel({candidates:[{status:'pending',reviewPriority:'high'},{status:'pending'},{status:'published'}]},{approved:[{category:'opportunities'},{category:'tools'}]});
 assert.equal(r.pending,2);assert.equal(r.highPriorityPending,1);
 assert.equal(r.approvedManifestByCategory.opportunities,1);
 assert.equal(r.publicationConfirmedByThisReport,false);
});

test('reports current-run new leads without claiming persistence',()=>{const r=editorialFunnel({candidates:[{id:'old',status:'pending'}]},{approved:[]},{review:[{id:'old',classification:'needs-editorial-review'},{id:'new',classification:'needs-editorial-review'}]});assert.equal(r.currentRunNewCandidates,1);assert.equal(r.projectedQueueTotal,2);assert.equal(r.queueTotal,1);});

test('reports opportunity signals and pending backlog without approving them',()=>{const r=editorialFunnel({candidates:[{id:'a',status:'pending',title:'Journalism fellowship',providers:['Public feed'],firstSeen:'2026-10-01'},{id:'b',status:'rejected',title:'Grant',providers:['Public feed']}]},{approved:[]});assert.equal(r.opportunitySignalPending,1);assert.equal(r.oldestPendingFirstSeen,'2026-10-01');assert.deepEqual(r.pendingByProvider,[{provider:'Public feed',count:1}]);});

test('reports categorized backlog separately from keyword signals',()=>{const r=editorialFunnel({candidates:[{id:'1',status:'pending',category:'opportunities',title:'Open call'},{id:'2',status:'pending',category:'tools',title:'Grant tool'}]},{approved:[]});assert.equal(r.pendingByCategory.opportunities,1);assert.equal(r.pendingByCategory.tools,1);});

test('separates classified opportunities from uncategorized pending leads',()=>{const r=editorialFunnel({candidates:[{status:'pending',category:'opportunities'},{status:'pending',category:'uncategorized'},{status:'pending'},{status:'rejected',category:'uncategorized'}]},{approved:[]});assert.equal(r.classifiedOpportunityPending,1);assert.equal(r.unclassifiedPending,2);assert.equal(r.unclassifiedShare,66.7);});
test('legacy unknown categories remain explicit until reclassified',()=>{const r=editorialFunnel({candidates:[{id:'legacy',status:'pending',title:'Unclassified lead'}]},{approved:[]});assert.equal(r.pendingByCategory.unknown,1);});

test('counts new discoveries against the previous queue and measures subsequent inspection and persistence',()=>{
 const previousQueue={candidates:[{id:'known'}]};
 const queue={source:'radar-state',candidates:[{id:'known'},{id:'saved'}]};
 const review=['known','saved','saved','unsaved'].map(id=>({id,classification:'needs-editorial-review'}));
 const r=editorialFunnel(queue,{}, {review},new Date(),{
  previousQueue,inspection:{results:[{historicalId:'known'},{historicalId:'saved',id:'redirected'}]}
 });
 assert.equal(r.currentRunNewCandidates,2);
 assert.deepEqual(r.runProgress,{baselineAvailable:true,newFound:2,newInspected:1,newPersisted:1,inspectionAttempts:2});
 assert.equal(r.queueTotal,2);
 assert.equal(r.publicationConfirmedByThisReport,false);
});
test('a missing prior snapshot leaves discovery deltas unavailable',()=>{
 const r=editorialFunnel({source:'radar-state',candidates:[]},{},{review:[]},new Date(),{previousQueue:null});
 assert.equal(r.currentRunNewCandidates,null);
 assert.equal(r.runProgress.newPersisted,null);
});
