# Rotas do painel

| Rota | Estado na V13.3 |
| --- | --- |
| `/admin/login` | Login local. |
| `/admin/mfa` | Matrícula e confirmação do segundo fator, com AAL1 elegível. |
| `/admin` | Visão executiva e atalhos filtrados. |
| `/admin/agenda` | Agenda Pro persistida com vistas de dia, semana e mês, filtros e painel de operações. |
| `/admin/configuracoes` | Sessão e preferências desta instalação do navegador. |
| `/admin/auditoria` | Eventos recentes persistidos, com permissão de auditoria. |
| `/admin/acesso-negado`, `/admin/indisponivel` | Estados de erro e autorização. |
| `/admin/recepcao`, `/admin/solicitacoes`, `/admin/lista-de-espera`, `/admin/pacientes` | Planejadas, filtradas no servidor. |
| `/admin/prontuarios`, `/admin/orcamentos`, `/admin/laboratorio`, `/admin/estoque` | Planejadas, filtradas no servidor. |
| `/admin/documentos-clinicos` | Planejada para V15.1, exige admin.plan.documents. |
| `/admin/financeiro/{contas-a-pagar,contas-a-receber,cartoes,fluxo-de-caixa,dre}` | Planejadas, filtradas no servidor. |
| `/admin/{crm,indicadores,intelligence}` | Planejadas, filtradas no servidor. |

`POST /api/admin/session/{login,enroll,verify,logout}` manipula a sessão local. `GET /api/admin/context` retorna o perfil e permissões da sessão AAL2. O [contrato da Agenda Pro](ADMIN-AGENDA-API.md) cobre leitura persistida e operações autenticadas.

Metadados e cabeçalhos desautorizam indexação. Nenhuma dessas rotas está no menu público ou no sitemap. A build de produção responde com a área indisponível e as APIs administrativas em 404.

## Agenda Pro V13.4

A rota operacional /admin/agenda usa o contrato autenticado em /api/admin/agenda. Veja [referência HTTP](ADMIN-AGENDA-API.md). Recepção, solicitações e lista de espera conservam suas rotas de planejamento.


## Atualização V13.5

Recepção, Solicitações e Lista de espera são rotas operacionais em `/admin/recepcao`, `/admin/solicitacoes` e `/admin/lista-de-espera`. As autorizações por rota e contrato constam em [contratos](ADMIN-RECEPTION-API.md).
