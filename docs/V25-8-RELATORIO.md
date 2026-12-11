# V25.8 — ICON Final Assurance & Commercial Readiness

A V25.8 parte da V25.7 em `e0f7250a1bbad1dbb17633350afc618ce76c5781`, preservada pela tag remota `snapshot/v25-7-pre-v25-8`. A execução usa a branch `feature/v25-total-assurance`, um checkout isolado e instalações descartáveis com dados fictícios.

## A · Correções técnicas finais

A disponibilidade do Copilot buscava `avaliacao-geral` no campo de associação a tratamento. A avaliação geral usa esse valor como slug único de serviço. A migration incremental `20261211000300` aplica ao Copilot o mesmo resolvedor do agendamento público e o mesmo cálculo de vagas usado pela Agenda Pro. A janela de sete dias usa o fuso da clínica e respeita o horizonte já configurado, os vínculos profissionais, as reservas e os bloqueios. A avaliação inativa, offline ou ausente devolve lista vazia. O fechamento geral da agenda preserva o bloqueio existente.

A suíte SQL passou sobre uma solicitação fictícia preexistente. Conferiu horários contra a Agenda Pro e o agendamento público, serviço ativo, indisponível, inativo e ausente, candidato com slug de tratamento coincidente, rejeição de slug duplicado, agenda bloqueada e ausência de concessão. O resultado respeitou a vinculação de cada profissional. As 28 migrations históricas permanecem idênticas e a versão passa a ter 29.

O ensaio HTTP em duas instalações confirmou em ambas as direções que uma sessão da outra clínica é recusada. Desativar a oferta em uma clínica esvaziou somente a disponibilidade daquela instalação. O fluxo do Copilot passou no Chromium com MFA e exibição dos horários. Lint, TypeScript e build passaram. A build local fechada retornou Home 200, Administração, Copilot e Portal 404 e envio de agendamento 503.

A disponibilidade da agenda é o achado material corrigido neste checkpoint. Retestes de segurança, desempenho e recuperação seguem no B. Compatibilidade e aceites seguem no C. Os critérios clínicos, contábeis, jurídicos e de privacidade dos relatórios anteriores permanecem em aberto. [Relatório V25.7](V25-7-RELATORIO.md) · [Pendências anteriores](v25/PENDENCIAS-HISTORICAS.md)

## B · Segurança, performance e recuperação

As duas clínicas descartáveis executaram o mesmo código com 29 migrations e chaves ES256 distintas. Passaram os cenários bidirecionais HTTP de MFA, sessão e cookie, UUID coincidente, Agenda, Recepção, prontuário, documentos, orçamentos, financeiro, estoque, laboratório, CRM, BI, Copilot, CSV, PDF e escrita do Portal. Chromium confirmou a separação dos cookies por hostname, menu conforme concessão e processamento local da fotografia fictícia. Catálogo de ACL e RLS, cabeçalhos privados, bind do banco e do gateway e logs foram verificados. As evidências anteriores de isolamento físico compartilhado continuam aplicáveis ao planejamento, sem homologação comercial.

A massa da clínica B tinha 150.002 consultas, 300.001 títulos e 300.000 movimentos financeiros. O ensaio foi local no modo de desenvolvimento, com 20 trabalhadores e duas sessões AAL2 distintas, com emissão durante 60 s seguida da drenagem dos pedidos. O precedente da V25.5 foi de carga mista e serve como histórico. [V25.5](V25-5-RELATORIO.md)

| Caixa | Pedidos | HTTP 200 | HTTP 403 | HTTP 503 | Timeout | p95 total | p95 dos sucessos |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| V25.5 com migration 28 | 121 | 20 | 16 | 74 | 11 | 15,00 s | 12,62 s |
| Ensaio sem materialização e com corte pela data final | 119 | 11 | 17 | 57 | 34 | 15,19 s | 14,88 s |

O PostgreSQL registrou leituras e escritas temporárias expressivas na RPC. A causa de cada falha HTTP sob concorrência não foi isolada. Seis respostas completas coincidiram antes e depois, incluindo recortes, conta e paginação. A candidata piorou disponibilidade e latência e foi retirada da instalação descartável. O Caixa segue como bloqueador de capacidade comercial até novo ensaio representativo na infraestrutura de destino.

