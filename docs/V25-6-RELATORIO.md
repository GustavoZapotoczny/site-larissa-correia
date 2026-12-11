# V25.6 — ICON Design, UX & Accessibility Assurance

**Checkpoint de interface pública.** Auditoria em andamento na branch `feature/v25-total-assurance`, com produção bloqueada.

## Base e escopo

- Checkout atualizado por fast-forward a `39a290c2f863ba785a2bfd70e752610201ac87c3`, também apontado pelo snapshot `snapshot/v25-5-pre-v25-6` no GitHub.
- As 28 migrations do snapshot tiveram os hashes SHA-256 conferidos. O SHA-256 do manifesto produzido por `sha256sum supabase/migrations/*.sql` é `39d2a32baa504a973df4e69d2feb181f1dc6e2862319b63df96a8f21d9210970`. A clínica fictícia A está com o catálogo de 28 migrations. A base histórica ficou fora da rodada.
- Inventário confirmado por comparação entre `src/app` e o TSV versionado. São 57 arquivos de página e 24 handlers, totalizando 81. Grupos de layout e sitemap são classificados à parte. [Inventário](v25/rotas-componentes.tsv)
- O Visual Showcase da V25.3 registra a composição aprovada como referência visual. Os resultados desta etapa serão vinculados às execuções V25.6. [Relatório anterior](V25-5-RELATORIO.md)

| Área | Páginas | Handlers | Situação no checkpoint |
| --- | ---: | ---: | --- |
| Site e agendamento | 10 | 4 | Rotas renderizadas no Chromium. Verificação de métodos e retestes de foco e largura executados |
| Administração | 45 | 18 | Inventário conferido |
| Portal do Paciente | 2 | 2 | Inventário conferido |

## Achados e retestes do site

- O atalho transferia a navegação até a âncora com o foco ainda fora do conteúdo principal. As páginas públicas tornaram o `main` programaticamente focável. Chromium confirmou Tab e Enter na Home, no catálogo e no agendamento.
- O cabeçalho ultrapassava o viewport em 2 px a 1024 px e em 45 px a 1051 px na Home. O menu compacto passou a cobrir a faixa estreita e a navegação de desktop adjacente recebeu espaçamento mais contido. O reteste de Home, agendamento e simulador passou em 1024, 1051, 1151 e 1440 px.
- Menu móvel com Escape e retorno de foco aprovado. A análise axe-core 4.11.1 na Home, no catálogo, no agendamento e no contato ficou sem violações reportadas no recorte. O simulador abriu uma imagem de teste e manteve a interação offline, com zero envios HTTP de fotografia. O molar voltou da apresentação estática por movimento reduzido ao modelo interativo.
- Uma abertura do simulador em 768 px falhou durante a atualização do servidor de desenvolvimento. Reteste isolado ainda em andamento.
