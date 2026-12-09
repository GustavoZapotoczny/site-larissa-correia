# V13.3 — ICON Management Foundation

## Resumo executivo

A V13.3 adiciona a área administrativa local ao mesmo Next.js da ICON Smile Clinic. Inclui login de e-mail e senha, matrícula e verificação TOTP no Supabase Auth, autorização de servidor por perfil, auditoria de entrada, configurações e um shell com temas e menu persistentes. A Agenda Pro apresenta dados demonstrativos em dia, semana e mês, com filtros, duração proporcional, colunas por profissional e painel de detalhes. O estado do produto é candidato à revisão do proprietário.

As capturas V13.2 enviadas pelo proprietário foram a referência visual. O código do protótipo não estava presente no checkout. Os 24 cenários homologados pertencem ao protótipo e orientam o [roadmap](ROADMAP-ICON-MANAGEMENT.md).

## Estado inicial e recuperação

| Item | Estado |
| --- | --- |
| Branch de trabalho | `work` |
| HEAD antes da V13.3 | `ec5d53f4716a79cc4138cb9a271f8db5151aec62` |
| Snapshot local | `snapshot/v12-pre-v13-3`, `97f8834` |
| Conteúdo inicial | 80 entradas de status com código e evidências locais da V12, entre alterações rastreadas e caminhos ainda não adicionados. |
| Verificação inicial | Lint, TypeScript, build, configuração, HTTP e Chromium executados a partir da base. A suíte SQL encontrou a identidade fictícia fixa já referenciada em histórico anterior. O teste agora usa uma identidade distinta por execução e valida a mesma contagem de três operações. |

O snapshot foi criado com índice temporário, sem mudar HEAD, índice real ou árvore de trabalho. A inspeção de caminhos excluiu arquivos reais de ambiente, dumps e chaves. O template de configuração entrou sem valores privados. Para consultar o snapshot, use `git show snapshot/v12-pre-v13-3`. Para recuperar arquivos em separado, crie um novo diretório e extraia `git archive snapshot/v12-pre-v13-3` nesse diretório. Compare e copie seletivamente após revisar as alterações atuais. [Estado inicial](tests/v13-3/BEFORE-WORKTREE.txt)

## Implementação

| Grupo | Arquivos e responsabilidades |
| --- | --- |
| Rotas e estilos | `src/app/admin/` inclui login, MFA, estados de erro, layout protegido, visão geral, agenda, configurações, auditoria, roteamento de módulos futuros e CSS. |
| Componentes | `src/components/admin/{Agenda,AuthForms,AuthSurface,Drawer,Primitives,Shell}.tsx`. |
| Contratos | `src/lib/admin/{agenda,config,http,navigation,permissions,session}.ts`. |
| APIs | `src/app/api/admin/{agenda,context,session/[action]}/route.ts`. |
| Banco | `supabase/migrations/20261203000100_admin_foundation.sql` e tipos regenerados em `src/lib/agendamento/server/database.types.ts`. |
| Configuração e scripts | `next.config.ts`, `.env.example`, `package.json`, `README.md`, ferramentas de provisionamento e testes em `scripts/`. O teste `test-booking-db.mjs` passou a gerar UUID de fixture. |
| Documentação e evidências | Onze documentos da V13.3, capturas em `docs/screenshots/v13-3/` e logs em `docs/tests/v13-3/`. |

A migration ampliou concessões em `booking.admin_users` e registrou eventos de entrada AAL2 em `booking.audit_logs`. As RPCs `admin_context`, `admin_register_access` e `admin_audit_recent` usam JWT autenticado, esquema de dados privado e grants explícitos. A auditoria deduplica a sessão de Auth, usa correlação aleatória e apresenta somente campos necessários. As migrations V12, o formulário público de seis etapas, o simulador e as páginas institucionais seguem preservados. [Arquitetura](ADMIN-ARCHITECTURE.md) · [Rotas](ADMIN-ROUTES.md)

## Autenticação e permissões

