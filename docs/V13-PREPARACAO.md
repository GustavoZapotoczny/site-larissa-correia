# Preparação para a V13

A V12 entrega schema, histórico e operações internas. O painel futuro deve autenticar no Supabase Auth, verificar identidade e MFA no servidor, consultar permissões ativas e registrar auditoria de acesso. Nenhuma operação abaixo está exposta ao visitante.

| Função | Fonte ou operação preparada |
| --- | --- |
| Agenda diária, semanal e mensal | `appointments_by_date` sobre `starts_at, professional_id`. Filtrar janelas do calendário paulista convertidas a UTC, recortar a consulta pelo escopo real da identidade e usar paginação para dados de contato. |
| Solicitações pendentes e indicadores | `appointments_by_status`, com agrupamentos por estado e data. Agregar sem incluir contatos nas métricas. |
| Confirmação, recusa e cancelamento | `booking.change_status` verifica permissão e regra de transição, registrando evento e auditoria. A API administrativa ainda precisa ser definida. |
| Remarcação | `booking.reschedule` revalida a janela e move a capacidade na mesma transação. A nova solicitação referencia a anterior. |
| Bloqueios e manutenção de jornada | `booking.add_block` compara a ocupação sob trava. Futuras mutações de agenda devem adquirir a mesma trava antes de ler ou gravar. |
| Cadastro de contatos, serviços e profissionais | Tabelas com constraints e vínculo de serviço. Cadastro, busca autorizada, gestão de dados e atualização dos vínculos exigem contratos próprios. |
| Histórico | `appointment_events` para estados e `audit_logs` para ações. Acesso interno, paginado e limitado por autorização. |
| Titulares | `booking.anonymize_contact` para remover identificadores diretos após encerrar pedidos ativos. Requer papel proprietário com permissão explícita e segundo fator. |

Papéis preliminares são proprietário, recepção, profissional e operador. O profissional fica restrito ao próprio recurso. O operador só pode receber permissão de leitura da agenda. Definição de delegações, distribuição dos papéis, convites, recuperação de MFA e criação de contas de produção aguardam aprovação. O teste local verificou as regras SQL de AAL2 com claims fictícias. O fluxo de matrícula de MFA pela interface fica para a V13.

## Notificações futuras

`BookingNotificationIntent` define as intenções para confirmação, lembrete, cancelamento, remarcação e aviso administrativo. Um outbox futuro deve registrar a intenção e o ID do evento na transação que confirma a mudança. Um worker autorizado resolve destinatário e opt-in, aplica idempotência por evento, canal e tentativa e registra o estado de entrega sem copiar o contato para logs.

WhatsApp e e-mail dependem de canais confirmados pela clínica, revisão de modelos de mensagem, verificação de fornecedores, controles de acesso e autorização para tratar os dados. A confirmação de uma consulta deve sair de operação autorizada. Nesta fase a infraestrutura apenas grava pedidos de teste.
