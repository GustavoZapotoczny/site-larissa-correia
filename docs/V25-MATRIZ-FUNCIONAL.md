# V25.3 — Matriz funcional

Cada linha é um cenário agrupado. **A** aprovado, **R** reprovado, **P** parcial, **B** bloqueado e **N** não executado. As pré-condições são instalações descartáveis, dados fictícios e papéis provisionados da matriz vigente. A regressão inicial usou 25 migrations. A correção do BI acrescentou a 26ª e foi seguida de retestes direcionados. Os nomes das suítes e os comandos estão em [V25-TESTES.md](V25-TESTES.md). Os módulos isolados e a cadeia persistente têm contagens próprias.

| ID | Módulo | Pré-condição e papel | Operação e resultado esperado | Resultado observado | Evidência | Situação |
| --- | --- | --- | --- | --- | --- | --- |
| F01 | Site institucional | Navegador anônimo | Abrir páginas públicas e conferir títulos, descrição e responsividade básica | Home, Sobre, Contato, catálogo e blog responderam no Chromium durante a sonda | Roteiro público | A |
| F02 | Home, Sobre e Contato | Anônimo, conteúdo editorial local | Navegar e preservar contatos dependentes de configuração | Páginas responderam. Mapa e canais oficiais seguem sujeitos à confirmação de conteúdo | Roteiro público e pendências históricas | P |
| F03 | Catálogo de tratamentos | Anônimo | Listar e abrir fichas de tratamentos | Listagem e 12 fichas verificadas em Chromium | Roteiro público | A |
| F04 | Blog e artigos | Anônimo, desenvolvimento e build fechada | Consultar rascunhos em desenvolvimento e preservar a restrição editorial no build | Seis detalhes em desenvolvimento e 404 dos seis rascunhos em produção | Roteiro público | A |
| F05 | Simulador de clareamento | Foto de exemplo e fixture sintética | Alterar tom, preservar processamento local | Troca de tom e comparador confirmados. Isolamento de fotos sintéticas permanece evidência da V25.2 | Relatório V25.2 e roteiro público | A |
| F06 | Molar 3D experimental | Chromium com WebGL | Carregar modelo, focar e rotacionar por teclado | Modelo carregou e recebeu comando por teclado. A preferência de movimento reduzido mostrou a apresentação estática | Roteiro público | A |
| F07 | Agendamento público | Anônimo e slot disponível | Solicitar, reenviar, recusar conflito e minimizar dados | HTTP passou e SQL verificou concorrência, bucket e ocupação final | HTTP e SQL booking | A |
| F08 | Agendamento público | Modo de produção fechado | Bloquear envio com flags de teste | 503 confirmado | HTTP | A |
| F09 | Autenticação administrativa | Contas sintéticas e MFA | Exigir AAL2 e respeitar papel, concessão e escopo | MFA real nas interfaces. RPCs recusaram AAL1. Proprietário é papel de banco e aparece como Administrador no painel | SQL por módulo, Chromium e KPI | A |
| F10 | Autenticação administrativa | Conta sem concessões | Recusar painel sem perfil válido | Conta sem concessões e conta inativa receberam 401, sem cookies e sem acesso à Agenda | Chromium e HTTP admin-gate | A |
| F11 | Agenda Pro | Papel operacional e compromissos fictícios | Criar, remarcar, cancelar, disputar vaga e recuperar operação | SQL confirmou concorrência, idempotência e recuperação | SQL agenda | A |
| F12 | Agenda Pro | Profissional escolhido, jornadas reais fictícias | Conferir os quatro KPIs pela fonte independente e no DOM | JSON e valores renderizados coincidiram no escopo geral e individual. Sem `reception.read`, presença e andamento ficaram indisponíveis | Chromium KPI 25.1-06 | A |
| F13 | Reception Pro | Recepção, Dentista, presença e falta | Chegar, iniciar, concluir, sair e corrigir com trilha | SQL confirmou transições, falta, limites e correção. Jornada usou os RPCs com sessões reais | SQL reception e jornada | A |
| F14 | Central de Solicitações | Solicitação fictícia do site | Recuperar por protocolo, confirmar, remarcar e cancelar | Roteiro da Central passou em Chromium. Na jornada, a mesma linhagem passou para a Agenda | Chromium requests e jornada | A |
| F15 | Lista de espera | Entrada elegível e disputa de vaga | Registrar, encaixar, encerrar, impedir encaixe concorrente | SQL verificou encaixe, fechamento e disputa com site e Agenda | SQL reception | A |
| F16 | ICON Patients | Cadastro presumido, duplicado e profissional restrito | Criar/editar, detectar duplicidade, filtrar e preservar vínculos | SQL e Chromium confirmaram cadastro, busca, vínculo e minimização | SQL patients e Chromium patients | A |
| F17 | ICON Clinical | Dentista no escopo, atendimento efetivo ou futuro | Versionar anamnese, finalizar no tempo correto, proibir alteração direta e registrar adendo | SQL e Chromium passaram. Jornada manteve paciente e evolução | SQL finance encadeado e Chromium clinical | A |
| F18 | Odontograma | Evolução em rascunho e FDI válido | Registrar dente/superfície e manter imutabilidade após finalização | Controle verificado. Item do plano veio da mesma evolução por confirmação | SQL finance encadeado, Chromium clinical e jornada | A |
| F19 | Documentos clínicos | Dentista e Recepção no escopo autorizado | Prévia, PDF, emissão, substituição, cancelamento e horários reais de comparecimento | SQL e Chromium passaram com marca de teste e segregação | SQL finance encadeado e Chromium documents | A |
| F20 | Orçamentos e planos | Plano com item, atendimento e preço fictício | Versionar, expirar, recusar, substituir e aceitar parcialmente sem alteração clínica | SQL e Chromium passaram, com centavos, parcelas e PDF | SQL finance encadeado e Chromium treatment | A |
| F21 | ICON Finance | Aprovação versionada e Financeiro segregado | Converter, receber parcialmente, estornar e cancelar | SQL e Chromium passaram. Título da jornada veio da proposta original | SQL finance, Chromium finance e jornada | A |
| F22 | ICON Controller | Movimentos competentes e papel financeiro | Conciliar, desconciliar, fechar/reabrir e segregar caixa/competência | SQL e Chromium passaram | SQL controller e Chromium controller | A |
| F23 | ICON Inventory | Lote, compra e recepção fictícia | Receber parcialmente, impedir ausência de saldo, lote bloqueado/vencido, registrar consumo | SQL aprovado. O Chromium passou no reteste após timeout de carregamento | SQL inventory e Chromium inventory | A |
| F24 | ICON Lab | Ordem e paciente no escopo | Prova, recebimento, divergência, retrabalho, garantia, instalação e custo | SQL e Chromium passaram. A jornada ligou ordem, lote e atendimento | SQL lab, Chromium lab e jornada | A |
| F25 | ICON CRM | Lead do site e papéis de operação | Vincular, perder/reabrir e revogar consentimento | SQL e Chromium passaram. Entrada da jornada veio do protocolo original | SQL CRM, Chromium CRM e jornada | A |
| F26 | ICON Business Intelligence | Dados fictícios e fontes autorizadas | Mostrar agregados, distinguir indisponibilidade, zero e restrição e computar término na Recepção | A jornada revelou que o BI omitia consultas finalizadas na Recepção. A correção foi coberta pelo SQL, pelo BI no Chromium e pela conferência da jornada | SQL BI, Chromium BI e jornada | A |
| F27 | ICON Patient | Convite, AAL2 e pacientes distintos | Publicar, consultar, solicitar e revogar sessão | SQL e Chromium passaram, incluindo pacientes distintos e consentimento. A jornada usou convite e MFA reais | SQL Portal, Chromium Portal e jornada | A |
| F28 | ICON Intelligence | Fonte local e concessão explícita | Consultar métrica autorizada e confirmar retenção/escopo | SQL passou para fontes, concorrência e retenção. O adaptador externo segue desabilitado | SQL Intelligence | A |
| F29 | ICON Intelligence | Falha controlada do adaptador local | Recuperar sem resposta parcial indevida | O teste simulou falha do adaptador e confirmou recuperação | Roteiro de provedor com react-server | A |
| F30 | Serviços externos | Integrações desabilitadas | Entrega real de mensagens, mapas, campanhas e IA externa | Mantidos fora da homologação | Pendências históricas e V25.2 | B |
| F31 | Ambiente de produção | Processo isolado de `next start` | Rotas privadas fechadas e rascunhos fora da publicação | Bloqueio de agendamento e rascunhos verificados. Conferência adicional por HTTP no relatório | HTTP e roteiro público | A |
| F32 | Dispositivos e revisões especializadas | Homologador/a, dispositivos físicos e aprovações | Revisão clínica, contábil, UX avançada e perímetro comercial | Mantidos para os checkpoints definidos | Roadmap | N |
| F33 | Lista de espera | Chromium e disputa de vaga | Observar recusa de encaixe e recuperação | A rodada inicial expirou aguardando a resposta da confirmação. O reteste em Chromium passou, incluindo histórico, auditoria e bloqueio de produção | Chromium waiting e SQL reception | A |
| F34 | ICON Intelligence | Fixture de valor em período isolado, clínica A com histórico | Conferir total exato, ausência de dados, histórico e governança | O primeiro teste encontrou lançamentos no mesmo mês. Com período próprio para a fixture, o reteste passou com as asserções originais de centavos e governança | Chromium Intelligence e jornada | A |
| F35 | Isolamento entre clínicas | Instalações A e B com chaves independentes | Revalidar o isolamento bidirecional nesta rodada | A clínica A foi provisionada. A B falhou na criação de contêiner mesmo após a recuperação de espaço | Evidência V25.2 preservada, logs locais de provisionamento | B |


