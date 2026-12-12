#!/usr/bin/env node
// Read-only Gmail newsletter discovery. Never persist email bodies or credentials.
const fs=require('node:fs'),crypto=require('node:crypto');
const {canonical}=require('./lead-identity');
const {classifyLead}=require('./lead-category');
const {decodeEntities}=require('./editorial-text');
const label=process.env.RADAR_GMAIL_LABEL||'Radar PLOT.';
const extractionVersion=7;
const relevant=/(?:apply|application|grant|fellowship|funding|scholarship|award|prize|contest|competition|dataset|database|data portal|open data|tool|platform|software|library|framework|api|download|call for|opportunit(?:y|ies)|oportunidade(?:s)?|inscri[cç][aã]o|edital|bolsa|financiamento|pr[eê]mio|concurso|dados abertos|base de dados|ferramenta|plataforma|baixar)/i;
const ignoredAnchor=/^(?:unsubscribe|manage preferences|update your preferences|view in browser|view email in browser|survey(?: link)?|feedback|follow (?:us|our page)|cancelar inscri[cç][aã]o|gerenciar prefer[eê]ncias|ver no navegador)\b/i;
const genericAnchor=/^(?:here|click here|read more|learn more|see more|view|link|open link|aqui|clique aqui|saiba mais|leia mais|acesse|veja mais)[.!…]?$/i;
const opportunityHeading=/(?:grant|fellowship|scholarship|award|prize|pr[eê]mio|bolsa|edital|financiamento|call for|opportunit|resid[eê]ncia)/i;
function textOnly(s){
 return decodeEntities(String(s||'').replace(/<(head|script|style|noscript)\b[^>]*>[\s\S]*?<\/\1\s*>/gi,' ')
  .replace(/<br\b[^>]*>|<\/(?:p|div|li|tr|h[1-6])\s*>/gi,'\n')
  .replace(/<[^>]*>/g,' '))
  .replace(/[ \t]+/g,' ').replace(/ *\n */g,'\n').trim();
}
function nearbyHeading(source,index,fallback=''){
 const before=String(source||'').slice(Math.max(0,index-5000),index);
 const tagged=[...before.matchAll(/<h[1-6]\b[^>]*>([\s\S]*?)<\/h[1-6]\s*>/gi)];
 if(tagged.length){const heading=textOnly(tagged[tagged.length-1][1]);if(heading.length>=8&&heading.length<=220)return heading}
 const lines=textOnly(before).split(/\r?\n/).map(x=>x.trim()).filter(Boolean);
 for(let i=lines.length-1;i>=0;i--){const line=lines[i].replace(/https?:\/\/\S+/gi,'').trim();if(line.length>=12&&line.length<=220&&opportunityHeading.test(line))return line}
 const clean=textOnly(fallback).replace(/https?:\/\/\S+/gi,' ').replace(/\s+/g,' ').trim();
 return clean.length>=12?clean.slice(0,220):'';
}
function isSubstackRedirect(raw){
 try{const u=new URL(raw);return u.protocol==='https:'&&u.hostname==='substack.com'&&/^\/redirect\//.test(u.pathname)}catch{return false}
}
async function resolveSubstackRedirect(raw,fetcher=fetch){
 if(!isSubstackRedirect(raw))return null;
 let current=new URL(raw);const seen=new Set();
 for(let attempt=0;attempt<4;attempt++){
  const key=current.toString();if(seen.has(key))return null;seen.add(key);
  const response=await fetcher(key,{redirect:'manual',signal:AbortSignal.timeout(3500),headers:{'user-agent':'RadarPLOT-Gmail-link-resolver/1.0'}});
  if(![301,302,303,307,308].includes(Number(response.status)))return null;
  const location=response.headers?.get?.('location');if(!location)return null;
  let next;try{next=new URL(location,current)}catch{return null}
  if(next.protocol!=='https:')return null;
  if(next.hostname==='substack.com'&&/^\/redirect\//.test(next.pathname)){current=next;continue}
  return canonical(next.toString());
 }
 return null;
}
function extract(message){
 const body=String(message.body||'');
 const subject=String(message.subject||'');
 const contextText=body||String(message.snippet||'');
 const ignoredDestination=/\/(?:privacy(?:-policy)?|unsubscribe|preferences|terms(?:-of-service)?|contact|donate|about)(?:\/|$)/i;
 const obviousNoise=/(?:beehiiv\.com\/cdn-cgi|\.(?:png|jpe?g|gif|webp|svg)(?:[?#]|$)|(?:twitter|x|facebook|instagram|linkedin|whatsapp|tiktok|reddit|pinterest)\.com\/|(?:threads\.net|youtu\.be|youtube\.com|t\.me)\/)/i;
 const candidates=[];
 const anchors=[...body.matchAll(/<a\b[^>]*href\s*=\s*(?:["'](https?:\/\/[^"']+)["']|(https?:\/\/[^\s>]+))[^>]*>([\s\S]*?)<\/a>/gi)];
 const anchorUrls=new Set();
 for(const match of anchors){
  const raw=decodeEntities(match[1]||match[2]);
  const fallback=textOnly(match[3]);
  if(ignoredAnchor.test(fallback))continue;
  const wrapped=isSubstackRedirect(raw);
  const generic=genericAnchor.test(fallback);
  const heading=nearbyHeading(body,match.index);
  const before=body.slice(Math.max(0,match.index-500),match.index).split(/<\/(?:p|li|h[1-6])\s*>/i).at(-1);
  const after=body.slice(match.index+match[0].length,match.index+match[0].length+380).split(/<\/?(?:p|li|h[1-6])\b/i)[0];
  const context=[heading,textOnly(before),fallback,textOnly(after)].filter(Boolean).join(' ');
  candidates.push({raw,context,title:(wrapped||generic)&&heading?heading:fallback});
  if(fallback)try{anchorUrls.add(canonical(raw))}catch{}
 }
 // Retain only contextually relevant links; resolve Substack tracking wrappers
 // before handing candidate URLs to the evidence gate.
 const plainText=message.mimeType==='text/plain'?contextText:textOnly(contextText.replace(/<a\b[^>]*>[\s\S]*?<\/a>/gi,' ').replace(/<(https?:\/\/[^<>\s]+)>/gi,' $1 '));
 const markdown=/\[([^\]\r\n]{1,220})\]\(\s*(https?:\/\/[^\s<>)]+)\s*\)/gi;
 for(const match of plainText.matchAll(markdown)){
  if(!ignoredAnchor.test(match[1]))candidates.push({raw:match[2],title:match[1],context:match[1]});
 }
 const unlabelled=plainText.replace(markdown,' ');
 for(const match of unlabelled.matchAll(/https?:\/\/[^\s<>"')]+/g)){

  let url;try{url=canonical(match[0])}catch{continue}
  if(anchorUrls.has(url))continue;
  const context=unlabelled.slice(Math.max(0,match.index-1200),match.index+260);
  const previous=unlabelled.slice(0,match.index);
  const inline=previous.slice(previous.lastIndexOf('\n')+1).replace(/^\W+|\W+$/g,'').trim();
  if(ignoredAnchor.test(inline))continue;
  const namedLink=/\(\s*$/.test(previous)&&inline.length>=8&&inline.length<=140;
  const title=namedLink?inline:nearbyHeading(unlabelled,match.index,context)||subject;
  candidates.push({raw:match[0],context,title});
 }
 const seen=new Set();
 return candidates.filter(item=>{
  let url;try{url=canonical(item.raw)}catch{return false}
  const host=new URL(url).hostname;
  if(/(?:^|\.)list-manage\.com$|^(?:link\.mail\.beehiiv\.com|email\.beehiivstatus\.com|fonts\.googleapis\.com|fonts\.gstatic\.com|mailchi\.mp)$/i.test(host))return false;
  if(!/^https:\/\//.test(url)||(!isSubstackRedirect(url)&&obviousNoise.test(url))||ignoredDestination.test(new URL(url).pathname)||seen.has(url))return false;
  const isEditorialPath=/\/(?:news|article|articles|story|stories|magazine|podcast|podcasts|newsletter|press)\//i.test(new URL(url).pathname);
  if(isEditorialPath&&!/(?:call for (?:applications?|entries)|applications? (?:are )?(?:open|close)|opens? applications|apply by|inscri[cç][oõ]es|edital|chamada|dataset|open data|base de dados|dados abertos|launch(?:es|ed)? (?:an? )?(?:new )?(?:tool|software|platform)|repo(?:sitory|sitório))/i.test(item.title+' '+new URL(url).pathname.replace(/[-_]/g,' ')))return false;
  if(!relevant.test(item.context)&&!relevant.test(url))return false;
  seen.add(url);return true;
 }).map(item=>({url:canonical(item.raw),...(isSubstackRedirect(item.raw)?{redirectUrl:new URL(item.raw).toString()}:{}),title:(item.title||subject||'Newsletter candidate').slice(0,220),category:classifyLead({title:item.title,url:canonical(item.raw)}),sourceName:'Gmail Radar PLOT newsletter',editorialStatus:'unverified'}));
}
// Gmail can place an inline text part in a separate attachment resource even
// when it appears as regular body text in the message UI.
async function readNewsletterParts(payload,readPart){
 const parts=[];
 let missingTextParts=0;
 async function walk(part){
  if(!part)return;
  const mimeType=part.mimeType?.split(';')[0].toLowerCase();
  const body=part.body||{};
  if(!mimeType||mimeType==='text/plain'||mimeType==='text/html'){
   let data=body.data;
   if(!data&&body.attachmentId){
    try{data=(await readPart(body.attachmentId)).data;}
    catch(error){if(![404,410].includes(error.gmailApiStatus))throw error;}
   }
   if(!data&&(body.attachmentId||body.size>0))missingTextParts++;
   if(data){
    const contentType=(part.headers||[]).find(item=>item.name?.toLowerCase()==='content-type')?.value||'';
    const charset=/\bcharset\s*=\s*["']?([\w-]+)/i.exec(contentType)?.[1]||'utf-8';
    let decoder;try{decoder=new TextDecoder(charset);}catch{decoder=new TextDecoder();}
    parts.push({mimeType,body:decoder.decode(Buffer.from(data,'base64url'))});
   }
  }
  for(const child of part.parts||[])await walk(child);
 }
 await walk(payload);
 // Structured labels and the primary HTML layout take precedence over a
 // duplicate link rendered in the plain-text alternative.
 parts.sort((a,b)=>(a.mimeType==='text/html'?0:1)-(b.mimeType==='text/html'?0:1));
 return {parts,missingTextParts};
}

const isGmailRateLimit=(status,reason)=>status===429||(status===403&&/^(?:rateLimitExceeded|userRateLimitExceeded)$/i.test(reason));
const isGmailTemporaryFailure=(status,reason)=>status===408||status>=500||(status===403&&/^backendError$/i.test(reason));
const credentialKeys=['RADAR_GMAIL_CLIENT_ID','RADAR_GMAIL_CLIENT_SECRET','RADAR_GMAIL_REFRESH_TOKEN'];
async function refreshAccessToken(fetcher,id,secret,refresh){
  const tokenResponse=await fetcher('https://oauth2.googleapis.com/token',{method:'POST',headers:{'content-type':'application/x-www-form-urlencoded'},signal:AbortSignal.timeout(12000),body:new URLSearchParams({client_id:id,client_secret:secret,refresh_token:refresh,grant_type:'refresh_token'})});
  if(!tokenResponse.ok){const oauthError=await tokenResponse.json().catch(()=>({}));const code=String(oauthError.error||'unknown').replace(/[^a-z0-9_-]/gi,'').slice(0,50);const failure=Error('OAuth HTTP '+tokenResponse.status+' '+code);failure.oauthStatus=tokenResponse.status;failure.oauthCode=code;throw failure;}
  const token=(await tokenResponse.json()).access_token;
  if(!token)throw Error('Missing access token');
 return token;
}
async function probeGmail(fetcher=fetch,env=process.env){
 const values=credentialKeys.map(key=>String(env[key]||'').trim());
 const missing=credentialKeys.filter((_,i)=>!values[i]);
 if(missing.length)return {status:'unconfigured',stage:'oauth',missing};
 if(/^ya29\./.test(values[2]))return {status:'error',stage:'oauth',reason:'access-token-in-refresh-secret'};
 let token;
 try{token=await refreshAccessToken(fetcher,...values);}
 catch(error){return {status:'error',stage:'oauth',reason:error.oauthCode||'token-request-failed'};}
 try{
  const result=await fetcher('https://gmail.googleapis.com/gmail/v1/users/me/labels',{
   signal:AbortSignal.timeout(12000),headers:{authorization:'Bearer '+token}
  });
  if(!result.ok)return {status:'error',stage:'gmail-api',httpStatus:result.status};
  const body=await result.json();
  if(!Array.isArray(body.labels))return {status:'error',stage:'gmail-api',reason:'invalid-label-response'};
  const expected=env.RADAR_GMAIL_LABEL||'Radar PLOT.';
  return body.labels.some(item=>item.name===expected)?{status:'ok',stage:'gmail-label'}:{status:'error',stage:'gmail-label',reason:'label-not-found'};
 }catch{return {status:'error',stage:'gmail-api',reason:'request-failed'};}
}
async function collect(fetcher=fetch,env=process.env){
 const health={source:'Gmail Radar PLOT',status:'unconfigured',items:0,coverageStatus:'unavailable'};
 const [id,secret,refresh]=credentialKeys.map(key=>String(env[key]||'').trim());
 const missing=[['RADAR_GMAIL_CLIENT_ID',id],['RADAR_GMAIL_CLIENT_SECRET',secret],['RADAR_GMAIL_REFRESH_TOKEN',refresh]].filter(([,value])=>!String(value||'').trim()).map(([name])=>name);
 if(missing.length)return {source:'gmail',leads:[],health:[{...health,reason:'Missing GitHub Actions secret(s): '+missing.join(', ')}]};
 if(/^ya29\./.test(refresh))return {source:'gmail',leads:[],health:[{...health,status:'error',reason:'The refresh-token secret contains an access token, which cannot renew Gmail access.',failureClass:'oauth-token-type',errorCode:'access-token-in-refresh-secret'}]};
 try{
  const token=await refreshAccessToken(fetcher,id,secret,refresh);
  const retryBaseMs=Math.min(5000,Math.max(0,Number(env.RADAR_GMAIL_RETRY_BASE_MS||1000)));
  const api=async path=>{
   const operation=path==='labels'?'list-labels':path.startsWith('messages?')?'list-messages':path.includes('/attachments/')?'read-text-part':'read-message';
   for(let attempt=0;attempt<5;attempt++){
    let retryDeferred=false;
    let r;
    try{r=await fetcher('https://gmail.googleapis.com/gmail/v1/users/me/'+path,{signal:AbortSignal.timeout(12000),headers:{authorization:'Bearer '+token}});}
    catch(error){
     if(!['AbortError','TimeoutError','TypeError'].includes(error.name))throw error;
     r={ok:false,status:error.name==='TypeError'?503:408,json:async()=>({error:{status:'transportError'}})};
    }
    if(r.ok)return r.json();
    const payload=await r.json().catch(()=>({}));
    const raw=payload.error?.errors?.[0]?.reason||payload.error?.status||payload.error?.message||'unknown';
    const reason=String(raw).replace(/[^a-z0-9_-]/gi,'').slice(0,60)||'unknown';
    const retryable=isGmailRateLimit(r.status,reason)||isGmailTemporaryFailure(r.status,reason);
    if(retryable&&attempt<4){
     const retryAfter=r.headers?.get?.('retry-after');
     const serverDelay=retryAfter==null?NaN:/^\d+$/.test(retryAfter)?Number(retryAfter)*1000:Date.parse(retryAfter)-Date.now();
     const delay=Math.max(Math.min(30000,retryBaseMs*2**attempt),Number.isFinite(serverDelay)?serverDelay:0);
     if(delay<=30000){
      if(delay>0)await new Promise(resolve=>setTimeout(resolve,delay));
      continue;
     }
     retryDeferred=true;
    }
    const failure=Error('Gmail API HTTP '+r.status+' '+reason);failure.gmailApiStatus=r.status;failure.gmailApiReason=reason;failure.gmailOperation=operation;failure.retryDeferred=retryDeferred;throw failure;
   }
  };
  // Label listing can itself hit Gmail's per-user quota. Fall back to Gmail's
  // native label search so a quota response does not disable the entire collector.
  let found=null;
  let labelQuery=null;
  try{
   const labels=await api('labels');
   found=(labels.labels||[]).find(x=>x.name===label);
   if(!found)throw Error('Gmail label not found');
  }catch(e){
   if(e.gmailApiStatus===403&&isGmailRateLimit(e.gmailApiStatus,e.gmailApiReason)&&!e.retryDeferred){
    labelQuery='label:"'+label.replace(/\\/g,'\\\\').replace(/"/g,'\\"')+'"';
   }else throw e;
  }
  // Page through the label rather than silently truncating to the last seven days.
  // A checkpoint only advances with candidates returned to the workflow.
  const cursorFile=env.RADAR_GMAIL_CURSOR_FILE||'intake/gmail-backfill-cursor.json';
  let cursor={pageToken:'',processed:0};
  try{cursor=JSON.parse(fs.readFileSync(cursorFile,'utf8'))}catch{}
  const maxPages=Math.min(20,Math.max(1,Number(env.RADAR_GMAIL_MAX_PAGES||3)));
  const pageSize=Math.min(50,Math.max(10,Number(env.RADAR_GMAIL_PAGE_SIZE||50)));
  const configuredReads=Number(env.RADAR_GMAIL_MAX_MESSAGE_READS||90);
  const maxMessageReads=Number.isFinite(configuredReads)?Math.max(1,Math.min(200,Math.floor(configuredReads))):90;
  const saveCursor=(pageToken,processedIdHashes,complete)=>{fs.mkdirSync(require('node:path').dirname(cursorFile),{recursive:true});fs.writeFileSync(cursorFile,JSON.stringify({...cursor,pageToken,processed:processedIdHashes.length,processedIdHashes,updatedAt:new Date().toISOString(),complete},null,2)+'\n')};
  // Gmail page tokens expire. Older Radar checkpoints also recorded a completed
  // historical pass while leaving a stale token and incrementalFollowupRequired.
  // Resume those checkpoints from the newest page; message hashes still prevent
  // duplicate reads. A changed label must also start from the newest page.
  const legacyExhausted=cursor.paginationExhausted===true||cursor.incrementalFollowupRequired===true;
  const labelChanged=cursor.labelName&&cursor.labelName!==label;
  const parserChanged=cursor.extractionVersion!==extractionVersion;
  const resetCheckpoint=Boolean(legacyExhausted||labelChanged||parserChanged);
  // Persist the migrated cursor without the retired flags so the next run uses its new page token.
  delete cursor.paginationExhausted;
  delete cursor.incrementalFollowupRequired;
  if(parserChanged||labelChanged){
   const historical=cursor.processedIdHashesByVersion||{};
   const previousVersion=String(cursor.extractionVersion??'legacy');
   if(Array.isArray(cursor.processedIdHashes)&&cursor.processedIdHashes.length){
    historical[previousVersion]=[...new Set([...(historical[previousVersion]||[]),...cursor.processedIdHashes])];
   }
   cursor={...cursor,pageToken:'',processedIdHashes:historical[String(extractionVersion)]||[],processedIdHashesByVersion:historical,extractionVersion,labelName:label};
  }
  const leads=[],seen=new Set(),processedIds=new Set(cursor.processedIdHashes||[]);let scanned=0,skippedAlready=0,pages=0,nextToken=(cursor.complete||resetCheckpoint)?'':(cursor.pageToken||'');
  let stalled=null,readAttempts=0,missingMessages=0,budgetReached=false;
  let freshScanned=0,tokenExpired=false,fullBodiesRead=0,snippetOnly=0,missingTextParts=0;
  const pageQuery=(size,pageToken='')=>{
   const params=new URLSearchParams({maxResults:String(size)});
   if(found)params.set('labelIds',found.id);else params.set('q',labelQuery);
   if(pageToken)params.set('pageToken',pageToken);
   return api('messages?'+params);
  };
  async function processMessages(messages){
   for(const m of messages||[]){
     const messageHash=crypto.createHash('sha256').update(m.id).digest('hex');
     if(processedIds.has(messageHash)){skippedAlready++;continue;}
     if(readAttempts>=maxMessageReads){budgetReached=true;return;}
     readAttempts++;
     let item;
     try{item=await api('messages/'+encodeURIComponent(m.id)+'?format=full');}
     catch(error){
      if(![404,410].includes(error.gmailApiStatus))throw error;
      processedIds.add(messageHash);
      missingMessages++;
      continue;
     }
     const subject=(item.payload?.headers||[]).find(x=>x.name.toLowerCase()==='subject')?.value||'';
     const content=await readNewsletterParts(item.payload,partId=>api('messages/'+encodeURIComponent(m.id)+'/attachments/'+encodeURIComponent(partId)));
     missingTextParts+=content.missingTextParts;
     if(!content.parts.length)snippetOnly++;
     else if(!content.missingTextParts)fullBodiesRead++;
     const candidates=content.parts.length?content.parts.flatMap(part=>extract({subject,...part})):extract({subject,snippet:item.snippet});
     const messageUrls=new Set();
     for(const candidate of candidates){
      if(messageUrls.has(candidate.url))continue;
      messageUrls.add(candidate.url);
      let lead=candidate;
      if(candidate.redirectUrl){
       let destination=null;
       try{destination=await resolveSubstackRedirect(candidate.redirectUrl,fetcher)}catch{}
       lead={...candidate,url:destination||candidate.url};
       delete lead.redirectUrl;
      }
      if(!seen.has(lead.url)){seen.add(lead.url);leads.push(lead)}
     }
     processedIds.add(messageHash);
     scanned++;
   }
  }
  try{
   if(nextToken){
    const recent=await pageQuery(10);
    await processMessages(recent.messages);
    freshScanned=scanned;
   }
   for(let page=0;page<maxPages&&!budgetReached;page++){
    let list;
    try{list=await pageQuery(pageSize,nextToken);}
    catch(error){
     if(!nextToken||error.gmailApiStatus!==400||!/(?:invalid(?:argument|page)?|badrequest|failedprecondition)/i.test(error.gmailApiReason))throw error;
     nextToken='';
     tokenExpired=true;
     list=await pageQuery(pageSize);
    }
    pages++;
    await processMessages(list.messages);
    if(budgetReached)break;
    nextToken=list.nextPageToken||'';
    if(!nextToken)break;
   }
  }catch(error){
   if(!(scanned||missingMessages)||!(isGmailRateLimit(error.gmailApiStatus,error.gmailApiReason)||isGmailTemporaryFailure(error.gmailApiStatus,error.gmailApiReason)))throw error;
   stalled=error;
  }
  const complete=!stalled&&!budgetReached&&!nextToken;
  saveCursor(nextToken,[...processedIds],complete);
  return {source:'gmail',leads,health:[{
   ...health,status:'ok',items:leads.length,scanned,freshScanned,fullBodiesRead,snippetOnly,missingTextParts,skippedAlready,readAttempts,missingMessages,budgetReached,checkpointIds:processedIds.size,historicalCheckpointIds:Object.values(cursor.processedIdHashesByVersion||{}).reduce((n,ids)=>n+ids.length,0),pages,
   coverageStatus:complete?'complete':'partial',checkpoint:cursorFile,cursorReset:tokenExpired?'expired-page-token':resetCheckpoint?'stale-or-legacy-checkpoint':null,
   ...(stalled?{
    reason:stalled.message,errorCode:stalled.gmailApiReason,
    failureClass:isGmailRateLimit(stalled.gmailApiStatus,stalled.gmailApiReason)?'gmail-api-rate-limit':'gmail-api-temporary',operation:stalled.gmailOperation,
    recommendedAction:'Resume from the saved cursor after the Gmail API recovers.'
   }:{})
  }]};
 }catch(e){const reason=String(e.message||e).replace(/[\r\n]/g,' ').slice(0,140);const diagnostics=e.oauthCode==='invalid_client'?{errorCode:'invalid_client',failureClass:'oauth-client-configuration',recommendedAction:'Reauthorize or replace the OAuth client ID/secret pair in the public repository.'}:e.oauthCode==='invalid_grant'?{errorCode:'invalid_grant',failureClass:'oauth-refresh-token',recommendedAction:'Generate a new refresh token for the same OAuth client and update the public repository secret.'}:isGmailRateLimit(e.gmailApiStatus,e.gmailApiReason)?{errorCode:e.gmailApiReason,failureClass:'gmail-api-rate-limit',operation:e.gmailOperation,recommendedAction:'Check Gmail API quotas for the OAuth project and retry when quota is available.'}:e.gmailApiStatus===403&&e.gmailApiReason==='accessNotConfigured'?{errorCode:e.gmailApiReason,failureClass:'gmail-api-disabled',recommendedAction:'Enable Gmail API in the Google Cloud project that owns this OAuth client, then retry.'}:e.gmailApiStatus===403&&/insufficientPermissions|insufficient.*scope/i.test(e.gmailApiReason||'')?{errorCode:e.gmailApiReason,failureClass:'gmail-oauth-scope',recommendedAction:'Authorize the OAuth client with https://www.googleapis.com/auth/gmail.readonly and replace the refresh token.'}:e.gmailApiStatus===403?{errorCode:e.gmailApiReason,failureClass:'gmail-api-permission',recommendedAction:'Check Gmail API access, OAuth consent scopes, and whether the connected account permits read-only Gmail access.'}:{};return {source:'gmail',leads:[],health:[{...health,status:'error',reason,...diagnostics}]}}
}
if(require.main===module)collect().then(r=>{fs.mkdirSync('intake',{recursive:true});fs.writeFileSync('intake/gmail-discovery.json',JSON.stringify({source:r.source,leads:r.leads},null,2)+'\n');fs.writeFileSync('intake/gmail-health.json',JSON.stringify({health:r.health},null,2)+'\n');console.log(JSON.stringify({gmailCandidates:r.leads.length,health:r.health}));});
module.exports={collect,probeGmail,extract,readNewsletterParts,isSubstackRedirect,resolveSubstackRedirect};
