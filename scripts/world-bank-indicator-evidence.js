function worldBankIndicatorCode(pageUrl){
 try{
  const page=new URL(pageUrl);
  if(page.hostname!=='data.worldbank.org')return null;
  return /^\/indicator\/([A-Z0-9_.-]{1,100})\/?$/i.exec(page.pathname)?.[1]||null;
 }catch{return null;}
}

// Some indicator pages send only the portal title in server-rendered HTML.
async function enrichWorldBankIndicator(code,title,pageEvidence,fetcher,signal){
 if(!code||!/^(?:world bank open data|open data)$/i.test(title))return null;
 const endpoint='https://api.worldbank.org/v2/';
 async function read(path){
  const response=await fetcher(endpoint+path,{signal,headers:{accept:'application/json'}});
  return response.ok?response.json():null;
 }
 try{
  const metadata=await read('indicator/'+code+'?format=json');
  const series=Array.isArray(metadata?.[1])?metadata[1].filter(item=>item.id===code):[];
  if(series.length!==1||!series[0].name?.trim()||!/^\d+$/.test(String(series[0].source?.id||'')))return null;
  const indicator=series[0];
  const seriesPath='country/all/indicator/'+code+'?source='+indicator.source.id+'&format=json';
  const data=await read(seriesPath+'&mrv=3&per_page=100');
  const api=endpoint+seriesPath;
  const observations=(Array.isArray(data?.[1])?data[1]:[]).filter(row=>
   row.indicator?.id===code&&Number.isFinite(row.value)&&row.country?.value&&row.date
  );
  if(!observations.length)return null;
  const dates=[...new Set(observations.map(row=>String(row.date)))].slice(0,8).join(', ');
  const places=[...new Set(observations.map(row=>String(row.country.value)))].slice(0,8).join(', ');
  const name=indicator.name.trim().slice(0,240);
  const description=String(indicator.sourceNote||'').trim().slice(0,800);
  const coverage='Amostra de observações da API para '+places+'; períodos observados: '+dates+'. Confira a cobertura completa na fonte.';
  pageEvidence.structuredData.unshift({
   '@type':'Dataset',name,publisher:{name:'World Bank'},description,coverageSample:coverage,
   temporalCoverage:'Períodos na amostra da API: '+dates,
   distribution:{contentUrl:api,encodingFormat:'application/json'}
  });
  pageEvidence.resourceLinks.unshift({url:api,label:'World Bank API'});
  pageEvidence.evidenceText=[name,description,coverage].filter(Boolean).join(' ');
  return {title:name,description};
 }catch{return null;}
}

module.exports={worldBankIndicatorCode,enrichWorldBankIndicator};
