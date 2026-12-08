// Shared relevance policy for public RSS and homepage discovery.
// These are unverified leads; source and editorial checks still apply.
const relevant=/\b(?:grants?|fellowships?|scholarships?|funding|awards?|prizes?|competitions?|contests?|call for|open calls?|job openings?|tools?|toolkits?|datasets?|databases?|open data|bolsas?|editais|edital|financiamento|ferramentas?|dados abertos|research|premios?|becas?|convocatorias?|subvenciones?|financiamiento|bourses?|subventions?|financement|appel(?:s)? a candidatures?|prix)\b/i;
function isRelevant(title){
 if(typeof title!=='string'||title.trim().length<12)return false;
 return relevant.test(title.normalize('NFKD').replace(/[\u0300-\u036f]/g,''));
}
module.exports={isRelevant};
