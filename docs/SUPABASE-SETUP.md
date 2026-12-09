# Supabase local — ICON Smile Clinic

## Pré-requisitos

Use Node.js 22 ou superior, npm e Docker. A entrega fixa Supabase CLI 3.5.0 e `@supabase/supabase-js` 2.120.0. O arquivo `supabase/config.jsonc` seleciona PostgreSQL 17, desabilita cadastro e armazenamento de arquivos e expõe somente `booking_api`. A documentação oficial está no fim desta página.

```sh
npm ci
npx supabase start
```

A instância local usa a porta 54321 para API e 54322 para PostgreSQL. Faça a execução em máquina isolada e mantenha essas portas fora de proxies públicos e da rede local compartilhada. O CLI pode mapeá-las em `0.0.0.0`, dependendo do Docker. No ambiente em nuvem desta entrega, nenhuma dessas portas foi publicada via portal HTTP.

A primeira inicialização baixa imagens, aplica migrations e executa o seed. O modo de integração aponta exclusivamente para loopback. Se o ambiente negar escrita em `~/.supabase`, defina `SUPABASE_HOME` para um diretório de trabalho gravável. O ambiente de validação usou essa opção. Quando a checagem interna do Auth passar pelo proxy e retornar 403, verifique o destino no diagnóstico. Nesse ambiente específico usamos `supabase start --ignore-health-check` e confirmamos diretamente o 200 de `/auth/v1/health`, o contrato do PostgREST e o acesso ao banco.

## Variáveis

Copie `.env.example` para `.env.local` e preencha apenas o necessário para o modo escolhido. Use as chaves da **instância local** exibidas por `npx supabase status`. Os valores reais ficam no servidor e os arquivos `.env*` estão no ignore, exceto o exemplo.

| Variável | Uso |
| --- | --- |
| `APP_ENV` | `development` para demonstração ou `test` para integração local. `production` fecha os dois modos. |
| `BOOKING_DEMO_ENABLED` | `true` habilita demonstração local em `next dev`. |
| `BOOKING_TEST_ENABLED` | `true` habilita a tentativa de conexão local em `next dev`, com configuração completa. |
| `NEXT_PUBLIC_SITE_URL` | URL do site e origem exata aceita pela API de testes. Exemplo `http://127.0.0.1:3000`. Abra o navegador com a mesma origem. |
| `SUPABASE_URL` | Origem da API local. Normalmente `http://127.0.0.1:54321`. |
| `SUPABASE_SECRET_KEY` | Chave `sb_secret_…` local. Exclusiva do servidor. |
| `SUPABASE_PUBLISHABLE_KEY` | Opcional na V12, reservada para futuras telas de autenticação. O navegador da V12 usa a API Next.js. |
| `SUPABASE_SERVICE_ROLE_KEY` | Alternativa legada para o JWT local `service_role` emitido pelo CLI. Use somente quando a chave moderna estiver vazia. |
| `BOOKING_HMAC_SECRET` | 64 caracteres hexadecimais gerados com 32 bytes aleatórios. Protege hashes de idempotência e do limite de requisições. Preserve o valor enquanto precisar recuperar recibos de teste. |
| `RESEND_API_KEY`, `ADMIN_EMAIL`, `TURNSTILE_SECRET_KEY`, `NEXT_PUBLIC_TURNSTILE_SITE_KEY` | Reservadas para futuras integrações e deixadas vazias nesta fase. |

Os modos são mutuamente exclusivos. `npm run start` mantém o agendamento indisponível qualquer que seja a configuração. Para gerar um segredo local use `node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"` e mantenha o valor em `.env.local`.

```sh
npm run dev -- --hostname 127.0.0.1
```

Abra `/agendamento?tratamento=clareamento-dental`. O modo **Ambiente de testes** usa o banco isolado e só aceita dados fictícios. A configuração padrão exibe os canais de atendimento. Para recuperar a demonstração V11 em desenvolvimento, use `APP_ENV=development`, `BOOKING_DEMO_ENABLED=true` e `BOOKING_TEST_ENABLED=false`.

## Reset e geração de tipos

O reset apaga os dados da instância **local** e recria migrations e seed. Use-o somente na instância descartável desta fase. O CLI 3.5 usa o alvo local por padrão. Preserve esse alvo e evite opções de projetos vinculados ou remotos.

```sh
npx supabase db reset
npm run booking:types
npm run test:booking:config
npm run test:booking:db
```

O seed cria uma base fictícia com dois recursos ativos e um inativo, três serviços online e um inativo, turnos divididos, feriado, bloqueio individual e uma solicitação de exemplo. As datas se ajustam à semana do reset. A execução deixa dados de testes no banco descartável. Para interromper a instância depois dos testes, use `npx supabase stop`.

## Testes HTTP e navegador

Execute a integração com `NEXT_PUBLIC_SITE_URL=http://127.0.0.1:3512` e `npm run dev -- --hostname 127.0.0.1 --port 3512`. Em outra execução, use a build de produção em uma porta distinta com `npm run build` e `npm run start -- --hostname 127.0.0.1 --port 3513`. Evite compartilhar o diretório `.next` entre processos de build e desenvolvimento simultâneos. Use cópias da árvore de trabalho ou execute sequencialmente.

```sh
npx playwright install chromium
npm run test:booking:http
npm run test:booking:browser
```

Os testes aceitam `BOOKING_TEST_URL` e `BOOKING_PRODUCTION_URL` para portas locais alternativas. Aponte `SUPABASE_STATUS_ENV` para um arquivo privado com a saída local de `npx supabase status -o env` para executar também as verificações de gateway. `BOOKING_TEST_RATE=1` esgota o bucket local de submissões ao fim da suíte HTTP. Execute esse caso por último ou aguarde a abertura de uma nova janela de um minuto. `BOOKING_TEST_DB_OUTAGE=1` interrompe e reativa o PostgREST local durante a suíte de navegador. Use essa opção somente na instância descartável. Para validar a demonstração, informe `BOOKING_DEMO_URL` apontando para outro desenvolvimento local configurado em modo de demonstração.

- [Documentação oficial do CLI](https://supabase.com/docs/guides/local-development/cli/getting-started)
- [Chaves do Supabase](https://supabase.com/docs/guides/getting-started/api-keys)
- [RLS do Supabase](https://supabase.com/docs/guides/database/postgres/row-level-security)
- [Schemas da API do Supabase](https://supabase.com/docs/guides/api/using-custom-schemas)
