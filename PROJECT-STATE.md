# ICON Management — estado do projeto

**V25.13.3 · Preparação controlada do destino.** Base confirmada `3c104b5` em `feature/v25-13-2-private-integration`. Manifesto de 30 migrations e dois SQLs privados, auditoria somente leitura e roteiro com autorizações independentes. O PostgreSQL descartável confirmou a ordem e a reversão transacional de cada complemento. A implantação de teste, as provas nos projetos gerenciados e a autorização para uso real seguem pendentes. [Checklist de Gustavo](docs/V25-13-3-PROVISIONAMENTO.md) · [Roteiro de Larissa](docs/V25-13-3-HOMOLOGACAO.md)

**V25.13.2 · Integração da Private Edition.** Base `35500ea`, preservada em `snapshot/v25-13-1-pre-v25-13-2`. Na branch `feature/v25-13-2-private-integration`, Agenda, Recepção e Pacientes têm contrato privado de Next.js e PostgreSQL, com jornada versionada, duração ajustada, remarcação, MFA/AAL2 e concessões por operação. O PostgreSQL descartável e a jornada integrada local em Chromium, GoTrue e PostgREST passaram. Os SQLs de preparação ficam fora da sequência automática. A comprovação no destino e a autorização de implantação e uso real seguem pendentes. [Relatório e configuração](docs/V25-13-2-RELATORIO.md)

**V25.13.1 · Preparação de publicação independente e operação privada.** Base `9faa405` no snapshot `snapshot/v25-13-pre-v25-13-1`. Candidato estático em `release/icon-public` conferido. Na branch `feature/v25-13-1-private-preparation`, o perímetro de Agenda, Recepção e Pacientes passou em PostgreSQL descartável, inclusive restore lógico. Integração do painel depende dos contratos de Agenda posteriores à base limpa e da comprovação no destino. Produção, agendamento público, Portal e uso clínico real seguem bloqueados. [Relatório e matriz](docs/V25-13-1-RELATORIO.md) · [Checklist](docs/V25-13-1-CHECKLIST.md)

**V25.13 · Prontidão da Private Edition.** Site estático candidato a publicação independente após conferência e autorização. O painel definitivo exige modo real validado, infraestrutura de destino, permissões para uso exclusivo de Larissa e aceites especializados. Produção e agendamento público seguem bloqueados. Domínio próprio adiado. [Relatório](docs/V25-13-RELATORIO.md) · [Matriz de bloqueadores](docs/V25-13-MATRIZ-BLOQUEADORES.md) · [Checklist final](docs/V25-13-CHECKLIST-FINAL.md)

**V25.12.1 · ICON Pharma — Homologação humana concluída.** O proprietário confirmou 11/11 na V25.12 e **12/12 em 18/12/2026** na V25.12.1, sem ajustes solicitados. Migration 40 instalada, curadoria de homologação ativa e Central de revisão acessível. Pesquisa, seleção, preenchimento automático, edição individual e preservação do padrão original aprovados com o Simulax fictício. As 67 fichas acadêmicas aguardam validação farmacológica profissional. [Relatório técnico](docs/V25-12-1-RELATORIO.md) · [Concessão e reversão](docs/V25-12-1-ACESSO-PROPRIETARIO.md)

**Revisão dos instaladores 35 e 36.** A homologação reportou rollback com 34 migrations após a recusa da definição de `booking.agenda_slot`. Os instaladores revisados passaram em sequência em PostgreSQL descartável, com o trecho fornecido e variações de formatação. Instalação remota aguarda autorização. [Migration 35](docs/V25-10-5-RELATORIO.md) · [Migration 36](docs/V25-11-RELATORIO.md)

**V25.11 — Easy Experience.** Pesquisa no cabeçalho, painel diário e atalhos entre Agenda, Recepção, prontuário, orçamento e financeiro. Snapshot anterior `snapshot/v25-10-5-pre-v25-11` em `be65840`. O instalador privado 36 depende da migration 35. A aplicação remota, o reteste no Preview e a aprovação visual aguardam homologação. Produção bloqueada. [Relatório](docs/V25-11-RELATORIO.md)

