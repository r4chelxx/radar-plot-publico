const test=require('node:test'),assert=require('node:assert/strict');
const gmail=require('../scripts/discover-gmail-newsletters');
const linkedin=require('../scripts/discover-linkedin-indexed');
test('Gmail without OAuth secrets names missing Actions secrets without exposing values',async()=>{
 const r=await gmail.collect(undefined,{});
 assert.equal(r.leads.length,0);
 assert.equal(r.health[0].status,'unconfigured');
 for(const name of ['RADAR_GMAIL_CLIENT_ID','RADAR_GMAIL_CLIENT_SECRET','RADAR_GMAIL_REFRESH_TOKEN'])assert.match(r.health[0].reason,new RegExp(name));
});
test('Gmail trims copied whitespace and diagnoses an access token in the refresh-token field without exposing it',async()=>{
 let posted;
 await gmail.collect(async(url,options)=>{posted=options.body;return {ok:false,status:400,json:async()=>({error:'invalid_grant'})}},{RADAR_GMAIL_CLIENT_ID:' client \n',RADAR_GMAIL_CLIENT_SECRET:' secret \n',RADAR_GMAIL_REFRESH_TOKEN:' refresh \n'});
 assert.equal(posted.get('refresh_token'),'refresh');assert.equal(posted.get('client_id'),'client');
 const r=await gmail.collect(()=>{throw Error('should not call Google')},{RADAR_GMAIL_CLIENT_ID:'x',RADAR_GMAIL_CLIENT_SECRET:'y',RADAR_GMAIL_REFRESH_TOKEN:'ya29.private-value'});
 assert.equal(r.health[0].failureClass,'oauth-token-type');assert(!JSON.stringify(r).includes('private-value'));
});
test('Gmail with one missing OAuth secret reports only the missing secret name',async()=>{
 const r=await gmail.collect(undefined,{RADAR_GMAIL_CLIENT_ID:'present',RADAR_GMAIL_CLIENT_SECRET:'present'});
 assert.equal(r.health[0].status,'unconfigured');
 assert.equal(r.health[0].reason,'Missing GitHub Actions secret(s): RADAR_GMAIL_REFRESH_TOKEN');
 assert.doesNotMatch(r.health[0].reason,/present/);
});
test('Gmail invalid-client response identifies OAuth client configuration without exposing values',async()=>{
 const r=await gmail.collect(async()=>({ok:false,status:401,json:async()=>({error:'invalid_client',error_description:'must not be logged'})}),{
  RADAR_GMAIL_CLIENT_ID:'client-id-secret-value',
  RADAR_GMAIL_CLIENT_SECRET:'client-secret-value',
  RADAR_GMAIL_REFRESH_TOKEN:'refresh-token-secret-value'
 });
 assert.equal(r.health[0].status,'error');
 assert.equal(r.health[0].reason,'OAuth HTTP 401 invalid_client');
 assert.equal(r.health[0].errorCode,'invalid_client');
 assert.equal(r.health[0].failureClass,'oauth-client-configuration');
 assert.match(r.health[0].recommendedAction,/OAuth client ID\/secret pair/);
 assert.doesNotMatch(r.health[0].reason,/secret-value|must not be logged/);
});
test('Gmail invalid-grant response reports refresh-token failure distinctly',async()=>{
 const r=await gmail.collect(async()=>({ok:false,status:400,json:async()=>({error:'invalid_grant',error_description:'must not be logged'})}),{
  RADAR_GMAIL_CLIENT_ID:'client-id',
  RADAR_GMAIL_CLIENT_SECRET:'client-secret',
  RADAR_GMAIL_REFRESH_TOKEN:'refresh-token'
 });
 assert.equal(r.health[0].reason,'OAuth HTTP 400 invalid_grant');
 assert.equal(r.health[0].errorCode,'invalid_grant');
 assert.equal(r.health[0].failureClass,'oauth-refresh-token');
 assert.match(r.health[0].recommendedAction,/new refresh token/);
 assert.doesNotMatch(r.health[0].reason,/must not be logged/);
});
test('Gmail API disabled 403 identifies the Cloud API action without leaking response text',async()=>{
 const fetcher=async url=>String(url).includes('oauth2.googleapis.com')?{ok:true,json:async()=>({access_token:'test'})}:{ok:false,status:403,json:async()=>({error:{message:'PRIVATE RESPONSE DETAIL',errors:[{reason:'accessNotConfigured'}]}})};
 const r=await gmail.collect(fetcher,{RADAR_GMAIL_CLIENT_ID:'x',RADAR_GMAIL_CLIENT_SECRET:'y',RADAR_GMAIL_REFRESH_TOKEN:'z'});
 assert.equal(r.health[0].errorCode,'accessNotConfigured');
 assert.equal(r.health[0].failureClass,'gmail-api-disabled');
 assert.match(r.health[0].recommendedAction,/Enable Gmail API/);
 assert.doesNotMatch(JSON.stringify(r.health),/PRIVATE RESPONSE DETAIL/);
});
test('Gmail insufficient-scope 403 asks for read-only authorization',async()=>{
 const fetcher=async url=>String(url).includes('oauth2.googleapis.com')?{ok:true,json:async()=>({access_token:'test'})}:{ok:false,status:403,json:async()=>({error:{errors:[{reason:'insufficientPermissions'}]}})};
 const r=await gmail.collect(fetcher,{RADAR_GMAIL_CLIENT_ID:'x',RADAR_GMAIL_CLIENT_SECRET:'y',RADAR_GMAIL_REFRESH_TOKEN:'z'});
 assert.equal(r.health[0].failureClass,'gmail-oauth-scope');
 assert.match(r.health[0].recommendedAction,/gmail.readonly/);
});
test('Gmail metadata links are unverified candidates',()=>{const r=gmail.extract({subject:'Journalism grant applications',snippet:'Apply https://example.org/grant'});assert.equal(r.length,1);assert.equal(r[0].editorialStatus,'unverified')});
test('Gmail does not let newsletter context relabel unrelated anchored links',()=>{
 const body='<p>Grant opportunities for journalists this week.</p><a href="https://www.linkedin.com/company/example">Follow our page</a><a href="https://forms.gle/example">Survey</a><a href="https://example.org/fellowship">2027 Fellowship: apply now</a>';
 const results=gmail.extract({subject:'Journalism grants',body});
 assert.deepEqual(results.map(x=>x.url),['https://example.org/fellowship']);
});
test('Gmail still recognizes an unlinked official URL with nearby relevant text',()=>{
 const results=gmail.extract({subject:'Weekly digest',body:'Applications open: https://official.example/grant-2027'});
 assert.deepEqual(results.map(x=>x.url),['https://official.example/grant-2027']);
});
test('Gmail keeps hidden HTML button destinations and replays older parser checkpoints once',async()=>{
 const fs=require('node:fs'),os=require('node:os'),path=require('node:path'),crypto=require('node:crypto');
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'radar-gmail-html-')),cursor=path.join(dir,'cursor.json');let reads=0;
 const html='<p>Journalism grant</p><a href="https://official.example/fellowship">Apply now</a><a href="https://official.example/data.csv">Download dataset</a>';
 const fetcher=async url=>({ok:true,json:async()=>String(url).includes('oauth2.googleapis.com')?{access_token:'test'}:String(url).endsWith('/labels')?{labels:[{id:'L',name:'Radar PLOT.'}]}:String(url).includes('/messages?')?{messages:[{id:'a'}]}:(reads++,{payload:{headers:[{name:'Subject',value:'Weekly digest'}],body:{data:Buffer.from(html).toString('base64url')}},snippet:'New issue'})});
 const env={RADAR_GMAIL_CLIENT_ID:'x',RADAR_GMAIL_CLIENT_SECRET:'y',RADAR_GMAIL_REFRESH_TOKEN:'z',RADAR_GMAIL_CURSOR_FILE:cursor};
 try{
  fs.writeFileSync(cursor,JSON.stringify({complete:true,processedIdHashes:[crypto.createHash('sha256').update('a').digest('hex')]}));
  const first=await gmail.collect(fetcher,env);assert.equal(first.health[0].status,'ok');assert.equal(first.leads.length,2);assert.equal(reads,1);
  assert(first.leads.some(x=>x.url==='https://official.example/fellowship'));
  assert(!JSON.stringify(first).includes('<p>'));
  const saved=JSON.parse(fs.readFileSync(cursor));
  assert.equal(saved.extractionVersion,7);
  assert.equal(saved.processedIdHashesByVersion.legacy.length,1);
  assert.equal(saved.processedIdHashes.length,1);
  assert.equal(first.health[0].historicalCheckpointIds,1);
  await gmail.collect(fetcher,env);assert.equal(reads,1);
 }finally{fs.rmSync(dir,{recursive:true,force:true})}
});
test('Gmail finds data and funding links behind generic buttons without promoting unrelated anchors',()=>{
 const body=[
  '<h2>Base de dados de despesas municipais</h2><p>Consulte a série histórica. <a href="https://example.org/resource-1">Acesse</a></p>',
  '<h2>Oportunidades de bolsas para jornalismo</h2><p>Sinopse. <a href="https://example.org/resource-2">Leia mais</a></p>',
  '<h2>Política de privacidade</h2><p><a href="https://example.org/privacy">Política de privacidade</a></p>'
 ].join('\n');
 const leads=gmail.extract({subject:'Boletim',body});
 assert.deepEqual(leads.map(x=>[x.url,x.title]),[
  ['https://example.org/resource-1','Base de dados de despesas municipais'],
  ['https://example.org/resource-2','Oportunidades de bolsas para jornalismo']
 ]);
 assert(leads.every(x=>x.editorialStatus==='unverified'));
});

