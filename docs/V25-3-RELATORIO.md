# V25.3 — ICON Functional Assurance

**Parecer.** A jornada principal passou nas 23 etapas e a regressão SQL nos 12 lotes. A homologação técnica fica **parcial** pelo escopo ainda pendente, especialmente o reteste bidirecional em duas instalações e a homologação humana. A produção segue bloqueada e a V25.4 depende de autorização.

## Preservação e ambiente

- Base remota conferida em `b7353ddcccf9ec9b169aef22bbe5854e2dba6db8`. Snapshot `snapshot/v25-2-pre-v25-3` nessa base. A entrega segue em `feature/v25-total-assurance`.
- As 25 migrations originais permaneceram byte a byte iguais ao snapshot. A clínica fictícia A recebeu a migration incremental `20261210000500_icon_bi_reception_completion.sql` após a regressão inicial. A instância histórica de 24 migrations ficou fora da execução. A conferência das bases antigas visíveis com 15, 11 e 16 migrations foi somente de leitura.
- A falta de espaço interrompeu o primeiro provisionamento e a primeira build. A remoção de caches regeneráveis permitiu o reteste da A e o build completo. O segundo projeto voltou a falhar na criação do contêiner. O isolamento bidirecional registrado na V25.2 continua evidência daquela versão.
- Credenciais, dados locais, banco, configurações privadas e logs brutos ficaram fora do commit. A execução dispensou capturas e ZIP.

## Achados, correções e retestes

- **25.1-06 encerrado.** `Agenda.tsx` consome `data.metrics` de `GET /api/admin/agenda`. A rota chama `booking_api.admin_agenda_read`. Consultas de hoje e pendências usam `booking.appointments` com recorte de São Paulo e janela de pendências até D+35. Recepção e andamento cruzam `booking.reception_journeys` com a consulta e exigem `reception.read`. Um teste Chromium conferiu os quatro cartões e o JSON contra SQL independente no escopo geral, por profissional e com métricas protegidas. O helper legado continua com seu teste histórico.
- Os guardas de infraestrutura de oito roteiros Chromium passaram a reconhecer as duas clínicas descartáveis V25. A versão final exige 26 migrations e confere o identificador da última. Os testes de operações e permissões foram preservados.
- **Conclusões no BI.** A Recepção mantinha o status da reserva como `confirmado` e gravava o término na jornada. O BI considerava apenas o status legado `concluido`, deixando de contar atendimentos finalizados no fluxo atual. A migration passou a derivar a conclusão da mesma regra da Recepção, com efeito em totais, histórico, duração, espera e detalhamento por profissional. A regra de ocupação continua baseada na reserva.
- Na jornada, a proposta já aprovada recusou uma tarefa de cobrança de orçamento pendente. O acompanhamento de relacionamento aceito manteve o vínculo de origem. A verificação de custo laboratorial passou pelo lançamento específico de laboratório e pela DRE por competência, em vez do reconhecimento genérico do título. [Jornada integrada](V25-JORNADA-INTEGRADA.md)
- A suíte de provedor simulou a falha do adaptador e passou sob a condição `react-server`. A execução principal consultou o Copilot efetivamente pelo HTTP local. O provedor externo permanece fora do escopo.
- O teste Chromium do Copilot esperava R$ 1.234,56 em um mês com outros custos fictícios. O cenário passou após limitar a fixture a um dia dedicado, com o valor exato, a ausência de dados no comparativo e as verificações de governança preservadas. Os lançamentos anteriores permaneceram intactos.


## Resultados e pendências

- A matriz registra 35 cenários agrupados, com 31 aprovados, 1 parcial, 2 bloqueados e 1 não executado. As 23 etapas da jornada têm contagem própria. [Matriz funcional](V25-MATRIZ-FUNCIONAL.md)
- Lint, TypeScript e build aprovados. Os 12 lotes SQL passaram na base de 25 migrations. Os retestes de BI, Intelligence e Recepção exercitaram a 26ª. [Comandos e resultados](V25-TESTES.md)
- HTTP aprovou gravação, idempotência, conflitos e bloqueio de produção. Chromium aprovou o caminho público com catálogo e seis artigos de prévia, simulador e molar por teclado. Artigos em revisão retornaram 404 na build.
- Chromium aprovou Agenda/KPI, Central de Solicitações, Pacientes, Clínica, Documentos, Orçamentos, Financeiro, Controller, Estoque, Lab, CRM, BI e Portal. O primeiro carregamento de Estoque e BI excedeu o tempo de espera e ambas as suítes passaram no reteste. Perfis sem concessões e inativos foram recusados na checagem específica.
- A recusa e a recuperação de encaixe passaram em SQL e no reteste de ponta a ponta no Chromium. A consulta local, histórico, governança, controle por papel e interface móvel emulada do Copilot passaram no Chromium.
- Falta e atraso, lista de espera e encaixe, correção de jornada, prontuário, substituição, pagamentos, conciliação, estoques, divergências laboratoriais, CRM, Portal e indisponibilidade de indicador constam dos cenários SQL agrupados. [Matriz](V25-MATRIZ-FUNCIONAL.md)
- Os resultados externos, dias adicionais de movimento, reteste bidirecional em duas instalações nesta rodada, homologação humana e revisões especializadas permanecem fora da evidência V25.3.
