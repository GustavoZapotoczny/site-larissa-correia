# V25.11 · Inventário inicial e matriz de telas

Base funcional: `be65840` (V25.10.5). Inventário anterior às alterações, com parâmetros dinâmicos agrupados por arquivo.

## APIs e ativos (25)

| Rota | Arquivo de entrada |
| --- | --- |
| `/api/admin/agenda` | [route.ts](../../../src/app/api/admin/agenda/route.ts) |
| `/api/admin/clinico` | [route.ts](../../../src/app/api/admin/clinico/route.ts) |
| `/api/admin/context` | [route.ts](../../../src/app/api/admin/context/route.ts) |
| `/api/admin/controladoria` | [route.ts](../../../src/app/api/admin/controladoria/route.ts) |
| `/api/admin/crm` | [route.ts](../../../src/app/api/admin/crm/route.ts) |
| `/api/admin/documentos` | [route.ts](../../../src/app/api/admin/documentos/route.ts) |
| `/api/admin/documentos/[id]/pdf` | [route.ts](../../../src/app/api/admin/documentos/[id]/pdf/route.ts) |
| `/api/admin/estoque` | [route.ts](../../../src/app/api/admin/estoque/route.ts) |
| `/api/admin/financeiro` | [route.ts](../../../src/app/api/admin/financeiro/route.ts) |
| `/api/admin/indicadores` | [route.ts](../../../src/app/api/admin/indicadores/route.ts) |
| `/api/admin/intelligence` | [route.ts](../../../src/app/api/admin/intelligence/route.ts) |
| `/api/admin/laboratorio` | [route.ts](../../../src/app/api/admin/laboratorio/route.ts) |
| `/api/admin/operacoes` | [route.ts](../../../src/app/api/admin/operacoes/route.ts) |
| `/api/admin/orcamentos` | [route.ts](../../../src/app/api/admin/orcamentos/route.ts) |
| `/api/admin/orcamentos/[id]/pdf` | [route.ts](../../../src/app/api/admin/orcamentos/[id]/pdf/route.ts) |
| `/api/admin/pacientes` | [route.ts](../../../src/app/api/admin/pacientes/route.ts) |
| `/api/admin/portal-homologacao` | [route.ts](../../../src/app/api/admin/portal-homologacao/route.ts) |
| `/api/admin/portal-paciente` | [route.ts](../../../src/app/api/admin/portal-paciente/route.ts) |
| `/api/admin/session/[action]` | [route.ts](../../../src/app/api/admin/session/[action]/route.ts) |
| `/api/agendamento/disponibilidade` | [route.ts](../../../src/app/api/agendamento/disponibilidade/route.ts) |
| `/api/agendamento/servicos` | [route.ts](../../../src/app/api/agendamento/servicos/route.ts) |
| `/api/agendamento/solicitacoes` | [route.ts](../../../src/app/api/agendamento/solicitacoes/route.ts) |
| `/portal/api/data` | [route.ts](../../../src/app/portal/api/data/route.ts) |
| `/portal/api/session/[action]` | [route.ts](../../../src/app/portal/api/session/[action]/route.ts) |
| `/simulador/modelo/[asset]` | [route.ts](../../../src/app/simulador/modelo/[asset]/route.ts) |

## Administração (47)

