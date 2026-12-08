'use strict';

const INCONCLUSIVE=new Set(['blocked','network','server']);

function hostname(value){
 try{return new URL(value).hostname.toLowerCase()}catch{return 'invalid-url'}
}

// Keep URLs from the same host out of the same request burst. Catalog entries
// are grouped by source, and sending twelve requests to one portal at once was
// producing avoidable timeouts and 5xx responses.
function interleaveByHost(items){
 const groups=new Map();
 for(const item of items){
  const key=hostname(item.url);
  if(!groups.has(key))groups.set(key,[]);
  groups.get(key).push(item);
 }
 const queues=[...groups.values()],out=[];
 while(queues.some(x=>x.length)){
  for(const queue of queues)if(queue.length)out.push(queue.shift());
 }
 return out;
}

function classify(response,old){
 if(response.serviceError)return old&&['suspect','broken'].includes(old.class)?'broken':'suspect';
 if(response.status>=200&&response.status<400)return'ok';
 if([401,403,405,406,429].includes(response.status))return'blocked';
 if(response.status===404||response.status===410)return old&&['suspect','broken'].includes(old.class)?'broken':'suspect';
 if(response.status>=500)return'server';
 if(response.status===null)return'network';
 return'warning';
}

function withHistory(result,old){
 const same=old&&old.class===result.class;
 const streak=same?Math.max(1,Number(old.streak)||1)+1:1;
 const persistent=INCONCLUSIVE.has(result.class)&&streak>=3;
 return {...result,streak,persistent,previousClass:old?.class||null};
}

const CERTIFICATE_ERRORS=new Set(['CERT_HAS_EXPIRED','UNABLE_TO_VERIFY_LEAF_SIGNATURE','DEPTH_ZERO_SELF_SIGNED_CERT','SELF_SIGNED_CERT_IN_CHAIN','ERR_TLS_CERT_ALTNAME_INVALID','UNABLE_TO_GET_ISSUER_CERT_LOCALLY']);
function shouldRetry(response){
 if(CERTIFICATE_ERRORS.has(response.networkCode))return false;
 return Boolean(response.status===null||response.status>=500||response.status===429||response.status===404||response.status===410||response.serviceError);
}

// Bound global concurrency while allowing only one active URL per host.
async function mapByHost(items,worker,concurrency=12){
 if(!Number.isInteger(concurrency)||concurrency<1)throw Error('Invalid concurrency');
 const pending=items.map((item,index)=>({item,index})),active=new Set(),results=new Array(items.length);
 let running=0,failed=false;
 return new Promise((resolve,reject)=>{
  function pump(){
   if(failed)return;
   if(!pending.length&&!running){resolve(results);return;}
   while(running<concurrency){
    const index=pending.findIndex(x=>!active.has(hostname(x.item.url)));
    if(index<0)break;
    const {item,index:position}=pending.splice(index,1)[0],host=hostname(item.url);
    active.add(host);running++;
    Promise.resolve().then(()=>worker(item)).then(value=>{results[position]=value;},error=>{failed=true;reject(error);}).finally(()=>{active.delete(host);running--;pump();});
   }
  }
  pump();
 });
}

module.exports={mapByHost,INCONCLUSIVE,hostname,interleaveByHost,classify,withHistory,shouldRetry};

