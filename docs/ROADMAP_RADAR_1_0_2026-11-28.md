# Radar PLOT 1.0 — diagnóstico do funil e roadmap (30/11/2026)

### Atualização verificada — bloqueio de execução e rodada automática (01/12/2026)

- A execução `Radar source discovery` no commit `9d3438c` falhou antes de buscar fontes. A suíte executada no início do workflow revalidou o catálogo e parou porque três oportunidades ainda estavam marcadas como abertas com prazo 30/11 vencido em horário da Bahia. As etapas de coleta e auditoria foram puladas; o publisher foi igualmente pulado.
- PR #544 reconcilia os estados: ONU DPoA e Vital Impacts encerradas, conforme páginas oficiais; CFR Murrow em monitoramento durante a divergência entre a data exibida na página e o fechamento do formulário em 01/12 às 05:00 UTC (02:00 na Bahia).
- PR #545 altera prazo vencido para aviso de qualidade na validação geral, sem mexer nos gates de evidência/publicação. A regressão e as validações do PR passaram. Isso impede que um vencimento de catálogo derrube toda a busca.
- A rodada real do próprio workflow após o merge do #545 concluiu em cerca de **4min50s** e inspecionou **600** candidatos: **486 HTML** (81%), 42 erros HTTP, 51 falhas de busca, 17 respostas não HTML e 4 URLs bloqueadas. Foram **2.674 links brutos** e **2.078 link leads**; 1.933 ainda não verificados editorialmente. A cobertura esperada foi 26 fontes diárias: 20 acessíveis e 6 falharam; 18 fontes ficaram bloqueadas/erro HTTP.
- A auditoria automática aprovou **0/600**. Por categoria: 271 oportunidades, 162 bases/dados e 167 ferramentas inspecionadas. Os bloqueios mais frequentes foram prazo/chamada/elegibilidade nas oportunidades; falta de organização e comprovação de acesso/formato nas bases; falta de evidência de função e categoria nas ferramentas.
- O publisher automático terminou, mas publicou **0/0/0**. Gerou 3 rascunhos; nenhum estava pronto: 2 bases sem organização confirmada e 1 oportunidade desatualizada. As 122 aprovações existentes eram idempotentes e não viraram novos registros. A meta diária segue não atingida.
- Estado atual: o pipeline voltou a executar ponta a ponta, mas a qualidade/extração ainda não converte achados em itens válidos. Próximo lote deve priorizar recuperação dos fatos explícitos das páginas primárias (especialmente prazo, elegibilidade e organização) e reduzir a parcela não HTML, sem relaxar os requisitos. Gmail continua sendo uma falha de cobertura separada já documentada acima.

# Resultado executivo

O Radar encontra muito mais links do que consegue transformar em registros publicáveis porque os contadores de descoberta incluem URLs repetidas e páginas ainda sem valor editorial confirmado. Mesmo depois de reduzir duplicatas, o fluxo examina um lote limitado; parte das páginas falha no acesso; e as que carregam precisam fornecer evidência específica para sua categoria. A última publicação diária terminou com **0 oportunidades, 0 ferramentas e 0 bases/dados novos**. A meta de 2 por categoria não foi atingida.

A validação permanece conservadora. Os PRs #524 e #526 corrigiram a extração de fatos explícitos e a matriz de bloqueios. O PR #528 corrigiu campos que se perdiam na ficha e foi confirmado em execução real: os dois rascunhos de oportunidades ficaram sem campos obrigatórios ausentes. Ainda assim, a execução posterior aprovou apenas 1 de 480 candidatos e não publicou registros novos. Os PRs #530 e #532 corrigiram, respectivamente, a atribuição explícita de organização em bases e a validação de nomes institucionais antes da aprovação; ambos foram integrados após os checks. A execução real pós-merge #530/#532 mostrou que o bloqueio antecipado funciona, mas a lacuna de organização em bases permanece e a meta diária segue zerada.

## Cadeia observada