O backup cifrado AES-256 de 76,7 MB foi gerado em 13,36 s. A restauração em C foi concluída em 20,57 s. A interrupção de leitura durante um restore em banco de ensaio abortou a transação antes de deixar o esquema restaurado. O restore completo reproduziu 105 impressões de dados, permissões e definições. A escrita sintética 30,83 s após o início do backup ficou fora do restore. Essa é a janela observada no ensaio local, com um único marcador.

A aplicação recuperada completou o ensaio 59,33 s após o início do restore, incluindo comparação, troca de base, novo login e MFA. A troca de base levou 1,79 s. As sessões anteriores foram revogadas, a senha foi rotacionada, os tokens da origem foram recusados e a escrita idempotente foi aprovada. Uma sonda pública da clínica A retornou 200 nas 45 amostras coletadas durante o backup e após a restauração. Interferência física sustentada, PITR, arquivos clínicos privados, custódia externa e revisão independente continuam pendentes. [Disaster recovery da V25.5](V25-DISASTER-RECOVERY.md)

## C · Compatibilidade e homologação humana

O Chromium 156 passou em 21 combinações de Home, Agendamento e Simulador de 320 a 1440 px, além de seis verificações de teclado, formulário, menu móvel e foco da Agenda mensal. A varredura axe no Site, no Agendamento e na Agenda Pro terminou sem violações nesse recorte. A regressão clínica passou com MFA, vínculos de Perfil e Agenda, três superfícies, teclado, persistência, larguras de 360, 390 e 768 px e bloqueios. A largura de 320 px verifica reflow emulado. O zoom nativo, os aparelhos físicos e os leitores de tela seguem no roteiro humano.

Os downloads Playwright de Firefox e WebKit retornaram HTTP 403. Safari, Edge e aparelhos físicos permanecem sem execução própria. Foram elaboradas fichas por perfil, dispositivo e especialidade. Os campos de aprovação estão reservados aos avaliadores. O procedimento local usa a aplicação e a clínica descartável com as 29 migrations. [Homologação humana](V25-HOMOLOGACAO-HUMANA.md) · [Manual](V25-MANUAL-DO-PROPRIETARIO.md) · [Auditoria V25.6](V25-6-RELATORIO.md)

## D · Infraestrutura e implantação

Foi documentado o procedimento por instalação, com artefato versionado, domínio, TLS, papéis, MFA, chaves, firewall, quotas, backup, atualização, rollback, portabilidade e descarte. A matriz inclui 1, 5, 10, 25, 50 e 100 clínicas e exige medições no destino. A capacidade observada no ambiente compartilhado e a proteção atual de loopback não homologam uma implantação externa. [Implantação](V25-IMPLANTACAO-COMERCIAL.md) · [Prontidão comercial](V25-COMMERCIAL-READINESS.md)

## E · Viabilidade e operação

Os seis cenários distinguem implantação, recorrência, infraestrutura, despesas, provisão tributária e margem. No cenário de referência, o ponto de equilíbrio recorrente fica em 13 clínicas e sobe para 27 com aumento de 25% dos custos diretos. A documentação oficial do Supabase fornece referências em dólar. As estimativas em reais não constituem cotação. As minutas de escopo e os procedimentos de operação foram registrados. [Custos](V25-CUSTOS-OPERACIONAIS.md) · [Suporte](V25-SUPORTE-E-MANUTENCAO.md) · [Escopo preliminar](V25-COMMERCIAL-READINESS.md)

## F · Consolidação e conclusão

As regressões SQL finais de agendamento, clínica, tratamento e Financeiro passaram com dados fictícios preexistentes. O pacote consolidado inclui o código, os documentos de continuidade e a evidência sanitizada. A matriz final registra o parecer de lançamento **não apto**. Produção e comercialização permanecem bloqueadas. [Relatório final](V25-RELATORIO-FINAL.md) · [Matriz final](V25-MATRIZ-FINAL.md) · [Evidências sanitizadas](v25/V25-8-EVIDENCIAS.json)
