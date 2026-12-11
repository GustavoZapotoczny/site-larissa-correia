# V25.4 · Matriz de integridade clínica e financeira

Base `6623e54`, 26 migrations preservadas e uma incremental. A V25.3 permanece parcialmente homologada. A clínica A e a B são instalações descartáveis com Auth, bancos, credenciais e configuração independentes. Aceite clínico, contábil, jurídico e comercial seguem em aberto.

| Área e cenário | Evidência | Resultado |
| --- | --- | --- |
| Patients · cadastro, formato brasileiro, endereço e campos do responsável | SQL de edição, versão, vínculo, paginação e anonimização. Evidência de interface da V25.3 preservada. Revisão humana do formulário pendente. | Parcial |
| Patients · duplicidade, inativação, escopo, vínculo com Agenda e Lista e histórico | SQL de recusa, paciente inativo em horário realmente disponível, AAL2, RLS, 22 entradas paginadas, escopo administrativo e clínico | Aprovado |
| Prontuário · anamnese, alergias, versões e evolução | Regressão encadeada de clínica e documentos. Histórico versionado, permissões, auditoria minimizada e vínculo de paciente/profissional/atendimento | Aprovado |
| Prontuário · finalização, adendo, futuro, edição e concorrência | SQL de final imutável, rejeição de edição, conflito de versões, autorização de adendo e recusa de documento para atendimento futuro | Aprovado |
| Odontograma · permanente, decídua, mista, superfície, histórico e teclado | Roteiro Chromium e regressão FDI SQL. [Escopo e aceite](V25-ODONTOGRAMA.md) | Aprovado tecnicamente |
| Odontograma · anatomia e toque físico | Geometria esquemática implementada. Aprovação de anatomia e validação em dispositivo físico dependem de profissional e equipamento | Não executado |
| Documentos · receita comum, atestado, comparecimento, A4, extração, impressão e marca por página | PDF multipágina, texto, identificação e lugar de assinatura, duração natural e retorno de impressão testados em Chromium/HTTP | Aprovado tecnicamente |
| Documentos · autorização, versões, cancelamento, substituição e Portal | SQL clínico e Portal, PDFs deny/acesso próprio e cache privado. Roteiro Chromium e teste entre duas clínicas | Aprovado tecnicamente |
| Documentos · credencial profissional, orientação independente, controle especial e assinatura jurídica | Orientação complementar dentro da receita. CRO/UF sem cadastro oficial validado. Controle especial e assinatura real dependem de aprovação | Bloqueado |
| Planos e orçamentos · versão, aprovação total/parcial, recusa, expiração, substituição e valores históricos | SQL encadeado V16/V17 com itens e valores de revisão, concorrência e proteção de histórico | Aprovado |
| Financeiro · conversão, não duplicidade, parcelas, conta a pagar, pagamentos parciais, descontos, acréscimos e cancelamentos | SQL Finance com recuperação, idempotência, concorrência e segregação. [Referências em centavos](V25-INTEGRIDADE-FINANCEIRA.md) | Aprovado |
| Financeiro · taxa, repasse, estorno, abertura, transferências e imutabilidade | Um repasse líquido por evento e estorno integral. Pagamento parcial e conciliação de divergência cobertos. Juros com regras próprias e histórico volumoso não exercitados | Parcial |
| Financeiro · repasses múltiplos, chargeback e estorno parcial por evento | Cenários sem política contábil e contrato transacional homologado | Bloqueado |
| Controller · contas, centros, classificação, caixa e competência, metas e histórico | SQL com DRE independente, saldos, metas e histórico. Exclui saldo de abertura e transferências do resultado | Aprovado |
| Controller · conciliação, CSV/OFX, diferenças e desconciliação | SQL cobre agrupamento, divergência, idempotência e concorrência. Formatos no roteiro Chromium. Limites máximos de importação sem ensaio de volume | Parcial |
| Controller · fechamento, reabertura e retroatividade | SQL encerra após saldo conferido, recusa retroatividade e concede reabertura por papel | Aprovado |
| Controller · reconhecimento parcial e custos indiretos | Reconhecimento por título e custos diretos disponíveis. Alocação parcial de serviço e margem integral por tratamento dependem de regras | Bloqueado |
| Inventory · unidades, custo médio, compras, desconto, frete, recebimento parcial e DRE | SQL confere milésimos, rateio em centavos, pagamentos e ausência de dupla contribuição na competência | Aprovado |
| Inventory · vencimento, bloqueio, FEFO, estoque negativo e concorrência | SQL exige confirmação e lote apto, aceita apenas uma baixa concorrente e preserva trilha de valor | Aprovado |
| Inventory · inventário, perdas, descarte, devolução de consumo e compensações | SQL confirma custos de perda, retorno de consumo, aprovação de contagem e períodos fechados. Devolução com título vinculado tem restrições, cenários fiscais seguem pendentes | Parcial |
| Inventory · saldo inicial zero e custo sem base | SQL recusa ajuste positivo sem valor de referência e comprova a saída segura pela entrada documentada, sem lançamentos artificiais | Aprovado |
| Lab · Ordem, preço, recebimento, conferência, retrabalho, garantia e instalação | SQL com divergência, custos históricos, escopo e instalação por profissional. A transição de recebimento não realiza procedimento clínico | Aprovado tecnicamente |
| Lab · custo, vínculo com prontuário/estoque, obrigação financeira e DRE | SQL diferencia custo, obrigação e caixa, preserva vínculos e recusa duplicidade por idempotência e regra de negócio | Aprovado |
| Lab · frete, tributos, reemissão, devolução após pagamento e estornos após reconhecimento | Decisões fiscais/operacionais e integrações externas em aberto. Storage clínico e compartilhamento externo seguem bloqueados | Bloqueado |
| BI financeiro e custos de estoque/Lab · regime, resultado, margem, inadimplência, ticket, metas, aprovado e recebido | SQL V22 com cenários de referência para caixa, competência, centros, orçamento, ticket, exportação e informação indisponível por escopo | Aprovado tecnicamente |
| BI recepção · atendimento concluído | SQL V22 com reserva confirmada e jornada finalizada, detalhamento por profissional, espera, duração e contagem. Migration `20261210000500` preservada | Aprovado |
| Isolamento, perfis, MFA, AAL2, RLS, produção e catálogo | Reteste bidirecional HTTP/Chromium e fechamento local. [Relatório](V25-4-RELATORIO.md) | Aprovado tecnicamente |
| Jornada integrada de 23 etapas | V25.3 aprovada. A repetição na V25.4 parou na falta de vaga elegível no mesmo dia. Agendamento HTTP, módulos alterados e BI foram retestados separadamente | Parcial |
| Aceite odontológico, contábil ou jurídico e ensaio de históricos volumosos | Nenhum parecer humano e nenhuma rodada de volume nesta etapa | Não executado |

Casos de fronteira não suportados devem ser encaminhados ao responsável antes de ampliar as operações. [Roteiro clínico](V25-ACEITE-CLINICO.md) · [Roteiro contábil](V25-ACEITE-CONTABIL.md)
