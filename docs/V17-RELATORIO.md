# V17 — ICON Finance

Entrega de homologação local, em 9 de dezembro de 2026. Base V16 `06aa590`, snapshot `snapshot/v16-pre-v17` e branch `feature/v17-icon-finance`.

## Entrega

- **Contas a receber.** Conversão explícita da versão vigente aprovada total ou parcialmente. Paciente, responsável financeiro, valor bruto, descontos aceitos, entrada, vencimentos e parcelas preservam a origem comercial. Itens aprovados já cobrados bloqueiam cobranças sobrepostas, inclusive em orçamentos sucessores.
- **Contas a pagar.** Fornecedores, categorias, competência, vencimento, parcelamento e pagamentos parciais. Descontos e acréscimos exigem concessão própria.
- **Movimentações.** Baixas integrais e parciais, saldo, situação, busca, filtros e histórico. Ajustes, cancelamentos e estornos exigem justificativa. O estorno compensa a baixa original. O cancelamento exige saldo baixado líquido zero.
- **Cartões.** Bruto, taxa, líquido, quantidade de parcelas e datas de previsão e liquidação. A baixa reduz o saldo do paciente. O fluxo de caixa recebe o líquido após a conferência manual. Estorno posterior compensa o líquido sem repetir a taxa.
- **Fluxo de caixa.** Entradas, saídas, saldos, previstos, vencidos, inadimplência por valor e quantidade, baixas por meio de pagamento e filtros. O painel executivo usa os indicadores persistidos. Transferências afetam os saldos das contas e ficam fora de receitas e despesas.
- **Segurança.** RLS sem concessões diretas nas tabelas financeiras, verificação AAL2 nas RPCs, verificação de origem na API e concessões explícitas. Recepção pode consultar recebíveis e registrar baixas quando autorizada. Financeiro usa interfaces financeiras sem acesso clínico. Dentistas ficam fora da matriz financeira.

## Banco e verificação

Migration incremental `20261209000100_icon_finance.sql`, com as 16 anteriores preservadas. As operações usam centavos inteiros, bloqueio por parcela, lançamentos imutáveis e recibos por autor e chave para repetição e recuperação. A auditoria administrativa registra autor, ação e referência, com a justificativa no histórico financeiro autorizado.

A migration também foi aplicada ao banco integrado local. As contagens de pacientes, agendamentos e concessões foram verificadas antes e depois. O esquema seguiu as orientações oficiais de RLS e funções para a stack local Supabase CLI 3.5.0 e PostgreSQL 17. [RLS](https://supabase.com/docs/guides/database/postgres/row-level-security) · [Funções](https://supabase.com/docs/guides/database/functions)

A suíte legada agora verifica as tabelas esperadas por nome, RLS, ausência de políticas permissivas, privilégios e tentativas de acesso direto. A validação da V17 parte de uma base isolada com histórico fictício preexistente.

- `npm run lint`, `tsc --noEmit` e `npm run build`.
- 11 testes de configuração e lógica de agendamento e administração.
- Chromium no banco descartável, com MFA, conversão, recuperação após resposta perdida, liquidação, pagamento parcial, fluxo de caixa, acesso móvel em 390 px, separação de perfis e bloqueio de produção.
- Testes HTTP de agendamento e três caminhos do site para o formulário integrado.
- `npm run test:booking:db` e `npm run test:booking:db -- --finance --with-history`. Cobertura de conversões, parcelas e centavos, concorrência, idempotência, recuperação, liquidação, caixa, estornos, permissões e regressões V15–V16.

## Limites para a V17.1

- Revisar o fluxo com proprietário, Financeiro e Recepção em sessões próprias e dispositivos físicos. Concessões de contas preexistentes exigem revisão explícita.
- As datas das parcelas seguem a cadência mensal a partir do primeiro vencimento. A previsão usa os saldos atuais. Revisar a operação de datas de fechamento, atrasos e pagamentos retroativos.
- Cada baixa de cartão tem uma previsão e uma liquidação manual. Homologar repasses múltiplos, divergência de taxa ou valor, chargebacks parciais e eventuais ajustes de competência.
- O estorno compensa uma baixa por inteiro. O cancelamento atua por parcela. Homologar a correção de saldos iniciais e transferências, além da operação de títulos com histórico extenso.
- Dados e contas são fictícios. Produção permanece bloqueada. DRE gerencial, integração financeira externa e conciliação avançada permanecem fora da V17.
- **V17.1 — Total Assurance** é a próxima etapa obrigatória de auditoria completa e exige autorização antes de começar.