**V25.10.5 — Ajuste final da Agenda Pro.** Semana completa, jornadas administrativas por profissional e abertura excepcional. Validação local com dados fictícios. A migration 35 aguarda instalação autorizada e reteste no Preview. Produção bloqueada. [Relatório e instalador](docs/V25-10-5-RELATORIO.md)

**V25.10.4 — Refinamento visual e operacional.** Ficha integrada de estoque, compras, odontograma vinculado, Agenda sem antecedência administrativa e financeiro padronizado. O proprietário confirmou a instalação da migration 34 e aprovou o padrão visual dos módulos avaliados. [Relatório](docs/V25-10-4-RELATORIO.md) · [Design System aprovado](docs/design-system/ICON-DESIGN-SYSTEM.md)

**V25.10.3 — Correções da homologação online.** Jornada no prontuário, PDFs no Preview, sessão do painel, conversão de propostas, Cadastros financeiros e estoque. O instalador manual e o reteste online aguardam execução autorizada. [Relatório e SQL](docs/V25-10-3-RELATORIO.md)

**V25.10.2 — Homologação completa.** O proprietário confirmou as 32 migrations, a concessão de homologação exclusiva, Agenda Pro, Recepção e as principais operações financeiras no Preview. [Relatório](docs/V25-10-2-RELATORIO.md)

**V25.10.1 — Correção da Agenda Pro no Preview privado.** A trava do agendamento público foi separada da Agenda interna. A regressão local confirmou remarcação, cancelamento e recuperação depois de perder a resposta. O banco remoto aguarda a aplicação autorizada da migration incremental. [Relatório](docs/V25-10-1-RELATORIO.md)

**V25.10 — Preparação para lançamento privado.** Auditoria remota revisada, jornada integrada fictícia aprovada localmente e plano de publicação separado para site e painel. O uso real permanece bloqueado. [Relatório V25.10](docs/V25-10-RELATORIO.md)

O Preview da V25.9-F compilou segundo o GitHub. O acesso dos dois operadores no destino e os controles do Supabase remoto precisam de evidência direta. O checklist consolida as ações externas e a matriz registra os requisitos para liberação. [Checklist](docs/V25-10-ACESSO.md) · [Matriz](docs/V25-10-OPERACAO.md)

## Referências de recuperação

- Base da V25.10 `991d7eb`, preservada por `snapshot/v25-9-f-pre-v25-10`. A entrega de preparação usa `snapshot/v25-10-final-preparacao`. As 29 migrations do GitHub foram preservadas. [Estado da V25](V25-STATE.md)

- Base `e0f7250` da V25.7 preservada em `snapshot/v25-7-pre-v25-8`. A V25.8 encerra em `snapshot/v25-8-final`. As 28 migrations históricas permanecem intactas e a migration 29 corrige a seleção da avaliação geral no Copilot. [Estado da V25](V25-STATE.md)

- Base da V25.7 `a61028d`, preservada pelo snapshot `snapshot/v25-6-pre-v25-7` na branch `feature/v25-total-assurance`. As 28 migrations mantiveram seus hashes. [Estado da V25](V25-STATE.md)
- Base V25.6 `39a290c`, preservada pelo snapshot `snapshot/v25-5-pre-v25-6` na branch `feature/v25-total-assurance`. [Estado da V25](V25-STATE.md)
- Base da V25.3 `b7353dd`, preservada em `snapshot/v25-2-pre-v25-3` na branch `feature/v25-total-assurance`. [Jornada integrada](docs/V25-JORNADA-INTEGRADA.md) · [Matriz](docs/V25-MATRIZ-FUNCIONAL.md)

