#!/usr/bin/env python3
"""One-time editorial migration: replace copied/process copy with user-facing facts."""
from __future__ import annotations
import json, re
from pathlib import Path

ROOT=Path(__file__).resolve().parents[1]

OPPORTUNITIES={
"auto-bb0102a309c11199":"Bolsas do National Press Club para estudantes de jornalismo do ensino médio, graduação e pós-graduação. As inscrições para a edição de 2027 ficam abertas até 15 de março.",
"auto-4e15f03a4129d1d8":"Fellowship de um semestre do Knight Science Journalism Program, criada em homenagem ao jornalista científico egípcio Mohammed Yahia. A chamada oficial informa público elegível, apoio e calendário da edição.",
"fd84e850b51d43d439eea917135e10b90b79fedd62c5f808a56248c50fb77c50":"O Southern Africa Accountability Journalism Project concede bolsas para reportagens investigativas e oferece acompanhamento editorial a jornalistas da região. Consulte a chamada oficial para países elegíveis, valores e prazos.",
"b45070e9d4dabfb55eb4edbe6a851ffcd200473f6429555a374f7c0ac7db3e88":"Fellowship da Universidade de Michigan para jornalistas em meio de carreira, com apoio informado de US$ 85 mil e US$ 5 mil para mudança. O prazo cadastrado para candidaturas internacionais foi 1º de dezembro de 2026.",
"25f3ecac9078807ca06cb298c039f7081cf070b5cc38669093b8dccb9283f94b":"Oferece a jornalistas em atividade um ano em Harvard para desenvolver um programa próprio de estudos. A modalidade internacional é destinada a pessoas sem cidadania dos Estados Unidos, inclusive quem trabalha no país.",
"2f8dbafd33f988df9c4c2792e6eafc2e4e67f6786c175432f1171eadfa3dc793":"Chamada do Creative Europe com orçamento total informado de € 3,5 milhões para projetos transfronteiriços de educação midiática contra desinformação e manipulação informacional. A página oficial detalha consórcios elegíveis, duração e despesas aceitas.",
"578ad193d27b574e54ef5fb0b29776357edd23ef315178e2dbb8f1ab025c1a61":"Sétima chamada anual para colaborações transfronteiriças entre organizações de mídia europeias, com foco em modelos de negócio inovadores ou projetos jornalísticos. Os projetos selecionados devem durar 24 meses.",
"auto-16657c34a2c8492d":"Recebe em Berlim jornalistas com ao menos três anos de experiência que trabalham em países com restrições à liberdade de imprensa. A edição de 2027 aceita inscrições até 15 de dezembro de 2026 e exige possibilidade de retorno ao país de residência após o programa.",
"0818823314291163b0839f15267f9fbcf83e85040476ee78fc27944e599653bb":"Oferece seis meses em Berlim a jornalistas profissionais estrangeiros em situação de risco por causa do trabalho. Exige inglês funcional, passaporte válido e possibilidade de retorno ao país de origem; a edição cadastrada recebe inscrições até 6 de dezembro de 2026.",
"auto-88af5c980681b9a5":"Premia investigações jornalísticas transfronteiriças realizadas por equipes com integrantes em pelo menos dois países participantes do Creative Europe. A candidatura deve ser enviada em inglês; a edição cadastrada encerrou as inscrições em 1º de dezembro de 2026.",
"auto-dd02e3a4796ccaa2":"Fellowship para jornalistas que investiguem desigualdades de saúde na Califórnia. A edição de 2027 prevê atividades entre março e julho e uma semana presencial de treinamento em Los Angeles.",
"auto-573df7014317ef17":"Financia projetos de jornalistas profissionais sobre florestas tropicais, com apoio vinculado à produção da reportagem. Consulte a chamada oficial para valores, formatos aceitos e requisitos da rodada vigente.",
"auto-af617f7cd9e07ba7":"Recebe jornalistas de países com restrições à liberdade de imprensa para uma residência anual em Berlim. A página oficial detalha duração, apoio oferecido e critérios da edição vigente.",
"4f8d53a2e6da3256e22435b61f80122508e27a9d28bcdfdc7f06d59bc794afad":"Financia propostas de jornalistas freelancers ou contratados sobre oceanos e pesca. A chamada oficial informa os temas prioritários, despesas cobertas e condições da rodada.",
"56c9f54211495a3c7d4e6a24422c89255fef3865246e9683380ac2a22bd3e35b":"Seleciona quatro jornalistas ou educadores para desenvolver, ao longo de um ano, um projeto jornalístico extenso sobre educação na Columbia Journalism School. Há modalidades residencial e não residencial.",
"088211e0604559fd090f68d856ea6e4968716c7d5800b9adbfa5ed659142df55":"Oferece a jornalistas selecionados um ano acadêmico de estudo, colaboração e acesso aos recursos da Universidade de Michigan para desenvolver um projeto jornalístico ambicioso.",
"0fa208338a4bcde2366d9b583e4b5146aa53ad03993c853df2a6945051acceb1":"Concede financiamento inicial ou regular e apoio editorial a jornalistas que produzam investigações independentes, apartidárias e de interesse público.",
"1ce3ee0308c17d4729e3aa3c772a192ca488dde6407eb88cb91b5941437c1f01":"Oferece a um jornalista da África Subsaariana ou do Oriente Médio um ano de estudos acadêmicos na Universidade de Toronto, em conjunto com as William Southam Journalism Fellowships.",
"2de5afaa39131e7ff861db2ee421b0f89093fb184f5519095b2b4da940402015":"Programa global de fellowship criado pelo Equality Fund em parceria com CJFE e African Women in Media. A chamada oficial informa público elegível, apoio oferecido e atividades previstas.",
"41dcc31139cb1128b115d73c649326c90f292081ebb55d99a6e984e9d4227810":"Apoia organizações intermediárias que financiem mídia local, regional ou comunitária, jornalismo investigativo e notícias de interesse público. Os projetos devem durar 24 meses e começar no fim de 2027.",
"293d94984420e56753951babff751db9ec0bfa21266971a89b9fcceda1102ff3":"A Mozilla Foundation seleciona sete projetos de inteligência artificial concebidos na escala do problema que pretendem resolver. A chamada informa financiamento de US$ 300 mil, com máximo potencial de US$ 500 mil, para equipes aptas a receber recursos de uma organização dos EUA.",
"523a861d21eafb5ed7c23e495938271fdad067bc512470e5c737419607d68d02":"Competição de narrativas produzidas no ArcGIS StoryMaps. A página oficial reúne categorias, critérios, prazo, regras de envio e uma galeria de trabalhos de referência."
,
"icfj-staiger27":"Prêmio de US$ 5 mil para reportagens investigativas produzidas por jornalistas afiliados à rede global da OCCRP. A edição cadastrada encerrou as inscrições em 15 de novembro de 2026."
}

