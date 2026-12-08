#!/usr/bin/env node
'use strict';
// Encrypted durable state for candidates deferred by the publication gate.
// The state is not itself an approval. Reprocessing always requires a fresh
// approval and its evidence from a subsequent audit.
const crypto=require('node:crypto');
function keyBytes(key){const value=String(key||'');if(!/^[A-Za-z0-9+/]{43}=$/.test(value))throw Error('Queue key must be 32 bytes encoded in base64');const b=Buffer.from(value,'base64');if(b.length!==32||b.toString('base64')!==value)throw Error('Queue key must be 32 bytes encoded in base64');return b;}
function encrypt(data,key){const iv=crypto.randomBytes(12),cipher=crypto.createCipheriv('aes-256-gcm',keyBytes(key),iv);const ciphertext=Buffer.concat([cipher.update(JSON.stringify(data),'utf8'),cipher.final()]);return {version:1,algorithm:'aes-256-gcm',iv:iv.toString('base64'),tag:cipher.getAuthTag().toString('base64'),ciphertext:ciphertext.toString('base64')};}
function decrypt(payload,key){if(payload.version!==1||payload.algorithm!=='aes-256-gcm')throw Error('Unsupported encrypted queue');const decipher=crypto.createDecipheriv('aes-256-gcm',keyBytes(key),Buffer.from(payload.iv,'base64'));decipher.setAuthTag(Buffer.from(payload.tag,'base64'));return JSON.parse(Buffer.concat([decipher.update(Buffer.from(payload.ciphertext,'base64')),decipher.final()]).toString('utf8'));}
const keyOf=entry=>String(entry?.category||'')+':'+String(entry?.record?.id||'');
function enqueue(state,retained,now=new Date()){
 const items=new Map((state.items||[]).map(x=>[keyOf(x.entry),x]));
 for(const row of retained.records||[]){const entry=row.entry,k=keyOf(entry);if(!entry?.record?.id||!entry?.category)continue;
  const prev=items.get(k),rejected=prev?.status==='editorially-rejected'||/explicit editorial rejection/i.test(row.reason||'');
  items.set(k,{entry,reason:String(row.reason||'requires review'),status:rejected?'editorially-rejected':'pending',firstSeen:prev?.firstSeen||now.toISOString(),lastSeen:now.toISOString()});
 }
 return {schemaVersion:1,items:[...items.values()]};
}
function mergeFresh(state,fresh,now=new Date()){
 const current=new Map((fresh.approved||[]).map(x=>[keyOf(x),x]));const checked=now.valueOf();let eligible=0;
 const items=(state.items||[]).map(item=>{
  if(item.status==='editorially-rejected')return item;
  const entry=current.get(keyOf(item.entry)),proof=entry?.review,at=Date.parse(proof?.checkedAt||'');
  const isFresh=proof?.decision==='approved'&&proof?.reviewPolicyVersion==='radar-evidence-v1'&&Number.isFinite(at)&&checked-at>=0&&checked-at<=86400000;
  if(!isFresh)return {...item,status:'pending'};
  eligible++;return {...item,status:'fresh-evidence',freshAt:now.toISOString()};
 });
 return {state:{schemaVersion:1,items},eligible};
}
module.exports={encrypt,decrypt,enqueue,mergeFresh};
