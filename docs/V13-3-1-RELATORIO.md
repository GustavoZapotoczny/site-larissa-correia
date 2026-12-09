# ICON Management V13.3.1 — Refinamento da fundação

## Escopo e recuperação

A Etapa C mantém o painel no mesmo Next.js e aplica a revisão sobre a V13.3. O snapshot local **snapshot/v13-3-pre-refinement**, commit **c64b52735428ca31b3adbb0faf3fe8e01c76a295**, preserva a árvore anterior, incluindo alterações não rastreadas do proprietário. O HEAD da branch **work** era **ec5d53f4716a79cc4138cb9a271f8db5151aec62**. O snapshot da V12 continua em **97f8834dded379ef553bfb0d545c95a2d70d3ad2**. A comparação usa um índice temporário. Nenhum ramo remoto foi alterado. [Estado inicial](tests/v13-3-1/GIT-ESTADO-INICIAL.txt) · [Comparação](tests/v13-3-1/GIT-COMPARACAO.txt)

## Resultado por achado

| ID e prioridade | Causa e alteração | Arquivos principais | Validação e situação |
| --- | --- | --- | --- |
| A01 · P1 | Documentos Clínicos ausente. Incluído logo abaixo de Prontuários, com quatro categorias e fase V15.1. | navigation.ts, Primitives.tsx, migration incremental, docs de rotas e roadmap | **Resolvido e testado.** Menu, URL por perfil, categorias e estado planejado. Emissão pertence à V15.1. |
| A02 · P2 | O teto do proprietário excluía planejamento clínico. Prontuários e Orçamentos passam a usar a concessão de planejamento existente. Documentos Clínicos usa admin.plan.documents. | navigation.ts, permissions.ts, admin-local-fixtures.mjs, migration, ADMIN-PERMISSIONS.md | **Resolvido e testado.** Quatro perfis, retirada da concessão em sessão, RLS e escopo. Dados clínicos, alterações e emissão seguem sem contrato operacional. |
| A03 · P2 | A grade demonstrativa abre detalhes por clique. | V13-4-PREPARACAO.md | **Adiado para V13.4.** Critérios registrados para mouse, toque, teclado, confirmação, conflitos e preservação do horário em falhas. |
| A04 · P2 | Mês contava só datas focais. Grade e anúncio compartilham todas as datas renderizadas, inclusive dias externos identificados. | Agenda.tsx, test-admin.mjs | **Resolvido e testado.** Soma, dias adjacentes, avanço de 12 meses, busca, visões e profissional. |
| A05 · P2 | KPIs misturavam escopo e incluíam situações não válidas. Novos rótulos e cálculo para a janela demonstrativa e o dia atual de São Paulo. | Agenda.tsx, agenda-metrics.ts, dashboard, testes de refinamento | **Resolvido e testado.** Oito estados, duas agendas, janela e seleção vazia. Busca e período não alteram os indicadores de hoje. |
| A06 · P2 | A visão semanal e quatro cartões ocupavam a dobra no celular. Dia torna-se padrão móvel, a escolha explícita persiste, filtros recolhem e vagas têm navegação por setas. | Agenda.tsx, admin.css, test-admin.mjs | **Resolvido e testado, com meta de altura parcial.** Sete larguras, foco, teclado, filtros, painel e ausência de overflow. |
| A07 · P3 | Valores e ocupação literais. Série fictícia única alimenta gráfico e tabela, com eixo monetário e resultado calculado. Ocupação foi removida até haver denominador. | Dashboard, admin.css | **Resolvido e testado.** Dois temas, axe-core, tabela, altura das barras e saldo calculado. |
| A08 · P1 | O retorno de signOut era ignorado. Logout classifica o desfecho, limpa cookies e redireciona à tela de login por replace. O shell revalida restaurações por histórico. | Rota de sessão, logout.ts, AuthForms.tsx, login, Shell.tsx, fixture HTTP e testes | **Resolvido e testado.** Erro retornado, rede, indisponibilidade, expiração, confirmação, repetição e validade do token da fixture após falha ou sucesso. Histórico voltou ao login. Logs só contêm ação e desfecho. |
| A09 · P1 | Recuperação local dependia de substituição autorizada de uma conta fictícia. Procedimento e limites revisados. | ADMIN-MFA.md, ADMIN-AUTH.md, ADMIN-SECURITY.md | **Bloqueador de produção.** AAL1/AAL2 e revogação local validados. Recuperação de conta real e verificação externa de identidade continuam pendentes. |
| A10 · P1 | Lockfile antigo tinha Zod 3.25.76 e PostCSS 8.4.31 transitivo do Next. | package.json, package-lock.json | **Resolvido no registry consultado.** Zod 4.6.6 e PostCSS 8.5.34, incluindo Next 15.5.29 por override direcionado. npm audit retornou zero entradas. |
| A11 · P2 | O teste escolhia 09h sem validar 09h30; a regra recusou uma ocupação legítima. | test-booking-db.mjs, test-booking-db-isolated.mjs, package.json | **Resolvido e testado.** Falha original reproduzida, duas rodadas independentes aprovadas e uma com nova ocupação sintética prévia também aprovada. |
| A12 · P2 | O timeout do Financeiro era compatível com clique antes de hidratação. O botão aguarda reação do cliente e o teste aguarda diálogo visível e estado vazio. O mecanismo exato do timeout antigo não foi isolado. | Shell.tsx, test-admin.mjs | **Resolvido e testado.** Três rodadas consecutivas passaram em 126, 160 e 130 s. A prévia falhou porque o roteiro novo tentou abrir notificações na página de acesso negado. O roteiro passou a voltar à visão executiva e esperar o botão habilitado. |
| A13 · P2 | Retenção, purga, política de logs e alcance do Docker dependem de configuração de ambiente. Bind atual do daemon confirmado. | ADMIN-SECURITY.md | **Bloqueador de produção.** Os testes acessaram loopback. As portas existentes do daemon permaneceram vinculadas às interfaces do daemon. Firewall, retenção, backup e restauração pendentes. |