DATASETS={
"auto-0b9fcaaa0bc8c6aa":"Reúne pessoas e empresas implicadas ou condenadas por atividades criminosas, incluindo listas de procurados de diferentes países e autoridades internacionais.",
"auto-a4be04b7843e7db5":"Reúne dados de referência, registros empresariais e bases de beneficiários finais usados para enriquecer e reconciliar informações sobre empresas.",
"auto-593b8be36a972ae1":"Reúne pessoas e entidades sujeitas a ações ou restrições regulatórias registradas pelas fontes agregadas.",
"auto-8729547975882e61":"Pesquisa telefônica de alta frequência realizada na Etiópia entre 2020 e 2024 para acompanhar impactos da pandemia de COVID-19 sobre o bem-estar dos domicílios.",
"auto-c0272f4740f6c9ff":"Reúne embarcações, operadores e proprietários presentes em listas de sanções marítimas, com cobertura declarada de 216 países.",
"auto-cc64ce6bf358c3c2":"Reúne empresas sancionadas em listas selecionadas da Europa e dos Estados Unidos e seus identificadores de valores mobiliários, como LEI e ISIN.",
"auto-2f111b3df643d1e8":"Consolida entidades sancionadas por países e organizações internacionais, incluindo restrições militares, comerciais e de viagem.",
"auto-c1482ab524e0671e":"Pesquisa demográfica e de saúde da Tanzânia de 2022, com indicadores de população, saúde e malária descritos na documentação da pesquisa.",
"auto-52f25ff193fed5e5":"Catálogo de dados do Banco Mundial com conjuntos sobre desenvolvimento, microdados, finanças, energia e outras áreas, disponíveis para busca e download.",
"auto-fff550a7465e8543":"Reúne indicadores econômicos globais de alta frequência, com atualização diária declarada e cobertura de economias avançadas e emergentes.",
"69113ed0b823c72b5e77e5a4dc488e18bb492814785734c71bb305b1b4ccade7":"Catálogo do Global Human Settlement Layer com dados sobre assentamentos humanos, população e urbanização, acompanhados de notas técnicas e links para download.",
"deff0b3866c2aa499128f6ea642ccb9e9d57cb45189f04e3fc7f5d5fca596325":"Dados globais de águas superficiais de 1984 a 2024, produzidos pelo Joint Research Centre no programa Copernicus, com camadas para consulta e download."
}

