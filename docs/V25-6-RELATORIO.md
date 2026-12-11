# V25.6 — ICON Design, UX & Accessibility Assurance

**Checkpoint de preparação.** Auditoria em andamento na branch `feature/v25-total-assurance`, com produção bloqueada.

## Base e escopo

- Checkout atualizado por fast-forward a `39a290c2f863ba785a2bfd70e752610201ac87c3`, também apontado pelo snapshot `snapshot/v25-5-pre-v25-6` no GitHub.
- As 28 migrations do snapshot tiveram os hashes SHA-256 conferidos. O SHA-256 do manifesto produzido por `sha256sum supabase/migrations/*.sql` é `39d2a32baa504a973df4e69d2feb181f1dc6e2862319b63df96a8f21d9210970`. A clínica fictícia A está com o catálogo de 28 migrations. A base histórica ficou fora da rodada.
- Inventário confirmado por comparação entre `src/app` e o TSV versionado. São 57 arquivos de página e 24 handlers, totalizando 81. Grupos de layout e sitemap são classificados à parte. [Inventário](v25/rotas-componentes.tsv)
- O Visual Showcase da V25.3 registra a composição aprovada como referência visual. Os resultados desta etapa serão vinculados às execuções V25.6. [Relatório anterior](V25-5-RELATORIO.md)

| Área | Páginas | Handlers | Situação no checkpoint |
| --- | ---: | ---: | --- |
| Site e agendamento | 10 | 4 | Inventário conferido |
| Administração | 45 | 18 | Inventário conferido |
| Portal do Paciente | 2 | 2 | Inventário conferido |