| Etapa | Métrica | O que significa |
|---|---:|---|
| Links brutos extraídos | 3.307 | Soma antes da deduplicação e da triagem editorial |
| URLs após deduplicação | 1.998 | 1.309 repetições removidas; não são 1.998 oportunidades novas |
| Links ainda sem verificação editorial | 1.864 | Candidatos a examinar, não itens elegíveis para publicação |
| Candidatos na fila histórica | 5.020 | Mistura de registros antigos e URLs recorrentes de várias categorias |
| Páginas inspecionadas na execução | 480 | Limite operacional por execução; 478 eram históricas e 2 novas |
| Lote elegível para rechecagem | 126 | A seleção completou o lote com rotação de itens ainda dentro do intervalo de rechecagem |
| Inspeções com resposta HTML | 336 (70%) | Única parte do lote em que o parser conseguiu analisar uma página HTML |
| Inspeções sem HTML aproveitável | 144 (30%) | 77 erros HTTP, 53 falhas de rede, 4 URLs bloqueadas e 10 respostas não HTML |
| Aprovações automáticas | 0 de 480 | Nenhuma ficha passou pela evidência e validação independentes |
| Publicações novas no ciclo diário posterior | 0 / 0 / 0 | O deploy ocorreu, mas não houve acréscimos no catálogo |

O relatório de histórico registrou 3.676 URLs vistas na execução: 3.673 recorrentes e 3 inéditas no histórico. “Inédita” significa apenas que a URL não estava na memória persistida; não confirma oportunidade nova, atual ou publicável. A diferença entre 3.307 links brutos e 1.998 URLs após triagem mostra por que a contagem de links pode parecer alta sem representar novos recursos.

A fila de 5.020 contém 747 candidatos classificados como oportunidades, 216 como dados/bases, 285 como ferramentas e 3.810 ainda sem categoria específica. O sistema prioriza as três categorias do catálogo, mas não consegue tratar a categoria “não classificado” como item publicável.

## Motivos de bloqueio observados

Os 480 bloqueios são contagens sobrepostas: uma ficha pode falhar em mais de um requisito.

- **Oportunidades:** 99 sem prazo futuro/fluxo contínuo confirmado, 99 sem elegibilidade expressa, 66 sem escopo jornalístico claro e 52 sem sinal suficiente de chamada. Uma página oficial dizia que jornalistas em situação de risco no exterior podiam se candidatar a uma fellowship de 2027; o extrator identificou o prazo, mas não a elegibilidade nem a organização responsável.
- **Dados e bases:** 60 sem organização extraída; 20 sem prova de download/API/acesso direto; 13 sem formato identificável; 7 sem cobertura temporal ou geográfica. Algumas URLs eram páginas de catálogo, diretórios ou portais, não a ficha individual do conjunto.
- **Ferramentas:** 15 sem função documentada na página inspecionada. Outras páginas falharam no acesso ou não tinham nome, função, descrição e URL do produto comprovados.
- **Acesso:** entre os 77 erros HTTP, houve 26 respostas 403 e 50 respostas 404. O estado 403 pode ser bloqueio automatizado, não prova de link inválido; 404 persistente pode indicar link antigo, redirecionamento ruim ou item removido. Hoje isso reduz o material que chega à extração.

Há casos em que a validação corretamente impede publicações — notícia, página inicial, evento, diretório, item encerrado ou conjunto sem prova de acesso. A correção é recuperar fatos explícitos de páginas oficiais e reduzir falhas de acesso, preservando o bloqueio quando a fonte não comprovar o item.

## Por que os achados não viram publicações

