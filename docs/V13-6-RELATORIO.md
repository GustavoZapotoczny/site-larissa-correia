# V13.6 — ICON Management Integrated Consolidation

## Escopo e preservação

- Snapshot local `snapshot/v13-5-pre-v13-6` em `e46b345170c963cafce93dd6b9094bc8cfcfd3cd`, criado com índice alternativo. A branch e o índice de trabalho foram preservados.
- As onze migrations da V13.5 mantêm os hashes originais. A migration incremental `20261208130000_admin_journey_consolidation.sql` foi aplicada à instância descartável da V13.6. A base principal permaneceu em V13.5, com onze migrations, 507 registros fictícios de consulta e suas contas existentes.
- Os testes de navegador usaram Supabase Auth real, MFA, API e PostgreSQL em uma instância separada com o seed fictício original. Os testes SQL criaram bancos descartáveis com histórico sintético. A validação da V13.5 permaneceu como referência para os fluxos sem alterações.

## Alterações

- A Recepção e a Agenda permitem corrigir individualmente chegada, início, término ou saída já registrados. O formulário exige motivo administrativo e horário de Brasília. O servidor preserva a sequência dos marcos, veda horários futuros, mantém a chegada no dia da consulta e recusa versões desatualizadas.
- A correção exige `reception.read` e a concessão explícita `reception.correct`, disponível somente ao perfil Administrador. Reutiliza as transações, a idempotência e a recuperação da Agenda. O histórico mostra o marco, o motivo, o valor anterior e o posterior. A auditoria filtra a correção como operação da Recepção.
- A tolerância de falta usa `booking.clinic_settings.no_show_grace_minutes`, entre 0 e 120 minutos, com padrão de 15. A regra usa o maior valor entre o início acrescido da tolerância e o fim do intervalo reservado. As Configurações exibem o valor efetivo.
- O motivo escolhido em Contato só libera o link do formulário após hidratação. Os testes conferem o destino da navegação e a seleção efetiva. O favicon compatível reutiliza o ícone aprovado.
- A Visão executiva agora inclui concluídos e faltas a partir dos mesmos indicadores persistidos da Recepção. As permissões existentes foram conferidas em consulta agregada de leitura. Na base principal havia dois proprietários ativos sem vínculo profissional, um com o conjunto operacional completo. Nenhuma das duas contas tinha a nova concessão.
- O executor de navegador aceita uma instância isolada explicitamente vinculada ao PostgreSQL local. As asserções existentes foram preservadas. A nova validação incluiu a operação de correção, auditoria, indicadores, toque emulado e favicon.

## Operação local

Um operador autorizado do PostgreSQL configura a tolerância nesta fase. A interface administrativa mostra a configuração para consulta. Após a alteração, recarregue o painel para atualizar as opções oferecidas. A checagem do servidor usa o valor atual.

```sql
update booking.clinic_settings
set no_show_grace_minutes = 20
where test_environment;
```

Para habilitar a correção em um administrador fictício existente, o provisionamento aceita `npm run admin:provision -- --grant-journey-correction <UUID>`, depois da migration, com `SUPABASE_STATUS_ENV` configurado. O comando verifica a conta indicada, o perfil, o escopo e as concessões preexistentes. Sessões devem recarregar o contexto para exibir o controle. [Ambiente local](ADMIN-LOCAL-INTEGRADO.md)

## Validação

| Verificação | Resultado |
| --- | --- |
| `npm run lint`, `tsc --noEmit --incremental false` e `npm run build` | Aprovados. |
| `npm run test:booking:db -- --reception --with-history` | Aprovado. Correção com valor anterior e posterior, motivo, permissão, versão, cronologia, idempotência e recuperação. Testou a tolerância, o contexto com agendamento fechado e as disputas entre jornada, encaixe e site. |
| `npm run test:booking:db -- --agenda --with-history` | Aprovado. Preservação da Agenda e da disponibilidade, RLS, AAL2, escopo, recuperação e até 20 conexões concorrentes. |
| `npm run test:booking:integrated-links` e `npm run test:admin:integrated` | Aprovados. Links de tratamentos e simulador, Home e Contato até o agendamento, Agenda, confirmação, disponibilidade, perda de resposta e recuperação. |
| `npm run test:admin:reception` | Aprovado. Duas jornadas persistidas com Administrador e Recepção. |
| `npm run test:admin:reception-surfaces` | Aprovado na repetição focalizada. Correção e auditoria pela interface, indicadores conferidos com a API, permissões de Dentista e Financeiro, sete larguras, toque nos três módulos e favicon HTTP 200. |
| Provisionamento e build de produção | A concessão individual foi idempotente e recusou Recepção. O build isolado retornou HTTP 404 para administração e HTTP 503 para envio público. |

A primeira passagem de superfícies expirou aguardando a resposta da correção enquanto o teste ainda preenchia o formulário. A repetição validou os valores do formulário antes de observar a requisição e confirmou a gravação pela API. A primeira tentativa de iniciar a build de produção coincidiu com a geração do manifesto. A verificação após o término da build passou. Os cenários de recuperação retiveram respostas após gravações reais, com verificação de persistência.

## Pendências e parecer

**Parecer técnico** · A V13.6 está apta à revisão e à homologação local. As verificações focadas passaram após o ajuste do teste de navegador. Nenhuma falha funcional permaneceu reproduzível nos fluxos verificados. A configuração da tolerância está disponível pelo operador do PostgreSQL local. A interface administrativa permite consultar o valor.

A homologação pessoal, os aparelhos físicos, leitores de tela, recuperação manual de MFA e revisão de produção ficam pendentes. Produção segue bloqueada. A V14 depende de autorização expressa. Documentos Clínicos continuam na V15.1. [Roadmap](../ROADMAP-ICON-MANAGEMENT.md)
