# Radar PLOT 1.0 — diagnóstico do funil e roadmap (30/11/2026)

## Resultado executivo

O Radar encontra muito mais links do que consegue transformar em registros publicáveis porque os contadores de descoberta incluem URLs repetidas e páginas ainda sem valor editorial confirmado. Mesmo depois de reduzir duplicatas, o fluxo examina um lote limitado; parte das páginas falha no acesso; e as que carregam precisam fornecer evidência específica para sua categoria. A última publicação diária terminou com **0 oportunidades, 0 ferramentas e 0 bases/dados novos**. A meta de 2 por categoria não foi atingida.

A validação permanece conservadora. Os PRs #524 e #526 corrigiram a extração de fatos explícitos e a matriz de bloqueios. O PR #528 corrigiu campos que se perdiam na ficha e foi confirmado em execução real: os dois rascunhos de oportunidades ficaram sem campos obrigatórios ausentes. Ainda assim, a execução posterior aprovou apenas 1 de 480 candidatos e não publicou registros novos. Os PRs #530 e #532 corrigiram, respectivamente, a atribuição explícita de organização em bases e a validação de nomes institucionais antes da aprovação; ambos foram integrados após os checks. O efeito de #530/#532 na operação real ainda precisa ser medido.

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

## Atualização verificada — execução real após PR #528 (30/11)

- A coleta reportou **3.331 leads brutos**; a triagem reteve **2.003 link leads**, dos quais **1.865 aguardavam verificação editorial**. O histórico registrou 5.477 URLs armazenadas e 3.689 vistas na rodada; 7 eram novas para o histórico, 3.682 recorrentes e nenhuma mudou. URL nova no histórico não significa oportunidade nova.
- A execução inspecionou **480 candidatos**: 374 respostas HTML, 43 erros HTTP, 47 falhas de busca, 6 URLs bloqueadas e 10 respostas não HTML. O sucesso de acesso ficou em 77,9%.
- A aprovação automática passou **1 candidato e bloqueou 479**. A matriz por categoria registrou oportunidades 233, bases/dados 122 e ferramentas 125. Os bloqueios se sobrepõem: oportunidades tiveram 145 sem prazo/fluxo contínuo, 96 sem elegibilidade, 76 sem sinal de chamada e 62 sem escopo jornalístico; bases tiveram 62 sem organização, 21 sem acesso direto/API, 13 sem formato e 8 sem cobertura; ferramentas tiveram 15 sem função e 4 sem condições de acesso.
- A rodada do publisher, iniciada pela execução, terminou com sucesso técnico, mas **0 registros novos**. Produziu 4 rascunhos (2 oportunidades e 2 bases), nenhum pronto para publicar. A correção do PR #528 foi confirmada parcialmente: os rascunhos de oportunidades ficaram sem campos obrigatórios ausentes; as duas bases continuaram sem organização.
- O gate ainda deixou uma aprovação passar com o campo de organização preenchido por uma string hexadecimal. O publisher final a rejeitou como nome institucional inválido. Esse vazamento motivou o PR #532, que valida o nome antes da aprovação automática e inclui teste de regressão. O OpenAlex também ficou bloqueado por já existir no catálogo; duplicata não conta como publicação nova.
- O PR #530 ampliou a extração de atribuições explícitas na página primária (“published/produced/maintained/managed by”) e removeu pontuação final do nome extraído. Os testes da primeira versão detectaram a pontuação; após a correção, os testes de fonte e navegador passaram. Nenhum proprietário é inferido pelo domínio.
- Os PRs #530 e #532 foram integrados. O publisher executado após o merge do #532 reutilizou o estado de rascunhos já disponível, sem nova coleta: 4 rascunhos (2 oportunidades e 2 bases), 0 prontos para publicação; nas bases, `org` continuou ausente em 2. O gate aprovou 1 oportunidade, mas a validação independente removeu o registro OpenAlex já existente; a ficha com organização hexadecimal foi contabilizada em `invalidOrganization: 1` e não entrou na aprovação. Resultado final: 123 registros antigos validados, 0 IDs novos, 0 publicados, contagem diária 0/0/0 e meta não atingida. O teste do #532 passou (15/15 no arquivo de auditoria). Essa execução confirma o bloqueio antecipado do hash, mas não mede a nova extração de organizações de bases, pois não ocorreu nova coleta após o #530.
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

Os testes de descoberta, validação de dados e navegador dos PRs #526, #530 e #532 passaram. A execução real após #528 confirmou a melhora nos rascunhos de oportunidades, mas ainda aprovou só 1 candidato e não produziu publicação nova. Os efeitos dos PRs #530 e #532 dependem da próxima execução operacional.

## Próximas prioridades

### P0 — medir o efeito de #530 e #532 em execução real
1. Conferir se as atribuições explícitas de organização reduzem o bloqueio de bases sem nome institucional sem inferência por domínio.
2. Confirmar que hashes/IDs e frases não institucionais são bloqueados antes de aparecerem em aprovações.
3. Investigar os bloqueios restantes por amostras de fonte primária, categoria por categoria, e corrigir a extração somente quando o fato estiver comprovado.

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
