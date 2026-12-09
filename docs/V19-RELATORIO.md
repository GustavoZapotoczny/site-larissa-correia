# V19 — ICON Inventory

9 de dezembro de 2026. Base V18 `12b1b55`, snapshot `snapshot/v18-pre-v19` e branch `feature/v19-icon-inventory`. Homologação técnica local com dados fictícios. Produção bloqueada.

## Entrega

- Central de estoque persistente com código e código de barras, fabricante, categoria, fornecedor da V17, unidade de compra e consumo, conversão, limites mínimo e máximo, localização, validade e situação do material e do lote.
- Histórico paginado de entradas, devoluções, consumos, perdas, descartes, devoluções ao fornecedor e ajustes. Os movimentos preservam quantidade, custo histórico, lote, autor e justificativa. A compensação referencia a operação original.
- Pedidos com quantidades, preços, descontos, frete, total e previsão. Cada recebimento físico pode ser parcial e gerar uma conta a pagar por autorização explícita. Pedido, estoque recebido, obrigação financeira e pagamento mantêm traços distintos.
- Consumo com confirmação do lote apto de validade mais próxima. O sistema rejeita saldo insuficiente, validade vencida e bloqueio. No atendimento autorizado, registra paciente, profissional, procedimento e atendimento de origem, com separação de permissões e dados. A ficha por procedimento é uma referência para registro manual.
- Contagem por lote com divergência, revisão do saldo e ajuste justificado. A central mostra alertas, valor em estoque, consumo líquido, perdas e descartes por período.
- Migration incremental `20261209000300_icon_inventory.sql`. Os 18 arquivos anteriores permanecem idênticos à V18. Os 19 identificadores conferem com o banco local e as contagens existentes foram preservadas.

## Critérios de custo para a V25

- Quantidades ficam em milésimos da unidade. A conversão rejeita frações fora da precisão armazenável. Dinheiro fica em centavos. O custo usa média móvel por material e rateio decimal com arredondamento comercial. A última saída liquida o saldo contábil residual.
- Preço unitário, desconto e frete compõem o custo dos itens do pedido. O frete é rateado pelos valores líquidos, com distribuição entre linhas quando todos são zero. Recebimentos parciais rateiam o custo acumulado e o recebimento final absorve a diferença de arredondamento.
- Consumo, perdas, descartes e ajustes entram no custo direto da DRE por competência no centro selecionado. A compra recebida mantém o valor em estoque. O título originado pelo recebimento afeta a DRE de caixa conforme o pagamento. A Controladoria bloqueia seu reconhecimento como custo de competência.
- Devoluções de consumo e compensações exigem referência ao movimento original e preservam seu custo. O vínculo com um título a pagar bloqueia a compensação direta do recebimento. A devolução física ao fornecedor preserva a obrigação e seu histórico para regularização na V17.
- Os movimentos respeitam o fechamento financeiro e a ordem de datas do material. A contagem positiva com saldo anterior zero tem custo médio zero. Revise com a contabilidade a valoração inicial, diferenças fiscais, devoluções, ganhos de inventário e ajustes após fechamento.
- Material tem uma localização de referência e estoque agregado por material, com quantidades por lote. Até 30 materiais distintos por pedido. Cada registro de recebimento trata uma linha e um lote. Escritas de estoque e fechamento usam o mesmo bloqueio transacional, com avaliação de volume reservada à V25. As conversões e políticas de lote são fixadas no cadastro inicial para preservar as unidades do histórico.

## Validação

- Lint, TypeScript e build.
- SQL da V19 em base descartável com histórico fictício. Verificou unidades, FEFO, validade, bloqueio, custo médio, estoque negativo, consumo concorrente, recebimentos parciais, autorização de conta a pagar, DRE sem duplicação, inventário, AAL2, RLS, idempotência, recuperação e período fechado.
- Regressão SQL direcionada da V18 para preservar DRE, conciliação e fechamento.
- Chromium com MFA, cadastro, pedido, recebimento parcial, conta a pagar, baixa por lote, acesso móvel e bloqueio de produção.
- [Central de estoque](screenshots/v19/central-estoque.png) · [Compras](screenshots/v19/compras.png) · [Movimentações](screenshots/v19/movimentacoes.png)
- [RLS no Supabase](https://supabase.com/docs/guides/database/postgres/row-level-security) · [Funções PostgreSQL no Supabase](https://supabase.com/docs/guides/database/functions)

A V23 preserva a auditoria específica do Portal do Paciente. A Total Assurance na V25 inclui homologação operacional e contábil. A V20 depende de autorização expressa.