## Totais por módulo

| Módulo | Total | A | R | P | B | N |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Site institucional | 1 | 1 | 0 | 0 | 0 | 0 |
| Home, Sobre e Contato | 1 | 0 | 0 | 1 | 0 | 0 |
| Catálogo de tratamentos | 1 | 1 | 0 | 0 | 0 | 0 |
| Blog e artigos | 1 | 1 | 0 | 0 | 0 | 0 |
| Simulador de clareamento | 1 | 1 | 0 | 0 | 0 | 0 |
| Molar 3D experimental | 1 | 1 | 0 | 0 | 0 | 0 |
| Agendamento público | 2 | 2 | 0 | 0 | 0 | 0 |
| Autenticação administrativa | 2 | 2 | 0 | 0 | 0 | 0 |
| Agenda Pro | 2 | 2 | 0 | 0 | 0 | 0 |
| Reception Pro | 1 | 1 | 0 | 0 | 0 | 0 |
| Central de Solicitações | 1 | 1 | 0 | 0 | 0 | 0 |
| Lista de espera | 2 | 2 | 0 | 0 | 0 | 0 |
| ICON Patients | 1 | 1 | 0 | 0 | 0 | 0 |
| ICON Clinical | 1 | 1 | 0 | 0 | 0 | 0 |
| Odontograma | 1 | 1 | 0 | 0 | 0 | 0 |
| Documentos clínicos | 1 | 1 | 0 | 0 | 0 | 0 |
| Orçamentos e planos | 1 | 1 | 0 | 0 | 0 | 0 |
| ICON Finance | 1 | 1 | 0 | 0 | 0 | 0 |
| ICON Controller | 1 | 1 | 0 | 0 | 0 | 0 |
| ICON Inventory | 1 | 1 | 0 | 0 | 0 | 0 |
| ICON Lab | 1 | 1 | 0 | 0 | 0 | 0 |
| ICON CRM | 1 | 1 | 0 | 0 | 0 | 0 |
| ICON Business Intelligence | 1 | 1 | 0 | 0 | 0 | 0 |
| ICON Patient | 1 | 1 | 0 | 0 | 0 | 0 |
| ICON Intelligence | 3 | 3 | 0 | 0 | 0 | 0 |
| Serviços externos | 1 | 0 | 0 | 0 | 1 | 0 |
| Ambiente de produção | 1 | 1 | 0 | 0 | 0 | 0 |
| Dispositivos e revisões especializadas | 1 | 0 | 0 | 0 | 0 | 1 |
| Isolamento entre clínicas | 1 | 0 | 0 | 0 | 1 | 0 |
| **Total** | 35 | 31 | 0 | 1 | 2 | 1 |

