# V25.3 — Jornada integrada persistente

A rodada final de `node scripts/test-v25-integrated-journey.mjs` na clínica fictícia A completou as 23 etapas. A amostra permanece exclusivamente no banco descartável. Identificadores, credenciais e logs brutos não fazem parte do repositório. [Reprodução](V25-TESTES.md)

| Nº | Pré-condição e papel | Operação e resultado esperado | Observado |
| --- | --- | --- | --- |
| 01 | Anônimo, Chromium | Abrir a Home | HTTP 200 e título renderizado |
| 02 | Vaga válida e aviso de teste | Enviar solicitação pelo HTTP público | Protocolo recuperou o ID da consulta, a linhagem, o paciente e o profissional |
| 03 | Proprietário com Central e CRM | Localizar a mesma solicitação e criar oportunidade vinculada | Central e caixa de entrada CRM retornaram a mesma linhagem |
| 04 | Proprietário com Agenda | Confirmar a consulta preservando a versão | RPC confirmou a linhagem |
| 05 | Proprietário com leitura de pacientes | Abrir cadastro a partir do vínculo original | Perfil retornou o mesmo ID do paciente |
| 06 | Recepção | Confirmar a chegada | RPC persistiu check-in |
| 07 | Dentista da consulta | Iniciar atendimento | RPC persistiu início |
| 08 | Dentista, paciente vinculado | Salvar anamnese e evolução | Ambos foram gravados no mesmo paciente, com evolução vinculada à consulta |
| 09 | Dentista e procedimento de catálogo | Planejar dente e importar de forma confirmada | Plano manteve a evolução original e a superfície oclusal do dente 16 |
| 10 | Dentista e Recepção | Finalizar evolução e jornada | Finalização, término e saída persistidos |
| 11 | Dentista com documentos | Finalizar atestado de teste | Documento vinculado ao paciente, atendimento e evolução originais |
| 12 | Proprietário com concessão comercial | Criar e apresentar proposta do plano | Versão em apresentação persistida |
| 13 | Proprietário com decisão comercial | Registrar aceite fictício | Aprovação gravada para os itens de origem |
| 14 | Financeiro | Converter versão aprovada em título | Título gerado a partir do ID e versão da proposta |
| 15 | Financeiro, parcela válida | Registrar recebimento e conferir saldo | Valor recebido igual ao da parcela de entrada |
| 16 | Proprietário, Recepção e Dentista | Comprar, receber lote e consumir na ordem | A ordem retornou o mesmo identificador da movimentação de estoque |
| 17 | Dentista e operação laboratorial | Registrar prova, recebimento, inspeção e instalação | Ordem ficou instalada no atendimento vinculado |
| 18 | Financeiro e Controller | Lançar título, reconhecer custo e refletir em competência | Valor do custo igual ao título ligado à ordem. DRE por competência contém custo direto |
| 19 | Proprietário com CRM | Registrar acompanhamento de relacionamento na oportunidade do site | Acompanhamento e contato gravados na oportunidade original |
| 20 | Proprietário, Dentista e convite | Publicar proposta e atestado para o perfil vinculado | Publicações aceitas com os IDs derivados da cadeia |
| 21 | Paciente com MFA real | Resgatar convite e consultar perfil, publicações e pagamentos | Perfil retornou o paciente original, o documento, a proposta aprovada e o pagamento do título vinculado |
| 22 | Proprietário com BI | Conferir os concluídos no dia para o profissional da cadeia | Consulta com término na Recepção incluída. O total coincidiu com SQL independente |
| 23 | Proprietário com Copilot local | Consultar custo no período | HTTP 200, resposta concluída com fonte `financial.cost` e confirmação da trilha nos objetos de origem |

O roteiro usa a data local da clínica e sessões de teste com MFA real. Uma janela e um vínculo de serviço temporários reservam a fixture de consulta para o profissional fictício desta execução. Ambos são removidos após o envio. Execute com antecedência suficiente para a janela de agendamento público do mesmo dia. A progressão laboratorial ocorreu no mesmo dia, com início de atendimento registrado. Operação em múltiplos dias, revisão especializada de valores e entrega externa ficaram fora desta execução.

A primeira tentativa de follow-up usava tarefa para orçamento pendente após a aceitação. O CRM recusou a operação conforme a regra. O reteste registrou tarefa de relacionamento e preservou o vínculo. Na conferência financeira, o custo laboratorial foi verificado na relação entre ordem, tabela de custos e título. O reconhecimento comum da DRE não substitui essa origem.
