# Perfis e permissões

A autoridade é `booking.admin_users`, ligada ao usuário do Supabase Auth. `admin.access` e o estado ativo são requisitos de entrada. A RPC calcula a interseção entre concessões explícitas e o teto do papel. O perfil no menu representa o resultado atual. Alterações nas permissões são verificadas em novas requisições.

| Recurso | Administrador | Recepção | Dentista | Financeiro |
| --- | --- | --- | --- | --- |
| Papel V12 | `proprietario` | `recepcao` | `profissional` | `operador` com `admin.finance` |
| Visão executiva | Sim | Sim | Sim, com escopo | Sim |
| Agenda Pro persistida | `agenda.read` | `agenda.read` | `agenda.read` do profissional vinculado e ativo | — |
| Configurações da sessão e preferências | `admin.settings` | `admin.settings` | `admin.settings` | `admin.settings` |
| Auditoria recente somente leitura | `admin.audit` | — | — | — |
| Indicadores fictícios financeiros | `admin.finance` | — | — | `admin.finance` |
| Recepção, solicitações, espera e pacientes | Planejamento | Planejamento | — | — |
| Prontuários e orçamentos | Planejamento | — | Planejamento com vínculo | — |
| Documentos Clínicos | Planejamento | — | Planejamento com vínculo | — |
| Laboratório e estoque | Planejamento | — | Planejamento | — |
| Contas a pagar/receber, cartões, caixa e DRE | Planejamento | — | — | Planejamento |
| CRM, indicadores, Intelligence | Planejamento | — | — | Planejamento |

As linhas de planejamento dependem das concessões `admin.plan.operations`, `admin.plan.clinical`, `admin.plan.support` e `admin.plan.intelligence`, ou `admin.finance` nas rotas financeiras. São permissões para ver a descrição da etapa futura. Gravações operacionais, leitura de prontuários e acesso financeiro persistido continuam fora dessa matriz.

Um dentista vê somente o recurso ligado ao perfil. O filtro `profissional` da API usa UUID validado e a troca de identificador fora do vínculo é recusada. O Financeiro fica isolado de agendas e prontuários e um `operador` financeiro não pode acumular `agenda.read`. Um Administrador não recebe acesso clínico por herança.

A matriz é aplicada por página protegida, API e RPC. O cliente não escolhe perfil. Os campos `user_metadata` editáveis e parâmetros de rota não concedem permissões. O escopo de clínica nesta fase corresponde ao registro singleton fictício do banco local e ainda não representa multilocação.


## Planejamento clínico V13.3.1

A navegação e a rota de Prontuários e Orçamentos exigem admin.plan.clinical. Documentos Clínicos exige admin.plan.documents. O administrador e o dentista podem receber essas concessões conforme teto e vínculo. Recepção e Financeiro ficam fora dos dois tetos. O provisionamento local inclui apenas concessões de planejamento compatíveis com os papéis de teste. A migration incremental atualiza as contas locais ativas elegíveis. Permissões para ler registros de pacientes, alterá-los, preparar orçamentos/documentos administrativos, emitir documentos clínicos e operar laboratório dependem de contratos operacionais separados e revisão futura.

## Operações da Agenda Pro

O Administrador e a Recepção podem receber `agenda.create`, `agenda.confirm`, `agenda.cancel`, `agenda.reschedule`, `agenda.blocks` e `agenda.unblock` dentro dos tetos do papel. O perfil Dentista preserva por padrão apenas leitura do próprio recurso. Concessões adicionais permitidas pelo teto permanecem restritas ao vínculo. A migration preserva as concessões existentes. O novo provisionamento local atribui o conjunto operacional aos perfis fictícios autorizados.


## Concessões operacionais V13.5

| Perfil | Conferência por operação |
| --- | --- |
| Administrador | `reception.read`, chegada, início, conclusão, saída, falta e concessões das solicitações e lista de espera. Auditoria depende de `admin.audit` |
| Recepção | `reception.read`, chegada, saída, falta, solicitações e lista. Início e conclusão exigem as concessões individuais `reception.start` e `reception.finish` |
| Dentista | Com vínculo profissional ativo, leitura da recepção e início ou conclusão do próprio atendimento, quando concedidos |
| Financeiro | Acesso ao financeiro ilustrativo e controles de configuração compatíveis com o perfil |

A autorização exige conta ativa, sessão AAL2, teto de perfil, concessão persistida, agenda autorizada e escopo do recurso. Contas existentes mantêm as concessões anteriores. O provisionamento fictício explícito foi atualizado. Solicitações usam `requests.read` e as permissões mutáveis da Agenda Pro. Lista usa `waiting.read/create/update/close/suggest/match`. Encaixe requer também `agenda.create`.