- Base da V25.2 `b6d6014`, preservada em `snapshot/v25-1-pre-v25-2` na branch `feature/v25-total-assurance`. [Relatório V25.2](docs/V25-2-RELATORIO.md)
- Base da V25.1 `a0fd0eb`, preservada em `snapshot/v24-pre-v25`. Entrega na branch `feature/v25-total-assurance`. [Inventário técnico](docs/V25-INVENTARIO.md)
- Base da V24: `be408f3`, preservada em `snapshot/v23-pre-v24`. Entrega na branch `feature/v24-icon-intelligence`. [Relatório V24](docs/V24-RELATORIO.md)
- Base da V23: `d9edb00`, preservada em `snapshot/v22-pre-v23`. Entrega na branch `feature/v23-icon-patient`. [Relatório V23](docs/V23-RELATORIO.md)
- Base da V22: `99ebda4`, preservada em `snapshot/v21-pre-v22`. Entrega na branch `feature/v22-icon-bi`. [Relatório V22](docs/V22-RELATORIO.md)
- Base da V21: `28faad1`, preservada em `snapshot/v20-pre-v21`. Entrega na branch `feature/v21-icon-crm`. [Relatório V21](docs/V21-RELATORIO.md)
- Base da V20: `5b1744b`, preservada em `snapshot/v19-pre-v20`. Entrega na branch `feature/v20-icon-lab`. [Relatório V20](docs/V20-RELATORIO.md)
- Base da V19: `12b1b55`, preservada em `snapshot/v18-pre-v19`. Entrega na branch `feature/v19-icon-inventory`. [Relatório V19](docs/V19-RELATORIO.md)
- Base da V18: `faed168`, preservada em `snapshot/v17-1-pre-v18`. Entrega na branch `feature/v18-icon-controller`. [Relatório V18](docs/V18-RELATORIO.md)
- Backup da V17.1 no GitHub: branch `feature/v17-icon-finance`, com o checkpoint `879682e` e o commit de documentação do backup. A tag `snapshot/v17-pre-v17-1` identifica a base V17 em `140a900`.
- Snapshot da V17: `snapshot/v17-pre-v17-1`, commit `140a900`. [Relatório do checkpoint](docs/V17-1-RELATORIO.md)
- Snapshot da V16: `snapshot/v16-pre-v17`, commit `06aa590`. A V17 está na branch `feature/v17-icon-finance`.
- Snapshot anterior: `snapshot/v15-1-pre-v16`, commit `bb443dd014953b6ec4c06d153ef5a86f91aa7bf3`.
- [Homologação V13.5](docs/V13-5-HOMOLOGACAO-TECNICA.md) · [Consolidação V13.6](docs/V13-6-RELATORIO.md) · [Entrega V14](docs/V14-RELATORIO.md) · [Entrega V15](docs/V15-RELATORIO.md) · [Entrega V15.1](docs/V15-1-RELATORIO.md) · [Entrega V16](docs/V16-RELATORIO.md).

## Implementado e homologado tecnicamente

- Site e painel na mesma aplicação Next.js, com agendamento público fictício e persistência local no Supabase. A disponibilidade e as reservas são compartilhadas com a Agenda Pro.
- Agenda Pro com drag and drop, bloqueios, remarcação, cancelamento, recuperação de operações e auditoria.
- Reception Pro com chegada, espera, atendimento, conclusão, saída, faltas e histórico. Central de Solicitações com busca por protocolo, confirmação, remarcação e cancelamento. Smart Waiting List com preferências, sugestões, encaixe e auditoria.
- Autenticação administrativa com MFA, exigência de AAL2, RLS e permissões por perfil e escopo profissional. O acesso da conta fictícia original foi confirmado no navegador em AAL2 em 7 de dezembro. A rodada seguinte verificou o bloqueio em AAL1 e as RPCs com o contexto administrativo persistido. [Correção de acesso](docs/V13-5-ACESSO-HOMOLOGACAO.md)

