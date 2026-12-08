# Reprodução do gargalo real: SoilGrids e Poynter

Inspecionados os registros na fila radar-state atualizada em 2026-12-07T01:22:57.468Z.

SoilGrids: o registro de docs.isric.org/globaldata/soilgrids/index.html passa na triagem, mas a montagem anterior produz missingFields=[org,limitations]. Fonte sem JSON-LD; evidência registra incerteza das previsões, intervalo de 90%, suspensão temporária da REST API e acesso WebDAV/VRT. Com a correção, identifica ISRIC no domínio oficial e preserva limitações explícitas, download, formato e resolução espacial. Também deixa de usar a data de atualização da documentação como frequência dos dados. Reexecução local do registro real com a data histórica da própria consulta produziu zero campos faltantes e uma aprovação automática. Não houve tradução real, publicação ou reconsulta da fonte. A evidência já vencida continua bloqueada para aprovação hoje.

Poynter: poynter.org/shop é catálogo de treinamentos com datas e critérios de cursos diferentes. A triagem anterior juntava esses sinais e marcava a página completa; o publicador já recusava o catálogo. A triagem agora reconhece o diretório como pendente de identificação dos recursos individuais, sem tratá-lo como chamada única. A descoberta e inspeção dos filhos ainda precisam ser avaliadas; não foi criada aprovação.

23 testes relacionados passaram. As correções ainda precisam integração e validação em execução real. Não representam 23 itens publicados nem recuperação da meta diária.