TOOL_LEADS={
"osint-vault-shademap":"Simula a posição do sol e as sombras de edifícios, relevo e árvores por local, data e hora, útil para comparar sombras visíveis em imagens com um horário alegado.",
"osint-vault-crt-sh":"Pesquisa certificados em registros de transparência para localizar subdomínios e certificados associados a um domínio.",
"osint-vault-certificate-transparency-apis":"Consulta relatórios de transparência de certificados do Google para investigar certificados e domínios relacionados.",
"osint-vault-ripestat":"Apresenta estatísticas e análises sobre endereços IP, prefixos e sistemas autônomos (ASN).",
"osint-vault-hurricane-electric-bgp-toolkit":"Consulta rotas BGP, caminhos entre sistemas autônomos e outras informações de infraestrutura de rede.",
"osint-vault-tor-archive":"Mantém histórico pesquisável de nós da rede Tor, com IP, função do nó, geolocalização e sistema autônomo; a fonte declara atualização a cada três horas.",
"osint-vault-shodan":"Pesquisa dispositivos e serviços conectados à internet a partir de dados de varredura de portas e banners.",
"osint-vault-builtwith":"Identifica tecnologias, serviços e bibliotecas detectadas em um site.",
"osint-vault-leakix":"Pesquisa serviços expostos, vazamentos e vulnerabilidades identificados em ativos conectados à internet.",
"osint-vault-dnsdumpster":"Mapeia registros DNS, hosts e subdomínios associados a um domínio.",
"osint-vault-securitytrails":"Consulta dados atuais e históricos de domínios, DNS e infraestrutura relacionada.",
"osint-vault-censys-search":"Pesquisa hosts, serviços expostos e certificados observados na internet.",
"osint-vault-netlas":"Pesquisa hosts, serviços e ativos expostos em varreduras da internet.",
"osint-vault-domaintools-whois":"Consulta dados WHOIS atuais e históricos, mudanças de hospedagem e relações entre domínios.",
"osint-vault-viewdns":"Oferece consultas de DNS reverso, WHOIS reverso e histórico de DNS.",
"osint-vault-ipinfo":"Consulta geolocalização aproximada de IP, sistema autônomo e organização associada.",
"osint-vault-pulsedive":"Pesquisa indicadores de ameaça associados a IPs, domínios e URLs e oferece acesso por API.",
"osint-vault-onyphe":"Pesquisa dados de infraestrutura digital e indicadores voltados à defesa cibernética.",
"osint-vault-fofa":"Pesquisa ativos e serviços expostos na internet, com cobertura destacada de infraestrutura asiática e sintaxe de consulta avançada.",
"osint-vault-heyutils-dns-lookup":"Consulta registros DNS atuais pelos resolvedores Google ou Cloudflare, incluindo DNS reverso, TTL, horário da consulta e resposta em JSON.",
"osint-vault-apify":"Plataforma de coleta e automação web com extratores prontos, agendamento, APIs e exportação estruturada; cada extrator tem fontes, permissões e preços próprios.",
"osint-vault-domain-dossier":"Reúne consultas de domínio, DNS, WHOIS e rede para abrir novas linhas de investigação sobre infraestrutura.",
"osint-vault-dnslytics":"Combina IP reverso, análise de DNS e busca de infraestrutura relacionada.",
"osint-vault-spyonweb":"Relaciona sites por identificadores técnicos compartilhados, como códigos de analytics e publicidade, registros DNS e infraestrutura.",
"osint-vault-visualping":"Monitora mudanças em páginas selecionadas e envia alertas quando o conteúdo é alterado.",
"osint-vault-pentest-tools-subdomain-finder":"Localiza subdomínios associados a um domínio informado.",
"osint-vault-virustotal":"Analisa arquivos, URLs, domínios, IPs e hashes com múltiplos mecanismos de segurança e fontes de reputação; submissões comuns não são confidenciais.",
"osint-vault-usersearch-io":"Pesquisa um nome de usuário em múltiplas plataformas.",
"osint-vault-namechk":"Verifica a disponibilidade de um nome de usuário em múltiplas plataformas.",
"osint-vault-instant-username-search":"Verifica rapidamente a presença ou disponibilidade de um nome de usuário em redes e serviços.",
"osint-vault-sherlock-project":"Procura um nome de usuário em centenas de plataformas sociais.",
"osint-vault-namecheckup":"Verifica disponibilidade de nomes de usuário e domínios em serviços conhecidos.",
"osint-vault-blackbird":"Ferramenta de linha de comando que procura contas associadas a um nome de usuário em várias plataformas.",
"osint-vault-nexfil":"Localiza perfis e nomes de usuário em múltiplas plataformas para apoiar a comparação entre contas.",
"osint-vault-socialscan":"Verifica a disponibilidade de nomes de usuário e e-mails em redes sociais e serviços online.",
"osint-vault-hunter-io":"Localiza e verifica endereços de e-mail profissionais associados a uma empresa ou domínio e identifica padrões de nomenclatura.",
"osint-vault-phoneinfoga":"Reúne dados públicos e consultas auxiliares sobre um número de telefone.",
"osint-vault-ignorant":"Ferramenta de linha de comando que consulta um número de telefone em serviços como Instagram e Snapchat.",
"osint-vault-inteltechniques-phone-tools":"Agrupa consultas web para pesquisar simultaneamente um número de telefone em diferentes serviços.",
"osint-vault-numverify":"Valida formato e existência provável de números de telefone e informa operadora, tipo de linha e localização aproximada.",
"osint-vault-ghunt":"Investiga indícios públicos associados a uma conta Google a partir de um endereço Gmail.",
"osint-vault-abuse-ch-malwarebazaar":"Pesquisa amostras de malware por hash, assinatura e família e permite navegar entre indicadores relacionados.",
"osint-vault-abuse-ch-urlhaus":"Pesquisa URLs maliciosas e infraestrutura usada para distribuir cargas maliciosas.",
"osint-vault-misp-threat-sharing-project":"Plataforma aberta para organizar e compartilhar indicadores de comprometimento e inteligência de ameaças.",
"osint-vault-hudson-rock-free-cybercrime":"Conjunto gratuito de consultas sobre credenciais comprometidas, infostealers e outros dados de cibercrime declarados pela fonte.",
"osint-vault-urlscan-io":"Carrega e analisa uma URL para expor requisições, scripts, redirecionamentos, capturas e infraestrutura relacionada.",
"osint-vault-greynoise":"Ajuda a distinguir varreduras automáticas comuns na internet de atividade potencialmente direcionada a um ativo.",
"osint-vault-have-i-been-pwned":"Verifica se um endereço de e-mail aparece em vazamentos de dados conhecidos pela plataforma.",
"osint-vault-mxtoolbox":"Executa diagnósticos de servidores de e-mail, com consultas de registros MX, SPF e DMARC, listas de bloqueio e validação de DNS.",
"osint-vault-abuseipdb":"Consulta relatos comunitários de abuso associados a endereços IP, como spam, tentativas de invasão e ataques de negação de serviço.",
"osint-vault-holehe":"Verifica se um endereço de e-mail parece estar cadastrado em diferentes serviços, sem revelar credenciais.",
"osint-vault-gitcolombo":"Localiza endereços de e-mail presentes no histórico público de commits e repositórios do GitHub.",
"osint-vault-grep-app":"Pesquisa texto em bilhões de linhas de código-fonte público de repositórios e projetos abertos.",
"osint-vault-social-searcher":"Pesquisa e monitora menções públicas em diferentes redes sociais, conforme a cobertura oferecida pela plataforma.",
"osint-vault-igdatahub":"Consulta métricas de contas públicas do Instagram, histórico de seguidores, engajamento, posts e hashtags, com exportação selecionada em CSV.",
"osint-vault-invid":"Extensão de verificação de vídeo com extração de quadros-chave, pesquisa reversa e ferramentas para examinar a origem do conteúdo.",
"osint-vault-mapillary":"Consulta imagens de rua enviadas à plataforma para comparação visual e geolocalização de cenas.",
"osint-vault-telepathy":"Coleta e analisa conteúdo publicamente acessível do Telegram por meio de um conjunto de ferramentas de investigação.",
"osint-vault-who-posted-what":"Pesquisa posts públicos do Facebook por palavra-chave e data para localizar atividade ligada a eventos, lugares ou temas.",
"osint-vault-inteltechniques-linkedin-search":"Monta buscas direcionadas no LinkedIn por nome, empregador, cargo, escola e outras características profissionais.",
"osint-vault-forensically-29a-ch":"Suite no navegador para examinar clonagem, nível de erro, ruído, níveis e metadados de fotografias.",
"osint-vault-exif-tools":"Exibe no navegador metadados EXIF e campos de arquivos de imagem, PDF e documentos, como GPS, câmera, autoria, horários e hashes.",
"osint-vault-fotoforensics":"Analisa imagens por nível de erro de compressão e exibe metadados para destacar regiões que merecem inspeção.",
"osint-vault-metadata2go":"Exibe metadados de imagens, vídeos, áudios, documentos e livros digitais enviados ao serviço.",
"osint-vault-jimpl":"Exibe e remove metadados EXIF de imagens, incluindo coordenadas quando registradas pelo aparelho.",
"osint-vault-metadata-remover-ai":"Exibe e remove metadados de imagens e vídeos no navegador, incluindo EXIF, GPS, IPTC, XMP, miniaturas e credenciais C2PA nos formatos suportados.",
"osint-vault-tineye":"Faz pesquisa reversa de imagens para localizar ocorrências, versões e publicações anteriores no índice da plataforma.",
"osint-vault-ubikron":"Ambiente de investigação OSINT no navegador para capturar páginas, extrair entidades, anotar pistas e organizar achados em dossiês estruturados.",
"osint-vault-spiderfoot":"Automatiza reconhecimento OSINT e descoberta de superfície de ataque a partir de módulos e múltiplas fontes.",
"osint-vault-maltego":"Organiza entidades e relações em grafos para análise de vínculos e investigação visual.",
"osint-vault-recon-ng":"Framework modular de reconhecimento web para fluxos avançados de investigação OSINT.",
"osint-vault-sentinel-hub":"Permite consultar, comparar e processar imagens de satélite para monitoramento geoespacial.",
"osint-vault-privacytools-io":"Diretório de softwares e serviços voltados a privacidade e segurança operacional.",
"osint-vault-neat-labs":"Plataforma de pesquisa que estrutura coleta de informações e análise de entidades.",
"osint-vault-refloow-geo-forensics":"Ferramenta aberta de geolocalização forense que automatiza a organização de pistas em mapas.",
"osint-vault-frametra":"Extensão que examina estrutura, pressão de afirmações, sinais de evidência, integridade editorial e atribuição de fontes em artigos.",
"osint-vault-reveye-reverse-image-search":"Extensão que envia uma imagem, com um clique, a Google Lens, Bing, Yandex e TinEye para pesquisa reversa.",
"osint-vault-singlefile":"Extensão que salva uma página completa, com imagens, estilos, fontes e quadros, em um único arquivo HTML para consulta offline.",
"osint-vault-osint-framework":"Diretório em árvore que organiza ferramentas e fontes OSINT por categoria."
}