1. **Descoberta conta links, não itens:** fontes monitoradas repetem URLs, apontam para páginas iniciais e incluem links de navegação. Deduplicar resolve apenas parte; ainda é preciso separar uma chamada, base ou ferramenta real.
2. **A fila contém muito histórico:** na execução observada, 478 dos 480 itens auditados eram históricos. Foram só 2 novas URLs inspecionadas, embora o histórico tenha visto 3 URLs inéditas.
3. **O acesso falha em 30% do lote:** páginas bloqueadas ou indisponíveis não fornecem conteúdo confiável para as fichas.
4. **Os fatos não são extraídos de forma uniforme:** o parser reconhecia algumas formas de prazo/elegibilidade, mas perdia outras. A página pode conter o fato e ainda assim faltar o campo estruturado na ficha.
5. **Os campos variam por categoria:** uma base precisa comprovar qual conjunto é, quem o publica, cobertura, formato e acesso; uma ferramenta precisa comprovar produto e função; uma oportunidade precisa comprovar chamada, organização, elegibilidade e prazo/fluxo contínuo.
6. **O publisher estava operacional, sem material novo aprovado:** uma rodada recebeu 4 rascunhos; 3 tinham campos obrigatórios ausentes e o item aprovado já existia no catálogo. A rotina de deploy pode concluir com sucesso sem publicar item novo.

## Atualização verificada — execução de 28/11 e publicação de 29/11

- A coleta web reportou **3.154 links encontrados**. A triagem reteve **1.964 link leads**, dos quais **1.831 ainda não estavam verificados editorialmente**. Esses contadores representam links/candidatos, não oportunidades novas.
- O histórico viu **3.656 URLs**, com **7 inéditas no histórico**, 3.649 recorrentes e 2 alteradas. “Inédita” segue significando URL nova na memória, não item elegível.
- A execução inspecionou **480 candidatos**: **392 tiveram HTML**, 41 deram erro HTTP, 34 falharam na busca, 12 não eram HTML e 1 foi bloqueado. A fila de candidatos persistida chegou a **5.120**.
- A auditoria aprovou **1** e bloqueou **479**. A matriz por categoria não era confiável: mostrava 99 bloqueios em “não classificado” embora nenhum candidato dessa categoria tivesse sido inspecionado. A causa era contar pela categoria semântica reclassificada, não pela categoria de origem. A PR #526 agora preserva as duas dimensões, validado na execução de 30/11.
- Na publicação subsequente, o workflow terminou com sucesso técnico, mas identificou **0 registros novos**; as 123 aprovações estavam presentes no catálogo. A meta diária continuou não atingida.
- A saúde da coleta web mostrou **35 fontes saudáveis, 5 falhas e 523 candidatos**; 441 ainda aguardavam revisão e 82 correspondiam a itens do catálogo. Gmail estava indisponível por OAuth HTTP 400 (invalid_grant). Feed, DVS e buscas públicas continuaram coletando; a falha de Gmail reduz cobertura e deve ser tratada separadamente.

## Atualização verificada — execução real após PRs #530/#532 (30/11)

- A coleta operacional posterior aos PRs #530 e #532 encontrou **3.382 leads brutos**; reteve **2.050 link leads**, dos quais **1.911 continuavam sem verificação editorial**. A cobertura consultou 193 fontes: 26 eram esperadas na janela diária, 19 acessíveis e 7 falharam; o resumo registrou 19 fontes bloqueadas/erro HTTP. O histórico tinha 5.498 URLs armazenadas e viu 3.728; 4 eram novas para a memória persistida e 3.724 recorrentes. “Nova” não significa novo item publicável.
- Foram inspecionados **480 candidatos**: 390 respostas HTML, 40 erros HTTP, 37 falhas de busca, 12 respostas não HTML e 1 URL bloqueada. A taxa de HTML caiu para **81,3%**, ante 87,3% no ciclo posterior ao #530.
- A aprovação automática passou **1 ficha e bloqueou 479**. A matriz de origem registrou oportunidades 230, bases/dados 124 e ferramentas 126. Os bloqueios se sobrepõem: oportunidades tiveram 157 sem prazo/fluxo contínuo, 102 sem elegibilidade, 83 sem chamada identificável e 62 sem escopo jornalístico; bases tiveram 57 sem organização, 24 sem acesso direto/API, 16 sem formato e 9 sem cobertura; ferramentas tiveram 14 sem função.
- O construtor gerou 4 rascunhos (2 oportunidades e 2 bases), nenhum pronto para publicar. Os rascunhos de oportunidade continuam completos após o #528; as duas bases continuam sem organização. A correção do #530 não resolveu esse caso residual, pois a página primária inspecionada não forneceu uma atribuição institucional que o extrator pudesse confirmar.
- O gate do #532 detectou **1 organização inválida antes da aprovação** (invalidOrganization: 1). O publisher removeu o OpenAlex por já existir no catálogo, validou 123 aprovações existentes, incorporou 0 IDs novos e publicou **0 oportunidades, 0 ferramentas e 0 bases/dados**. A meta diária permaneceu não atingida.
- O ciclo operacional após o #530 (run #868) encontrou 3.458 leads, 2.240 link leads e 2.107 ainda não verificados; inspecionou 480 URLs com 419 HTML (87,3%) e registrou 69 campos org ausentes. No ciclo após #532 (run #870), esse total foi 63 (6 em oportunidades e 57 em bases). Como a seleção rotativa muda de ciclo para ciclo, isso é uma redução pequena, não prova de resolução; as duas fichas de bases prontas para drafting continuaram sem organização.
- O PR #530 ampliou a extração somente para verbos de atribuição seguidos por entidade explícita na fonte primária e normaliza a pontuação terminal. O PR #532 aplica ao início do fluxo a mesma validação institucional do publisher final. Ambos passaram nos checks; o #532 também passou pelo ciclo operacional e bloqueou o hash sem enfraquecer a validação.
- Gmail: o workflow encontrou os nomes dos segredos esperados configurados, mas a renovação OAuth foi recusada com HTTP 400 `invalid_grant`. Portanto, não há evidência de chave ausente; o token de renovação foi rejeitado pelo Google. Como o valor fica mascarado, o log não distingue expiração, revogação ou divergência entre token e cliente OAuth. A cobertura web e feeds continua coletando sem depender dessa fonte.

