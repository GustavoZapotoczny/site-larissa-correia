# V13.5 — Acesso da conta de homologação

## Diagnóstico

A porta 3560 serve a V13.5 e o banco local tem as 11 migrations aplicadas. A conta fictícia usada na homologação era um Administrador ativo com MFA verificado, sessão AAL2 e acesso à Agenda Pro. O perfil administrativo geral não está vinculado a um profissional específico.

A conta tinha as concessões operacionais da V13.4.1. A migration da V13.5 passou a reconhecer as novas permissões, e o provisionamento automatizado já as concedia às contas fictícias novas. A conta de homologação preexistente ainda não havia recebido essas permissões.

`navigation.ts` já define Visão geral, Agenda, Recepção, Solicitações, Lista de espera e Pacientes nessa ordem. `Shell.tsx` filtra os itens pela lista validada em `permissions.ts`. Recepção, Solicitações e Lista de espera dependem de `reception.read`, `requests.read` e `waiting.read`. As rotas e a API consultam o mesmo perfil, e as RPCs verificam as permissões de leitura e de cada gravação. Por isso, os três itens estavam ausentes e o acesso direto redirecionava para Acesso negado.

## Correção

A conta existente recebeu somente as 13 concessões operacionais dos três módulos. A manutenção local limita-se ao UUID informado, às contas fictícias ativas com perfil Administrador e às concessões preexistentes necessárias da Agenda. A segunda execução reconheceu que os dados já estavam atualizados. A outra conta legada, de leitura, foi recusada pela manutenção. As 11 migrations e as demais contas permaneceram intactas.

A versão exibida no acesso negado, login, MFA, painel e configurações agora usa a mesma identificação V13.5. [Captura do rodapé corrigido](screenshots/v13-5-acesso/05-acesso-negado-versao.png)

## Verificação

O contexto da mesma sessão AAL2 existente foi consultado antes e depois. Depois da correção, o PostgreSQL autorizou a leitura da Agenda, a localização e confirmação de uma solicitação, chegada, início, conclusão e saída na Recepção, cadastro na lista, consulta de sugestões, confirmação de encaixe e leitura da auditoria do mesmo autor. Essa rodada exercitou as RPCs reais com a conta de homologação no contexto do banco e encerrou a transação de teste com rollback. Isso permite testar as gravações sem deixar consultas de teste extras.

No Chromium, a mesma conta foi impedida de abrir a Agenda enquanto estava em AAL1. Após novo login com MFA, o navegador confirmou o perfil Administrador, a ordem do menu PRINCIPAL e as cinco rotas, incluindo Auditoria. Na mesma sessão, foram conferidas pelo servidor a confirmação de uma solicitação pública, o cadastro de uma entrada e a confirmação do encaixe, além dos quatro marcos da jornada. A auditoria vinculou cada gravação ao mesmo autor. Os nomes usados são fictícios e ficaram separados dos registros anteriores. [Capturas autenticadas](screenshots/v13-5-acesso/INDICE.md)

Lint, TypeScript e build local passaram. A verificação isolada de produção retornou 404 nas rotas e APIs administrativas e 503 no envio público com as flags de teste ativas. As mudanças de código se concentram no provisionamento e na identificação visual de versão. A Agenda Pro e o drag and drop mantêm a implementação da V13.5.

## Retomar a homologação

No navegador onde a Agenda Pro já estava aberta, use **Ctrl+F5** na página `http://127.0.0.1:3560/admin` dentro da área de trabalho da nuvem. A sessão existente pode ser usada enquanto estiver válida. A atualização da página importa o contexto atualizado e recompõe a navegação. No celular, use a opção de recarregar do navegador.

Se o painel redirecionar para o login por expiração, entre com a mesma conta fictícia e conclua o MFA. O comando `npm run dev:integrated` continua servindo o site e o painel na mesma origem.

Em outra instalação local, um operador autorizado pode usar `npm run admin:provision -- --upgrade-existing <UUID>` com `SUPABASE_STATUS_ENV` configurado conforme o [guia integrado](ADMIN-LOCAL-INTEGRADO.md). A operação é específica do ambiente fictício e exige que as migrations da V13.5 já estejam aplicadas.
