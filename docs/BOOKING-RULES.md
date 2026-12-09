# Regras da agenda

O relógio do PostgreSQL governa antecedência, mês e horizonte. O calendário mostra os dias de São Paulo. O identificador de um horário é o instante UTC, sem referência ao profissional.

O cálculo combina serviço habilitado, profissionais ativos e vinculados, dia da semana, vigência, jornada e intervalos. A grade inicia na abertura de cada janela. O preparo, a consulta e a finalização precisam caber na mesma janela. O cálculo ignora janelas fora da antecedência ou do horizonte e subtrai feriados, folgas, bloqueios e ocupações. Horários iguais são agregados pela quantidade de profissionais aptos. Cada profissional tem capacidade unitária. Duas pessoas habilitadas podem oferecer duas vagas no mesmo horário.

A consulta do calendário serve para seleção. Na gravação, uma transação retoma a configuração e recalcula o horário, decide qual profissional está livre, cria o contato mínimo, o pedido, o evento inicial e a chave de idempotência. Todas as gravações da agenda usam a mesma trava consultiva transacional. A restrição GiST protege adicionalmente os intervalos de consulta, preparo e finalização. O isolamento previsto é o `READ COMMITTED` padrão do PostgREST. Operações futuras devem adquirir a trava antes de ler os candidatos, preservar a mesma ordem de travamento e passar por testes concorrentes.

## Estados

| Estado | Ocupa capacidade | Transições |
| --- | --- | --- |
| Solicitado | Sim | Confirmado, recusado, cancelado, expirado ou remarcado. |
| Confirmado | Sim | Cancelado, remarcado, concluído ou não compareceu. |
| Recusado, cancelado e expirado | Não | Final. |
| Remarcado | Não | Final. O novo registro inicia como solicitado. |
| Concluído e não compareceu | Não | Final. Só podem ser definidos após o término. |

A atualização registra evento e auditoria. As operações internas exigem identidade ativa, segundo fator e a permissão correspondente. A remarcação preserva o registro original e cria uma nova solicitação em transação única. Se qualquer gravação falhar, a ocupação anterior permanece. O visitante só pode registrar um pedido inicial. A expiração automática permanece desligada.

## Reenvio

A interface gera UUID v4 por tentativa e mantém a chave em memória enquanto os dados correspondentes permanecerem iguais. A API produz HMACs separados para chave e conteúdo. Durante a retenção, o mesmo conteúdo recupera o recibo original inclusive após perda da resposta. Conteúdo diferente com a mesma chave gera conflito. O recibo identifica o momento do registro, sem consulta da situação atual. Se o navegador perder a sessão, perde também a chave. Nem a chave nem o protocolo dão acesso público a dados de contato.

Quando outro visitante ocupar o horário, o formulário volta à etapa de horários, atualiza as opções e preserva o preenchimento. Uma falha de banco mantém o modo de testes explicitamente indisponível ou permite tentar novamente, conforme a etapa.

## Agenda Pro integrada

A administração compartilha a capacidade da V12. Solicitações e criações ocupam tempo imediatamente. Remarcações, cancelamentos e bloqueios afetam disponibilidade pela mesma base. Consulte [as regras administrativas](ADMIN-AGENDA-RULES.md).


## Atualização V13.5

A V13.5 deriva a etapa da jornada dos marcos efetivos. Conclusão e saída preservam a ocupação prevista. Encaixes são avaliados pela disponibilidade oficial e reservados transacionalmente mediante autorização. Consulte [estados](ADMIN-RECEPTION-STATES.md).