test('Gmail prefers direct destinations and meaningful titles over newsletter tracking and page assets',()=>{
 const body=[
  '** European Cross-Border Grants (https://example.org/calls/2027)',
  '[Investigative data visualization tool](https://example.org/project)',
  '<head><link href="https://fonts.googleapis.com/css?family=News"></head>',
  '<a href="https://us.list-manage.com/track/click?id=10">European Cross-Border Grants</a>',
  '<a href="https://link.mail.beehiiv.com/ss/c/id">Investigative tools</a>',
  '<h2>Jornalismo de dados e ferramentas</h2><a href="https://substack.com/redirect/example">Cancelar inscrição</a>'
 ].join('\n');
 assert.deepEqual(gmail.extract({subject:'Boletim',body}).map(x=>[x.title,x.url]),[
  ['Investigative data visualization tool','https://example.org/project'],
  ['European Cross-Border Grants','https://example.org/calls/2027']
 ]);
});

test('Indexed LinkedIn extraction rejects unrelated URLs',()=>{const xml='<item><title>Journalism grant fellowship</title><link>https://www.linkedin.com/posts/example-grant</link></item><item><title>Journalism grant</title><link>https://example.org/grant</link></item>';const r=linkedin.extract(xml);assert.equal(r.length,1);assert.equal(r[0].category,'opportunities')});

