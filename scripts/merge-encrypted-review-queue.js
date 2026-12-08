#!/usr/bin/env node
'use strict';
// Full review records are written only as authenticated ciphertext. The key is
// supplied outside the repository; no source text is printed to the logs.
const fs=require('node:fs');
const {encrypt,decrypt,enqueue}=require('./deferred-publication-queue');
function merge(current,retained,key,now=new Date()){
 const state=current?decrypt(current,key):{schemaVersion:1,items:[]};
 if(state.schemaVersion!==1||!Array.isArray(state.items))throw Error('Invalid encrypted review queue');
 const next=enqueue(state,retained,now);
 return {payload:encrypt(next,key),count:next.items.length};
}
if(require.main===module){
 const [currentFile,retainedFile,outFile]=process.argv.slice(2),key=process.env.RADAR_REVIEW_QUEUE_KEY;
 if(!currentFile||!retainedFile||!outFile||!key)throw Error('Encrypted queue requires input files and a private key');
 const current=fs.existsSync(currentFile)?JSON.parse(fs.readFileSync(currentFile,'utf8')):null;
 const retained=fs.existsSync(retainedFile)?JSON.parse(fs.readFileSync(retainedFile,'utf8')):{records:[]};
 const result=merge(current,retained,key);fs.writeFileSync(outFile,JSON.stringify(result.payload)+'\n',{mode:0o600});
 console.log(JSON.stringify({encryptedRecords:result.count}));
}
module.exports={merge};
