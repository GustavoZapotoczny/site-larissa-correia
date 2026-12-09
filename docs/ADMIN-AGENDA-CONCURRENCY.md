# Concorrência e idempotência

A Agenda Pro reaproveita as transações de agendamento da V12 e o lock transacional que coordena disponibilidade entre site público e administração. A restrição de exclusão PostgreSQL impede sobreposição de reservas ativas. Criação de contato, reserva, resultado idempotente e auditoria completam na mesma transação. As operações administrativas com revisão antiga falham sem alterar o registro vigente.

A chave UUID é vinculada ao usuário e ao resumo do conteúdo. Uma repetição com a mesma chave e os mesmos dados retorna o resultado anterior. Reaproveitar a chave com dados diferentes gera conflito. O cliente conserva a chave após falha de comunicação enquanto o conteúdo permanece igual. Para a remarcação, falhar no destino preserva a consulta original e a revisão existente.

A leitura é sincronizada após gravação, no foco e a cada dez segundos. Sessões concorrentes podem ver a mesma proposta por alguns segundos. O PostgreSQL decide qual escrita pode completar.

Quando a revisão vence, o período e os filtros usados continuam selecionados. Feche o painel e reabra o atendimento atualizado para conferir o horário antes da próxima tentativa.

## V13.4.1

A leitura em abas visíveis ocorre a cada oito segundos. Uma consulta no navegador tem prazo de cinco segundos. Recuperar o foco substitui uma leitura pendente. Respostas antigas são descartadas ao trocar o período ou o escopo. A grade preserva a última leitura durante uma falha temporária.

O navegador conserva por aba somente a chave aleatória da tentativa, operação e horário de início. A recuperação consulta a chave pelo autor autenticado. A mesma trava que protege a escrita evita uma gravação atrasada após uma tentativa ter sido encerrada pelo servidor.