test('Gmail historical pagination advances and saves a bounded checkpoint',async()=>{
 const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'radar-gmail-'));
 const cursor=path.join(dir,'cursor.json');
 const calls=[];
 const fetcher=async(url)=>{
  calls.push(String(url));
  const payload=String(url).includes('oauth2.googleapis.com')?{access_token:'test'}:String(url).endsWith('/labels')?{labels:[{id:'L',name:'Radar PLOT.'}]}:String(url).includes('/messages?')?String(url).includes('pageToken=next')?{messages:[{id:'b'}]}:{messages:[{id:'a'}],nextPageToken:'next'}:{payload:{headers:[{name:'Subject',value:'Journalism grant'}]},snippet:'https://example.org/grant'};
  return {ok:true,json:async()=>payload};
 };
 try{
  const r=await gmail.collect(fetcher,{RADAR_GMAIL_CLIENT_ID:'x',RADAR_GMAIL_CLIENT_SECRET:'y',RADAR_GMAIL_REFRESH_TOKEN:'z',RADAR_GMAIL_CURSOR_FILE:cursor,RADAR_GMAIL_MAX_PAGES:'1'});
  assert.equal(r.health[0].scanned,1);assert.equal(r.health[0].coverageStatus,'partial');
  assert.equal(JSON.parse(fs.readFileSync(cursor)).pageToken,'next');
  const r2=await gmail.collect(fetcher,{RADAR_GMAIL_CLIENT_ID:'x',RADAR_GMAIL_CLIENT_SECRET:'y',RADAR_GMAIL_REFRESH_TOKEN:'z',RADAR_GMAIL_CURSOR_FILE:cursor,RADAR_GMAIL_MAX_PAGES:'1'});
  assert.equal(r2.health[0].coverageStatus,'complete');assert.equal(JSON.parse(fs.readFileSync(cursor)).processed,2);
  assert(calls.some(x=>x.includes('pageToken=next')));
 }finally{fs.rmSync(dir,{recursive:true,force:true})}
});

