# V25.5 · ICON Performance, Stability & Disaster Recovery

**Parecer técnico parcial.** Massa pequena, média e grande exercitada. Restauração efetiva, autenticação e isolamento local comprovados. Latência do Caixa em carga alta permanece acima do limite. A produção está bloqueada e a V25.6 aguarda autorização.

## Base e preservação

- Branch `feature/v25-total-assurance`, base `bf26103376ed4a18a35e6d301e8a0370b12e35bd` confirmada no GitHub. Snapshot `snapshot/v25-4-pre-v25-5` vinculado à base. As 27 migrations anteriores permaneceram byte a byte iguais e a base histórica de 24 migrations permaneceu fora dos ensaios.
- Três instalações fictícias em loopback, com bancos, redes, processos e segredos independentes. Quota de 4 vCPU e 32 GiB. Espaço inicial de 44 GiB e final em torno de 33 GiB. Não houve remoção de volumes, backups ou evidências anteriores.
- Referências consultadas. [PostgreSQL 17](https://www.postgresql.org/docs/17/backup.html) · [pg_dump](https://www.postgresql.org/docs/17/app-pgdump.html) · [Supabase](https://supabase.com/docs/guides/platform/backups) · [Next.js 15](https://nextjs.org/docs/15/app/api-reference/cli/next)

## Achados, testes e correções

- A massa grande alcançou 20.004 pacientes, 31 profissionais, 150.002 consultas e 300.000 movimentos financeiros no banco de 492,8 MB. As rodadas pequena e média chegaram a 50 usuários virtuais. A grande inicial parou a 25 pelo p95 acima de 3,5 s. Não houve ensaio de 100 VUs.
- Os HTTP 503 do Caixa foram reproduzidos. O plano tinha 300.001 buscas laterais e o PostgreSQL indicou falta de memória compartilhada. A migration `20261211000200_icon_finance_cash_commitments.sql` agrega transações por parcela no Caixa e limita o paralelismo ao escopo do RPC. Seis respostas completas coincidiram por hash. O p95 do Caixa isolado com 1 VU caiu de 3.825 a 2.747 ms. Em carga mista grande, o reteste sem competição com a regressão passou a 25 VUs e chegou a 50 VUs sem erros HTTP, com p95 de 6.353 ms, acima do limite.
- CSV e OFX processaram 495 linhas e somaram 49.995 centavos em cada formato. A repetição com a mesma chave foi aceita de forma idempotente e com chave nova recebeu 409. O parser recusou 501 linhas.
- A jornada integrada passou nas 23 etapas. Uma segunda execução usou agendamento público futuro e simulou a passagem do calendário criando uma nova versão fictícia da mesma linhagem. As asserções de negócio continuaram e as 23 etapas passaram. Essa simulação evita depender de uma vaga no mesmo dia perto do fechamento do calendário.
- Lint, TypeScript, build e sondas HTTP aprovados. A build controlada retornou 200 nas rotas públicas disponíveis, 404 nas áreas privadas e 503 no envio público. A regressão SQL preservou as verificações de saldos, imutabilidade, concorrência e valoração da V25.4. O Caixa foi comparado após a migration com Finance, Controller, Inventory, Lab, BI e Portal.
- A/B passaram no reteste bidirecional local. Durante a carga de uma clínica, o p95 das requisições públicas da vizinha aumentou de 371 para 2.894 ms. Não houve deadlock observado e a base grande manteve os vínculos e o saldo de estoque.
- A massa inicial de diagnóstico tinha UUIDs válidos no PostgreSQL, porém sem variante RFC e rejeitados pelo contrato da interface. A tentativa foi preservada como diagnóstico. A massa corrigida foi gerada na outra clínica descartável. A tentativa de aumento para média detectou sobreposição e a distribuição de datas foi ajustada antes dos ensaios válidos.

## Recuperação e limites

- Backup cifrado de B com 27 migrations restaurado em C com 105 resultados de impressão coincidentes. O destino recuperado recebeu a migration 28 após a comparação. O artefato truncado foi recusado antes de criar banco. As sessões da origem foram recusadas, o usuário foi recuperado, a senha foi rotacionada e o MFA foi enrolado novamente. A escrita idempotente após recuperação passou.
- RTO local observado de 2,06 s para queda temporária do banco e 7,33 s para interrupção da aplicação. A janela de RPO exercitada foi de 105 s, com um marcador posterior ao snapshot ausente da recuperação. Restore e ativação medidos separadamente. Recuperação comercial, Storage privado, PITR e falha no meio de um restore grande continuam pendentes.
- Não há homologação comercial de capacidade, infraestrutura externa, TLS, utilização de dados reais ou aceites clínico, contábil, fiscal e jurídico. A V25.6 não foi iniciada.

[Desempenho](V25-PERFORMANCE.md) · [Carga](V25-LOAD-TESTS.md) · [Disaster Recovery](V25-DISASTER-RECOVERY.md) · [Backup e restauração](V25-BACKUP-RESTORE.md) · [Capacidade](V25-CAPACIDADE.md)
