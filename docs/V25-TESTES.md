# V25.3 — Execução e reprodução

Base `b7353ddcccf9ec9b169aef22bbe5854e2dba6db8`, branch `feature/v25-total-assurance`. A tag `snapshot/v25-2-pre-v25-3` fixa a base. Node 24, Chromium local e Supabase local. Conserve `status.env`, configuração da clínica, chaves, fixtures de conta e logs brutos no diretório privado. [Provisionamento](V25-PROVISIONAMENTO.md)

## Verificações básicas

- `npm ci`, `npm run lint`, `npx tsc --noEmit` e `npm run build`. A build gera 48 páginas estáticas.
- `git diff snapshot/v25-2-pre-v25-3 -- supabase/migrations` mostrou somente a inclusão de `20261210000500_icon_bi_reception_completion.sql`. Os arquivos da base foram conferidos por hash. `sha256sum -c docs/v25/migrations.sha256` também reproduz a verificação do manifesto histórico.
- A regressão inicial executou na clínica fictícia A em loopback com 25 migrations, inclusive a de perímetro. A migration incremental foi aplicada à A e aos bancos descartáveis dos retestes. O banco histórico permaneceu fora das rodadas.
- O provisionamento simultâneo encontrou falta de espaço. A recuperação removeu caches regeneráveis do npm e do Next. A clínica A e a build foram reexecutadas. Para isolamento em duas clínicas, reaproveite a evidência V25.2 como evidência daquela versão. [V25.2](V25-2-RELATORIO.md)

## SQL

Com `ICON_SQL_TEST_CONTAINER=supabase_db_icon-v2511-homologacao`, execute o runner histórico. Cada linha representa uma suíte, e cada suíte usa seu próprio banco descartável. BI, Intelligence e Recepção foram reexecutados após a correção.

| Comando após `npm run test:booking:db --` | Resultado |
| --- | --- |
| `--with-history` | Aprovado |
| `--agenda --with-history` | Aprovado |
| `--reception --with-history` | Aprovado |
| `--patients --with-history` | Aprovado |
| `--finance --with-history` | Aprovado, com suítes encadeadas de Clínica, Documentos e Orçamentos |
| `--controller --with-history` | Aprovado |
| `--inventory --with-history` | Aprovado |
| `--lab --with-history` | Aprovado |
| `--crm --with-history` | Aprovado |
| `--bi --with-history` | Aprovado |
| `--portal --with-history` | Aprovado |
| `--intelligence --with-history` | Aprovado |

## HTTP e Chromium

Para o navegador, use a configuração local indicada em [Provisionamento](V25-PROVISIONAMENTO.md), a instância descartável do ambiente e as variáveis abaixo. A segunda URL representa um processo separado de `next start` com a build local. A aplicação continua em modo fechado para rotas administrativas e envio público mesmo com flags de teste.

```sh
export ADMIN_TEST_URL=http://127.0.0.1:3611 BOOKING_TEST_URL=http://127.0.0.1:3611
export ADMIN_PRODUCTION_URL=http://127.0.0.1:3613 BOOKING_PRODUCTION_URL=http://127.0.0.1:3613
export ICON_QA_DB_CONTAINER=supabase_db_icon-v2511-homologacao ICON_QA_API_PORT=54821
export SUPABASE_STATUS_ENV=/tmp/diretorio-privado-a/status.env
export PLAYWRIGHT_CHROMIUM_EXECUTABLE=/usr/bin/chromium ADMIN_SKIP_CAPTURES=1

node scripts/test-booking-http.mjs
node scripts/test-agenda-kpis-browser.mjs
node scripts/test-v25-admin-gate.mjs
node scripts/test-v25-public-browser.mjs
node scripts/test-v25-integrated-journey.mjs
node --conditions=react-server scripts/test-intelligence-provider.mjs
```

Execute os roteiros existentes `test-admin-*-browser.mjs`, `test-requests-browser.mjs`, `test-waiting-browser.mjs`, `test-patient-portal-browser.mjs` e `test-intelligence-browser.mjs` conforme a matriz. Use limites externos de tempo e guarde a saída e o código de retorno de cada roteiro. O seletor de base para as clínicas V25 exige 26 migrations e o identificador final `20261210000500`. Nas clínicas legadas, vale o identificador de instância originalmente exigido pelo roteiro.

A sonda HTTP confirmou gravação, reenvio idempotente, conflito, indisponibilidade após o commit, validação de parâmetros e bloqueio em produção. O teste da Agenda confere o JSON e o DOM contra contagens de referência independentes. [Matriz funcional](V25-MATRIZ-FUNCIONAL.md) · [Jornada integrada](V25-JORNADA-INTEGRADA.md)

O teste Chromium do Copilot reserva um dia sintético para a fixture de R$ 1.234,56. A consulta compara esse dia com o anterior e preserva a asserção de ausência de dados no comparativo. Os dados de outros períodos podem coexistir. Estoque, BI e Lista de Espera também passaram após retestes isolados.

O perfil sem concessões e o perfil inativo foram recusados e não receberam cookies. A sonda adicional da build confirmou 200 na Home e 404 no login, Financeiro, Copilot e Portal.