test('Gmail scans body even when subject and snippet omit funding keywords',async()=>{
 const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'radar-gmail-body-'));
 const fetcher=async url=>({ok:true,json:async()=>String(url).includes('oauth2.googleapis.com')?{access_token:'test'}:String(url).endsWith('/labels')?{labels:[{id:'L',name:'Radar PLOT.'}]}:String(url).includes('/messages?')?{messages:[{id:'a'}]}:{payload:{headers:[{name:'Subject',value:'Weekly digest'}],body:{data:Buffer.from('Journalism grant https://example.org/fellowship').toString('base64url')}},snippet:'New issue'}});
 try{const r=await gmail.collect(fetcher,{RADAR_GMAIL_CLIENT_ID:'x',RADAR_GMAIL_CLIENT_SECRET:'y',RADAR_GMAIL_REFRESH_TOKEN:'z',RADAR_GMAIL_CURSOR_FILE:path.join(dir,'cursor.json')});assert.equal(r.leads.length,1)}finally{fs.rmSync(dir,{recursive:true,force:true})}
});


test('Gmail checkpoint skips previously read message IDs without storing raw IDs',async()=>{
 const fs=require('node:fs'),os=require('node:os'),path=require('node:path'),crypto=require('node:crypto');
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'radar-gmail-idempotent-'));
 const cursor=path.join(dir,'cursor.json');
 let reads=0;
 const fetcher=async url=>({ok:true,json:async()=>{
  const u=String(url);
  if(u.includes('oauth2.googleapis.com'))return {access_token:'test'};
  if(u.endsWith('/labels'))return {labels:[{id:'L',name:'Radar PLOT.'}]};
  if(u.includes('/messages?'))return {messages:[{id:'known-message'}]};
  reads++;return {payload:{headers:[{name:'Subject',value:'Journalism grant'}]},snippet:'https://example.org/grant'};
 }});
 const env={RADAR_GMAIL_CLIENT_ID:'x',RADAR_GMAIL_CLIENT_SECRET:'y',RADAR_GMAIL_REFRESH_TOKEN:'z',RADAR_GMAIL_CURSOR_FILE:cursor};
 try{
  const a=await gmail.collect(fetcher,env);
  assert.equal(a.health[0].scanned,1);assert.equal(reads,1);
  const stored=JSON.parse(fs.readFileSync(cursor));
  assert.equal(stored.processed,1);
  assert.deepEqual(stored.processedIdHashes,[crypto.createHash('sha256').update('known-message').digest('hex')]);
  assert(!fs.readFileSync(cursor,'utf8').includes('known-message'));
  const b=await gmail.collect(fetcher,env);
  assert.equal(b.health[0].scanned,0);
  assert.equal(b.health[0].skippedAlready,1);
  assert.equal(b.leads.length,0);
  assert.equal(reads,1);
 }finally{fs.rmSync(dir,{recursive:true,force:true})}
});

const {assertGmailAvailable}=require('../scripts/require-gmail-health');
test('required Gmail source gate rejects missing OAuth coverage',()=>{
 assert.throws(()=>assertGmailAvailable({health:[{status:'unconfigured',reason:'OAuth read-only credentials not configured'}]}),/Required Gmail source unavailable: OAuth read-only credentials not configured/);
});
test('required Gmail source gate accepts a healthy partial backfill',()=>{
 const r=assertGmailAvailable({health:[{source:'Gmail Radar PLOT',status:'ok',scanned:30,items:4,coverageStatus:'partial'}]});
 assert.deepEqual(r,{source:'Gmail Radar PLOT',scanned:30,items:4,coverageStatus:'partial'});
});


test('Gmail retries transient per-user rate limits with exponential backoff',async()=>{
 const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'radar-gmail-retry-'));let listCalls=0;
 const fetcher=async url=>{
  if(String(url).includes('oauth2.googleapis.com'))return {ok:true,json:async()=>({access_token:'test'})};
  if(String(url).endsWith('/labels'))return {ok:true,json:async()=>({labels:[{id:'L',name:'Radar PLOT.'}]})};
  if(String(url).includes('/messages?')&&++listCalls===1)return {ok:false,status:403,json:async()=>({error:{errors:[{reason:'rateLimitExceeded'}]}})};
  if(String(url).includes('/messages?'))return {ok:true,json:async()=>({messages:[]})};
  throw Error('Unexpected message read');
 };
 try{
  const r=await gmail.collect(fetcher,{RADAR_GMAIL_CLIENT_ID:'x',RADAR_GMAIL_CLIENT_SECRET:'y',RADAR_GMAIL_REFRESH_TOKEN:'z',RADAR_GMAIL_CURSOR_FILE:path.join(dir,'cursor.json'),RADAR_GMAIL_RETRY_BASE_MS:'0'});
  assert.equal(r.health[0].status,'ok');assert.equal(listCalls,2);assert.equal(r.health[0].coverageStatus,'complete');
 }finally{fs.rmSync(dir,{recursive:true,force:true})}
});

