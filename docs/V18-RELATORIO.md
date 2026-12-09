# V18 — ICON Controller

9 de dezembro de 2026. Base validada `faed168`, snapshot `snapshot/v17-1-pre-v18`, branch `feature/v18-icon-controller`. Homologação técnica local com dados fictícios. Produção bloqueada.

## Entrega

- Plano de contas e centros de custo configuráveis com situação ativa ou inativa. As classificações e seus históricos referenciam os títulos da V17. Materiais e laboratório têm contas de custo direto para integração nas fases próprias.
- DRE de caixa e competência com filtros mensais, anuais, personalizados e por centro. Exibe receita bruta e líquida, deduções, custos, despesas, resultados, margens, pendências de classificação e metas mensais versus realizado.
- Conciliação por conta com prévia de CSV e OFX, validação, unicidade de referência e detecção de reimportação. As sugestões priorizam valor igual, referência exata e proximidade de data em até três dias. A confirmação pode agrupar movimentos e registrar divergências justificadas. A desconciliação preserva o histórico.
- Conferência de saldo informado do extrato com o interno, pendências e fechamento de mês concluído. O fechamento bloqueia alterações no período e protege o saldo de fechamentos posteriores contra lançamentos retroativos. A reabertura exige concessão própria e justificativa.
- Relatório gerencial em CSV com proteção contra fórmulas e PDF identificado como fictício. O servidor e as RPCs exigem concessão de exportação. Os perfis clínico e financeiro continuam segregados.
- Migration incremental `20261209000200_icon_controller.sql`, com RLS, grants explícitos, operação idempotente por autor e chave, trilha imutável e coordenação transacional. Os 17 arquivos históricos estão idênticos à base. Os 18 identificadores conferem com o banco local e as contagens existentes foram preservadas.

## Critérios de reconhecimento

- **Caixa.** Usam-se as baixas efetivas e as liquidações. Para cartão, o bruto e a taxa aparecem em linhas distintas na data de liquidação, com compensação quando há estorno. Transferências e saldos iniciais entram apenas na conferência de saldos.
- **Competência.** O reconhecimento exige confirmação autorizada da prestação do serviço ou da incorrência da despesa, classificação, data e justificativa. O orçamento aceito permanece pendente até a confirmação. O reconhecimento congela os ajustes financeiros eficazes naquela data e pode ser estornado por um lançamento compensatório. Taxas de cartão são reconhecidas na liquidação.
- **Limites.** A competência é registrada por título. Ajustes posteriores exigem revisão explícita do reconhecimento. O arquivo OFX usa transações delimitadas por `STMTTRN` com data, valor e FITID. Os lotes aceitam até 500 entradas. A importação preserva os lançamentos originais. Divergências ficam registradas para conferência e impedem o fechamento enquanto ativas. As metas mensais são consolidadas.

## Supabase Auth

- O gateway local retornou HTTP 200. A sonda inspecionada usa BusyBox `wget` para acessar o loopback do contêiner. Após a restauração do ambiente, a sonda tentou usar o proxy e recebeu recusa de conexão. O histórico da V17 registrava HTTP 403 pelo mesmo caminho.
- A mesma sonda foi executada uma vez com opção de acesso direto exclusivamente ao loopback e encontrou o endpoint. O MFA também foi exercitado no Chromium. A configuração do contêiner permanece intacta e o status interno ainda pode aparecer como `unhealthy`. [Funções PostgreSQL no Supabase](https://supabase.com/docs/guides/database/functions) · [RLS no Supabase](https://supabase.com/docs/guides/database/postgres/row-level-security)

## Validação

- Lint, TypeScript e build aprovados.
- SQL em base descartável com histórico fictício. Verificou centavos e margens contra resultados independentes, competência, taxas e estornos, duplicidade, conciliação individual e agrupada, divergência, desconciliação, concorrência, metas, fechamento e reabertura, proteção retroativa, RLS, AAL2 e ausência de acesso clínico pelo Financeiro.
- Regressão V17 em base descartável, incluindo orçamentos, prontuário, documentos e financeiro.
- Chromium com MFA, classificação e reconhecimento, consulta de DRE, proteção do CSV, resposta PDF, prévia e importação de CSV e OFX, confirmação de sugestão, revogação de exportação e bloqueio da página e da API em produção.
- [DRE](screenshots/v18/dre.png) · [Conciliação](screenshots/v18/conciliacao.png) · [Visão gerencial](screenshots/v18/visao-gerencial.png)

As concessões de contas existentes permanecem explícitas. A homologação operacional, as revisões contábil e jurídica e a validação ampla seguem no planejamento da V25. A V23 mantém a auditoria específica do Portal do Paciente. A V19 depende de autorização expressa.
