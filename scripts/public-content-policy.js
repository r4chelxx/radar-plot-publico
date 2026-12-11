const PROCESS_LANGUAGE = /\b(?:nesta (?:ficha|revis[aã]o|leitura)|ficha de descoberta|fonte de descoberta|revis[aã]o assistida|publicad[oa] manualmente|extra[ií]d[oa] de|respondeu http|source note|captured page|(?:n[aã]o )?(?:foi|foram) (?:testad|conferid|verificad|confirmad)|metadados? (?:confirmad|verificad)|fora do pipeline)\b/i;
const NAVIGATION_NOISE = /\b(?:back to all|jump to content|main menu|navigation|create account|log in|contact us|all rights reserved|page discussion|read edit view history)\b/i;
const SOCIAL_SHARE_NOISE = /(?:Facebook\s+X\s+LinkedIn\s+WhatsApp|Share via Email\s+Print|Compartilhar (?:no|por) (?:Facebook|WhatsApp))/i;
const PROMOTIONAL_CTA = /(?:Procurando por .{3,80}\?\s*(?:Ignore|Ignorar|Acesse)|(?:Comece|Experimente|Acesse) agora (?:gr[aá]tis|noss[ao]s?))/i;
const DATASET_PAGE_NOISE = /(?:Seguidores\s+0|Não há descrição para essa organização|Social\s+Twitter\s+Facebook|Dados e recursos\s+Dicionário de Dados|Explorar\s+Mais informações\s+Ir para recurso|Skip to main content\s+Início\s+Organizações)/i;
const GENERIC_DATASET_LIMITATION = /A página consultada não detalha todas as limitações, a atualização e a qualidade do recurso/i;
const TAG_DUMP = /(?:^|\.\s)(?:[A-Z][A-Z0-9-]{2,}\s+){3,}[A-Z][A-Z0-9-]{2,}(?:\.|$)/;
const ENGLISH = /\b(?:the|and|for|with|from|that|this|your|into|using|search|tool|data|free|online|website|information|allows|provides)\b/gi;
const PORTUGUESE = /\b(?:o|a|os|as|de|do|da|em|para|com|que|por|uma|um|dados|ferramenta|permite|consulta|acesso|fonte|pode|oferece)\b/gi;

const narrativeFields = {
  opportunities: ['summary', 'desc', 'deadlineStatus'],
  datasets: ['coverage', 'description', 'frequency', 'format', 'period', 'granularity', 'geoUnit', 'api', 'docs', 'limitations', 'access', 'license'],
  tools: ['desc']
};

function englishDominant(value) {
  const text=String(value||'');
  const en=(text.match(ENGLISH)||[]).length,pt=(text.match(PORTUGUESE)||[]).length;
  if(text.length>=80&&en>=5&&en>pt*1.2)return true;
  return text.split(/(?<=[.!?])\s+/).some(sentence=>{
    const sentenceEn=(sentence.match(ENGLISH)||[]).length,sentencePt=(sentence.match(PORTUGUESE)||[]).length;
    return sentence.length>=35&&sentenceEn>=2&&sentenceEn>sentencePt*1.5;
  });
}

function publicContentIssues(category,record) {
  const issues=[];
  for(const field of narrativeFields[category]||[]) {
    const value=record?.[field];
    if(typeof value!=='string'||!value.trim())continue;
    if(PROCESS_LANGUAGE.test(value))issues.push(`${field}: linguagem de processo interno`);
    if(NAVIGATION_NOISE.test(value))issues.push(`${field}: texto de navegação ou página copiado`);
    if(SOCIAL_SHARE_NOISE.test(value))issues.push(`${field}: botões de compartilhamento copiados`);
    if(PROMOTIONAL_CTA.test(value))issues.push(`${field}: chamada promocional copiada`);
    if(TAG_DUMP.test(value))issues.push(`${field}: sequência de etiquetas copiada`);
    if(category==='datasets'&&DATASET_PAGE_NOISE.test(value))issues.push(`${field}: navegação do portal copiada`);
    if(category==='datasets'&&field==='limitations'&&GENERIC_DATASET_LIMITATION.test(value))issues.push('limitations: aviso genérico sem limite documentado');
  }
  const main=category==='opportunities'?record?.summary:category==='datasets'?[record?.description,record?.coverage,record?.period,record?.granularity,record?.format,record?.limitations].join(' '):record?.desc;
  const minimum=category==='tools'?50:60;
  if(typeof main!=='string'||main.trim().length<minimum)issues.push('descrição principal insuficiente para orientar o uso');
  if(category==='datasets'&&(!record.limitations||String(record.limitations).trim().length<35))issues.push('limitações ausentes ou vagas');
  if(category==='tools'&&!/[.!?]/.test(String(record.desc||'')))issues.push('descrição sem frases completas');
  return [...new Set(issues)];
}

function assertPublicContent(category,record) {
  const issues=publicContentIssues(category,record);
  if(issues.length)throw new Error(`Public content policy rejected ${record?.id||'record'}: ${issues.join('; ')}`);
}

function assertPublicationContent(category,record,{requireCompleteSummary=false}={}) {
  const blocking=publicContentIssues(category,record);
  // Fonte estrangeira é permitida; somente texto público comprovadamente em outro idioma
  // deve aguardar tradução/revisão, sem perder o candidato ou sua evidência.
  const publicProse=category==='opportunities'?['summary','desc','scope','deadlineStatus']:category==='datasets'?['description','coverage','limitations']:['desc'];
  const foreignWords=/\b(?:the|and|for|with|from|this|your|these|provides|allows|design|update|through|software|reports|charts|les|des|une|pour|avec|dans|est|sont|vous|los|las|una|para|con|este|esta|puede|ofrece)\b/gi;
  const portugueseWords=/\b(?:o|a|os|as|de|do|da|em|para|com|que|por|uma|um|dados|ferramenta|permite|consulta|acesso|fonte|pode|oferece|criar|relatórios|gráficos|plataforma)\b/gi;
  for(const field of publicProse) {
    const value=record?.[field];
    if(typeof value!=='string'||value.trim().length<35)continue;
    const foreign=(value.match(foreignWords)||[]).length,pt=(value.match(portugueseWords)||[]).length;
    if(englishDominant(value)||(foreign>=3&&foreign>pt*1.5))
      blocking.push(`${field}: texto em outro idioma requer tradução editorial para português`);
  }

  const main=category==='opportunities'?record?.summary:category==='datasets'?record?.description:record?.desc;
  if(category==='opportunities'&&requireCompleteSummary&&(!/[.!?]["”']?$/.test(String(main||'').trim())||/(?:\.{3}|…)/.test(String(main||''))||/Consulte a página oficial para verificar prazo, elegibilidade/i.test(String(main||''))))blocking.push('summary: resumo incompleto ou genérico');
  if(category==='opportunities'&&record?.scope&&/(?:\betc\s*$|\b(?:antes do dia|at[ée] o dia)\s+\d{1,2}\s+de\s+\w+\s*$)/i.test(record.scope))blocking.push('scope: requisito truncado');
  if(category==='datasets'&&!String(main||'').trim())blocking.push('description: descrição editorial ausente');
  if(category==='tools'&&/A página do produto não detalha todos os limites de uso, preços, retenção ou licença/i.test(String(main||'')))blocking.push('desc: aviso genérico em vez de limite documentado');
  if(blocking.length)throw new Error(`Public content policy rejected ${record?.id||'record'}: ${blocking.join('; ')}`);
}

module.exports={publicContentIssues,assertPublicContent,assertPublicationContent,englishDominant};
