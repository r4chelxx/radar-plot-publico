const fs=require('node:fs');

const isHash=value=>typeof value==='string'&&/^[a-f0-9]{64}$/.test(value);
function reconcile(current,legacy){
 if(!current||typeof current!=='object'||Array.isArray(current)||!legacy||typeof legacy!=='object'||Array.isArray(legacy))throw Error('Invalid Gmail cursor');
 if(current.labelName&&legacy.labelName&&current.labelName!==legacy.labelName)throw Error('Gmail cursor labels differ');
 if(!Array.isArray(legacy.processedIdHashes)||legacy.processedIdHashes.length<2277||!legacy.processedIdHashes.every(isHash))throw Error('Historical Gmail cursor is incomplete or invalid');
 if(current.processedIdHashes!==undefined&&(!Array.isArray(current.processedIdHashes)||!current.processedIdHashes.every(isHash)))throw Error('Current Gmail cursor is invalid');
 const versions=current.processedIdHashesByVersion||{};
 if(typeof versions!=='object'||Array.isArray(versions))throw Error('Invalid Gmail cursor generations');
 const previous=versions.legacy||[];
 if(!Array.isArray(previous)||!previous.every(isHash))throw Error('Invalid legacy Gmail cursor generation');
 const hashes=[...new Set([...previous,...legacy.processedIdHashes])];
 return {...current,processedIdHashesByVersion:{...versions,legacy:hashes}};
}
function main(args=process.argv.slice(2)){
 if(args.length!==2)throw Error('Usage: node reconcile-gmail-checkpoint.js <current> <historical>');
 const [currentPath,historicalPath]=args;
 const current=fs.existsSync(currentPath)?JSON.parse(fs.readFileSync(currentPath,'utf8')):{};
 const historical=JSON.parse(fs.readFileSync(historicalPath,'utf8'));
 const merged=reconcile(current,historical);
 fs.writeFileSync(currentPath,JSON.stringify(merged,null,2)+'\n');
 console.log(`Gmail checkpoint: ${merged.processedIdHashesByVersion.legacy.length} historical hashes archived; ${merged.processedIdHashes?.length||0} active hashes unchanged`);
}
if(require.main===module)main();
module.exports={reconcile,main};