A senha leva a uma sessão AAL1 limitada à autenticação em dois fatores. O Auth valida o código TOTP e emite a sessão AAL2, que permite ao servidor consultar o perfil ativo. As sessões usam cookies HttpOnly, expiração e logout com revogação no Auth. A recuperação foi documentada para contas fictícias locais. [Autenticação](ADMIN-AUTH.md) · [MFA e recuperação](ADMIN-MFA.md)

| Perfil | Acesso validado |
| --- | --- |
| Administrador | Visão geral, Agenda Pro fictícia, auditoria de acesso, configurações e módulos planejados conforme concessão. |
| Recepção | Visão geral, Agenda Pro fictícia, configurações e módulos operacionais planejados. |
| Dentista | Visão geral e agenda restritas ao profissional ativo vinculado, além de configurações e módulos planejados conforme concessão. |
| Financeiro | Visão geral financeira fictícia, configurações e módulos financeiros planejados. |

O servidor recusa acessos diretos a rotas, APIs e identificadores externos ao escopo. [Matriz completa](ADMIN-PERMISSIONS.md) · [Segurança](ADMIN-SECURITY.md)

## Interface

O tema usa a paleta da ICON com porcelana, dourado e marrom, títulos em Cormorant e controles em Figtree. O menu lateral expande e recolhe no desktop e abre em diálogo nas telas estreitas. A Agenda Pro mantém a grade de horários com rolagem interna. Estados operacionais futuros são marcados como planejados. [Design system](ADMIN-DESIGN-SYSTEM.md)

## Validação

| Requisito | Classificação | Evidência |
| --- | --- | --- |
| Login real, recusa de credencial, origem, logout e expiração | Implementado e testado | Supabase Auth local com contas fictícias, cookies privados, expiração assinada em fixture e revogação da sessão. |
| MFA, códigos inválidos e expirados, matrícula incompleta e AAL2 | Implementado e testado | Matrícula TOTP, reinício, recusa AAL1 em rotas e RPCs, confirmação válida, sessão AAL2 e retorno a fator existente. |
| Administrador, Recepção, Dentista e Financeiro | Implementado e testado | Quatro contas autenticadas com MFA. Acesso direto, vínculo profissional, desativação e tentativa de alteração de metadata verificados. |
| RLS, grants, auditoria, anti-indexação e ausência de segredo | Implementado e testado | PostgreSQL e PostgREST local, sessão real e inspeção de bundles públicos. |
| Agenda Pro, temas, navegação e preferências | Implementado e testado | Três visualizações, três intervalos, proporção de 90 min, filtros, navegação temporal, seleção de profissional e painel lateral. |
| Acessibilidade e responsividade | Implementado parcialmente | Chromium em 360, 390, 430, 768, 1280, 1440 e 1920 px, teclado, foco, Escape, movimento reduzido, rótulos, contraste e axe-core nas telas auditadas. Revisão humana com leitor de tela e dispositivos físicos pendente. |
| Visão executiva, configurações, notificações de exemplo e páginas planejadas | Implementado e testado | Origem fictícia visível, filtros por papel, estado vazio e erro, consulta da sessão e preferências. |
| Regressão V12 | Implementado e testado | Lint, TypeScript, build, configuração, DB, HTTP e navegador. Concorrência e idempotência passaram com conexões independentes. A opção de interrupção do PostgREST não foi repetida nesta regressão. |
| Recuperação administrativa e preparação de segurança para produção | Implementado parcialmente | Procedimento de substituição apenas para contas fictícias locais. Recuperação de fatores e revisão de segurança real pendentes. |
| Agenda persistida, recepção operacional e ERP | Fora do escopo | Rotas futuras identificadas segundo o roadmap. |

O reteste confirmou as correções de contraste no tema escuro e do estouro de 4 px na barra a 360 px. A coleta usou uma cópia estável do código após um erro de leitura do manifesto do Next.js durante a recarga de desenvolvimento. A captura foi configurada para preservar o cursor de texto, pois o ajuste padrão do Playwright alterava atributos durante a hidratação. [Testes executados](tests/v13-3/) · [Permissões](ADMIN-PERMISSIONS.md) · [Segurança](ADMIN-SECURITY.md)

