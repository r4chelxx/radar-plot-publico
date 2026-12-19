// Human-readable, public-only GitHub Actions run summary.
const fs=require('node:fs');
const {summarizeBacklog}=require('./backlog-health');
const read=name=>JSON.parse(fs.readFileSync('intake/'+name,'utf8'));
const intake=read('source-review.json'),triage=read('candidate-triage.json'),review=read('editorial-review.json'),history=read('lead-history-delta.json');
const coverage=intake.coverage||{},s=history.summary||{};
const sourceResults=intake.results||[];
const productive=sourceResults.filter(x=>x.accessStatus==='accessible'&&(x.leads||[]).length>0);
const empty=sourceResults.filter(x=>x.accessStatus==='accessible'&&!(x.leads||[]).length);
const failed=sourceResults.filter(x=>x.accessStatus!=='accessible');
const dailyFailures=coverage.dailyFailures||[];
const sourceDiagnostics=[...empty.map(x=>({name:x.name,status:'acessível sem links temáticos'})),...failed.map(x=>({name:x.name,status:x.accessStatus+(x.httpStatus?' HTTP '+x.httpStatus:'')}))];
const evidence=read('lead-evidence.json');
const pageAccessible=x=>['accessible','html-fetched'].includes(x.pageStatus);
const state=read('lead-history-next.json'),leads=Object.values(state.leads||{});
const historical=leads.filter(x=>x.classification==='needs-editorial-review');
const dailyCapacity=Math.min(600,Math.max(1,Number(evidence.capacity?.effective||process.env.LEAD_PAGE_LIMIT||600)));
const observedInspections=Number(s.inspectedHistorical||0);
const now=new Date();
const firstVisits=leads.filter(lead=>{
 const first=Date.parse(lead.firstInspectedAt||(lead.inspectionCount===1?lead.lastInspectedAt:null));
 return Number.isFinite(first)&&first<=now.getTime()&&now.getTime()-first<86400000;
}).length;
const backlog=summarizeBacklog(state.leads,now,firstVisits||dailyCapacity);
const selection=evidence.selection||{};
const coverageStatus=evidence.inspectionHealth?.status||'unavailable';
const visited=historical.filter(x=>x.lastInspectedAt).length;
const reviewed=historical.filter(x=>x.reviewedAt).length;
const approved=historical.filter(x=>x.editorialStatus==='approved').length;
const published=historical.filter(x=>x.editorialStatus==='published').length;
const generatedManifest=fs.existsSync('intake/approved-publications-next.json')?read('approved-publications-next.json'):{approved:[]};
const generatedApprovals=generatedManifest.approved||[];
const automaticDecisions=fs.existsSync('intake/auto-editorial-decisions.json')?read('auto-editorial-decisions.json').decisions||[]:[];
const persistent=['schedule','workflow_dispatch','workflow_run'].includes(process.env.GITHUB_EVENT_NAME) && process.env.GITHUB_REF==='refs/heads/main';
const rows=[
 '# Radar PLOT — relatório de descoberta',
 '',
 '| Indicador | Resultado |','|---|---:|',
 '| Total histórico persistido | '+leads.length+' |',
 '| Fila ativa pendente | '+backlog.pending+' |',
 '| Oportunidades pendentes | '+backlog.pendingOpportunities+' |',
 '| Oportunidades com rechecagem vencida | '+backlog.overdueOpportunities+' |',
 '| Rechecagens vencidas (todas as categorias) | '+backlog.overdueRechecks+' |',
 '| Idade máxima de links sem inspeção (dias) | '+backlog.oldestUninspectedDays+' |',
 '| Dias estimados para primeira passagem, sem novas entradas | '+(firstVisits>0?backlog.estimatedFirstPassDays:'sem estimativa (nenhuma primeira visita registrada nas últimas 24 h)')+' |',
 '| Pendências históricas classificadas para revisão | '+historical.length+' |',
 '| Links históricos com inspeção técnica registrada | '+visited+' |',
 '| Links históricos ainda sem inspeção técnica | '+(historical.length-visited)+' |',
 '| Inspeções técnicas realizadas nesta rodada | '+observedInspections+' |',
 '| Primeiras visitas registradas nas últimas 24 h | '+firstVisits+' |',
 '| Páginas HTML recuperadas nesta rodada | '+(evidence.inspectionHealth?.htmlFetched??0)+' |',
 '| Situação da cobertura técnica | '+coverageStatus+' |',
 '| Candidatos classificados aguardando rechecagem | '+(selection.waiting??'não informado')+' |',
 '| Ponteiros de retentativa ligados à origem | '+(selection.retryMatched??'não informado')+' |',
 '| Ponteiros de retentativa ambíguos | '+(selection.retryOutcomes?.ambiguous??'não informado')+' |',
 '| Ponteiros de retentativa aguardando fonte recuperável | '+(selection.retryOutcomes?.unmatched??'não informado')+' |',
 '| Ponteiros com destino já encerrado | '+(selection.retryOutcomes?.terminal??'não informado')+' |',
 '| Links sem categoria selecionados para inspeção | '+(selection.explorationSelected??0)+' |',
 '| Rechecagens comuns adiadas para primeiras visitas sem categoria | '+(selection.explorationRotatedRechecks??0)+' |',
 '| Páginas de navegação excluídas da amostra sem categoria | '+(selection.explorationNavigationExcluded??0)+' |',
 '| Oportunidades arquivadas reauditoradas (reabertura exige revisão) | '+(evidence.archivedRechecks??0)+' |',
 '| Links com decisão editorial registrada | '+reviewed+' |',
 '| Links aprovados no histórico | '+approved+' |',
 '| Aprovações automáticas nesta rodada, antes da publicação | '+automaticDecisions.length+' |',
 '| Registros no manifesto acumulado de aprovação | '+generatedApprovals.length+' |',
 '| Links publicados com confirmação no histórico | '+published+' |',
 '| Fontes consultadas nesta rodada | '+(coverage.checked??(intake.results||[]).length)+' |',
 '| Fontes cadastradas | '+(coverage.totalSources??'não informado')+' |',
 '| Fontes diárias esperadas | '+(coverage.dailyExpected??'não informado')+' |',
 '| Fontes diárias consultadas | '+(coverage.dailySelected??'não informado')+' |',
 '| Fontes diárias acessíveis | '+(coverage.dailyAccessible??'não informado')+' |',
 '| Fontes diárias com falha | '+dailyFailures.length+' |',
 '| Fontes com links temáticos extraídos | '+productive.length+' |',
 '| Fontes acessíveis sem links temáticos | '+empty.length+' |',
 '| Fontes bloqueadas ou com falha de rede | '+failed.length+' |',
 '| Links temáticos encontrados | '+(triage.summary?.linkLeads??0)+' |',
 '| Referências históricas sinalizadas | '+(triage.summary?.historicalReferences??0)+' |',
 '| Candidatos aguardando revisão | '+(review.candidates||[]).length+' |',
 '| Pistas com página acessível | '+(review.candidates||[]).filter(pageAccessible).length+' |',
 '| Pistas sem página acessível confirmada | '+(review.candidates||[]).filter(x=>!pageAccessible(x)).length+' |',
 '| Oportunidades candidatas | '+(review.counts?.opportunities??0)+' |',
 '| Bases e dados candidatos | '+(review.counts?.datasets??0)+' |',
 '| Ferramentas candidatas | '+(review.counts?.tools??0)+' |',
 '| Candidatos com metadados alterados | '+(review.historyPrioritization?.counts?.changed??0)+' |',
 '| Candidatos inéditos com histórico carregado | '+(review.historyPrioritization?.counts?.new??0)+' |',
 '| Candidatos recorrentes | '+(review.historyPrioritization?.counts?.returning??0)+' |',
 '| Links inéditos no histórico disponível | '+(s.new??0)+' |',
 '| Links recorrentes | '+(s.returning??0)+' |',
 '| Links com mudanças detectadas | '+(s.changed??0)+' |',
 '',
 '**Pressão da fila:** '+backlog.status+'; estimativa baseada em '+firstVisits+' primeiras visitas nas últimas 24 h (capacidade configurada por execução: '+dailyCapacity+'). Considera o estoque atual e é recalculada a cada dia.',
 '**Diagnóstico de fontes:** HTTP 200 não confirma extração produtiva; links temáticos ainda não são oportunidades verificadas.',
 ...sourceDiagnostics.slice(0,30).map(x=>'- '+String(x.name||'Fonte sem nome').replace(/[|\n\r]/g,' ')+' — '+x.status),
 sourceDiagnostics.length>30?'- Mais '+(sourceDiagnostics.length-30)+' fontes com lacunas no artefato source-review.json.':'',
 '',
 persistent?'**Persistência:** gravação programada em job separado; confirmar sucesso do job persist.':'**Persistência:** não gravada (execução de teste/PR).',
 !s.stateLoaded?'**Atenção:** não foi carregado histórico anterior; “inédito” significa apenas novo para esta execução.':'Histórico anterior carregado para comparação.',
 '',
 '**Publicações desta execução:** confirmar no catálogo servido após o publicador; aprovações geradas neste workflow não comprovam publicação.',
 '**Verificação editorial:** inspeção técnica não equivale a aprovação. As decisões registradas exigem evidências explícitas.',
 '**Próxima ação:** revisar os candidatos priorizados no artefato editorial-review.json; confirmar fonte primária, escopo, prazo, elegibilidade e duplicatas antes de qualquer inclusão no catálogo.',
 'Menções a datas não equivalem a prazos confirmados. As candidaturas exigem checagem de fonte primária, prazo, elegibilidade e duplicatas.',
 ''
];
const md=rows.join('\n');
fs.writeFileSync('intake/run-summary.md',md);
if(process.env.GITHUB_STEP_SUMMARY)fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY,md+'\n');
console.log(JSON.stringify({report:'intake/run-summary.md',candidates:(review.candidates||[]).length,historyLoaded:!!s.stateLoaded}));
