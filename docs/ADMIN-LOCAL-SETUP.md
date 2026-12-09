# Executar o ICON Management localmente

Use Node.js 22 ou superior, as dependências do projeto e o Docker local da V12. Rode a migration incremental somente na instância fictícia.

```sh
npm ci
npx supabase start
npx supabase migration up
npm run booking:types
```

A configuração aceita `APP_ENV=test`, `ADMIN_TEST_ENABLED=true`, `NEXT_PUBLIC_SITE_URL=http://127.0.0.1:3520`, `SUPABASE_URL=http://127.0.0.1:54321` e `SUPABASE_PUBLISHABLE_KEY` fornecida pelo Supabase local. Use `.env.local`, já ignorado pelo Git. O painel pode testar autenticação independentemente das flags de agendamento. Para testar o agendamento também, siga o [setup da V12](SUPABASE-SETUP.md).

Salve o status do Supabase em um arquivo privado e fora do repositório. Em um shell compatível com POSIX:

```sh
umask 077
npx supabase status -o env > /tmp/icon-local-status.env
export SUPABASE_STATUS_ENV=/tmp/icon-local-status.env
npm run admin:provision -- administrador
npm run dev -- --hostname 127.0.0.1 --port 3520
```

No Windows, use um arquivo na pasta privada de usuário e defina `SUPABASE_STATUS_ENV` com o caminho desse arquivo. Os comandos npm e o argumento de host permanecem iguais. O provisionamento confere a instância fictícia Docker, gera uma conta `example.invalid` com senha aleatória e informa apenas o caminho do JSON privado. Os perfis disponíveis são `administrador`, `recepcao`, `dentista` e `financeiro`.

Abra `http://127.0.0.1:3520/admin/login` no mesmo computador. Obtenha a conta no JSON privado e configure o autenticador. Para retirar uma conta fictícia, use `npm run admin:remove-test-account -- caminho/do/conta.json`. O histórico de auditoria fica preservado. Evite compartilhar o arquivo ou o QR.

## Verificações

Com o servidor de desenvolvimento na porta 3520, rode a build e o servidor de produção em outra cópia do projeto ou em execução sequencial de build. Inicie o servidor de produção na porta 3521 com o teste de bloqueio. `ADMIN_TEST_URL` e `ADMIN_PRODUCTION_URL` permitem outras origens em 127.0.0.1. Instale Chromium com `npx playwright install chromium`, ou indique um binário com `PLAYWRIGHT_CHROMIUM_EXECUTABLE`. `AXE_SCRIPT` pode apontar ao `axe.min.js` de uma instalação de teste do axe-core.

```sh
npm run build
npm run start -- --hostname 127.0.0.1 --port 3521
# Em outro terminal, após ambos os servidores responderem:
npm run test:admin
```

A suíte provisiona e remove contas sintéticas e guarda capturas com mascaramento. O QR e a senha ficam fora das evidências. A configuração de autenticação de produção, contas e recovery permanecem pendentes.

## Verificações V13.3.1

A suíte npm run test:booking:db cria uma base descartável com as migrations e o seed no PostgreSQL Docker local e a elimina ao terminar. npm run test:booking:db -- --with-history acrescenta um horário contíguo previamente ocupado para reproduzir a condição antiga. A suíte usa a base isolada que acabou de criar e a base principal continua disponível.

A suíte npm run test:admin pode usar a instância direta do Auth. Para validar também falhas de revogação, rode node scripts/test-admin-auth-proxy.mjs e aponte SUPABASE_URL do Next local para http://127.0.0.1:3543, mantendo as credenciais locais e SUPABASE_STATUS_ENV original. Defina ADMIN_TEST_AUTH_FAULTS=http://127.0.0.1:3543 para a suíte. O proxy da fixture escuta apenas em loopback, encaminha solicitações à instância local e injeta o próximo erro de logout quando solicitado. A suíte npm run test:admin:refinement valida regras de KPI e classificação de logout sem alterar a base.

## Validação da Agenda Pro

As suítes `npm run test:admin:agenda`, `npm run test:admin:dnd` e `npm run test:booking:db -- --agenda` exercitam a operação integrada. A variante `npm run test:booking:db -- --agenda --with-history` aplica as migrations da Agenda Pro sobre uma base isolada com dados históricos. As duas suítes de navegador usam `ADMIN_TEST_URL`, `ADMIN_PRODUCTION_URL`, `SUPABASE_STATUS_ENV` e o Chromium local. Use `AGENDA_CAPTURE=1` e `ADMIN_SCREENSHOTS_DIR=docs/screenshots/v13-4` para registrar a suíte visual.

Para iniciação conjunta do site e da Agenda Pro, consulte as [instruções da V13.4.1](ADMIN-LOCAL-INTEGRADO.md).