### Estado dos lotes

- **PR #528 — integrado:** copia escopo explícito de elegibilidade e usa organização estruturada somente quando corroborada no texto da fonte primária.
- **PR #530 — integrado:** extrai verbos adicionais de atribuição institucional explícita e normaliza pontuação terminal.
- **PR #532 — integrado:** rejeita organização que não passa a mesma validação institucional aplicada no publisher final, antes de criar aprovação.
- **Meta diária:** permanece não atingida. O publisher mais recente publicou 0 oportunidades, 0 ferramentas e 0 bases/dados. Ainda é necessária uma execução de descoberta agendada/operacional após o #530 para medir a extração de organizações nas fontes primárias.

## Correções integradas nesta rodada

- **PR #522:** remove busca web, inspeção de páginas e persistência da fila dos checks de pull request. Esses checks agora executam validações e testes sem consumir uma varredura real. Também adiciona contagem dos campos ausentes por categoria nos relatórios.
- **PR #524:** corrige a leitura de elegibilidade explícita como “journalists at risk from abroad can apply”; remove menus, cabeçalhos, rodapés, barras laterais, scripts e estilos do texto usado para extrair fatos; reconhece organizações nomeadas no conteúdo principal; usa o dia local da Bahia para limites de datas; rejeita datas impossíveis. O gate e os critérios de publicação permanecem iguais.
- **PR #524:** adiciona matriz de auditoria por categoria, status da página e motivo de bloqueio para que o relatório deixe de somar todos os problemas em um único total.

Os testes de descoberta, validação de dados e navegador dos PRs #526, #530 e #532 passaram. A execução real após #532 confirmou o bloqueio de organização inválida antes da aprovação, mas ainda aprovou só 1 candidato e não publicou itens novos. O #530 reduziu modestamente os bloqueios de organização em contagem geral, sem corrigir as duas fichas de bases usadas para drafting.

## Próximas prioridades

### P0 — resolver organizações ausentes em bases
1. Inspecionar as duas fontes primárias que geraram os rascunhos sem organização e verificar se a entidade aparece em JSON-LD, metadados institucionais, rodapé editorial ou documentação vinculada.
2. Se a fonte não identificar o publicador, deixar a ficha bloqueada e buscar um catálogo/API oficial que atribua o recurso; não inferir pelo domínio.
3. Amostrar as outras 57 bases bloqueadas por organização para separar lacuna real da fonte, falha do parser e extração de metadado estruturado.