test('Gmail quota errors preserve extracted leads and resume at the failed message',async()=>{
 const fs=require('node:fs'),os=require('node:os'),path=require('node:path'),crypto=require('node:crypto');
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'radar-gmail-partial-'));
 const cursor=path.join(dir,'cursor.json');
 const env={RADAR_GMAIL_CLIENT_ID:'x',RADAR_GMAIL_CLIENT_SECRET:'y',RADAR_GMAIL_REFRESH_TOKEN:'z',RADAR_GMAIL_CURSOR_FILE:cursor,RADAR_GMAIL_RETRY_BASE_MS:'0'};
 const reads=[];
 let throttled=true,failFirst=false;
 const fetcher=async url=>{
  const address=new URL(url);
  const ok=data=>({ok:true,json:async()=>data});
  if(address.hostname==='oauth2.googleapis.com')return ok({access_token:'test'});
  if(address.pathname.endsWith('/labels'))return ok({labels:[{id:'L',name:'Radar PLOT.'}]});
  if(address.pathname.endsWith('/messages'))return ok({messages:[{id:'first'},{id:'second'}]});
  const id=address.pathname.split('/').pop();
  reads.push(id);
  if(throttled&&(failFirst||id==='second'))return {
   ok:false,status:403,headers:new Headers({'Retry-After':'120'}),
   json:async()=>({error:{errors:[{reason:'rateLimitExceeded'}]}})
  };
  return ok({payload:{headers:[{name:'Subject',value:'Journalism grant'}]},snippet:'Journalism grant application https://example.org/'+id+'-grant'});
 };
 try{
  failFirst=true;
  const none=await gmail.collect(fetcher,env);
  assert.equal(none.health[0].status,'error');
  assert.equal(none.health[0].failureClass,'gmail-api-rate-limit');
  assert.equal(none.health[0].operation,'read-message');
  assert.equal(fs.existsSync(cursor),false);
  assert.deepEqual(reads.splice(0),['first']);

  failFirst=false;
  const partial=await gmail.collect(fetcher,env);
  assert.deepEqual(reads.splice(0),['first','second']);
  assert.deepEqual(partial.leads.map(lead=>lead.url),['https://example.org/first-grant']);
  assert.equal(partial.health[0].status,'ok');
  assert.equal(partial.health[0].coverageStatus,'partial');
  const saved=JSON.parse(fs.readFileSync(cursor));
  assert.equal(saved.complete,false);
  assert.deepEqual(saved.processedIdHashes,[crypto.createHash('sha256').update('first').digest('hex')]);

  throttled=false;
  const resumed=await gmail.collect(fetcher,env);
  assert.deepEqual(reads,['second']);
  assert.deepEqual(resumed.leads.map(lead=>lead.url),['https://example.org/second-grant']);
  assert.equal(resumed.health[0].coverageStatus,'complete');
 }finally{fs.rmSync(dir,{recursive:true,force:true})}
});

