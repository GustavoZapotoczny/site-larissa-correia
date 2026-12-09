# Compatibilidade e concorrência de encaixes

`booking.available_slots` calcula a oferta usando a mesma jornada, pausa, bloqueios, sobreposições, serviços ativos, preparo, finalização e antecedência da V12. A lista cruza essa oferta com período, dias, faixa e profissional. A faixa limita início e fim do serviço. Preparo e finalização continuam fiscalizados pela disponibilidade da agenda.

A ordem combina profissional preferencial compatível, prioridade administrativa decrescente, data de inclusão e desempates estáveis pelo identificador, hora e recurso. Uma entrada flexível aceita outro profissional ativo compatível. A prioridade administrativa vale apenas como ordenação, sem triagem clínica.

A confirmação usa a trava de calendário `(1212, 1)`, bloqueia a concessão do usuário, bloqueia a linha da entrada, valida versão e chama `booking.agenda_slot`. Com a vaga válida, cria uma reserva confirmada para o contato existente, associa o evento à entrada e registra histórico e recibo na mesma transação. Qualquer conflito reverte todo esse conjunto. A regra de exclusão GiST da V12 permanece ativa.
