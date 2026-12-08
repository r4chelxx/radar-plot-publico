# Correções de acesso em fichas — 8 de dezembro de 2026

Lote decorrente da auditoria de 7/12. Alterações preparadas no PR 625; ainda não publicadas.

- Rest & Resilience Fellowship 2027: o endereço individual taz.de/taz-panterstiftung/rest-resilience-fellowship/!v=2c0b2d3c-7081-46a5-9256-f9fb6ebf81f2/ retornou 404. A página oficial https://network.panterstiftung.de/opportunities-en/ preserva o anúncio e confirma 6/12/2026 às 23:59 CET. Regras e acesso passam a apontar para essa referência oficial. A chamada permanece encerrada; a página lista vários programas e não é um novo formulário de candidatura.
- CNES: o endereço anterior https://dadosabertos.saude.gov.br/dataset/cnes-cadastro-nacional-de-estabelecimentos-de-saude apresentou falhas de rede no auditor. A ficha passa a abrir https://cnes.datasus.gov.br/ e aponta documentação oficial https://wiki.datasus.gov.br/cnes/index.php/Portal_CNES e catálogo de serviços https://datasus.saude.gov.br/interoperabilidade-catalogo-de-servicos/ . Corrigida a frequência declarada para competência mensal e o período de download documentado, a partir de junho de 2017. Não se presume que o serviço antigo foi descontinuado ou que todos os arquivos do portal estão disponíveis.
- Seade Trabalho: documentação alternativa específica no catálogo estadual https://www.governoaberto.sp.gov.br/dataset/emprego-rendimentos-e-ocupacoes ; o endereço de origem foi preservado.
- Seade Saúde: documentação alternativa específica no catálogo estadual https://dadosabertos.sp.gov.br/dataset/saude ; o endereço de origem foi preservado.

As páginas da Seade foram localizadas na indexação web; a abertura direta pelo serviço de consulta falhou. Não se afirma recuperação do acesso no runner nem equivalência de todos os recursos e versões. Demais falhas dos portais Saúde/Seade permanecem abertas. Não foi feita substituição em massa de domínios ou de APIs por páginas genéricas.

Validação local do catálogo: zero erros e zero avisos. Seis testes relacionados passaram. A disponibilidade de rede deve ser medida em auditoria posterior.
