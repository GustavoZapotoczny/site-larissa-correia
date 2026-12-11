# V25.9 — ICON Private Edition | Larissa Correia

A preparação parte de `e934270639016aa42a89055efa9b2f8a83a5c2b5`, preservado no snapshot `snapshot/v25-8-pre-v25-9-private`. O checkout de trabalho segue na branch `feature/v25-total-assurance`. O parecer comercial geral da V25.8 continua **não apto**. O prazo de 18/12/2026 depende dos controles obrigatórios de implantação privada. [Base da V25.8](V25-RELATORIO-FINAL.md)

## A · Caixa

A rota Financeiro devolve indisponibilidade quando a verificação de sessão falha. As recusas por MFA, concessão ou origem permanecem específicas. Os saldos e as regras de autorização continuam calculados pelas mesmas funções. As amostras privadas usaram massas fictícias de 12 mil e 60 mil movimentos. [Diagnóstico, métricas e limites](V25-9-PERFORMANCE-CAIXA.md)

## B · Configuração individual

O provisionamento `ICON_CLINIC_ROUND=v259 node scripts/provision-clinic-local.mjs private` cria a homologação fictícia em banco exclusivo, com API e PostgreSQL em loopback, credenciais próprias e assinatura ES256. O `app.env` gerado fixa a identidade do banco e desativa o Portal do Paciente. O servidor integrado mantém as condições locais de teste da V25.

| Perfil existente | Jornada da edição privada |
| --- | --- |
| Administrador | Agenda, Recepção, Solicitações, Pacientes, catálogo, decisões de orçamento, contas a pagar e receber, baixas, Caixa e auditoria. |
| Dentista | Agenda e atendimento no próprio escopo, Pacientes vinculados, Prontuário, Odontograma, Planos e preparação de orçamentos. |

O PostgreSQL limita o perfil, o escopo profissional e as concessões na instalação fictícia. Cada perfil admite uma conta ativa. O Portal fica sem vínculos habilitáveis. A API e a navegação usam as concessões efetivas de cada sessão AAL2. Documentos Clínicos, Lista de Espera, Controladoria, Estoque, Laboratório, CRM, Indicadores, Copilot e Portal não recebem concessões privadas. A aprovação de orçamentos passa pelo perfil administrativo. Os dois perfis permitem separar funções para uso individual sem ampliar um papel clínico ou financeiro.

O ensaio dirigido `scripts/v25/private-edition.mjs` confirmou AAL1 recusado, MFA AAL2 nos dois perfis, menus, Caixa, contas a pagar e receber e oito módulos recusados na API e nas RPCs. Os três links de tratamento e simulador preservaram o motivo no agendamento. Os fatores de teste foram removidos após a verificação. A base histórica e as migrations existentes ficam fora do provisionamento. As contas em `conta.json` e `dentista.json` são exclusivamente fictícias. A ativação real segue sujeita aos requisitos do checkpoint E.

## C · Infraestrutura e segurança

O ensaio de recuperação da edição privada restaurou um backup cifrado em segunda instância isolada. As 105 verificações de impressão e os três controles privados de esquema coincidiram. O roteiro inclui custos, firewall, TLS, cofre, MFA, auditoria, alerta, atualização, rollback e aceite de recuperação no destino. [Infraestrutura e comprovação](V25-9-INFRAESTRUTURA.md)

## D · Homologação prática

A instância de homologação da edição privada foi preparada com duas contas de teste, site, agendamento e painel em loopback. Home, login e agendamento responderam no Chromium emulado a 390 e 768 px. O roteiro cobre cadastro, consulta e conferência diária do Caixa com dados fictícios. O proprietário e a dentista precisam de um destino compartilhado aprovado para executar o roteiro em seus próprios dispositivos. [Acesso, roteiro e fichas](V25-9-HOMOLOGACAO.md)

## E · Decisão

O parecer permite preparar e executar a homologação fictícia. O uso real permanece bloqueado até que o destino definitivo, o acesso individual, o backup e a recuperação no destino, os aceites humanos e profissionais e a capacidade para o fluxo previsto sejam comprovados. O método atual da clínica segue como registro oficial e contingência. [Matriz, checklist e manual rápido](V25-9-LIBERACAO.md)
