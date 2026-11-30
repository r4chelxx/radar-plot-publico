# Radar PLOT 1.0 — diagnóstico do funil e roadmap (30/11/2026)

## Resultado executivo

O Radar encontra muito mais links do que consegue transformar em registros publicáveis porque os contadores de descoberta incluem URLs repetidas e páginas ainda sem valor editorial confirmado. Mesmo depois de reduzir duplicatas, o fluxo examina um lote limitado; parte das páginas falha no acesso; e as que carregam precisam fornecer evidência específica para sua categoria. A última publicação diária terminou com **0 oportunidades, 0 ferramentas e 0 bases/dados novos**. A meta de 2 por categoria não foi atingida.

A validação não deve ser afrouxada. A extração de fatos da página oficial foi corrigida no PR #524, mas a rodada real seguinte ainda aprovou apenas 1 de 480 inspeções. O revisor semântico também não reconheceu a frase “Journalists at risk from abroad can apply”, embora a fonte a declare explicitamente. O PR #526 corrige essa linguagem e a atribuição de bloqueios por categoria; os checks de descoberta, dados e intake passaram no último commit, e o teste de navegador ainda está em execução. A correção só será integrada após todos os checks passarem e ainda precisará ser comprovada em execução real.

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
- A auditoria aprovou **1** e bloqueou **479**. A matriz por categoria não era confiável: mostrava 99 bloqueios em “não classificado” embora nenhum candidato dessa categoria tivesse sido inspecionado. A causa era contar pela categoria semântica reclassificada, não pela categoria de origem. A PR #526 passa a preservar as duas dimensões e inclui regressão.
- Na publicação subsequente, o workflow terminou com sucesso técnico, mas identificou **0 registros novos**; as 123 aprovações estavam presentes no catálogo. A meta diária continuou não atingida.
- A saúde da coleta web mostrou **35 fontes saudáveis, 5 falhas e 523 candidatos**; 441 ainda aguardavam revisão e 82 correspondiam a itens do catálogo. Gmail estava indisponível por OAuth HTTP 400 (invalid_grant). Feed, DVS e buscas públicas continuaram coletando; a falha de Gmail reduz cobertura e deve ser tratada separadamente.

## Atualização verificada — execução de 30/11

- A cobertura reportou 3.211 leads brutos; a triagem reteve 2.029 link leads e 1.895 ainda aguardavam verificação. O histórico viu 3.718 URLs; 11 eram novas para a memória persistida, sem que isso implique 11 oportunidades novas.
- A auditoria inspecionou 480 candidatos: 375 respostas HTML, 57 erros HTTP, 35 falhas de busca, 12 respostas não HTML e 1 URL bloqueada. Apenas 1 passou; 479 ficaram bloqueados.
- Com a correção de categoria integrada, a matriz agora reconcilia os 479 bloqueios com a categoria de entrada: oportunidades 235, bases/dados 121 e ferramentas 123. Ela registra separadamente reclassificações para “não classificado”: 30 oportunidades, 4 bases e 70 ferramentas; uma ferramenta foi reclassificada como oportunidade.
- Nos bloqueios de oportunidades, os motivos mais frequentes foram prazo/fluxo contínuo ausente (138), elegibilidade (89), escopo jornalístico (58) e chamada identificável (69). São contagens sobrepostas. A fellowship da TAZ evidenciou uma falha adicional: o revisor reconhecia elegibilidade, mas o construtor não copiava a frase explícita para o campo “escopo”.
- Em bases/dados, apareceram 55 fichas sem organização, 24 sem acesso direto/API, 16 sem formato e 9 sem cobertura. O construtor tinha um caminho que calculava metadado explícito de organização, mas não o usava no registro da base.
- A publicação agendada de 30/11 terminou com 0 registros novos: havia 123 aprovações já presentes, 4 rascunhos elegíveis, 0 fichas prontas para publicação e 3 rascunhos com campos obrigatórios ausentes. A meta de duas publicações por categoria continuou não atingida.
- O Gmail não falhou por nomes de segredos ausentes: o workflow confirmou que as chaves esperadas estavam configuradas. O Google recusou a renovação do acesso com HTTP 400 `invalid_grant`; isso aponta para refresh token inválido/revogado/expirado ou associado a outro cliente OAuth. Os valores permanecem mascarados, então a causa específica não pode ser distinguida pelo log. Fontes web e feeds seguiram ativas.

### Lote seguinte em validação — PR #528

A PR #528 corrige os dois defeitos de construção de ficha sem alterar os gates: transforma frases explícitas de grupo de candidatos em escopo e permite usar a organização estruturada somente quando ela também aparece no texto capturado da fonte oficial. Foram adicionados testes para a frase da TAZ e para a atribuição da organização de uma base. Aguardando os checks antes de integrar; a próxima execução real precisa confirmar se esses campos ausentes diminuem.

## Correções integradas nesta rodada

- **PR #522:** remove busca web, inspeção de páginas e persistência da fila dos checks de pull request. Esses checks agora executam validações e testes sem consumir uma varredura real. Também adiciona contagem dos campos ausentes por categoria nos relatórios.
- **PR #524:** corrige a leitura de elegibilidade explícita como “journalists at risk from abroad can apply”; remove menus, cabeçalhos, rodapés, barras laterais, scripts e estilos do texto usado para extrair fatos; reconhece organizações nomeadas no conteúdo principal; usa o dia local da Bahia para limites de datas; rejeita datas impossíveis. O gate e os critérios de publicação permanecem iguais.
- **PR #524:** adiciona matriz de auditoria por categoria, status da página e motivo de bloqueio para que o relatório deixe de somar todos os problemas em um único total.

Os testes de descoberta, validação de dados e navegador passaram antes da integração. A execução real posterior ao PR #524 ocorreu na noite de 28/11 (horário de Salvador): o parser extraiu melhor a página TAZ, mas a aprovação permaneceu baixa. O PR #526 ainda aguarda o último check de navegador; não há evidência de que suas correções tenham aumentado aprovações ou publicações reais.

## Próximas prioridades

### P0 — confirmar a extração corrigida em execução real
1. Conferir o resultado de descoberta iniciado pelo merge do PR #524.
2. Verificar se a chamada de fellowship do exemplo é estruturada corretamente e passa todos os gates, incluindo duplicidade, URL oficial e ficha completa.
3. Usar a nova matriz por categoria para escolher exemplos reais de bloqueio de dados e ferramentas e corrigir extração apenas onde a fonte primária comprove o campo.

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
