#!/usr/bin/env node
// Validate the REAL editorial manifest against current catalogs without changing tracked files.
const fs=require('node:fs'),os=require('node:os'),path=require('node:path'),cp=require('node:child_process');
const root=fs.mkdtempSync(path.join(os.tmpdir(),'radar-approved-dryrun-'));
try{
 fs.mkdirSync(path.join(root,'data'));fs.mkdirSync(path.join(root,'intake'));
 for(const part of ['opportunities','public-opportunities','datasets','sources','tools','changelog']){
  if(!fs.existsSync(path.resolve('data',part+'.js')))continue;
  fs.copyFileSync(path.resolve('data',part+'.js'),path.join(root,'data',part+'.js'));
 }
 const aliases='intake/publication-aliases.json';
 if(fs.existsSync(aliases))fs.copyFileSync(aliases,path.join(root,aliases));
 const manifestPath=process.env.RADAR_APPROVED_MANIFEST||'intake/approved-publications.json';
 fs.copyFileSync(path.resolve(manifestPath),path.join(root,'intake/approved-publications.json'));
 const publisher=path.resolve('scripts/publish-approved.js');
 const run=()=>JSON.parse(cp.execFileSync(process.execPath,[publisher],{cwd:root,encoding:'utf8'}));
 const first=run(),second=run();
 if(first.rejected?.length)throw Error('Approved manifest contains records rejected by the publication gate: '+first.rejected.map(x=>x.id).join(', '));
 // Validate the generated catalogs with the SAME schema gate used by production publishing.
 // This catches invalid dataset kinds, status values and provenance before a PR is merged.
 cp.execFileSync(process.execPath,[path.resolve('scripts/validate-data.js')],{cwd:root,encoding:'utf8'});
 if(second.published!==0)throw Error('Manifest publisher is not idempotent');
 const manifest=JSON.parse(fs.readFileSync(path.join(root,'intake/approved-publications.json'),'utf8'));
 const records=manifest.approved.map(x=>({category:x.category,id:x.record.id}));
 const covered=new Set(first.familyCoveredIds||[]);
 for(const {category,id} of records){
  if(category==='datasets'&&covered.has(id))continue;
  const text=fs.readFileSync(path.join(root,'data',category+'.js'),'utf8');
  const has=key=>text.includes('"id": "'+key+'"')||text.includes('"id":"'+key+'"');
  const alias=(second.publicationAliases||[]).find(x=>x.category===category&&x.id===id&&x.primaryId!==id);
  if(!has(id)&&!(alias&&has(alias.primaryId)))throw Error('Approved record missing after dry-run: '+id);
  if(alias&&has(id))throw Error('Duplicate approved alias remains after dry-run: '+id);
  if(category==='opportunities'&&fs.existsSync(path.join(root,'data/public-opportunities.js'))){
   const publicText=fs.readFileSync(path.join(root,'data/public-opportunities.js'),'utf8');
   const publicId=alias?.primaryId||id;
   if(!publicText.includes('"id": "'+publicId+'"')&&!publicText.includes('"id":"'+publicId+'"'))throw Error('Approved opportunity missing from public catalog after dry-run: '+publicId);
  }
 }
 console.log(JSON.stringify({validated:records.length,newRecords:first.published,idempotent:true,originalCatalogsUnmodified:true}));
}finally{fs.rmSync(root,{recursive:true,force:true})}
