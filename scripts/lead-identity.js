const crypto=require('node:crypto');
// The history branch is public. Keep only known navigation parameters;
// discard tracking, email identifiers, signatures and arbitrary query values.
const safeNumeric=new Set(['id','p','page','post','year']);
const safeText=new Set(['lang','locale']);
function canonical(raw){
 const u=new URL(raw);
 if(!['http:','https:'].includes(u.protocol))throw new Error('Unsupported URL');
 const host=u.hostname.toLowerCase();
 if(u.username||u.password||host==='localhost'||host.endsWith('.local')||host.endsWith('.internal')||/^\d+\.\d+\.\d+\.\d+$/.test(host)||host.includes(':'))throw new Error('Non-public URL');
 u.hash='';u.hostname=host;
 const kept=[];
 for(const [key,value] of u.searchParams){
  const k=key.toLowerCase();
  if(safeNumeric.has(k)&&/^\d{1,12}$/.test(value))kept.push([k,value]);
  else if(safeText.has(k)&&/^[a-zA-Z_-]{2,12}$/.test(value))kept.push([k,value.toLowerCase()]);
  else if(k==='package'&&/(^|\.)r-project\.org$/.test(host)&&/^[A-Za-z][A-Za-z0-9.]{0,79}$/.test(value))kept.push([k,value]);
 }
 u.search='';
 for(const [key,value] of kept)u.searchParams.append(key,value);
 u.searchParams.sort();
 if(u.pathname.length>1)u.pathname=u.pathname.replace(/\/+$/,'');
 return u.toString();
}
function identity(raw){const url=canonical(raw);return {url,id:crypto.createHash('sha256').update(url).digest('hex')};}
function inspectionUrl(raw){
 const url=new URL(raw);
 const vacancy=(url.hostname==='oportunidades.fapesp.br'&&/^\/[^/]+\/\d+$/.test(url.pathname))
  ||(url.hostname==='fapesp.br'&&/^\/oportunidades\/[^/]+\/\d+$/.test(url.pathname));
 if(!vacancy)return raw;
 // FAPESP's detail routes return 404 without the final slash. The persisted ID stays stable.
 url.pathname+='/';
 return url.href;
}
function isStaticEditorialAsset(raw){
 try{
  const url=new URL(raw);
  return (url.hostname==='fonts.gstatic.com'&&/\.(?:woff2?|ttf|otf)$/i.test(url.pathname))
   ||(url.hostname==='media.beehiiv.com'&&/\.(?:png|jpe?g|gif|webp|avif|svg)$/i.test(url.pathname));
 }catch{return false;}
}
module.exports={canonical,identity,inspectionUrl,isStaticEditorialAsset};
