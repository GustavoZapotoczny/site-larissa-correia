# V25.4 · ICON Clinical & Financial Assurance

**Parecer técnico parcial.** Integridade do prontuário, orçamentos, caixa, competência, custos, indicadores e segregação validados no escopo exercitado. Permanecem pendências operacionais, clínicas, contábeis, fiscais e jurídicas. A produção está bloqueada. A V25.5 exige autorização.

## Preparação e preservação

- Base `6623e54ebf4cbb9e2d3405a4c27b6cc0d98c0aca` confirmada em `feature/v25-total-assurance` no GitHub. A tag `snapshot/v25-3-pre-v25-4` aponta para essa base. A V25.3 conserva 31 aprovados, 1 parcial, 2 bloqueados e 1 não executado.
- Disponibilidade inicial de 51 GiB em disco e 25 GiB de memória disponível. Inventariados 13 volumes Docker preexistentes. A rodada não exigiu limpeza. A base histórica e os volumes preexistentes ficaram fora das operações de escrita.
- As 26 migrations da base ficaram idênticas, incluindo `20261210000500_icon_bi_reception_completion.sql`. A 27ª é incremental. As duas clínicas descartáveis usam bancos, Auth, redes, portas e chaves próprios em loopback.
- Fontes oficiais consultadas. [Supabase CLI](https://github.com/supabase/supabase/blob/master/apps/docs/content/guides/local-development/cli/testing-and-linting.mdx) · [PostgreSQL 17](https://www.postgresql.org/docs/17/xfunc-volatility.html) · [PDFKit](https://github.com/foliojs/pdfkit/blob/v0.17.2/docs/text.md)

## Achados e correções

- **Valoração inicial do estoque.** Contagem positiva com saldo agregado zero podia registrar valor zero pela ausência de base de custo. A operação agora exige entrada documentada. Reteste comprovou 0/0 preservado na recusa, nenhuma aprovação persistida e 2.000 milésimos por 357 centavos na entrada.
- **Odontograma.** Dentição mista, formas vetoriais por família e variações FDI, símbolos, mapa ampliado selecionável, estados e filtro por superfície. Os eventos e vínculos anteriores foram preservados. O desenho aguarda validação anatômica por dentista.
- **Documentos.** Campos compatíveis da receita em colunas, formato A4, campo CRO/UF sem identificação inventada, espaço reservado para assinatura e marca de teste em cada página. Comparecimento usa duração natural. PDF multipágina validado em extração, paginação, impressão e autorização.
- **Lint SQL.** Tipagem explícita de `treatment_budget_terms` e `intelligence_snapshot`, anotação `STABLE` em `lab_specification` e eliminação da variável não lida em `intelligence_start`. As quatro rotinas passaram de sete avisos/observações a zero no `plpgsql_check`. `supabase db lint` aprovou os schemas `booking` e `booking_api`.
- **Reteste de Patients.** O teste inicial escolhia a segunda vaga antes da primeira reserva. O conflito de horário impedia chegar à validação de paciente inativo. A busca agora usa uma vaga ainda disponível, com a asserção de inativação e a verificação de paginação preservadas. O reteste passou.

## Resultados

- Lint, TypeScript e build aprovados. A build local respondeu 200 para Home, 404 para login, POST financeiro, Copilot e Portal e 503 para o envio público.
- Nove lotes SQL com histórico fictício na base de 27 migrations. Patients, Finance (encadeia Clínica, Documentos e Orçamentos), Controller, Inventory, Lab, BI, Portal, Intelligence e Recepção aprovados. O BI exercitou a finalização pela jornada da Recepção na reserva confirmada.
- Reteste bidirecional local em HTTP e Chromium aprovado. Cobriu AAL1/AAL2, perfis, sessões, chaves, UUID coincidente em duas clínicas, módulos, PDFs, exportações, escritas e logs. A primeira rodada completou as checagens do produto e foi repetida com os caminhos dos logs privados configurados para a auditagem.
- A jornada integrada de 23 etapas aprovada na V25.3 teve tentativa de reexecução. Na data usada, o roteiro não encontrou vaga elegível para o profissional fictício no mesmo dia e parou antes da reserva. A evidência da V25.3 foi preservada e o cenário fica parcial na V25.4.
- Chromium aprovou o odontograma, a orientação por teclado, a persistência, históricos, PDFs, importação CSV/OFX e DRE, compras, recebimento parcial e baixa de lote. Os primeiros testes clínicos esbarraram no aquecimento de rotas e em um seletor que correspondia tanto ao botão no desenho quanto à caixa de seleção. O reteste distinguiu os controles e preservou as asserções.
- Financeiro em Chromium aprovou conversão, recuperação de resposta perdida, cartão, pagamento parcial, caixa e segregação. A primeira tentativa concorria com lançamentos de Controladoria no mesmo período. Outra tentativa recebeu 500 do servidor de desenvolvimento durante a compilação. O reteste em série aprovou as asserções de centavos e autorização.
- A sonda HTTP pública confirmou gravação, reenvio idempotente, conflito, minimização, Auth e bloqueio da build de produção.
- Evidências visuais selecionadas. [Odontograma misto](screenshots/v25-4/odontograma.png) · [Receituário em A4](screenshots/v25-4/receituario-pdf.png) · [DRE](screenshots/v25-4/controladoria-dre.png)
- [Matriz clínica e financeira](V25-CLINICAL-FINANCE.md) · [Referências em centavos](V25-INTEGRIDADE-FINANCEIRA.md) · [Odontograma](V25-ODONTOGRAMA.md)

## Pendências de decisão

- CRO/UF real, orientação clínica independente, controle especial, uso formal de documentos, assinatura e homologação humana. [Roteiro odontológico](V25-ACEITE-CLINICO.md)
- Repasses financeiros múltiplos, chargeback, estorno parcial de evento, reconhecimento por etapa, rateio indireto, ajustes fiscais de estoque, devoluções com obrigação vinculada e reemissão/estorno laboratorial pós-reconhecimento dependem de regras documentadas. [Roteiro contábil](V25-ACEITE-CONTABIL.md)
- O reteste confirma isolamento no ambiente local das duas clínicas descartáveis. TLS, perímetro de destino, backup e restauração, revisão independente, ensaios de volume e lançamento comercial continuam em aberto. O Visual Showcase anterior permanece como evidência da versão de origem.
