# V25.1 — Inventário e revisão técnica

## Referência e método

- Base V24 `a0fd0eb115665db32753ea1d2c02a0841bf3ee36` conferida localmente e no GitHub. A tag leve `snapshot/v24-pre-v25` marca essa base. Trabalho na branch `feature/v25-total-assurance`.
- Foram cruzados os planos iniciais, o roadmap, o estado do projeto, os relatórios V1–V24 disponíveis, o código versionado e os catálogos de duas bases locais. Os relatórios das primeiras fases são agrupados pela evidência disponível no repositório. [Pendências históricas](v25/PENDENCIAS-HISTORICAS.md)
- A auditoria passou pelos handlers HTTP, fronteiras de sessão e autorização, configuração de ambiente, validações, consultas, índices, trilhas de auditoria, dependências, arquivos rastreados e execução de testes. Code Review e Security Review dedicados a uma revisão independente estavam indisponíveis. A revisão manual desta etapa e as ferramentas automatizadas constituem evidências distintas. A revisão independente permanece pendente.

## Aplicação e integrações

| Área | Entradas e dependências de origem |
| --- | --- |
| Site, catálogo, blog e experiência visual | Home, Sobre, Contato, tratamentos, artigos filtrados no servidor, simulador com processamento local, recursos do modelo no mesmo servidor e rota experimental do molar. |
| Agendamento público | Rotas de serviços, disponibilidade e solicitações com Supabase local. Capacidade, protocolos, auditoria e idempotência persistentes. Integração transacional com a Agenda Pro. |
| Administração, Agenda e Recepção | Supabase Auth, TOTP, AAL2, sessão, auditoria, Agenda Pro, Central de Solicitações, jornada e lista de espera. |
| ICON Patients, Clinical e Documentos | Pacientes e vínculos assistenciais, prontuários, odontograma FDI, documentos e PDFs fictícios. |
| Planos, orçamentos, Finance e Controller | Orçamento versionado, conversão autorizada em título, movimentos, cartão, conciliação, metas e DRE. |
| ICON Inventory e Lab | Compras, fornecedores e lotes, baixas em atendimento, ordens, provas e instalações. Reconhecimento e obrigações financeiras seguem fluxos separados. |
| ICON CRM e BI | Solicitações e leads, agenda, orçamentos, follow-up, campanhas em prévia, indicadores dos módulos de origem e exportações. |
| Portal do Paciente e Intelligence | Identidades e sessão próprias do Portal, AAL2, publicações e preferências. Copilot administrativo local e governança a partir das fontes autorizadas, com adaptador determinístico. |

