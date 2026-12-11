# V25.4 · Integridade financeira

Valores em centavos, quantidades de estoque em milésimos na base. As contas abaixo foram refeitas a partir das entradas das fixtures, com as saídas das RPCs confrontadas nas suítes correspondentes. Todos os dados são fictícios. Use a [matriz](V25-CLINICAL-FINANCE.md) para escopo e status.

| Cenário e fonte | Referência independente | Resultado observado nas suítes |
| --- | --- | --- |
| Orçamento e conversão V16/V17 | 20.002 − 3 = 19.999. Após entrada de 101, 19.898 = 6.633 + 6.633 + 6.632. | Os valores ficaram iguais, com idempotência e recusa de nova conversão. |
| Pagamento parcial e centavos V17 | Conta a pagar de 1.001 − 25 + 21 = 997. Parcelas de 333 + 332 + 332. Pagar 200 da primeira deixa 133, e compensar essa baixa após a quitação deixa 133 efetivos no caixa. | Parcelas e movimentos iguais aos esperados. A escrita ou exclusão de eventos foi recusada. |
| Cartões V17 | 1.001 − 30 = 971. Com 50 em Pix, o caixa passa de 50 para 1.021 na liquidação e volta a 50 após o estorno integral do cartão. | Saldos e status corretos. Repetição da liquidação recusada. |
| Transferência e saldo inicial V17 | 5.000 de abertura − 133 pagos = 4.867. Transferência interna de 2.200 deixa 2.800 na conta de origem e 2.067 na conta de destino. | Saldo consolidado e separado corretos. Transferência líquida consolidada de zero. |
| DRE V18 | Receita de 10.001 − 101 = 9.900. Direto de 3.300 e taxa de 200 resultam em 6.400. 6.400 ÷ 9.900 ≈ 64,65%. A abertura de 500 não entra no resultado. | Competência mantém bruto/desconto separados. Caixa e competência coincidem no resultado do cenário. |
| Conciliação V18 | Repasses de extrato de 7.000 + 2.700 correspondem à liquidação de 9.700. Só 7.000 deixam diferença de −2.700. Após pagamento de 3.300 e abertura de 500, o saldo é 6.900. | Divergência exige justificativa, desconciliação rastreável e concorrência aceita uma conciliação. Fechamento trava a transferência retroativa. |
| Compra e consumo V19 | 2 × 1.001 − 101 + 100 = 2.001. Consumo de 4.000 sobre 20.000 milésimos custa 400 por arredondamento de 400,2. Restam 16.000 milésimos e 1.601 de valor. | Uma baixa concorrente foi aceita. Devolução compensa o custo e restaura 2.001. O desembolso de 250 aparece no caixa e não duplica o custo na competência. |
| Estoque encontrado com saldo zero | Aprovar +2.000 sem base de custo criaria saldo a 0. A operação corrigida recusa e mantém saldo/valor 0/0. Entrada documentada de 2.000 por 357 resulta em 2.000/357. | A recusa não insere aprovação, movimentação nem custo. A entrada documentada fecha com a referência. |
| Custo laboratorial V20 | 18.300 de laboratório + 100 de material = 18.400 em competência. Pagar metade do laboratório implica 9.150 no caixa. | Obrigação conciliada com o custo sem dupla incidência na competência. Recebimento não marcou instalação. |
| BI financeiro V22 | 10.300 − 300 − 3.000 − 150 = 6.850 em competência, margem de 68,50%. Caixa de 5.000 + 3.000 − 150 − 500 = 7.350. O estorno de 700 e a transferência de 1.000 se anulam no consolidado. | Resultados iguais aos esperados. Saldo a receber de 2.000. Meta de receita de 11.000 e resultado de 6.800 permanecem separados. |
| BI operacional V22/V25.3 | 60 minutos reservados ÷ 180 disponíveis = 33,33%. De 2 registros elegíveis, 1 comparece. Jornada concluída de 25 minutos e 15 de espera. | A regra de Recepção foi exercitada com status da reserva confirmado. Cenários sem concessão devolvem indisponibilidade. |

## Limites operacionais e decisões

- Um evento de cartão possui uma liquidação integral. Agrupar linhas no extrato é suportado. Estorno integral e cancelamento de parcela estão cobertos. Repasses financeiros múltiplos, chargeback e estorno parcial de um mesmo evento dependem de regra contábil e continuam fora da operação.
- A competência reconhece por título. O rateio em etapas de serviço, custos indiretos e margem integral por tratamento requerem critérios do contador. O BI pode exibir margem de custos diretos atribuídos. A margem integral não está comprovada.
- Estoque com documento de entrada conhecido deve usar operação de entrada valorizada. Lançamento sem base documental, abertura fiscal, devolução com obrigação vinculada e tributação exigem política e validação especializadas.
- No laboratório, frete, descontos e tributos adicionais, reemissão e compensações depois de reconhecimento ou pagamento requerem política explícita. A trilha existente distingue a obrigação, recebimento, conferência, retrabalho, garantia, instalação autorizada e custo.
- Históricos extensos de financeiro, estoque e laboratório, conciliação nos limites de importação e carga seguem sem ensaio de volume nesta rodada. Registre resultados e decisões nos roteiros de [aceite contábil](V25-ACEITE-CONTABIL.md) e [homologação clínica](V25-ACEITE-CLINICO.md).