OTHER_TOOLS={
"osint-vault-mxtoolbox":"Executa diagnósticos de servidores de e-mail, com consultas de registros MX, SPF e DMARC, listas de bloqueio e validação de DNS. Os resultados descrevem a configuração observada e não comprovam autoria, controle ou atividade maliciosa.",
"osint-vault-abuseipdb":"Consulta relatos comunitários de abuso associados a endereços IP, como spam, tentativas de invasão e ataques de negação de serviço. Indicadores de ameaça, reputação e detecções agregadas exigem confirmação independente; não equivalem a atribuição ou prova conclusiva.",
"osint-vault-fotoforensics":"Analisa imagens por nível de erro de compressão e exibe metadados para destacar regiões que merecem inspeção. O arquivo é enviado ao serviço; não usar com material sigiloso ou que contenha dados pessoais sem avaliar retenção e termos. A análise de nível de erro é apenas um sinal e não comprova manipulação.",
"osint-vault-ubikron":"Ambiente de investigação OSINT no navegador para capturar páginas, extrair entidades, anotar pistas e organizar achados em dossiês estruturados. Confirme cada informação na fonte original e avalie a exposição de dados sensíveis antes de registrar um caso.",
"auto-26bf7fe0b4f71e85":"Aplicação do Copernicus Climate Change Service para explorar e comparar riscos climáticos em diferentes lugares e cenários. Resultados dependem dos conjuntos e modelos disponíveis; consulte a documentação antes de usá-los como evidência.",
"auto-66644b564251d5a6":"Pesquisa checagens publicadas na web por tema, pessoa ou afirmação. A cobertura depende das organizações indexadas; abra a checagem original e confirme data, escopo e evidências antes de reutilizar a conclusão.",
"c78ee8457c1f44c6b9d119ab136af1f4e1fb9e07f9067834d8370af8ff2c3b9e":"Faz pesquisa reversa de rosto a partir de uma fotografia e retorna páginas candidatas encontradas no índice do serviço. Semelhança facial não comprova identidade; confirme cada resultado na fonte e considere privacidade, proporcionalidade e termos de uso.",
"auto-e277ea3c0af04e5d":"Envia uma imagem a mecanismos como Google e Bing para localizar fontes, versões semelhantes, rostos ou lugares. A cobertura varia entre os buscadores e uma correspondência visual precisa ser confirmada no contexto original.",
"1d3a4f475ff98df12cbe47c2a314ee3460ad77f8b3a5744ceb3cc4c8f8510584":"Faz pesquisa reversa de imagem e apresenta cópias anteriores, data de primeira ocorrência e localização indicada pela fonte, com links de referência. Datas e mapas dependem do índice do serviço e devem ser confirmados nas páginas originais.",
"osint-vault-wayback-machine":"Consulta versões arquivadas de páginas por URL e data. A ausência de captura não prova que a página nunca existiu, e arquivos podem estar incompletos.",
"osint-vault-theharvester":"Ferramenta de linha de comando que coleta e-mails, subdomínios, hosts e endereços IP em fontes públicas. Os resultados precisam ser confirmados na origem.",
"auto-cf35ab1a6098d860":"Conjunto aberto de bibliotecas Python para acessar, transformar e visualizar dados de ciências da Terra por uma interface compatível com diferentes formatos. Confira a documentação de cada componente e sua licença.",
"d1d9f0e8c01b765eace5a461bb293de7d52b785ffc9cc6df2a3b0a40b3bde74f":"Automatiza navegadores Chrome, Firefox, Edge e Safari pelo padrão WebDriver, com bibliotecas para Java, Python, C#, Ruby, JavaScript e Kotlin. Scripts exigem manutenção quando páginas ou seletores mudam.",
"fb1f5945b6820ed90263a3164b11222cb5cbbd33823865ccd8e85e23468238a1":"Plataforma colaborativa para registrar, enviar e acompanhar pedidos de acesso a informações públicas, especialmente nos Estados Unidos. Cobertura e recursos variam conforme a jurisdição.",
"c6759019fe5266bd71d3bafd3ed26a4886df16ed8d2af2cf05be2aab0fdbd3e4":"Serviço para criar, publicar e administrar newsletters por e-mail. Planos, limites de envio e recursos devem ser conferidos na tabela de preços.",
"auto-ce5d51ff262e14cd":"Biblioteca Python para analisar HTML e XML, navegar na árvore do documento e extrair campos de páginas. A qualidade da extração depende da estrutura da página e do parser escolhido.",
"68fedf64924894e13bb99abb21c12be64ecfb0387bc39c7acd2c64cd5949932f":"Plataforma colaborativa para criar interfaces, protótipos e sistemas de design no navegador. Recursos de equipe, armazenamento e inteligência artificial variam por plano.",
"auto-393eaada993d30d1":"Plugin do Datasette para enriquecer colunas com geocodificação, OCR, modelos ou respostas de URLs. Cada enriquecimento pode exigir serviços externos, credenciais e revisão dos resultados.",
"733c36409f57a6d64b4eb49ac945a060082aa3ebc58f68ebc56d21824af048b3":"Conjunto de ferramentas para vincular registros entre duas bases sem chave comum. A correspondência é probabilística e precisa de validação e medição de falsos positivos.",
"483c5944a10521dde5f808f0c5a7f8905fcf5f0d7041f337d200f27096fecbc5":"Plataforma de análise que conecta fontes de dados, define uma camada semântica e oferece consultas e painéis. Integrações e recursos dependem do plano contratado.",
"bcf905a7d1b746329b76590ec887f5b37fe0993d4c6f81fd8269f04c0829e6d7":"Referência da linguagem DAX, usada para criar medidas, colunas calculadas e outras expressões em produtos de análise da Microsoft. A documentação não executa nem valida as fórmulas do usuário.",
"dcfa0487c540be0e50474bdc6332858180f97a84e0b91c826ac43f897db13474":"Plataforma de análise baseada em camada semântica, com inteligência de negócios incorporada e consultas sobre armazéns de dados. Compatibilidade e recursos variam por integração e plano.",
"9f08b5a99c6c9f62c7b1c97611500f5db6b140a14c8c8c4a5b34b00faaad2427":"Plataforma para conectar bases, criar visualizações interativas e publicar painéis. Fontes compatíveis, colaboração e atualização automática variam entre produtos e licenças.",
"a6943fe0aa51788e6f02a85895ba465cd40dfb9c7cc5462996acf7e81b148ff2":"Gramática declarativa em JSON para criar visualizações interativas renderizadas em Canvas ou SVG. Exige definir dados, transformações, escalas e marcas no código da especificação.",
"bf0f70ab6377c8041e340bdf48e30a2e326e89cb07d78998b89ba0c7ee5fb0be":"Plataforma de análise sobre armazéns em nuvem, com interface semelhante a planilha, aplicativos e agentes. Conectores, governança e recursos de escrita dependem da infraestrutura e do plano.",
"cbcf1207daf6bdd681a32b245a2509a15e85242808741c346412f447100b05fa":"Plataforma de inteligência de negócios para conectar dados, modelar métricas, criar visualizações e compartilhar relatórios. Publicação, capacidade e colaboração variam por licença.",
"9074bd0330d7cf1e7b676cd5fa22eacf03a786e13009162ac6f99e121dca4cf6":"Pacote R para análise quantitativa de texto, com corpora, tokens, n-gramas, matrizes documento-termo, dicionários e modelos supervisionados ou não supervisionados. Resultados dependem das decisões de pré-processamento.",
"8c69a7bafba7ddd1615d7cb77a6d643e3f283bf08d2bf8f6f74bb96e26642a66":"Biblioteca Python para limpeza, transformação e análise de dados tabulares com estruturas como DataFrame e Series. Bases grandes podem exigir otimização de memória ou ferramentas distribuídas.",
"8ccdce543913e2af137941b13f03b4f34e9a544dfc8befeff78dafc28b85ebf5":"Editor visual de temas para Power BI com prévia em tempo real e controles de cores, tipografia e componentes. O tema gerado precisa ser testado no relatório e na versão do Power BI usada."
,
"be9e40b9672b7d79a68ce0c91d7c97b541c7e742d6681c8ed5f43e55e2401e5b":"Biblioteca JavaScript para criar e renderizar cenas, animações e visualizações tridimensionais no navegador com WebGL. Exige programação e testes de desempenho e acessibilidade.",
"c2ee2f71ce77c43a7a985d95d7cbaa66f179f6fdbc4424ac9f4d85441953b2a8":"Framework para construir gráficos reutilizáveis com Svelte, separando preparação dos dados e componentes visuais. O uso exige projeto em Svelte e desenvolvimento em código.",
"87d587fb19392bb7866daeeb6b83219beda45f46b058d876c647f27e3e0253d4":"Biblioteca Python para vinculação probabilística de registros, comparação de campos e classificação de pares. As correspondências precisam ser avaliadas com métricas e amostra manual.",
"78b7a11294f5e332bf8ed33d08a8d7151c67f4de4588753cb629a48375d6c337":"Pacote R que usa o Tabula para extrair tabelas de arquivos PDF. Funciona melhor em PDFs com texto; documentos digitalizados podem exigir OCR e revisão manual.",
"6d84c860baa5311d1e0fcec13e539b428a8d37d4c97126c53e09639eb31e9621":"Ferramenta de linha de comando que procura perfis associados a um nome de usuário em milhares de sites. Correspondências por apelido não comprovam identidade e exigem validação.",
"d2f8e4e03f7039542269c22b68eb5b54fa341006c9685b6af22fd3ae39598778":"Biblioteca Python para criar gráficos interativos, mapas e painéis renderizados no navegador. Publicações precisam de testes de acessibilidade, tamanho e compatibilidade.",
"80b3a36bc32b874256e675493db452de9c5e04cb25b98648d340a315a67a3fbd":"Extensão de visualização e relatórios para Power BI e Excel, com modelos voltados a indicadores e comparações. Recursos, exportação e colaboração dependem da licença.",
"datawrapper":"Cria gráficos, mapas e tabelas responsivos para publicação na web, com edição visual e incorporação por código. Recursos de equipe e exportação variam por plano."
}