- O App Router tem 57 arquivos de página, 24 handlers de rota e 69 arquivos de componentes e auxiliares. Segmentos parametrizados e infraestrutura, incluindo `/sitemap.xml`, estão no inventário. O projeto não possui rota própria `/robots.txt`. [Índice de rotas, métodos e componentes](v25/rotas-componentes.tsv)
- Configuração ativa. Supabase local expõe `booking_api` pelo PostgREST, com criação de conta pública, login anônimo, Storage, Realtime, SMTP local, Studio, analytics e Edge Runtime desativados. O painel, o agendamento de teste e o Portal dependem de flags, origens de loopback e `next dev`. Nenhum serviço de comunicação, de pagamentos ou de IA generativa foi integrado nesta rodada. [Exemplo de ambiente](../.env.example) · [Configuração Supabase](../supabase/config.jsonc)
- Dependências observadas. Node 24.22.3, PostgreSQL 17.12, Supabase CLI 3.5.0, Supabase JS 2.120.0, Next 15.5.29, React 19.3.1, Tailwind 4.3.5, Playwright 1.62.1, Zod 4.6.6 e PDFKit 0.21.0. Foram consultados os changelogs oficiais pertinentes ao acesso, à build, à validação e ao teste. [Supabase CLI](https://github.com/supabase/cli/releases/tag/v3.5.0) · [Supabase JS](https://github.com/supabase/supabase-js/releases/tag/v2.120.0) · [RLS](https://supabase.com/docs/guides/database/postgres/row-level-security) · [Next](https://github.com/vercel/next.js/releases/tag/v15.5.29) · [React](https://github.com/facebook/react/releases) · [Tailwind](https://github.com/tailwindlabs/tailwindcss/releases) · [Playwright](https://github.com/microsoft/playwright/releases/tag/v1.62.1) · [Zod](https://github.com/colinhacks/zod/releases/tag/v4.6.6) · [PDFKit](https://github.com/foliojs/pdfkit/releases/tag/v0.21.0)

## Banco, privilégios e consistência

- As 24 migrations conferem byte a byte com a V24. Uma instalação descartável do mesmo Supabase reproduziu o catálogo da base integrada, incluindo os 24 identificadores de migration, as assinaturas e impressões das funções, os índices e os privilégios. As impressões das 92 tabelas do escopo preservado pela V24 voltaram a coincidir com a leitura daquele checkpoint. A base integrada já tinha zero contas no registro anterior. Os testes direcionados usaram bancos descartáveis, contas fictícias e dados sintéticos. [Catálogo](v25/catalogo-banco.json) · [Consulta somente leitura](v25/catalogo-banco.sql) · [Hashes das migrations](v25/migrations.sha256)
- O catálogo contém 93 tabelas com RLS, nove views, 159 funções, 209 índices válidos, 199 FKs validadas, 104 concessões aceitas no cadastro administrativo e 27 tabelas no schema gerenciado `auth`. As 67 funções `SECURITY DEFINER` declaram `search_path`. As 93 tabelas de aplicação não têm privilégios diretos para `anon`, `authenticated` ou `service_role`. RLS fica com negação padrão nas tabelas da aplicação e as rotas passam pelas RPCs que verificam identidade, sessão e ação.
- As consultas operacional e financeira usam RLS, check de contexto, restrições, índices e trilhas específicas por módulo. Em uma consulta de agenda por profissional com filtro de intervalo, o plano sem execução selecionou `appointments_by_date`. Verificar seletividade, planos, bloqueios e percentis com volume representativo é escopo da V25.5. O Supabase Auth local respondeu HTTP 200 nas duas instâncias.

## Achados e decisões

| ID e gravidade | Impacto e evidência | Correção, reteste e situação |
| --- | --- | --- |
| 25.1-01 · Média | O runner SQL ignorava opções desconhecidas, escolhia silenciosamente uma suíte com opções concorrentes e podia anunciar histórico com fixture vazia. Uma execução verde podia corresponder a outro cenário. | Mapeamento único de suítes, rejeição de opções inválidas antes de abrir o banco e confirmação de uma solicitação histórica. Reprovou três invocações inválidas e passaram as suítes base, Finance e Intelligence com histórico. Encerrado. |
| 25.1-02 · Baixa | `.env.example` omitia `PATIENT_TEST_ENABLED`, usado pelo Portal e pelo servidor integrado. A configuração manual podia deixar o Portal fechado. | Flag documentada e desligada por padrão. Bloqueio em modo de produção confirmado com a flag ativa no teste. Encerrado. |
| 25.1-03 · Baixa | `npm audit` apontou uma vulnerabilidade baixa em `minimatch` e seis dependentes da cadeia de lint. A auditoria de dependências de execução teve zero alertas e o npm não oferecia correção compatível. | Cadeia permanece restrita a desenvolvimento. Reavaliar quando houver atualização compatível e retestar lint. Aberto. [Aviso GHSA](https://github.com/advisories/GHSA-3924-r96c-gp9w) |
| 25.1-04 · Baixa | Na V25.1, 21 auxiliares em `booking` e onze RPCs legadas tinham `EXECUTE` herdado. Essas ACLs latentes aumentavam o risco de uma concessão futura de schema. | Encerrado na V25.2 com revogação, grants explícitos e validação de ACLs atuais e futuras em duas clínicas. [Relatório V25.2](V25-2-RELATORIO.md) |
| 25.1-05 · Baixa | Lint SQL encontrou conversões implícitas em `treatment_budget_terms` e `intelligence_snapshot`, anotação de volatilidade em `lab_specification` e variável não lida em `intelligence_start`. | Nenhum erro do linter, catálogo idêntico e suítes Finance e Intelligence aprovadas. Revalidar tipagem e volatilidade quando as rotinas forem abrangidas pela V25.4 e V25.7. Aberto. |
| 25.1-06 · Média | `agenda-metrics.ts` é importado só pelo teste de refinamento. Esse teste isolado não confirma o KPI atual da interface. `notification-contract.ts` é preparatório. O Worker de imagem tem entrada por rota e uso confirmado no código. | Encerrado na V25.3. SQL independente, JSON e quatro cartões coincidiram no Chromium. O contrato preparatório de notificações permanece preservado. [Relatório V25.3](V25-3-RELATORIO.md) |
| 25.1-07 · Média | O menu do Copilot usava `admin.plan.intelligence`, enquanto as RPCs exigiam `intelligence.read`. A navegação podia divergir da autorização do servidor. | Encerrado na V25.2. O menu usa a concessão efetiva e foi testado no Chromium com Proprietário e Financeiro. [Relatório V25.2](V25-2-RELATORIO.md) |
| 25.1-08 · Média | Na V25.1 faltavam demonstração de isolamento e perímetro documentado. | A V25.2 demonstrou isolamento em duas instalações locais com chaves exclusivas, conexões limitadas a loopback e negações em ambas as direções. A homologação de infraestrutura de destino continua bloqueadora da comercialização. [Isolamento](V25-ISOLAMENTO.md) |

- A busca por duplicatas byte a byte não encontrou arquivos-fonte idênticos no conjunto auditado. O documento inicial existe em duas cópias idênticas e foi tratado como uma única fonte histórica. Handlers repetem verificações de origem, sessão, erros e limites específicos. Consolidação depende de regressão por rota para preservar diferenças intencionais.
- Nas rotas privadas verificadas, validações específicas limitam corpo e parâmetros, os erros de banco são mapeados para mensagens públicas e as respostas usam `private, no-store`. A auditoria de mutações registra autoria e versão conforme o módulo. Proteção de borda, inventário de logs, revogação, recuperação e atravessamento de escopo serão exercitados na V25.2.

## Evidências de execução

- Lint, TypeScript e build local concluídos. Onze testes unitários de configuração, refinamento e datas passaram. O lint do SQL não encontrou erros. Supabase Advisors não reportou achados. A coleta de catálogo e a verificação de dados ocorreram em transações ou consultas somente leitura.
- Gitleaks verificou o histórico Git local e encontrou zero ocorrências. Nenhum arquivo privado de ambiente, captura adicional ou banco de dados integra esta entrega. A evidência anterior das demais versões foi indexada para reaproveitamento seletivo.
