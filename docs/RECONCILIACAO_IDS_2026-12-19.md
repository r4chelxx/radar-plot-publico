# Conciliação dos anúncios históricos — 19/12/2026
Escopo: ação F2 da auditoria de 17/12. Nenhuma coleta ou publicação automática foi executada.
Comparação do changelog com as fichas públicas do checkout de 19/12, incluindo os aliases. O universo atual é de 16 IDs mencionados que não existem mais como fichas independentes (a auditoria inicial indicava 15).

## Destinos identificados
- RSF Berlin: alias já registrado para `auto-16657c34a2c8492d`.
- DNSlytics e QuitérIA: consolidação do PR 775, preservando os dois IDs antigos.
- Seis séries da Parceria Global para a Educação: conferidas no catálogo do commit [402053d](https://github.com/r4chelxx/radar-plot-publico/blob/402053d7404dbd214d9d15433415370264520d8b/data/datasets.js). O código completo do indicador e a fonte 34 coincidem com as fichas atuais. Os IDs abreviados `auto-ec4fb6c7d60ac7c7`, `auto-c8edffb844e0c9ee`, `auto-e14c628b4d6e9e57`, `auto-edbf5f189707fffb`, `auto-2b830c2aa8a798c5` e `auto-9ab76409e70984d0` passam a apontar para os respectivos IDs completos. A última série tem a mesma identidade de indicador, embora a consulta atual use country/all.
- MIT Knight Science Journalism Fellowship: anúncio de 13/12 no [402053d](https://github.com/r4chelxx/radar-plot-publico/blob/402053d7404dbd214d9d15433415370264520d8b/data/public-opportunities.js), edição 2027–28, prazo de 09/01/2027; substituído pela ficha oficial `mit-ksj-academic-2027-28`.
- OSINT Navigator: o [catálogo inicial](https://github.com/r4chelxx/radar-plot-publico/blob/59d605ebe50cab179742c71ed80003e485b74d1c/data/tools.js) confirma o ID `osint-navigator` e o endereço https://navigator.indicator.media/; atual `indicator-osint-navigator`.

## Cinco casos sem destino final
| ID | Nota de investigação |
| --- | --- |
| auto-c3d55c7d2513ecb1 | USAID: fonte 34, 5.1.5_GHA.TOTA.AID.USAID; a ficha antiga informava divergência entre Gana e Djibuti e foi removida entre 623cffd e f8a289c. Não restaurar sem confirmar a atribuição. |
| auto-45c8b7f5ce86139d | WFP: fonte 34, 5.1.6_GHA.TOTA.AID.WFP; mesma divergência geográfica. |
| auto-06fe11fa64b7e1e2 | DFID: fonte 34, 5.2.1_GHA.BAS.AID.DFID; título antigo cita Djibuti e amostra registra metas. Validar desembolso e território antes de decidir. |
| auto-aa91f4899886ba3e | Platform Extractivism by Julian Posada; anúncio histórico sem ficha atual. Recuperar URL e decisão original, não presumir ferramenta. |
| auto-d245cd20c8cc5461 | Journalism and Media Opportunities / LinkedIn; script rewrite-public-content.py lista a retirada. Confirmar referência e preservar motivação de exclusão em registro persistente. |

Os aliases não representam inclusões e não satisfazem a meta diária. F2 não deve ser encerrada enquanto houver casos sem conciliação definitiva, mesmo que o PR seja integrado.