## A11 — reprodução e regressão SQL

A fixture reproduziu o BK003 em um banco PostgreSQL novo e descartável usando as migrations preservadas. Antes da disputa, às 09h00 de 04/12/2026, havia uma vaga até 09h30 no Recurso fictício A, com duração de 30 minutos, preparo e finalização zero. Uma ocupação prévia desse recurso cobria 09h30–10h00. Após uma gravação e 19 disputas recusadas às 09h00, a tentativa seguinte recebeu BK003. Isso confirma indisponibilidade legítima do segundo horário. A correção escolhe ambas as vagas no mesmo profissional antes de disputar e conta a capacidade para o caso de dois profissionais. Asserções de sobreposição integral e bordas de preparo/finalização foram acrescentadas. [Fixture de reprodução](tests/v13-3-1/DB-REPRO-FIXTURE.txt) · [Falha original](tests/v13-3-1/DB-REPRO.txt)

As execuções criam e eliminam apenas o banco exclusivo do teste dentro do PostgreSQL local. As tabelas e funções de identidade usadas pelo SQL são uma camada fictícia mínima. As asserções em Supabase Auth real, PostgREST, AAL2 e escopo ficam na suíte administrativa e HTTP. A base local existente não foi resetada. [Rodada 1](tests/v13-3-1/DB-FINAL-1.txt) · [Rodada 2](tests/v13-3-1/DB-FINAL-2.txt) · [Com histórico](tests/v13-3-1/DB-FINAL-HISTORY.txt)

## Dependências e comportamento público