| Rota | Arquivo de entrada |
| --- | --- |
| `/admin` | [page.tsx](../../../src/app/admin/(protected)/page.tsx) |
| `/admin/[...module]` | [page.tsx](../../../src/app/admin/(protected)/[...module]/page.tsx) |
| `/admin/acesso-negado` | [page.tsx](../../../src/app/admin/acesso-negado/page.tsx) |
| `/admin/agenda` | [page.tsx](../../../src/app/admin/(protected)/agenda/page.tsx) |
| `/admin/auditoria` | [page.tsx](../../../src/app/admin/(protected)/auditoria/page.tsx) |
| `/admin/configuracoes` | [page.tsx](../../../src/app/admin/(protected)/configuracoes/page.tsx) |
| `/admin/controladoria` | [page.tsx](../../../src/app/admin/(protected)/controladoria/page.tsx) |
| `/admin/controladoria/conciliacao` | [page.tsx](../../../src/app/admin/(protected)/controladoria/conciliacao/page.tsx) |
| `/admin/crm` | [page.tsx](../../../src/app/admin/(protected)/crm/page.tsx) |
| `/admin/crm/[id]` | [page.tsx](../../../src/app/admin/(protected)/crm/[id]/page.tsx) |
| `/admin/crm/campanhas` | [page.tsx](../../../src/app/admin/(protected)/crm/campanhas/page.tsx) |
| `/admin/crm/follow-up` | [page.tsx](../../../src/app/admin/(protected)/crm/follow-up/page.tsx) |
| `/admin/documentos-clinicos` | [page.tsx](../../../src/app/admin/(protected)/documentos-clinicos/page.tsx) |
| `/admin/documentos-clinicos/[id]` | [page.tsx](../../../src/app/admin/(protected)/documentos-clinicos/[id]/page.tsx) |
| `/admin/estoque` | [page.tsx](../../../src/app/admin/(protected)/estoque/page.tsx) |
| `/admin/estoque/compras` | [page.tsx](../../../src/app/admin/(protected)/estoque/compras/page.tsx) |
| `/admin/estoque/movimentacoes` | [page.tsx](../../../src/app/admin/(protected)/estoque/movimentacoes/page.tsx) |
| `/admin/financeiro/cadastros` | [page.tsx](../../../src/app/admin/(protected)/financeiro/cadastros/page.tsx) |
| `/admin/financeiro/cartoes` | [page.tsx](../../../src/app/admin/(protected)/financeiro/cartoes/page.tsx) |
| `/admin/financeiro/contas-a-pagar` | [page.tsx](../../../src/app/admin/(protected)/financeiro/contas-a-pagar/page.tsx) |
| `/admin/financeiro/contas-a-receber` | [page.tsx](../../../src/app/admin/(protected)/financeiro/contas-a-receber/page.tsx) |
| `/admin/financeiro/dre` | [page.tsx](../../../src/app/admin/(protected)/financeiro/dre/page.tsx) |
| `/admin/financeiro/fluxo-de-caixa` | [page.tsx](../../../src/app/admin/(protected)/financeiro/fluxo-de-caixa/page.tsx) |
| `/admin/indicadores` | [page.tsx](../../../src/app/admin/(protected)/indicadores/page.tsx) |
| `/admin/indisponivel` | [page.tsx](../../../src/app/admin/indisponivel/page.tsx) |
| `/admin/intelligence` | [page.tsx](../../../src/app/admin/(protected)/intelligence/page.tsx) |
| `/admin/laboratorio` | [page.tsx](../../../src/app/admin/(protected)/laboratorio/page.tsx) |
| `/admin/laboratorio/[id]` | [page.tsx](../../../src/app/admin/(protected)/laboratorio/[id]/page.tsx) |
| `/admin/laboratorio/parceiros` | [page.tsx](../../../src/app/admin/(protected)/laboratorio/parceiros/page.tsx) |
| `/admin/lista-de-espera` | [page.tsx](../../../src/app/admin/(protected)/lista-de-espera/page.tsx) |
| `/admin/login` | [page.tsx](../../../src/app/admin/login/page.tsx) |
| `/admin/mfa` | [page.tsx](../../../src/app/admin/mfa/page.tsx) |
| `/admin/orcamentos` | [page.tsx](../../../src/app/admin/(protected)/orcamentos/page.tsx) |
| `/admin/orcamentos/[id]` | [page.tsx](../../../src/app/admin/(protected)/orcamentos/[id]/page.tsx) |
| `/admin/pacientes` | [page.tsx](../../../src/app/admin/(protected)/pacientes/page.tsx) |
| `/admin/pacientes/[id]` | [page.tsx](../../../src/app/admin/(protected)/pacientes/[id]/page.tsx) |
| `/admin/pacientes/novo` | [page.tsx](../../../src/app/admin/(protected)/pacientes/novo/page.tsx) |
| `/admin/planos-de-tratamento` | [page.tsx](../../../src/app/admin/(protected)/planos-de-tratamento/page.tsx) |
| `/admin/planos-de-tratamento/[id]` | [page.tsx](../../../src/app/admin/(protected)/planos-de-tratamento/[id]/page.tsx) |
| `/admin/portal-homologacao` | [page.tsx](../../../src/app/admin/(protected)/portal-homologacao/page.tsx) |
| `/admin/portal-paciente` | [page.tsx](../../../src/app/admin/(protected)/portal-paciente/page.tsx) |
| `/admin/procedimentos` | [page.tsx](../../../src/app/admin/(protected)/procedimentos/page.tsx) |
| `/admin/prontuarios` | [page.tsx](../../../src/app/admin/(protected)/prontuarios/page.tsx) |
| `/admin/prontuarios/[id]` | [page.tsx](../../../src/app/admin/(protected)/prontuarios/[id]/page.tsx) |
| `/admin/prontuarios/atendimento/[id]` | [page.tsx](../../../src/app/admin/(protected)/prontuarios/atendimento/[id]/page.tsx) |
| `/admin/recepcao` | [page.tsx](../../../src/app/admin/(protected)/recepcao/page.tsx) |
| `/admin/solicitacoes` | [page.tsx](../../../src/app/admin/(protected)/solicitacoes/page.tsx) |