- A V13.6 acrescentou correção de horários de jornada com trilha de auditoria e tolerância de falta configurável no PostgreSQL. A migration foi aplicada à base principal. A concessão `reception.correct` foi verificada exclusivamente na conta fictícia autorizada.
- A V14 acrescentou cadastro, revisão de duplicidade, perfil, histórico e seleção de paciente pela Agenda e Lista de Espera. Os contatos V12 são completados no mesmo registro. O cadastro usa RLS, AAL2, concessões granulares, escopo profissional, versionamento, idempotência e auditoria com dados minimizados.

- A V15 acrescentou prontuário por paciente e profissional, vínculo com atendimentos, anamnese versionada e odontograma FDI. A evolução tem rascunhos, revisão concorrente, finalização e adendos imutáveis. A leitura e a escrita exigem concessão clínica explícita, vínculo assistencial e AAL2.

- A V15.1 acrescentou receituário comum, atestado e declaração de comparecimento e horas, com histórico, revisão, finalização interna, cancelamento, substituição e PDF A4 fictício. A declaração usa a jornada efetiva. A evolução futura e o odontograma de registros finalizados receberam proteções no banco.

- A V16 acrescentou catálogo clínico de procedimentos, planos vinculados à evolução, importação confirmada do odontograma e orçamentos versionados com valores exatos em centavos, aprovação total ou parcial e proposta fictícia em PDF. A aprovação comercial e a realização clínica têm permissões e registros separados.

- A V17 acrescentou contas a receber e a pagar, conversão de orçamentos aceitos, baixas parciais, estornos, liquidação manual de cartão e fluxo de caixa persistente. As permissões financeiras são explícitas por perfil. [Relatório V17](docs/V17-RELATORIO.md)

- A V18 integrou plano de contas e centros de custo aos títulos da V17, com DRE gerencial em caixa e competência, exportação protegida, conciliação fictícia, metas e fechamento mensal auditado. [Relatório V18](docs/V18-RELATORIO.md)

- A V19 tornou o estoque persistente com lotes, pedidos, recebimentos, consumo, inventário físico e custo médio móvel. Contas a pagar são autorizadas por recebimento e a DRE por competência usa custo reconhecido de estoque. [Relatório V19](docs/V19-RELATORIO.md)

- A V20 acrescentou parceiros sobre os fornecedores existentes, catálogo e ordens versionadas, acompanhamento, provas, instalação confirmada pelo profissional, autorização de conta a pagar e reconhecimento de custo na DRE. As referências a anexos são internas. [Relatório V20](docs/V20-RELATORIO.md)

- A V21 acrescentou leads, funil em Kanban e lista, tarefas e lembretes internos, vínculos com Agenda e orçamentos, indicadores comerciais e planejamento de campanhas com consentimento por canal. [Relatório V21](docs/V21-RELATORIO.md)

- A V22 consolidou análises financeiras, operacionais, comerciais, de estoque e de laboratório. Os indicadores são derivados das fontes originais. Recortes, gráficos e exportações respeitam as permissões de origem. [Relatório V22](docs/V22-RELATORIO.md)

- A V23 acrescentou o Portal do Paciente com identidade vinculada ao cadastro V14, convite de uso único, MFA, agenda mediada pela clínica, publicações, consultas financeiras, PDFs, comunicação interna e preferências do CRM. [Auditoria V23](docs/V23-SECURITY.md)

- A V24 acrescentou o Copilot gerencial administrativo, análise executiva com fontes da V22, consultas à disponibilidade da Agenda Pro, histórico próprio e política auditada de consumo e retenção. O acesso combina concessões explícitas da V24, AAL2 e permissões das fontes. [Relatório V24](docs/V24-RELATORIO.md)

## Migrations

As 15 migrations históricas tiveram os hashes conferidos. A migration pendente da V15.1 foi aplicada à base principal. A comparação verificou as 23 tabelas existentes, incluindo 507 agendamentos, 244 pacientes, contas e concessões. A 16ª migration foi aplicada na base isolada.