| Comando | Registro |
| --- | --- |
| `npm run lint`, `npx tsc --noEmit`, `npm run build` | [Estática](tests/v13-3/STATIC.txt) · [Build](tests/v13-3/BUILD.txt) |
| `npm run test:admin:config`, `npm run test:admin` | [Configuração](tests/v13-3/CONFIG.txt) · [Chromium](tests/v13-3/ADMIN-BROWSER.txt) |
| `npm run test:booking:config`, `npm run test:booking:db` | [Configuração V12](tests/v13-3/V12-CONFIG.txt) · [PostgreSQL](tests/v13-3/V12-DB.txt) |
| `npm run test:booking:http`, `npm run test:booking:browser` | [HTTP](tests/v13-3/V12-HTTP.txt) · [Chromium V12](tests/v13-3/V12-BROWSER.txt) |
| `npx supabase migration up`, `npm run booking:types` | [Migration](tests/v13-3/MIGRATION.txt) |

## Evidências visuais

| Uso | Capturas |
| --- | --- |
| Entrada | [Login desktop](screenshots/v13-3/01-login-desktop.png), [login mobile](screenshots/v13-3/02-login-mobile.png), [MFA com segredo oculto](screenshots/v13-3/03-mfa-oculto.png) |
| Visão executiva | [Claro](screenshots/v13-3/04-visao-clara.png), [escuro](screenshots/v13-3/05-visao-escura.png) |
| Agenda Pro | [Semana](screenshots/v13-3/06-agenda-semanal.png), [dia](screenshots/v13-3/07-agenda-diaria.png), [mês](screenshots/v13-3/08-agenda-mensal.png) |
| Navegação | [Menu expandido](screenshots/v13-3/09-menu-expandido.png), [recolhido](screenshots/v13-3/10-menu-recolhido.png), [agenda mobile](screenshots/v13-3/17-agenda-mobile.png) |
| Perfis | [Recepção](screenshots/v13-3/11-perfil-recepcao.png), [Dentista](screenshots/v13-3/12-perfil-dentista.png), [Financeiro](screenshots/v13-3/13-perfil-financeiro.png) |
| Estados | [Acesso negado](screenshots/v13-3/14-acesso-negado.png), [módulo planejado](screenshots/v13-3/15-modulo-planejado.png), [configurações](screenshots/v13-3/16-configuracoes.png) |
| Site público e produção | [Home](screenshots/v13-3/18-home-preservada.png), [agendamento público](screenshots/v13-3/19-agendamento-publico-preservado.png), [agendamento bloqueado em produção](screenshots/v13-3/20-producao-bloqueada.png), [admin fechado em produção](screenshots/v13-3/21-admin-indisponivel-producao.png) |

## Utilização, limites e próxima etapa

O [setup local](ADMIN-LOCAL-SETUP.md) explica o provisionamento de uma conta fictícia e a execução de `/admin/login`. O envio de e-mail, integração externa e projeto remoto continuam fora da V13.3. O agendamento real em produção continua desativado.

A comparação com o snapshot confirmou que o código público, os ativos e as três migrations originais ficaram iguais. O JavaScript inicial da Home passou de 161,45 para 161,54 KiB comprimidos, e nenhuma das sete rotas públicas verificadas carregou código administrativo. A build de produção simulada manteve o painel em 404 e submissões de agendamento em 503. [Bundles](tests/v13-3/BUNDLE.txt)

Depois da revisão do proprietário, a [V13.4](V13-4-PREPARACAO.md) poderá ligar a Agenda Pro às regras transacionais da V12. Publicação futura depende da aprovação da clínica, da agenda oficial, da revisão jurídica e de segurança e de testes físicos. [Autenticação](ADMIN-AUTH.md) · [MFA e recuperação](ADMIN-MFA.md) · [Design system](ADMIN-DESIGN-SYSTEM.md)
