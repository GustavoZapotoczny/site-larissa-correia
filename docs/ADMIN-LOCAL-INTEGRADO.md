# Abrir o site e o painel integrado

O site, o formulário e a Agenda Pro usam a mesma instância Next.js e o Supabase local de testes. Use dados fictícios.

| Tela | Endereço local |
| --- | --- |
| Site ICON Smile Clinic | `http://127.0.0.1:3560/` |
| Motivo do atendimento | `http://127.0.0.1:3560/contato#avaliacao` |
| Formulário de seis etapas | `http://127.0.0.1:3560/agendamento` |
| Login administrativo | `http://127.0.0.1:3560/admin/login` |
| Agenda Pro | `http://127.0.0.1:3560/admin/agenda` |
| Reception Pro | `http://127.0.0.1:3560/admin/recepcao` |
| Central de Solicitações | `http://127.0.0.1:3560/admin/solicitacoes` |
| Smart Waiting List | `http://127.0.0.1:3560/admin/lista-de-espera` |
| Auditoria de operações | `http://127.0.0.1:3560/admin/auditoria` |

No ambiente Codex, use o Chrome da área de trabalho da nuvem. Na sua máquina, use seu navegador enquanto o servidor estiver aberto. O endereço acima refere-se ao computador que iniciou o servidor.

## Iniciar no Windows pelo CMD

Abra o Prompt de Comando na pasta do projeto. Com Docker e Node.js disponíveis, execute:

```bat
npm ci
npx supabase start
npx supabase migration up
npm run dev:integrated
```

Execute a instalação quando precisar sincronizar dependências. Aplique as migrations ao atualizar o projeto. Em sessões seguintes, com o Supabase local ativo, basta `npm run dev:integrated`. Esse comando consulta o Supabase CLI, verifica o catálogo fictício e configura os dois fluxos com a origem exata. Se precisar alterar a porta, use `npm run dev:integrated -- --port 3560` com a porta local desejada. Encerre o servidor de desenvolvimento no terminal com **Ctrl+C**. Encerre o Docker e o Supabase conforme a rotina local, preservando os volumes.

## Iniciar na nuvem ou em Linux

Os comandos são os mesmos a partir de `/workspace/site-larissa-correia`. Em uma execução isolada já configurada, `SUPABASE_STATUS_ENV` pode apontar para um arquivo privado de status da mesma instância local. O segredo de idempotência do formulário público é gerado no primeiro uso e mantido em uma pasta ignorada pelo Git.

## Usar a conta de teste

Reutilize uma conta de teste ativa com concessões da V13.5. As contas de versões anteriores mantêm as permissões que já possuíam. O provisionamento atualizado cria contas fictícias com concessões explícitas para cada perfil. Para provisionar outra, grave o status privado do Supabase fora do repositório e passe seu caminho ao script.

No CMD:

```bat
npx supabase status -o env > "%TEMP%\icon-local-status.env"
set "SUPABASE_STATUS_ENV=%TEMP%\icon-local-status.env"
npm run admin:provision -- administrador
```

No Linux:

```sh
umask 077
npx supabase status -o env > /tmp/icon-local-status.env
SUPABASE_STATUS_ENV=/tmp/icon-local-status.env npm run admin:provision -- administrador
```

O script informa o caminho do JSON privado da conta fictícia. Use o e-mail e a senha nele registrados, configure o autenticador no primeiro acesso e digite o código temporário de seis dígitos. Para testar confirmação com a Recepção, use `recepcao` no provisionamento. Para consultar auditoria, use uma conta com `admin.audit`, como a do Administrador fictício.

## Testar a integração

1. Na Home, clique em **Agendar avaliação**. Em **Contato**, selecione o motivo e clique em **Escolher data e horário**.
2. Escolha um motivo com vagas, uma data e um horário. Preencha o pré-cadastro fictício, confira a revisão e registre o pedido. Guarde o protocolo de teste.
3. Abra a **Agenda Pro**, navegue até a **data da consulta** e selecione **Todos os profissionais**. Limpe os filtros antigos e busque pelo protocolo nesse período.
4. Abra o evento **Solicitado** e confira **Solicitação do site** e o protocolo. Clique em **Confirmar solicitação** e confirme no painel.
5. Copie a **Referência de auditoria** do atendimento. No perfil autorizado, abra **Auditoria**, selecione **Operações da agenda**, informe a referência e clique em **Filtrar**.
6. Abra duas abas da Agenda Pro no mesmo período e escopo. Depois de gravar em uma, acompanhe o evento na outra. Em abas visíveis, a meta é refletir a alteração em até 15 segundos no ambiente local. A agenda consulta novamente quando recupera o foco.
7. Se uma resposta administrativa se perder, clique em **Verificar operação anterior**. O painel consulta o banco pela referência da tentativa. Se ela foi gravada, recupera o resultado. Se o banco encerrou a tentativa sem gravação, uma nova operação pode ser iniciada explicitamente.

Uma operação administrativa afeta o recurso que reservou ou liberou. Quando o serviço admite vários profissionais e algum deles ainda tem capacidade, o mesmo horário pode continuar aparecendo no site.


## Testar a Reception Pro e os encaixes

- Na **Central de Solicitações**, procure pelo protocolo completo, abra os detalhes e confirme. Use **Ver na agenda** para abrir a data da reserva.
- Na **Reception Pro**, selecione a data atual, abra **Detalhes e ações** e registre chegada. Confira a espera, inicie e conclua o atendimento e registre a saída separadamente. O histórico usa horários do servidor. Para registrar falta, consulte um atendimento compatível cujo intervalo reservado já passou.
- Na **Smart Waiting List**, adicione um contato fictício, selecione preferências e abra **Consultar encaixes**. Selecione data e candidato, revise o horário e confirme. A entrada encaixada permite voltar à consulta na agenda.
- Em **Auditoria**, escolha **Jornada da recepção** ou **Lista de espera e encaixes**, informe a referência e filtre.
