# Contrato HTTP da Agenda Pro

Todas as respostas são privadas, com `Cache-Control: no-store`. Os endpoints exigem sessão AAL2, associação ativa e concessões explícitas. O POST também exige a origem local exata. O cliente recebe mensagens classificadas e nunca recebe erros internos do PostgreSQL.

| Método e caminho | Dados | Resultado |
| --- | --- | --- |
| GET `/api/admin/agenda` | `from`, `through`, `profissional`, `status` opcionais. As datas vêm em par | `source: persistido`, data e hora de São Paulo, profissionais, serviços, jornadas, eventos e indicadores |
| POST `/api/admin/agenda` | `kind: availability`, `serviceId`, `professionalId`, `date`, `eventId` opcional para remarcação | Lista de horários BRT |
| POST `/api/admin/agenda` | `kind: command`, UUID `key` e `command` discriminado por `op` | Identificador estável, operação e situação |

| Operação | Campos do comando |
| --- | --- |
| `create` | Profissional, data, hora, serviço, nome e telefone fictícios |
| `move` | ID, revisão, profissional, data, hora e `via` como `painel` ou `arraste` |
| `confirm`, `cancel`, `unblock` | ID e revisão |
| `block` | Profissional, data, hora inicial, final e motivo administrativo previsto |

A busca por nome, serviço ou protocolo é aplicada ao recorte autorizado na interface, de modo que o termo digitado não apareça em URLs de requisição. O filtro de situação também pode ser enviado pela API.

Datas usam `YYYY-MM-DD`, horários `HH:mm` em `America/Sao_Paulo`, e revisões usam ISO 8601 com fuso. Conflitos de ocupação, bloqueio, antecedência e revisão retornam 409. Falta de sessão retorna 401, falta de autorização retorna 403, recurso indisponível retorna 404, entrada inválida retorna 400 ou 422 e falha temporária retorna 503. O escopo do dentista é imposto pelo banco mesmo se o cliente alterar os filtros.

## Recuperação e auditoria na V13.4.1

O POST da agenda também recebe `kind: recover`, `key`, `operation` e `startedAt`. A consulta exige a mesma autorização e origem que protegem o comando. Retorna `committed` com o resultado, `closed` quando o banco encerra uma tentativa verificável sem gravação, ou `unknown` fora da janela de retenção. Uma tentativa encerrada recebe 409 se a requisição original chegar depois.

A página de auditoria usa a RPC autorizada `admin_audit_history`. Filtros por tipo, operação e referência operam no servidor. Cada página contém até 30 eventos, em ordem decrescente de data e chave.
