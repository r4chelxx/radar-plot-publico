# Roadmap de recuperação do Radar 1.0 — 10/12/2026

Base desta varredura: código do PR #701, testes locais e arquivos persistidos da execução de 10/12 às 05h23–05h26, horário da Bahia. Os números abaixo descrevem essa execução anterior às correções do PR. Testes de PR não equivalem à rodada diária em produção.

## P0 — Corrigir o caminho da descoberta à publicação

- [x] Duplicidade no publicador: a leitura conjunta de `opportunities.js` e `public-opportunities.js` considerava publicadas cinco oportunidades que só constam no arquivo interno. A deduplicação passa a usar a versão pública quando disponível.
- [x] Decisões editoriais: o status publicado agora exige correspondência com o catálogo público. Aprovações de ferramenta e base na mesma página são independentes por categoria.
- [x] Oportunidades com nova edição no mesmo URL: a descoberta, o histórico e a fila preservam o sinal de renovação e exigem evidência nova.
- [ ] Conferir em execução completa quantos candidatos inéditos passam por revisão, rascunho, manifesto, publicador e catálogo servido. No snapshot, 11 rascunhos completos reproduzidos com o código do PR foram reconhecidos como fichas já publicadas, portanto não geram inclusões.
- [x] Preparar atualização de edição no mesmo endereço, com prazo novo confirmado, evidência recente e ID público preservado. O manifesto substitui a aprovação anterior apenas nessas condições; o catálogo interno e a ficha pública são atualizados e o changelog registra retificação, sem contar inclusão inédita. Falta a confirmação no fluxo real após integração.

## P1 — Ampliar a coleta verificável

- [x] Gmail: leitura de partes textuais completas e preservação de hashes por versão do extrator no PR.
- [x] Recuperar o checkpoint pré-reset com 2.277 hashes do commit `9c54822e6e0f181fb4d909c99b3327f5bf8a0be5` e preparar a reconciliação idempotente no fluxo diário. O histórico fica na geração `legacy`; os 427 hashes da versão 6 continuam ativos até a migração para o extrator 7. A leitura efetiva das mensagens antigas continua pendente da rodada real.
- [ ] Verificar em rodada real a leitura integral das newsletters Indicator, GIJN, Abraji, Fiquem Sabendo e outras da etiqueta Radar PLOT. Confirmar URLs e itens distintos extraídos, inclusive botões e links finais do HTML.
- [x] A capacidade padrão de resolução de links indiretos Google News foi elevada de 18 para 30 por execução.
- [ ] Medir a conversão de 248 links indiretos ainda sem página original confirmada. Um HTTP 200 do intermediário não comprova a fonte primária.

## P1 — Reduzir a fila sem perder recursos válidos

- [x] A pesquisa e a seleção histórica reconhecem fichas públicas existentes antes de ocupar vagas de inspeção.
- [x] A auditoria preenche vagas com oportunidades, ferramentas e bases classificadas antes de links sem categoria.
- [ ] Reavaliar as 2.821 pendências, das quais 1.622 estavam sem categoria no snapshot. Amostrar e identificar referências de navegação, artigos e recursos reais antes de arquivar ou reclassificar.
- [ ] Diagnosticar por domínio os 70 HTTP 403 e 73 resultados inconclusivos entre 150 URLs auditadas. O intervalo de rechecagem já impede repetição diária, mas não recupera páginas bloqueadas.
- [ ] Revisar os bloqueios que mais afetam dados e ferramentas. A revisão registrou 230 bases sem organização atribuível, 226 sem acesso direto comprovado e 33 ferramentas sem função documentada. Preservar a exigência de prova primária.

## P1 — Publicação, site e auditoria diária

- [x] O monitor de publicação é disparado quando qualquer catálogo público muda, além do changelog. Divergência entre arquivos servidos e checkout passa a ter status inconsistente.
- [x] O relatório distingue aprovações geradas de publicações confirmadas no site.
- [ ] Após integração e rodada completa, comparar IDs e categorias do manifesto, changelog e catálogo realmente servido. Conferir títulos, resumos, fichas individuais, links de regulamento e candidatura, e agrupamento das séries de dados.
- [ ] Confirmar que o relatório diário apresenta o total cumulativo publicado na data local, retificações e inclusões da execução, sem inferir publicação pelo sucesso de coleta ou aprovação.

A rodada completa fica para depois das correções pendentes combinadas. Cada item permanece aberto até ser comprovado pelo fluxo automático e pelo site público.
