# V25.8 — ICON Final Assurance & Commercial Readiness

A V25.8 parte da V25.7 em `e0f7250a1bbad1dbb17633350afc618ce76c5781`, preservada pela tag remota `snapshot/v25-7-pre-v25-8`. A execução usa a branch `feature/v25-total-assurance`, um checkout isolado e instalações descartáveis com dados fictícios.

## A · Correções técnicas finais

A disponibilidade do Copilot buscava `avaliacao-geral` no campo de associação a tratamento. A avaliação geral usa esse valor como slug único de serviço. A migration incremental `20261211000300` aplica ao Copilot o mesmo resolvedor do agendamento público e o mesmo cálculo de vagas usado pela Agenda Pro. A janela de sete dias usa o fuso da clínica e respeita o horizonte já configurado, os vínculos profissionais, as reservas e os bloqueios. A avaliação inativa, offline ou ausente devolve lista vazia. O fechamento geral da agenda preserva o bloqueio existente.

A suíte SQL passou sobre uma solicitação fictícia preexistente. Conferiu horários contra a Agenda Pro e o agendamento público, serviço ativo, indisponível, inativo e ausente, candidato com slug de tratamento coincidente, rejeição de slug duplicado, agenda bloqueada e ausência de concessão. O resultado respeitou a vinculação de cada profissional. As 28 migrations históricas permanecem idênticas e a versão passa a ter 29.

O ensaio HTTP em duas instalações confirmou em ambas as direções que uma sessão da outra clínica é recusada. Desativar a oferta em uma clínica esvaziou somente a disponibilidade daquela instalação. O fluxo do Copilot passou no Chromium com MFA e exibição dos horários. Lint, TypeScript e build passaram. A build local fechada retornou Home 200, Administração, Copilot e Portal 404 e envio de agendamento 503.

A disponibilidade da agenda é o achado material corrigido neste checkpoint. Retestes de segurança, desempenho e recuperação seguem no B. Compatibilidade e aceites seguem no C. Os critérios clínicos, contábeis, jurídicos e de privacidade dos relatórios anteriores permanecem em aberto. [Relatório V25.7](V25-7-RELATORIO.md) · [Pendências anteriores](v25/PENDENCIAS-HISTORICAS.md)