TOOL_LABELS={
"auto-cf35ab1a6098d860":{"kind":"Bibliotecas para dados climáticos"},
"be9e40b9672b7d79a68ce0c91d7c97b541c7e742d6681c8ed5f43e55e2401e5b":{"kind":"Biblioteca JavaScript para visualização 3D"},
"c6759019fe5266bd71d3bafd3ed26a4886df16ed8d2af2cf05be2aab0fdbd3e4":{"kind":"Publicação de newsletters"},
"68fedf64924894e13bb99abb21c12be64ecfb0387bc39c7acd2c64cd5949932f":{"name":"Figma","kind":"Design e prototipação colaborativa"},
"483c5944a10521dde5f808f0c5a7f8905fcf5f0d7041f337d200f27096fecbc5":{"name":"Omni","kind":"Plataforma de análise de dados"},
"78b7a11294f5e332bf8ed33d08a8d7151c67f4de4588753cb629a48375d6c337":{"kind":"Extração de tabelas de PDF com R"},
"bcf905a7d1b746329b76590ec887f5b37fe0993d4c6f81fd8269f04c0829e6d7":{"kind":"Referência de linguagem para análise de dados"},
"dcfa0487c540be0e50474bdc6332858180f97a84e0b91c826ac43f897db13474":{"kind":"Plataforma de análise de dados"},
"6d84c860baa5311d1e0fcec13e539b428a8d37d4c97126c53e09639eb31e9621":{"kind":"Pesquisa de nomes de usuário"},
"bf0f70ab6377c8041e340bdf48e30a2e326e89cb07d78998b89ba0c7ee5fb0be":{"kind":"Plataforma de análise de dados"},
"80b3a36bc32b874256e675493db452de9c5e04cb25b98648d340a315a67a3fbd":{"name":"Zebra BI"},
"8c69a7bafba7ddd1615d7cb77a6d643e3f283bf08d2bf8f6f74bb96e26642a66":{"name":"pandas","kind":"Biblioteca Python para análise de dados"},
"8ccdce543913e2af137941b13f03b4f34e9a544dfc8befeff78dafc28b85ebf5":{"name":"Power BI Theme Generator","kind":"Design de temas para Power BI"}
}

