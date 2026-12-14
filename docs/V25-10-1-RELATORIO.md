# V25.10.1 · Agenda Pro no Preview privado

**Correção validada localmente com dados fictícios.** O Preview remoto depende da aplicação autorizada da migration incremental no Supabase de homologação. Base `397a020`, branch `feature/v25-total-assurance`. As 29 migrations históricas foram preservadas.

## Causa e correção

- Com `booking_enabled=false`, a leitura da grade já funcionava. A criação e a recuperação retornavam `BK001`: ambas chamavam `booking.test_clinic()`, que exige o agendamento público ativo. A flag `BOOKING_TEST_ENABLED=false` fechava o agendamento no site e mantinha o painel disponível, como esperado.
- A [migration incremental](../supabase/migrations/20261215000100_icon_private_admin_agenda.sql) passou a usar a verificação de clínica fictícia separada na Agenda, na Recepção e nas sugestões e operações de Lista de Espera. Criação, remarcação, cancelamento, confirmação, bloqueio e liberação conservam as permissões e travas de horário. Catálogo, disponibilidade e envio públicos conservam o bloqueio.
- A recuperação consulta o recibo sob a mesma trava da gravação e confirma autoria, permissão, escopo e tipo da operação. Libera a interface só após recibo confirmado ou encerramento comprovado. Se a janela passou e o recibo já foi removido pela retenção, informa a situação e mantém a tentativa para conferência pela Agenda e Auditoria.
- O painel identifica `V25.10.1` e o ambiente efetivo. Falhas de servidor na Agenda e nas operações registram ação, ambiente, código sanitizado, causa categorizada e referência. A referência pode ser compartilhada com o suporte.

## Testes direcionados

| Verificação | Resultado |
| --- | --- |
| Reprodução em Postgres isolado, antes da mudança | Grade autorizada, criação e recuperação `BK001`, catálogo público fechado. |
| Agenda SQL com histórico | AAL2, permissões, vínculo ao paciente, sobreposição, concorrência, bloqueios, remarcação, cancelamento e recuperação. Regressão pública com a flag ativa em fixture separada e prova de bloqueio ao desligá-la na mesma suíte. |
| Recepção SQL | Chegada, ausência, recuperação e operações da lista de espera com agendamento público fechado, além da regressão de auditoria e concorrência. |
| Chromium e HTTP locais | MFA, paciente cadastrado, resposta descartada após gravação real, reenvio bloqueado, recuperação após recarga de um único registro, remarcação e cancelamento persistidos. Envio público 503. [Teste](../scripts/v25/private-agenda-recovery.mjs) |
| Preview e produção | 13 testes de configuração, lint, TypeScript e build aprovados. Preview simulado com versão e ambiente corretos, Agenda sem sessão 401 e envio público 503. Painel em produção 404. Auditoria de migrations verificada com 30 e 31 registros. A sessão autenticada do Preview remoto aguarda validação dos operadores. |

## Aplicação e confirmação no Preview

1. Após autorização, aplique apenas a [migration incremental](../supabase/migrations/20261215000100_icon_private_admin_agenda.sql) no projeto Supabase **de homologação**, em uma transação. Registre a nova versão pelo procedimento de importação já adotado e preserve os identificadores e registros anteriores. Se uma definição administrativa divergir, a migration interrompe a aplicação para conferência.
2. Confirme o novo commit no Preview. Mantenha `ICON_REMOTE_PREVIEW_ENABLED=true`, `BOOKING_TEST_ENABLED=false` e `booking_enabled=false`. A [auditoria somente leitura](../scripts/v25/remote-audit.sql) reconhece a migration adicional. O destino esperado após a aplicação tem 30 migrations do repositório e uma Private Edition.
3. Entre e acione **Verificar operação anterior** antes de criar outra consulta. Se a tentativa foi registrada, confira a referência no atendimento existente. Se foi encerrada sem gravação, pode criar uma nova. Se o resultado for inconclusivo, confira a Agenda e a Auditoria e leve a referência de erro ao suporte.
4. Com dados fictícios, faça criar, remarcar, recarregar e cancelar. Confirme o TOTP individual dos dois operadores. As guardas de produção permanecem fechadas.