O aviso Zod abrange versões inferiores a 4.6.6. A aplicação usa esquemas de validação para dados de contato e respostas do portal. Os endpoints de escrita limitam tamanhos antes de validar. Avisos PostCSS cobriam o transitive do Next usado no pipeline CSS. Não existe upload de CSS ou source maps no painel. A atualização substituiu a cópia transitiva 8.4.31 por 8.5.34 sem migrar Next para outra versão principal. TypeScript, as validações do agendamento e os contratos HTTP são verificados com o lock efetivo. [Zod](https://github.com/advisories/GHSA-mrhx-c7xc-m3w5) · [PostCSS](https://github.com/advisories/GHSA-r28c-9q8g-f849) · [Zod v4](https://zod.dev/v4/changelog)

A Home continuou em 161,41 KiB de JavaScript inicial comprimido. O agendamento passou de 132,96 para 144,79 KiB após atualizar Zod. As demais páginas comparadas variaram até 0,01 KiB. Nenhuma página pública inspecionada recebeu código administrativo. Os 69 artefatos cliente foram verificados contra as credenciais privadas locais, sem correspondência. As três migrations originais V12, a migration V13.3 e os fontes públicos são byte a byte iguais aos do snapshot. O único acréscimo SQL é 20261203000200_admin_clinical_planning.sql, aplicado no Supabase local. [Bundles](tests/v13-3-1/BUNDLES.txt) · [Preservação](tests/v13-3-1/PRESERVACAO.txt) · [Migrations](tests/v13-3-1/MIGRATIONS.txt)

## Evidências e limites

O índice visual cobre as 28 posições solicitadas. A matrícula MFA, os identificadores do log de auditoria e o rodapé profissional das capturas públicas foram mascarados para revisão. Os testes de UI foram em Chromium emulado; dispositivos físicos e leitores de tela permanecem pendentes. Produção continuou bloqueando administração e submissões de agendamento. A V13.4 aguarda revisão. [Capturas](screenshots/v13-3-1/INDICE.md) · [Resultados](tests/v13-3-1/RESULTADOS.txt)

### Início da grade por largura

Posição em pixels a partir do topo do documento, com viewport de 900 px e preferência inicial. A base foi medida com os fontes do snapshot em uma cópia separada.

| Largura | V13.3 | V13.3.1 | Diferença |
| --- | ---: | ---: | ---: |
| 360 | 785 | 553 | −232 |
| 390 | 763 | 553 | −210 |
| 430 | 763 | 506 | −257 |
| 768 | 608 | 628 | +20 |
| 1280 | 472 | 492 | +20 |
| 1440 | 477 | 498 | +21 |
| 1920 | 477 | 498 | +21 |

A meta aproximada de 500 px ficou próxima a 430 px e acima do alvo a 360 e 390 px. Nestas larguras, título e Nova consulta quebram para duas linhas de layout. Os alvos da barra de filtros continuam com 44 px e o escopo dos indicadores permanece visível. A linha de escopo também explica o acréscimo de cerca de 20 px nas larguras maiores. [Medição anterior](tests/v13-3-1/UI-SNAPSHOT.txt) · [Medição atual](tests/v13-3-1/ADMIN-1.txt)


### Segurança operacional

O navegador perdeu acesso privado após logout normal e após encerramento local sem confirmação do Auth. O segundo caso não revoga por conta própria o token ainda aceito pelo serviço, conforme comprovado com a fixture. O histórico foi igualmente verificado após logout revogado. Não houve captura de credenciais. A consulta dos binds do Docker é observação local da configuração, sem alegar que as portas foram testadas a partir da internet. [Teste complementar](tests/v13-3-1/ADMIN-EXTRA.txt) · [Portas](tests/v13-3-1/PORTS.txt)


### Validação final

Lint, TypeScript, build, configurações administrativas e públicas, testes unitários do refinamento, regressões HTTP e Chromium da V12, duas rodadas SQL com seed original e uma com histórico prévio, três rodadas administrativas consecutivas e verificações complementares passaram. O npm audit retornou zero avisos. A inspeção de pacotes incluiu as 28 capturas e os quatro arquivos SQL preservados. [Resultados](tests/v13-3-1/RESULTADOS.txt) · [Conteúdo do pacote](tests/v13-3-1/VERIFICACAO-PACOTE.txt)