| Identificação | Escopo |
| --- | --- |
| `20261202000100`, `20261202000200`, `20261202000300` | Esquema, operações e administração do agendamento V12. |
| `20261203000100`, `20261203000200` | Fundação administrativa e planejamento clínico. |
| `20261204172202`, `20261204173215` | Integração da Agenda Pro e identificação para auditoria. |
| `20261207124401` | Recuperação e auditoria da Agenda. |
| `20261207142422`, `20261207143934`, `20261207144113` | Recepção e lista de espera, filtros e marcos operacionais. |
| `20261208130000` | Correção da jornada e tolerância de falta. |
| `20261208150000` | Cadastro, perfil e vínculos operacionais de pacientes. |
| `20261208170000` | Prontuário, anamnese, odontograma, permissões e auditoria clínica. |
| `20261208180000` | Documentos, versões, controle de consulta futura e imutabilidade do odontograma finalizado. |
| `20261208190000` | Catálogo de procedimentos, planejamento, propostas, decisões comerciais e histórico. |
| `20261209000100` | ICON Finance: títulos, parcelas, movimentos, permissões e RPCs financeiras. |
| `20261209000200` | ICON Controller: classificação, reconhecimento, extratos, conciliação, fechamento, metas e permissões. |
| `20261209000300` | ICON Inventory: materiais, lotes, compras, movimentos, contagens e integrações com financeiro e DRE. |
| `20261209000400` | ICON Lab: parceiros, catálogo, ordens, agenda, eventos, consumo e integrações financeiras. |
| `20261209000500` | ICON CRM: contatos, oportunidades, etapas, follow-ups, consentimento, campanhas e auditoria. |
| `20261210000100` | ICON Business Intelligence: indicadores agregados, recortes autorizados e metas mensais auditadas. |
| `20261210000200` | Portal do Paciente: identidades, convites, sessões, solicitações, publicações e auditoria. |
| `20261210000300` | ICON Intelligence: fontes agregadas autorizadas, histórico, consumo, retenção e política auditada. |

## Evidências e pendências

- A V13.5 teve 41 cenários individuais aprovados e 19 de 21 execuções completas aprovadas em base isolada. A V13.6 consolidou os fluxos locais.
- Na V14 passaram lint, TypeScript, build, SQL de pacientes e Recepção e o fluxo de navegador de cadastro com os dois vínculos. Os 507 agendamentos e os dados históricos dos 244 contatos foram verificados na base principal. [Resultados e ressalvas](docs/V14-RELATORIO.md)
- Homologação pessoal, testes em aparelhos físicos e novo login AAL2 da conta original perante o proprietário permanecem pendentes.

- Homologação pessoal da V15/V15.1, testes em dispositivos físicos e concessões clínicas para contas preexistentes seguem pendentes. A V15.1 requer revisão odontológica e jurídica antes de qualquer uso real. [Escopo e validação](docs/V15-1-RELATORIO.md)

- Homologação pessoal da V16, dispositivos físicos e definição de concessões para contas preexistentes seguem pendentes. [Validação V16](docs/V16-RELATORIO.md)

- Na V17 passaram SQL de integridade financeira, regressões de agendamento e das V15–V16, e o fluxo no Chromium com MFA, baixa de cartão e recuperação após perda de resposta. [Validação V17](docs/V17-RELATORIO.md)

- A V17.1 reaproveitou a validação da V17 e conferiu a configuração efetiva das proteções financeiras, as 17 migrations e a integração local. As pendências de homologação pessoal, dispositivos físicos e auditoria abrangente integram a V25. [Relatório do checkpoint](docs/V17-1-RELATORIO.md)

- Na V18 passaram lint, TypeScript, build, SQL da controladoria, regressão financeira e clínica e testes no Chromium com MFA, CSV, OFX, PDF e bloqueio de produção. O diagnóstico do Auth confirmou acesso local direto e falha da sonda ao passar pelo proxy. [Evidências V18](docs/V18-RELATORIO.md)

