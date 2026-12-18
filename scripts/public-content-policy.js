const PROCESS_LANGUAGE = /\b(?:nesta (?:ficha|revis[aã]o|leitura)|ficha de descoberta|fonte de descoberta|revis[aã]o assistida|publicad[oa] manualmente|extra[ií]d[oa] de|respondeu http|source note|captured page|(?:n[aã]o )?(?:foi|foram) (?:testad|conferid|verificad|confirmad)|metadados? (?:confirmad|verificad)|fora do pipeline)\b/i;
const NAVIGATION_NOISE = /\b(?:board of directors.{0,30}(?:president[’']s notebook|chairs[’'] corner)|ir para o conte[uú]do principal|back to all|jump to content|main menu|navigation|create account|log in|contact us|all rights reserved|page discussion|read edit view history|carrinho|entrar\/registar|adicionar ao carrinho)\b/i;
const SOCIAL_SHARE_NOISE = /(?:Facebook\s+X\s+LinkedIn\s+WhatsApp|Share via Email\s+Print|Compartilhar (?:no|por) (?:Facebook|WhatsApp))/i;
const PROMOTIONAL_CTA = /(?:Procurando por .{3,80}\?\s*(?:Ignore|Ignorar|Acesse)|(?:Comece|Experimente|Acesse) agora (?:gr[aá]tis|noss[ao]s?))/i;
const DATASET_PAGE_NOISE = /(?:Seguidores\s+0|Não há descrição para essa organização|Social\s+Twitter\s+Facebook|Dados e recursos\s+Dicionário de Dados|Explorar\s+Mais informações\s+Ir para recurso|Skip to main content\s+Início\s+Organizações)/i;
const GENERIC_DATASET_LIMITATION = /A página consultada não detalha todas as limitações, a atualização e a qualidade do recurso/i;
const TAG_DUMP = /(?:^|\.\s)(?:[A-Z][A-Z0-9-]{2,}\s+){3,}[A-Z][A-Z0-9-]{2,}(?:\.|$)/;
const OPPORTUNITY_ROUNDUP = /\b(?:deadlines? approaching|upcoming deadlines?|opportunities? (?:this|of the) week|funding roundup|weekly opportunities)\b/i;
const FAQ_PAGE_TITLE = /\b(?:faq|faqs|frequently asked questions)\b/i;
const GENERIC_OPPORTUNITY_TITLE = /^(?:calendar|calend[áa]rio|scholarships|bolsas|apply for a grant|grant guidelines)$/i;
const SEO_TITLE_STUFFING = /\b(?:applications? now open|apply now|worldwide\s*\(|earn\s*[£$]|stipend\s*\))/i;
const SCRAPED_LIST_DUMP = /(?:\b(?:Jude Ogar|Facebook X LinkedIn|Close Menu Home|Skip to content)\b|\b(?:Africa, America, Asia, Australia and Oceania|Europe),?\s*(?:Awards?|Fellowships?|Grants?)\b)/i;
const SOURCE_PLACEHOLDER = /(?:consulte a (?:chamada|p[aá]gina|fonte) oficial para (?:confirmar|verificar)|a chamada oficial informa|a p[aá]gina oficial detalha|a fonte consultada n[aã]o informa os requisitos)/i;
const RAW_INDICATOR_CODE = /\b\d+\.\d+\.[A-Za-z][A-Za-z0-9.]+\b/;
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
  if(category==='opportunities') {
    const title=String(record?.title||'').trim();
    if(OPPORTUNITY_ROUNDUP.test(title))issues.push('title: página de agregação/agenda não é uma chamada individual');
    if(FAQ_PAGE_TITLE.test(title))issues.push('title: página de perguntas frequentes não é uma chamada individual');
    if(GENERIC_OPPORTUNITY_TITLE.test(title)||/\bQ&As? for prospective applicants\b/i.test(title))issues.push('title: página genérica não identifica uma chamada individual');
    const source=String(record?.rules||'');
    if(/\/calendar\/(?:list|category)\//i.test(source)||/\b(?:fellowship-qa|fellowship-q-and-a)\b/i.test(source))issues.push('rules: agenda ou perguntas frequentes não são uma chamada individual');
    if(/\b(?:Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:tember)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)\s+20\d{2}\b/i.test(title)&&record?.deadline){
      const year=Number(title.match(/\b20\d{2}\b/)?.[0]);
      if(year&&year<Number(String(record.deadline).slice(0,4)))issues.push('title: edição datada antes do prazo informado');
    }
    if(title.length>150||SEO_TITLE_STUFFING.test(title)||/^grant details\s*:/i.test(title))issues.push('title: texto de SEO ou título copiado da fonte');
    if(RAW_INDICATOR_CODE.test(title))issues.push('title: código técnico da fonte precisa de nome editorial');
  }
  for(const field of narrativeFields[category]||[]) {
    const value=record?.[field];
    if(typeof value!=='string'||!value.trim())continue;
    if(PROCESS_LANGUAGE.test(value))issues.push(`${field}: linguagem de processo interno`);
    if(NAVIGATION_NOISE.test(value))issues.push(`${field}: texto de navegação ou página copiado`);
    if(SOCIAL_SHARE_NOISE.test(value))issues.push(`${field}: botões de compartilhamento copiados`);
    if(PROMOTIONAL_CTA.test(value))issues.push(`${field}: chamada promocional copiada`);
    if(TAG_DUMP.test(value))issues.push(`${field}: sequência de etiquetas copiada`);
    if(category==='opportunities'&&field==='summary'&&SOURCE_PLACEHOLDER.test(value))issues.push('summary: texto genérico que transfere a verificação para a pessoa leitora');
    if(category==='opportunities'&&(SCRAPED_LIST_DUMP.test(value)||OPPORTUNITY_ROUNDUP.test(value)))issues.push(`${field}: lista/agregação copiada em vez de descrição de uma chamada`);
    if(category==='opportunities'&&field==='summary'&&/(?:…|\.\.\.)/.test(value))issues.push('summary: texto truncado');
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
  if(category==='opportunities'&&record?.scope&&/(?:\b(?:qualquer|any|all|todos?)\s+[A-Z]\s*$|\betc\s*$|\b(?:antes do dia|at[ée] o dia)\s+\d{1,2}\s+de\s+\w+\s*$)/i.test(record.scope))blocking.push('scope: requisito truncado');
  if(category==='datasets'&&!String(main||'').trim())blocking.push('description: descrição editorial ausente');
  if(category==='tools'&&/A página do produto não detalha todos os limites de uso, preços, retenção ou licença/i.test(String(main||'')))blocking.push('desc: aviso genérico em vez de limite documentado');
  if(blocking.length)throw new Error(`Public content policy rejected ${record?.id||'record'}: ${blocking.join('; ')}`);
}

module.exports={publicContentIssues,assertPublicContent,assertPublicationContent,englishDominant};