### P0 — preservar o gate de organização
1. Manter o bloqueio antecipado de hashes/IDs e frases que não são nomes institucionais.
2. Confirmar que a validação funciona no fluxo compartilhado e legado (regressões dos PRs #532 e #535).
3. Não contar uma aprovação técnica ou duplicata do catálogo como item novo publicado.

### P1 — recuperar conteúdo de páginas inacessíveis
1. Tratar 403/429 como inconclusivos e buscar alternativas oficiais (feeds, APIs, páginas espelho oficiais e links de candidatura).
2. Revalidar 404 antes de arquivar, preservando a distinção entre item removido e URL de descoberta desatualizada.
3. Registrar por candidato a URL de descoberta, URL final, tentativas, erro e fonte alternativa encontrada.

### P1 — aumentar achados novos com qualidade
1. Abrir fontes globais e buscas temáticas complementares, priorizando páginas específicas de chamadas, produtos e bases em vez de listas genéricas.
2. Acompanhar URLs inéditas por categoria, e não somente volume bruto de links. Um ciclo que encontra milhares de repetições não substitui uma pesquisa nova.
3. Manter lote alto de inspeção e medir o custo por página acessível e por ficha estruturada. Aumentar o limite sem corrigir 403/404 e extração só amplia o backlog processado sem resolver a publicação.

### P2 — manter a meta verificável
A cada dia, contar **novos IDs incorporados ao catálogo** em oportunidades, ferramentas e dados/bases, confirmar o changelog e o deploy e abrir/atualizar a issue de déficit quando qualquer categoria ficar abaixo de 2. “Workflow success”, aprovação de item duplicado e atualização de status não contam como publicação nova.

## Critério de conclusão

O Radar só será declarado plenamente funcional depois que um ciclo agendado de ponta a ponta encontrar, verificar e publicar 2 novos itens em cada categoria, confirmar esses seis ou mais novos registros no catálogo e changelog públicos e demonstrar que não são páginas genéricas, duplicatas, itens encerrados ou itens classificados incorretamente.


## Atualização operacional — execução #872 e correções de 30/11

- O PR #537 elevou o teto de inspeção de 480 para 600. Na execução real #872, foram auditados **600 links** (505 HTML; 84,2% de sucesso), com **6 URLs novas** na rodada. A aprovação gerou 1 candidato, mas ele já estava coberto por estado anterior; a publicação permaneceu em **0 novos registros**. A meta diária segue abaixo de 2 por categoria.
- O artefato da rodada revelou uma falsa ferramenta: `https://ai.planet.com/signin` foi tratada como ferramenta a partir do título do produto, e o caminho de login foi contado como evidência de acesso. O PR #538 alinhou a evidência de termos ao gate final. Lote seguinte remove o atalho que tratava login como prova de acesso e transforma o caso em regressão explícita.
- A mesma execução encontrou uma oportunidade real da taz Panter Foundation com prazo e elegibilidade expressos. O nome foi extraído como `the taz Panter Foundation`, mas bloqueado porque o validador exigia primeira letra maiúscula. O lote seguinte normaliza o artigo inicial para `The taz Panter Foundation` sem inferir entidade ou alterar a grafia da marca e valida a ficha contra o gate de publicação.
- Foi identificado um defeito de automação: os arquivos `scripts/build-automated-publications.js` e `tests/automated-publication.test.js` não estavam nos filtros de caminhos do workflow de source discovery. Assim, alterações nesse gate não disparavam uma nova auditoria real. Este lote adiciona script e teste aos gatilhos e executa a regressão de publicação nos checks de descoberta.
- O workflow de publicação concluiu sem erro técnico, mas removeu a ferramenta Planet e manteve **0 novos registros**. Workflow verde não é considerado sucesso editorial.


## Qualidade da ficha publicada em 30/11

- A execução #46498400011, já com as correções #538/#539, inspecionou 600 links (442 HTML; 73,7% de sucesso técnico). A oportunidade taz foi aprovada com fonte oficial, prazo e atribuição de organização confirmados. O publicador incorporou 1 nova oportunidade; a meta diária de 2 por categoria continua pendente.
- A revisão da ficha publicada encontrou outro defeito: atributos Vue contendo operadores `>` atravessaram a remoção de tags regex e entraram no escopo; a busca temática varria o texto integral da página e adicionou “Meio ambiente” sem relação com a chamada. O lote atual substitui a remoção frágil por leitura de tags com controle de aspas, restringe temas a título/resumo/escopo e limpa a ficha publicada com base na fonte oficial.
- O reprocessamento após a primeira publicação reconheceu a fellowship como já existente e não criou duplicata. A atualização atual preserva o ID e a URL oficial.


### 2026-11-30 — reconciliação de aprovações e temas editoriais
- A extração de texto agora respeita aspas em atributos HTML, evitando que `>` dentro de atributos interrompa a remoção de tags.
- Os temas de oportunidades são inferidos pelo título e pela elegibilidade verificada, sem usar menções incidentais da descrição geral da página.
- O merge das aprovações deduplica URLs oficiais entre campos `url`, `rules`, `apply` e `review.officialUrl`; a aprovação antiga da taz, já substituída no catálogo, foi removida do manifesto ativo. Conflitos da mesma identidade continuam bloqueados; só aliases com IDs diferentes e a mesma URL oficial são descartados.
- A descoberta segue bloqueada por evidência insuficiente; esse lote corrige qualidade e persistência sem afrouxar os critérios editoriais.


### 2026-11-30 — ruído de links e capacidade real
- A extração dos links internos agora remove conteúdo executável dentro de âncoras e só expande paginação explícita de avanço, evitando seguir links “Last Page” e rótulos PrimeFaces.
- A estimativa de primeira passagem da fila usa a capacidade efetiva reportada pela auditoria (limite configurado de até 600 por rodada), em vez do valor antigo fixo de 40.
- A fila ainda exige revisão editorial independente; a redução de ruído e a correção da estimativa não aprovam nem publicam candidatos.


### 2026-12-01 — extração de metadados estruturados
- Os extratores de JSON-LD e do estado da página agora respeitam aspas em atributos `<script>`, inclusive quando um atributo contém `>`.
- A correção cobre metadados de oportunidades, datasets e evidências editoriais e inclui regressões para JSON-LD e `__NEXT_DATA__`.
- O objetivo é recuperar campos comprováveis, como organização, sem preencher valores por inferência nem relaxar o gate de publicação.


### 2026-12-01 — validação após #547 e gargalos ainda abertos
- A execução automática #46574796186 (push no commit #547) terminou tecnicamente bem, mas examinou 600 páginas, com 478 HTML (79,7%), gerou **0 aprovações automáticas** e não acrescentou novas aprovações ao catálogo. O publicador #46575359987 e a rodada agendada #46575447110 terminaram com **0 novos registros**; meta diária não atingida.
- Na amostra, os bloqueios mais frequentes continuam sendo, para oportunidades, prazo (163), elegibilidade (120), sinal de chamada (89) e escopo (69); para datasets, produtor ausente (81); para ferramentas, evidência de categoria (117) e função (21). Os números são bloqueios de revisão, não confirmação de que cada candidato seja válido.
- O fallback de publisher explícito em JSON-LD do #547 não reduziu o bloqueio de produtor nesta execução. Não há evidência para declarar melhora operacional; investigar a estrutura dos 81 casos antes de escolher um novo parser.
- O workflow separado de auditoria de URLs #46566017474 terminou: 1.471 OK, 49 falhas de rede, 85 bloqueios, 4 respostas de servidor, 1 suspeita e 125 inconclusivos persistentes. Essa auditoria não substitui a busca diária nem gera publicação.
- Pendências prioritárias: (1) inspecionar exemplos reais dos bloqueios por categoria no artefato da execução para separar dados ausentes de extração defeituosa; (2) corrigir extração de metadados só onde a evidência primária sustentar; (3) repetir uma execução automática do Radar e aferir candidatos aprovados, novos registros e meta por categoria; (4) verificar que ferramenta ou dataset falsamente classificados não entrem no catálogo. Critérios de publicação permanecem íntegros.
