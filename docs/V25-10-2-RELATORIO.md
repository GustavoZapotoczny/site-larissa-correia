# V25.10.2 · Homologação completa do ICON Management

Base `97371a2` na branch `feature/v25-total-assurance`. A entrega mantém as 30 migrations versionadas existentes e fornece um instalador privado adicional. O estado informado pelo proprietário é de 31 migrations remotas contando a Private Edition. Nenhuma alteração foi executada no Supabase remoto.

## Acesso e operação

- A concessão é para a conta ativa de proprietário já existente. O banco vincula uma única linha ao proprietário, à clínica fictícia e ao profissional ativo. O contexto preserva o perfil interno de administrador e acrescenta permissões explícitas após validar emissor, sessão, AAL2, identidade e agendamento público fechado.
- O servidor aceita a concessão apenas no Preview privado da branch, origem e Supabase designados. Clínica e profissional precisam corresponder à configuração existente. O menu mostra **Superadministrador de homologação**. A conta profissional, seus grants, MFA e proteção Vercel seguem com o escopo anterior.
- A ficha oferece acesso ao prontuário, odontograma e documentos quando existe atendimento elegível. A ação clínica usa o profissional do atendimento ou do registro correspondente e mantém o proprietário autenticado como autor. Os fluxos mantêm validação de vínculo, versão e finalização. PDFs mantêm a marca fictícia e sem validade formal.
- O ensaio do Portal fica dentro do painel do proprietário com AAL2. Usa a interface do Portal com um paciente fixo fictício, downloads de um PDF de exemplo e alterações em memória. O ensaio não cria conta nem publica solicitações no Supabase. A área pública e o cadastro do Portal continuam fechados.
- Na versão anterior, o painel usava a validade do access token também no cookie de renovação e a Central não tentava renovar após um 401. Isso explica o comportamento quando o access token expira. A causa da sessão remota específica não foi observada diretamente. Agora, consultas da Central podem renovar uma vez enquanto couberem na janela original de uma hora contada do TOTP. A autorização é consultada novamente. Quando a sessão termina, a Central oferece novo login. Gravações continuam a exigir ação explícita.
- A aplicação continua com as rotas administrativas e o agendamento público bloqueados em produção. A consulta de disponibilidade pelo Copilot usa a Agenda interna de homologação com a flag pública fechada.

## Instalação autorizada

1. Confira primeiro o deploy da V25.10.2 na Vercel com a proteção de todos os deployments e com `ICON_REMOTE_PREVIEW_ENABLED=true`, `BOOKING_TEST_ENABLED=false` e `booking_enabled=false`. Use o Preview e as duas identidades atuais.
2. Execute integralmente [o SQL de instalação](../supabase/private/20261215000200_icon_homologation_owner.sql) no SQL Editor do projeto de homologação já aprovado. O arquivo confere os pré-requisitos, usa uma transação, preserva os registros existentes, registra a versão adicional e verifica a integridade.
3. O resultado esperado é **V25.10.2 instalada**, **32** migrations, **1** proprietário autorizado e agendamento público fechado. Reabra o painel autenticado para conferir o novo perfil e percorra o roteiro com dados fictícios. A conta profissional continua disponível para os testes de escopo.

SHA-256 do SQL

```text
7d5acffecae05f13b902b990d37d88b3dd51df0dccbd407464b4c0e4e47ff362
```

## Evidências

- `npm run lint`, `npx tsc --noEmit` e `npm run build` aprovados. Quinze testes direcionados de configuração, autorização e sessão aprovados.
- Chromium sobre o build em configuração equivalente ao Preview, com Auth e API simulados. Validados menu do proprietário, bloqueio do ensaio sem sessão, PDF de exemplo, indisponibilidade do Portal público e recuperação da leitura da Central após 401 com renovação do cookie protegido.
- Postgres descartável com as 30 migrations versionadas e a restrição Private Edition simulada. Validados instalação e registro de número 32, bloqueio da instalação com agendamento aberto, preservação das contas originais, AAL1 recusado, emissor incorreto recusado, perda de concessão fora do teste, bloqueio do Portal persistente e 20 consultas de módulo.
- Escritas executadas sobre o banco de teste em prontuário e odontograma, três documentos, plano, Financeiro, Controladoria, Estoque, Laboratório e CRM. Validados autoria, paciente e profissional, finalização, disponibilidade do Copilot e bloqueio de acesso financeiro para a profissional. [Roteiro automatizado de banco](../scripts/v25/homologation-owner-db.mjs)
- Teste HTTP em modo produção retornou 200 para a Home, 404 para painel, renovação e Portal, e 503 para agendamento público, mesmo com a flag do Preview setada.
- A homologação autenticada no ambiente remoto permanece sujeita à instalação autorizada e ao reteste do proprietário.