## Portal do Paciente (2)

| Rota | Arquivo de entrada |
| --- | --- |
| `/portal` | [page.tsx](../../../src/app/portal/page.tsx) |
| `/portal/[view]` | [page.tsx](../../../src/app/portal/[view]/page.tsx) |

## Site institucional (10)

| Rota | Arquivo de entrada |
| --- | --- |
| `/` | [page.tsx](../../../src/app/page.tsx) |
| `/agendamento` | [page.tsx](../../../src/app/agendamento/page.tsx) |
| `/blog` | [page.tsx](../../../src/app/blog/page.tsx) |
| `/blog/[slug]` | [page.tsx](../../../src/app/blog/[slug]/page.tsx) |
| `/contato` | [page.tsx](../../../src/app/contato/page.tsx) |
| `/molar-3d` | [page.tsx](../../../src/app/molar-3d/page.tsx) |
| `/simulador` | [page.tsx](../../../src/app/simulador/page.tsx) |
| `/sobre` | [page.tsx](../../../src/app/sobre/page.tsx) |
| `/tratamentos` | [page.tsx](../../../src/app/tratamentos/page.tsx) |
| `/tratamentos/[slug]` | [page.tsx](../../../src/app/tratamentos/[slug]/page.tsx) |

## Alterações da V25.11

O total atualizado é de **86 entradas**. As duas entradas acrescentadas são `/api/admin/pesquisa` e `/admin/financeiro`. As capturas e as validações por fluxo constam no índice e no relatório. [Capturas](capturas/README.md) · [Relatório](../../V25-11-RELATORIO.md)

| Área | Rotas e estados adicionados ou alterados |
| --- | --- |
| Cabeçalho | Pesquisa universal presente nas páginas autenticadas e endpoint `POST /api/admin/pesquisa`. |
| Recepção e pacientes | Fila e cadastro na mesma página, busca, ficha resumida, cadastro rápido e acesso ao perfil completo. |
| Agenda | Calendário auxiliar, abertura por URL autorizada, cadastro dentro da consulta, duração ajustável e encaixes existentes. |
| Clínica | Resumo, anamnese, odontograma, evolução, atalhos de tratamento e documentos por atendimento. |
| Documentos | Tipo e atendimento autorizados preenchidos a partir do prontuário, com PDF e trilha existentes. |
| Orçamentos | Painel de criação, busca de procedimentos do plano, cadastro relacionado e total estimado. |
| Financeiro | Nova rota `/admin/financeiro`, navegação compartilhada e atalhos de recebimento e despesa. |
| Estoque e laboratório | Ficha acessível pela busca e criação de guia em painel lateral. Compras, lotes e histórico permanecem acessíveis. |
| CRM, BI, Portal e Inteligência | Entradas existentes e pesquisa de funcionalidades por perfil. Tarefas e lista de espera disponíveis a partir do painel diário. |
| Configurações | Grupos de atalhos operacionais, financeiros e de segurança, além das preferências existentes. |
