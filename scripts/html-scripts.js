// Read script blocks with quote-aware tag boundaries; attributes may contain ">".
function scriptElements(html){
 const elements=[];
 const pattern=/<script\b((?:"[^"]*"|'[^']*'|[^'">])*)>([\s\S]*?)<\/script\s*>/gi;
 for(const match of String(html||'').matchAll(pattern)){
  const attrs={};
  for(const attr of match[1].matchAll(/([^\s=/>]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+)))?/g)){
   attrs[attr[1].toLowerCase()]=String(attr[2]??attr[3]??attr[4]??'');
  }
  elements.push({attrs,content:match[2]});
 }
 return elements;
}
function jsonLdScripts(html){
 return scriptElements(html).filter(x=>String(x.attrs.type||'').split(';')[0].trim().toLowerCase()==='application/ld+json').map(x=>x.content);
}
function scriptById(html,id){
 return scriptElements(html).find(x=>x.attrs.id===id)?.content||null;
}
module.exports={scriptElements,jsonLdScripts,scriptById};