- Na V19 passaram lint, TypeScript, build, testes SQL de estoque, a regressão da V18 e o fluxo no Chromium com MFA. A V25 inclui homologação dos critérios de custo, devoluções e inventário. [Evidências V19](docs/V19-RELATORIO.md)

- Na V20 passaram lint, TypeScript, build, testes SQL de laboratório, regressão de estoque e fluxo no Chromium com MFA e bloqueio de produção. A revisão de custos, garantias, arquivos e permissões segue para a V25. [Evidências V20](docs/V20-RELATORIO.md)

- Na V21 passaram lint, TypeScript, build, testes SQL do CRM e regressão do laboratório. O Chromium confirmou MFA, operação do funil por arraste e teclado, follow-up, campanhas, segregação, navegação móvel e bloqueio de produção. [Evidências V21](docs/V21-RELATORIO.md)

- Na V22 passaram lint, TypeScript, build, SQL de indicadores, regressões do CRM e do laboratório e o fluxo no Chromium. A validação incluiu cálculos de referência, escopo de acesso, proteção de CSV, PDF, layout móvel e bloqueio de produção. [Evidências V22](docs/V22-RELATORIO.md)

- Na V23 passaram lint, TypeScript, build, SQL do Portal, regressões de Documentos Clínicos, CRM e BI e o fluxo no Chromium com dois pacientes. A revisão registrou correções, testes de segurança e limitações de infraestrutura. [Evidências V23](docs/V23-RELATORIO.md) · [Matriz de segurança](docs/V23-SECURITY.md)

- Na V24 foram validados os indicadores e centavos da V22, a autorização da V23, a defesa da entrada e da saída do adaptador local, orçamento concorrente, retenção, histórico e bloqueio de produção. A homologação de um provedor externo e a validação humana permanecem pendentes. [Evidências V24](docs/V24-RELATORIO.md)

- A validação do isolamento de dados entre clínicas, do provisionamento de novos clientes, dos backups e da recuperação exercitada é requisito obrigatório de pré-lançamento. [Roadmap](ROADMAP-ICON-MANAGEMENT.md)

## V25.3 · homologação funcional

A V25.3 permanece parcial, com 31 cenários aprovados, um parcial, dois bloqueados e um não executado. A jornada de 23 etapas e os 12 lotes SQL iniciais passaram. O isolamento bidirecional não foi reexecutado naquela rodada e foi revalidado localmente na V25.4. [Relatório da V25.3](docs/V25-3-RELATORIO.md)

## V25.4 · integridade clínica e financeira

O snapshot `snapshot/v25-3-pre-v25-4` preserva a base `6623e54`. A 27ª migration `20261211000100_icon_clinical_financial_integrity.sql` preserva as 26 anteriores. A V25.4 corrigiu a valoração de contagens de estoque sem base de custo, refinou odontograma e documentos e aprovou o reteste local bidirecional com as migrations atuais. Os aceites humano, clínico, contábil e jurídico estão pendentes. [Relatório](docs/V25-4-RELATORIO.md)

## V25.5 · desempenho, estabilidade e recuperação

Foram preservadas as 27 migrations anteriores. A V25.5 acrescentou a agregação de compromissos no Caixa e validou paridade em seis consultas. A maior massa chegou a 150 mil consultas e 300 mil movimentações. O backup da clínica fictícia B foi restaurado em C, com 105 verificações coincidentes e renovação do MFA. Permanecem pendentes a capacidade sob alta concorrência, a recuperação comercial e os aceites especializados. [Relatório](docs/V25-5-RELATORIO.md)

## Próxima etapa

Homologar a V25.10 no Preview fictício com acesso individual, concluir os requisitos do destino e registrar uma decisão formal de lançamento. A produção privada fica bloqueada. O agendamento público real tem aceite separado. [Plano](docs/V25-10-PUBLICACAO.md) · [Checklist](docs/V25-10-ACESSO.md)
