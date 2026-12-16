# V25.10.5 — Ajuste final da Agenda Pro

Base `f7b7b03` em `feature/v25-total-assurance`, preservada em `snapshot/v25-10-4-pre-v25-10-5`. O proprietário confirmou a migration 34 e a aprovação visual da V25.10.4. O ajuste ficou restrito à Agenda Pro.

## Operação

- A vista semanal exibe de segunda a domingo, inclusive os dias sem jornada. A grade continua com rolagem localizada em telas estreitas e a remarcação por arraste usa as mesmas validações de disponibilidade da Agenda.
- Em **Jornadas**, um administrador autorizado pode configurar faixas por profissional e dia da semana. Faixas separadas preservam pausas. **Restaurar jornada original** volta à disponibilidade de base.
- Em um dia normalmente fechado, **Abrir horários** preenche o profissional e a data. A exceção define as faixas daquele dia e tem prioridade sobre a jornada semanal. **Remover exceção** restaura a jornada aplicável.
- Sábados, domingos e feriados podem receber consultas e encaixes quando têm jornada e disponibilidade. Bloqueios explícitos, inclusive os de feriado, continuam valendo. A operação é recusada se retirar a cobertura de uma consulta ativa já compatível com a jornada.
- O minuto atual segue disponível administrativamente se as demais condições forem atendidas. A disponibilidade pública usa o motor e as jornadas originais.

## Validação

| Área | Resultado |
| --- | --- |
| Compilação | `npm run lint`, `npx --no-install tsc --noEmit`, `npm run build` e `git diff --check`. |
| PostgreSQL descartável | Migration 35 aplicada sobre 34 equivalentes. Criação, persistência, remarcação nos dois sentidos entre sexta e sábado, remarcação de sábado para domingo, sugestões e encaixes em ambos os dias. |
| Jornadas e segurança | Precedência da exceção, restauração, pausas, sobreposição, bloqueio de feriado, proteção das consultas existentes, AAL2, escopo, RLS, versão concorrente, auditoria, idempotência e recuperação. |
| Agendamento público | Definição do motor e dados da jornada pública idênticos. Na simulação de um mesmo minuto, a Agenda aceita a reserva que a antecedência pública recusa. |
| Configuração e produção | 10 testes de configuração remota aprovados. Com configuração de produção, Home 200, Agenda e API administrativa 404, envio público 503. |
| Chromium | Navegação por teclado, abertura rápida de sábado, configuração de domingo e arraste de sexta para sábado e de sábado para domingo. Cinco larguras verificadas: 360, 390, 768, 1440 e 1920 px. |

O Chromium executou a interface real com dados fictícios do ensaio e respostas controladas de autenticação/RPC. A persistência foi verificada no PostgreSQL. Reteste no Preview privado e dispositivos físicos permanecem pendentes.

## Capturas

- [Semana completa com sábado e domingo](screenshots/v25.10.5/01-semana-sete-dias.png)
- [Abertura rápida de sábado](screenshots/v25.10.5/02-abertura-excepcional-sabado.png)
- [Grade após a remarcação para domingo](screenshots/v25.10.5/03-grade-remarcada-domingo.png)

## Instalação na homologação

- [Instalador SQL único revisado](../supabase/private/20261215000500_icon_admin_agenda_hours.sql) · SHA-256 `5dc9209789cd8d95341ebf49a4118718cee5920322408730a52a990e0a8a90be` · MD5 `9a1d351658093f82dbf206570f002c36`.
- Após o erro `P0001` relatado na homologação, a validação da definição de `booking.agenda_slot` passou a aceitar variações de espaços, tabulações e quebras de linha. O teste isolado cobriu o trecho fornecido, rollback com zero ou duas correspondências e instalação em sequência da 35 e da 36 com o agendamento público fechado.
- Após autorização, execute o arquivo inteiro uma vez no projeto fictício com 34 migrations. A saída esperada é `V25.10.5 instalada`, `35` e `agendamento_publico_fechado = true`. O instalador valida o ambiente e usa uma única transação. O histórico anterior foi preservado.
- Após a instalação, selecione um profissional no Preview, abra um sábado pela grade, configure o domingo em **Jornadas**, marque e arraste uma consulta fictícia e confirme um encaixe. Verifique que um horário explicitamente bloqueado continua indisponível.
- O Supabase remoto aguarda a instalação autorizada. A produção continua bloqueada.