PT_CAVEAT=re.compile(r"(?=(?:Relações|Correspondências|Resultados|Detecções|O site|Metadados|Os padrões|Revisar)\b)")

def load(path: Path):
    text=path.read_text(encoding="utf-8")
    return json.loads(text[text.index("["):text.rindex("]")+1])

def save(path: Path, variable: str, rows):
    payload=json.dumps(rows,ensure_ascii=False,indent=2)
    path.write_text(f"window.RADAR_PARTS=window.RADAR_PARTS||{{}};\nwindow.RADAR_PARTS.{variable}={payload};\n",encoding="utf-8")

def clean_dataset(d):
    if d["id"] in DATASETS:
        d["coverage"]=DATASETS[d["id"]]
        if "description" in d:d["description"]=DATASETS[d["id"]]
    replacements={
      "access":"A forma de acesso não está descrita pelo mantenedor; verifique na fonte se a consulta exige cadastro, autenticação ou filtros.",
      "license":"O mantenedor não informa licença nem condições de reutilização na página cadastrada.",
    }
    for key,value in replacements.items():
        if key in d and re.search(r"nesta ficha|não confirmada",str(d[key]),re.I):d[key]=value
    if re.search(r"nesta (?:revisão|leitura)|não confirmada",str(d.get("frequency","")),re.I):d["frequency"]="Frequência de atualização não informada pelo mantenedor."
    if re.search(r"não certificado como atualização em tempo real",str(d.get("frequency","")),re.I):d["frequency"]=re.sub(r"\s*\(metadado do Guaraci; não certificado como atualização em tempo real\)","",d["frequency"],flags=re.I).capitalize()+"; confirme a data da última carga na fonte."
    if re.search(r"nesta ficha",str(d.get("geoUnit","")),re.I):d["geoUnit"]={"Brasil":"Brasil","Bahia":"Bahia","Salvador":"Salvador"}.get(d.get("territoryTier"),"Unidade geográfica indicada na cobertura da fonte.")
    if re.search(r"Períodos disponíveis.*conferir|Conforme edições e períodos",str(d.get("period","")),re.I):d["period"]="Período disponível não informado de forma estruturada pelo mantenedor."
    if re.search(r"Conforme recortes indicados",str(d.get("granularity","")),re.I):d["granularity"]="Granularidade não informada de forma estruturada pelo mantenedor."
    lim=str(d.get("limitations","")).strip()
    if re.search(r"Ficha de descoberta|não foram testad|não foi testad|Conferência HTTP|metadados estruturados confirmam",lim,re.I):
        d["limitations"]="Período, frequência, licença e opções de exportação podem não estar informados pela fonte. Confira esses campos antes de reutilizar ou publicar os dados."
    elif re.search(r"nesta ficha|respondeu HTTP|sem confirmação nesta revisão|não foi concluída",lim,re.I):
        d["limitations"]=re.sub(r"\s*(?:Limitações não informadas pela fonte oficial nesta ficha;?|a ficha não confirma)","A fonte não detalha todas as limitações;",lim,flags=re.I)
        d["limitations"]=re.sub(r"\s*Em \d{2}/\d{2}/\d{4}[^.]*\.\s*"," ",d["limitations"],flags=re.I)
        d["limitations"]=re.sub(r"\s*A tentativa de acesso[^.]*\.\s*"," ",d["limitations"],flags=re.I)
        d["limitations"]=re.sub(r"\s*A disponibilidade atual[^.]*\.\s*"," ",d["limitations"],flags=re.I).strip()
    for key,value in list(d.items()):
        if not isinstance(value,str):continue
        value=re.sub(r"\bBase de dados com consulta pública\.\s*", "", value, flags=re.I)
        value=re.sub(r"\bFicha de descoberta:[^.]+\.\s*", "", value, flags=re.I)
        value=re.sub(r"\bConferida?[^.]*\.\s*", "", value, flags=re.I)
        value=re.sub(r"\b(?:Navegação|Downloads?|Exportação)[^.]*não (?:foi|foram) testad[oa]s?\.\s*", "", value, flags=re.I)
        d[key]=value.strip()