## Perfis

| Papel solicitado | Evidência da rodada | Resultado |
| --- | --- | --- |
| Proprietário | Sessão AAL2 real, escopo organizacional e operações da Agenda, Financeiro, CRM, Lab e Controller | Aprovado nas operações exercitadas |
| Administrador | O papel `proprietario` é apresentado como Administrador. O schema vigente tem `proprietario`, `recepcao`, `profissional` e `operador` | Aprovado como perfil de interface, sem identidade adicional de banco |
| Recepção | Ações de recepção e solicitações, restrições por módulo e checagem de titulação clínica | Aprovado nas operações exercitadas |
| Dentista | Sessão, prontuário e odonto próprios, escopo por profissional e negativa de acesso financeiro indevido | Aprovado |
| Financeiro | Recebimento, Controller e negação de prontuário por SQL, sessão real no navegador nos módulos | Aprovado |
| Usuário sem concessões | Conta sem perfil e conta inativa sem cookies, com recusa de login e da Agenda | Aprovado |
| Paciente | Dois pacientes, consentimento, convite, revogação e uso por Chromium | Aprovado nos cenários exercitados |

## Jornadas alternativas e exceções

| Cenários | Evidência |
| --- | --- |
| Reenvio duplicado, agendamento concorrente, remarcação, cancelamento, perda de resposta | F07, F11 e F14 |
| Falta, atraso, lista de espera, encaixe e correção de horários com motivo | F13, F15 e F33 |
| Duplicidade e inativação cadastral | F16 |
| Atendimento futuro, tentativa de finalizar cedo, registro finalizado e adendo | F17–F18 |
| Substituição e cancelamento de documento | F19 |
| Expiração, recusa, substituição e aprovação parcial de proposta | F20 |
| Recebimento parcial, estorno, cancelamento, conciliação, desconciliação e fechamento | F21–F22 |
| Estoque insuficiente, lote vencido ou bloqueado e recebimento parcial | F23 |
| Divergência, retrabalho e garantia de ordem laboratorial | F24 |
| Revogação de consentimento, perda e reabertura de oportunidade | F25 |
| Solicitação pelo Portal, isolamento de pacientes e revogação de sessão | F27 |
| Indicador indisponível e falha do adaptador local | F26, F28–F29 |