test('Gmail resets a legacy exhausted checkpoint instead of reusing its stale page token',async()=>{
 const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'radar-gmail-legacy-')),cursor=path.join(dir,'cursor.json');
 fs.writeFileSync(cursor,JSON.stringify({schemaVersion:2,labelName:'Radar PLOT.',pageToken:'expired-token',processedIdHashes:[],paginationExhausted:true,incrementalFollowupRequired:true}));
 const pageTokens=[];
 const fetcher=async url=>{
  const u=String(url);
  if(u.includes('oauth2.googleapis.com'))return {ok:true,json:async()=>({access_token:'test'})};
  if(u.endsWith('/labels'))return {ok:true,json:async()=>({labels:[{id:'L',name:'Radar PLOT.'}]})};
  if(u.includes('/messages?')){
   const pageToken=new URL(u).searchParams.get('pageToken');
   pageTokens.push(pageToken);
   assert.notEqual(pageToken,'expired-token');
   return {ok:true,json:async()=>pageToken?{messages:[]}:{messages:[],nextPageToken:'current-token'}};
  }
  throw Error('Unexpected message read');
 };
 try{
  const env={RADAR_GMAIL_CLIENT_ID:'x',RADAR_GMAIL_CLIENT_SECRET:'y',RADAR_GMAIL_REFRESH_TOKEN:'z',RADAR_GMAIL_CURSOR_FILE:cursor,RADAR_GMAIL_MAX_PAGES:'1'};
  const r=await gmail.collect(fetcher,env);
  assert.equal(r.health[0].status,'ok');
  assert.equal(r.health[0].cursorReset,'stale-or-legacy-checkpoint');
  assert.equal(r.health[0].coverageStatus,'partial');
  const resumed=await gmail.collect(fetcher,env);
  assert.equal(resumed.health[0].cursorReset,null);
  assert.equal(resumed.health[0].coverageStatus,'complete');
  assert.deepEqual(pageTokens,[null,null,'current-token']);
 }finally{fs.rmSync(dir,{recursive:true,force:true})}
});

test('Gmail unwraps opportunity links in Substack emails and names the item from its section heading',async()=>{
 const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'radar-gmail-substack-'));
 const wrapper='https://substack.com/redirect/61f5262b-094d-4971-a261-7975ef6aa63d?j=test';
 const body=['FASPE abre inscrições para bolsa de ética jornalística na Alemanha e na Polônia','A organização abriu candidaturas para jornalistas. Inscrições até 3 de janeiro de 2027. Aplique aqui: '+wrapper].join(String.fromCharCode(10));
 const fetcher=async(url,options={})=>{
  const u=String(url);
  if(u.includes('oauth2.googleapis.com'))return {ok:true,json:async()=>({access_token:'test'})};
  if(u.endsWith('/labels'))return {ok:true,json:async()=>({labels:[{id:'L',name:'Radar PLOT.'}]})};
  if(u.includes('/messages?'))return {ok:true,json:async()=>({messages:[{id:'newsletter-1'}]})};
  if(u.includes('/messages/newsletter-1?format=full'))return {ok:true,json:async()=>({payload:{headers:[{name:'Subject',value:'Newsletter semanal'}],body:{data:Buffer.from(body).toString('base64url')}},snippet:'Resumo semanal'})};
  if(u===wrapper){assert.equal(options.redirect,'manual');return {status:302,headers:{get:name=>name.toLowerCase()==='location'?'https://www.faspe-ethics.org/how-to-apply/':null}}}
  throw Error('Unexpected URL '+u);
 };
 try{
  const r=await gmail.collect(fetcher,{RADAR_GMAIL_CLIENT_ID:'x',RADAR_GMAIL_CLIENT_SECRET:'y',RADAR_GMAIL_REFRESH_TOKEN:'z',RADAR_GMAIL_CURSOR_FILE:path.join(dir,'cursor.json')});
  assert.equal(r.health[0].status,'ok');
  assert.equal(r.leads.length,1);
  assert.equal(r.leads[0].url,'https://www.faspe-ethics.org/how-to-apply');
  assert.match(r.leads[0].title,/FASPE abre inscri/);
  assert.equal(r.leads[0].editorialStatus,'unverified');
  assert.equal(JSON.parse(fs.readFileSync(path.join(dir,'cursor.json'))).extractionVersion,7);
 }finally{fs.rmSync(dir,{recursive:true,force:true})}
});

test('Gmail preflight separates OAuth rejection from API access without reading mail',async()=>{
 const {probeGmail}=require('../scripts/discover-gmail-newsletters');
 const env={RADAR_GMAIL_CLIENT_ID:'client',RADAR_GMAIL_CLIENT_SECRET:'secret',RADAR_GMAIL_REFRESH_TOKEN:'refresh'};
 const rejected=await probeGmail(async()=>({ok:false,status:401,json:async()=>({error:'invalid_client'})}),env);
 assert.deepEqual(rejected,{status:'error',stage:'oauth',reason:'invalid_client'});
 const calls=[];
 const result=await probeGmail(async url=>{
  calls.push(url);
  return {ok:true,json:async()=>url.includes('oauth2')?{access_token:'test-token'}:{labels:[{name:'Radar PLOT.'}]}};
 },env);
 assert.deepEqual(result,{status:'ok',stage:'gmail-label'});
 assert.deepEqual(calls,['https://oauth2.googleapis.com/token','https://gmail.googleapis.com/gmail/v1/users/me/labels']);
});

