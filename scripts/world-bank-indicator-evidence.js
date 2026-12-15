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
  const country=String(indicator.source.id)==='34'?/^5\.1\.\d+_([A-Z]{3})\.TOTA\.AID\./.exec(code)?.[1]:null;
  const seriesPath='country/'+(country||'all')+'/indicator/'+code+'?source='+indicator.source.id+'&format=json';
  const data=await read(seriesPath+(country?'&per_page=100':'&mrv=3&per_page=100'));
  const api=endpoint+seriesPath;
  const observations=(Array.isArray(data?.[1])?data[1]:[]).filter(row=>
   row.indicator?.id===code&&Number.isFinite(row.value)&&row.country?.value&&row.date&&(!country||row.country.id===country)
  );
  if(!observations.length)return null;
  const values=observations.map(row=>String(row.date));
  // Keep reporting years visible even when newer rows all describe targets.
  const orderedDates=country?[...values.filter(date=>/^\d{4}$/.test(date)),...values]:values;
  const dates=[...new Set(orderedDates)].slice(0,8).join(', ');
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

const educationPlaces={Georgia:'Geórgia',Guinea:'Guiné',Mozambique:'Moçambique',Malawi:'Malawi','Guinea Bissau':'Guiné-Bissau','Guinea-Bissau':'Guiné-Bissau','Burkina Faso':'Burkina Faso',Laos:'Laos','Lao PDR':'Laos',Ghana:'Gana',Djibouti:'Djibuti',Niger:'Níger',Vietnam:'Vietnã',Ethiopia:'Etiópia'};
const educationDonors={'Germany (GIZ and KfW)':'Alemanha (GIZ e KfW)','Global Partnership for Education':'Parceria Global para a Educação','Portuguese Cooperation':'Cooperação Portuguesa',Netherlands:'Países Baixos',Switzerland:'Suíça','World Bank':'Banco Mundial','Italian Cooperation':'Cooperação Italiana'};

function educationAidCollection(record){
 return /^https:\/\/api\.worldbank\.org\/v2\/country\/(?:all|[A-Z]{3})\/indicator\/5\.[12]\.\d+_[A-Z]{3}\.(?:TOTA|BAS)\.AID\.[A-Z0-9_.-]+\?source=34&format=json(?:&|$)/.test(String(record?.api||''))
  ? 'Parceria Global para a Educação — séries de ajuda à educação' : null;
}
function onlyEducationAidTargets(record){
 const period=String(record?.period||'');
 return Boolean(educationAidCollection(record)&&/\b\d{4}\s+(?:Target|\(meta\))/i.test(period)
  &&!/\b\d{4}\b(?!\s+(?:Target|\(meta\)))/i.test(period));
}
function localizeEducationAid(record){
 const title=/^International aid disbursed to total education, (.+?) to (.+?) \(USD million\)$/i.exec(String(record.name||''));
 if(!title||!educationAidCollection(record))return record;
 const [,sourceDonor,sourcePlace]=title;
 const apiPlace=/^Amostra de observações da API para ([^;]+);/.exec(String(record.coverage||''))?.[1];
 const donor=educationDonors[sourceDonor]||sourceDonor,place=educationPlaces[sourcePlace]||sourcePlace;
 const observedPlace=educationPlaces[apiPlace]||apiPlace;
 const samePlace=observedPlace?.trim().toLowerCase()===place.trim().toLowerCase();
 const targetsOnly=onlyEducationAidTargets(record);
 const periods=value=>String(value||'').replace(/\b(\d{4}) Target\b/gi,'$1 (meta)');
 const limitation='Os registros marcados como meta representam valores programados ou projetados. Separe essas entradas dos desembolsos realizados.';
 const discrepancy=apiPlace&&!samePlace?' O título da fonte indica '+place+' e a amostra da API identifica ' +observedPlace+'. Confirme a atribuição geográfica antes de usar a série.':'';
 return {
  ...record,
  name:'Ajuda à educação — '+donor+(samePlace?' · '+place:''),
  coverage:periods(record.coverage).replace(apiPlace||'\0',observedPlace||'\0'),
  period:periods(record.period),
  limitations:limitation+discrepancy,
  description:'Série histórica da Parceria Global para a Educação sobre a ajuda de '+donor+' ao setor de educação'+(samePlace?' em '+place:'')+', em milhões de dólares dos EUA. '+(targetsOnly?'Os períodos da amostra correspondem a metas.':'A série pode incluir metas e desembolsos.'),
 };
}

module.exports={worldBankIndicatorCode,enrichWorldBankIndicator,localizeEducationAid,educationAidCollection,onlyEducationAidTargets};