def clean_tool(t):
    tid=t["id"]
    t.update(TOOL_LABELS.get(tid,{}))
    if tid in TOOL_LEADS:
        parts=PT_CAVEAT.split(t.get("desc","") ,maxsplit=1)
        caveat=parts[1].strip() if len(parts)>1 else "Os resultados são pistas e devem ser confirmados com outras fontes antes da publicação."
        t["desc"]=TOOL_LEADS[tid]+" "+caveat
    if tid in OTHER_TOOLS:t["desc"]=OTHER_TOOLS[tid]
    t["desc"]=t.get("desc","").replace("o suporte a Windows não foi testado pelo projeto","o projeto não declara suporte validado ao Windows")
    t["desc"]=re.sub(r"\s*(?:Ficha de descoberta|Funcionalidade e página identificadas)[\s\S]*$","",t.get("desc",""),flags=re.I).strip()

def main():
    for filename in ("data/opportunities.js","data/public-opportunities.js"):
        path=ROOT/filename; rows=load(path)
        rows=[row for row in rows if row["id"] not in {"56a89bfed46fc000c940f78d52bd0328c3230a7bee95ecd109e75160defb5f9c","auto-d245cd20c8cc5461"}]
        for row in rows:
            if row["id"] in OPPORTUNITIES:
                row["summary"]=OPPORTUNITIES[row["id"]]
                if "desc" in row:row["desc"]=row["summary"]
                if row["id"]=="auto-dd02e3a4796ccaa2":row["deadlineStatus"]="16/12/2026; horário-limite não informado na página cadastrada"
            if row["id"]=="mcgraw-fall26":
                row["summary"]="Programa restrito a pessoas com vínculo fiscal, cidadania ou residência nos Estados Unidos. Consulte a chamada oficial para confirmar as condições de participação."
                if "desc" in row:row["desc"]=row["summary"]
        save(path,"opportunities",rows)
    path=ROOT/"data/datasets.js"; rows=load(path)
    for row in rows:clean_dataset(row)
    translated_fields={
      "69113ed0b823c72b5e77e5a4dc488e18bb492814785734c71bb305b1b4ccade7":{"frequency":"Conforme a edição de cada conjunto.","format":"Arquivos para download e documentação técnica.","period":"Varia conforme a camada do catálogo.","geoUnit":"Cobertura global com diferentes unidades territoriais."},
      "deff0b3866c2aa499128f6ea642ccb9e9d57cb45189f04e3fc7f5d5fca596325":{"frequency":"Atualização declarada em 15/10/2026.","format":"Camadas geoespaciais para consulta e download.","period":"A cobertura geral vai de 1984 a 2024; as camadas de sazonalidade e históricos mensal e anual informadas na página cobrem apenas 2022 a 2024.","geoUnit":"Cobertura global em células e feições de água superficial."}
    }
    for row in rows:
        for key,value in translated_fields.get(row["id"],{}).items():row[key]=value
    save(path,"datasets",rows)
    path=ROOT/"data/tools.js"; rows=load(path)
    for row in rows:clean_tool(row)
    save(path,"tools",rows)
    print(json.dumps({"opportunities":len(OPPORTUNITIES),"datasets":len(rows),"tool_leads":len(TOOL_LEADS),"other_tools":len(OTHER_TOOLS)},ensure_ascii=False))

if __name__=="__main__":main()