test('Gmail resumes a budget-limited page and preserves leads around deleted messages',async()=>{
 const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'radar-gmail-budget-')),cursor=path.join(dir,'cursor.json');
 const attempts=[];
 const fetcher=async url=>{
  const u=new URL(url);
  if(u.hostname==='oauth2.googleapis.com')return {ok:true,json:async()=>({access_token:'mock'})};
  if(u.pathname.endsWith('/labels'))return {ok:true,json:async()=>({labels:[{id:'L',name:'Radar PLOT.'}]})};
  if(u.pathname.endsWith('/messages'))return {ok:true,json:async()=>({messages:[{id:'one'},{id:'deleted'},{id:'two'}]})};
  const id=u.pathname.split('/').at(-1);attempts.push(id);
  if(id==='deleted')return {ok:false,status:404,json:async()=>({error:{status:'NOT_FOUND'}})};
  return {ok:true,json:async()=>({payload:{body:{data:Buffer.from('<a href="https://example.org/'+id+'">Applications open for a reporting fellowship</a>').toString('base64url')}}})};
 };
 try{
  const env={RADAR_GMAIL_CLIENT_ID:'x',RADAR_GMAIL_CLIENT_SECRET:'y',RADAR_GMAIL_REFRESH_TOKEN:'z',RADAR_GMAIL_CURSOR_FILE:cursor,RADAR_GMAIL_MAX_MESSAGE_READS:'2'};
  const first=await gmail.collect(fetcher,env);
  assert.equal(first.health[0].budgetReached,true);
  assert.equal(first.health[0].coverageStatus,'partial');
  assert.equal(first.health[0].missingMessages,1);
  assert.deepEqual(first.leads.map(x=>x.url),['https://example.org/one']);
  const second=await gmail.collect(fetcher,env);
  assert.equal(second.health[0].coverageStatus,'complete');
  assert.deepEqual(second.leads.map(x=>x.url),['https://example.org/two']);
  assert.deepEqual(attempts,['one','deleted','two']);
 }finally{fs.rmSync(dir,{recursive:true,force:true})}
});

test('Gmail reads the end of large HTML bodies and separately stored text MIME parts',async()=>{
 const id='edition';
 const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'radar-gmail-full-'));
 const cursor=path.join(dir,'cursor.json'),requests=[];
 const encode=body=>Buffer.from(body).toString('base64url');
 const fetcher=async url=>{
  const u=new URL(url);requests.push(u.pathname);
  let result;
  if(u.hostname==='oauth2.googleapis.com')result={access_token:'token'};
  else if(u.pathname.endsWith('/labels'))result={labels:[{id:'label',name:'Radar PLOT.'}]};
  else if(u.pathname.endsWith('/messages'))result={messages:[{id}]};
  else if(u.pathname.endsWith('/attachments/text-body'))result={data:encode('Reporting fellowship applications open: <https://publisher.example/call>')};
  else result={snippet:'https://snippet.example/funding-not-in-body',payload:{mimeType:'multipart/alternative',parts:[
   {mimeType:'text/plain',body:{attachmentId:'text-body',size:90}},
   {mimeType:'text/html',body:{data:encode('x'.repeat(110000)+'<h2>Base de dados municipal</h2><p><a href=https://provider.example/series>Acesse</a></p>')}},
   {mimeType:'application/pdf',body:{attachmentId:'nontext-file',size:500}}
  ]}};
  return {ok:true,json:async()=>result};
 };
 try{
  const result=await gmail.collect(fetcher,{RADAR_GMAIL_CLIENT_ID:'x',RADAR_GMAIL_CLIENT_SECRET:'y',RADAR_GMAIL_REFRESH_TOKEN:'z',RADAR_GMAIL_CURSOR_FILE:cursor});
  assert.deepEqual(result.leads.map(x=>x.url),['https://provider.example/series','https://publisher.example/call']);
  assert.equal(result.health[0].fullBodiesRead,1);
  assert.equal(result.health[0].snippetOnly,0);
  assert(!requests.some(p=>p.endsWith('/nontext-file')));
  assert.doesNotMatch(fs.readFileSync(cursor,'utf8'),/text-body|Reporting fellowship/);
 }finally{fs.rmSync(dir,{recursive:true,force:true})}
});
