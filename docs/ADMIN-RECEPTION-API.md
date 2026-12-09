# Contratos operacionais

| Método e rota | Corpo | Resultado |
| --- | --- | --- |
| POST `/api/admin/operacoes` | `kind=read`, `module` igual a `reception`, `requests`, `waiting` ou `suggestions`, `filters` | Linhas, métricas, profissionais elegíveis, serviços, hora de referência, data de São Paulo e sinal de próxima página |
| POST `/api/admin/operacoes` | `kind=history`, `module` igual a `reception` ou `waiting`, `id` | Até 30 eventos operacionais da referência autorizada, em ordem decrescente |
| POST `/api/admin/agenda` | `kind=command`, UUID `key`, `command` | Referência persistida, operação e situação. Encaixe também retorna a referência da consulta |
| POST `/api/admin/agenda` | `kind=recover`, `key`, `operation`, `startedAt` | `committed` com recibo, `closed` com tentativa selada ou `unknown` |
| POST `/api/admin/agenda` | `kind=availability`, serviço, profissional, data e evento opcional | Horários elegíveis pela Agenda Pro e pela disponibilidade V12 |

A sessão ativa, AAL2, a origem exata e as concessões são obrigatórias. As mutações exigem também a permissão específica e o escopo verificável do recurso. Os corpos JSON têm limite de 4 KiB. As leituras administrativas usam POST para manter nome e protocolo fora da URL, com `private, no-store`. As consultas administrativas aceitam filtros sem duplicar registros.

As operações de jornada recebem `id` lógico e `version`, além de motivo enumerado para `depart-early`. A criação de lista recebe nome e telefone fictícios, serviço, preferência de profissional, período, dias, faixa e prioridade. Edição recebe preferências, `id` e versão. Encerramento ou cancelamento recebem versão e motivo. Encaixe recebe versão, data, hora e profissional explicitamente revisados.

As listas retornam 30 registros por página. Solicitações admitem intervalo de até 93 dias e protocolo completo. Encaixes consultam até 14 datas por chamada, com a interface exibindo o dia escolhido. O servidor valida datas, identificadores e o conjunto admissível de valores. A sequência de gravações reutiliza as mesmas travas transacionais da V12.

Erros devolvem mensagens operacionais com status 400, 401, 403, 404, 409, 422 ou 503. Conflito de versão e ocupação exigem conferir os dados antes de reenviar. O corpo HTTP evita mensagens do PostgreSQL e detalhes de autenticação.
