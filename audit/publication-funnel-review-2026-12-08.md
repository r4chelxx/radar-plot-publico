# Gargalo entre achados e publicação

A fila persistida em radar-state contém uma revisão gerada em 2026-12-07T01:19:55.951Z (6/12 em America/Bahia): 2129 registros, dos quais 2127 pendentes e 2 completos para elaboração de ficha. É uma fotografia anterior à execução de 7/12 à noite, que parou no teste Taz antes de coletar. Portanto, os 2129 registros não são 2129 novos achados de ontem.

Bloqueios agregados (sobrepostos): categoria sem evidência suficiente 1804; página primária acessível 924; post social sem comprovação primária 108; formato 98; cobertura 93; acesso direto 73; sinal de dataset 69; prazo/fluxo contínuo 53; elegibilidade 37; nome específico de indicador 27; função de ferramenta 26. Esses números não devem ser somados como candidatos distintos.

Apenas duas revisões estavam completas: a página de loja do Poynter e a documentação SoilGrids. Isso não comprova que sejam publicáveis: a identidade da chamada da loja, campos finais, frescor, duplicidade e conteúdo público precisam ser avaliados. Não houve inspeção integral dos respectivos candidatos nesta revisão; nenhuma aprovação foi forçada.

Correção reproduzida: Dataset.distribution aceita uma lista na fonte, mas a montagem tratava somente objeto único, perdendo download/formato após a triagem aprovar o candidato. O lote preserva listas de distribuições e nomes estruturados de cobertura geográfica; o acesso direto passa a exigir URL nos campos contentUrl/url, em vez de qualquer string HTTP presente nos metadados. Um teste percorre revisão, montagem e aprovação automática com múltiplas distribuições. Não se atribui ainda esse defeito especificamente ao SoilGrids sem conferir seu registro integral.

21 testes locais relacionados passaram. Permanecem pendentes o rastreamento integral dos dois candidatos, a contagem real por etapa na próxima rodada e a comprovação de novas publicações após integração. Nenhuma nova coleta foi iniciada.
