# Agenda Pro integrada

A rota `/admin/agenda` separa o calendário, o painel de operações e o carregamento de dados. `Agenda.tsx` organiza período e filtros. `AgendaTimeline.tsx` desenha a grade e interpreta gestos. `AgendaPanel.tsx` concentra os formulários e o painel de detalhes. `useAgendaData.ts` encapsula o estado das requisições.

A API usa a sessão autenticada da V13.3.1 para chamar as funções PostgREST com o JWT do usuário. O PostgreSQL é a fonte de horários, eventos, reservas, jornadas e permissões. O calendário consulta o intervalo visível em uma chamada, e o painel consulta as vagas do serviço ao escolher data e profissional. O calendário de mês pode consultar até 42 dias. O limite de 1.200 registros protege o volume de leitura.

A consulta lógica possui um ID estável e a reserva vigente possui uma revisão temporal. A remarcação utiliza a cadeia da V12 e mantém o protocolo público original. A leitura atual mostra somente a versão vigente. A auditoria preserva as alterações anteriores. Bloqueios continuam em `booking.schedule_blocks`.

O calendário atualiza o intervalo após uma gravação e ao recuperar foco. A consulta periódica a cada 10 segundos sincroniza outras abas sem expor tabelas ao Realtime. A interface aborta leituras superadas. A disponibilidade é recalculada no servidor no momento do comando. A V13.5 poderá usar os mesmos contratos de leitura e auditoria.

## Referências técnicas

O Supabase CLI 3.5.0 criou as duas migrations incrementais e validou os schemas locais. A política de execução e os grants foram conferidos com o PostgreSQL e com gateway local. [Supabase CLI 3.5.0](https://github.com/supabase/cli/releases/tag/v3.5.0) · [Funções no banco](https://supabase.com/docs/guides/database/functions) · [RLS](https://supabase.com/docs/guides/database/postgres/row-level-security)
