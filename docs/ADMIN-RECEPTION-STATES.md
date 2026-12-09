# Estados e transições da jornada

| Situação visível | Ação | Regra |
| --- | --- | --- |
| Solicitado | Confirmar pela agenda ou central | Autorização existente. O protocolo continua vinculado à reserva |
| Confirmado | Registrar chegada | Mesmo dia de São Paulo. O servidor grava a hora |
| Confirmado | Registrar não comparecimento | Sem chegada, após 15 minutos do horário e após o fim do intervalo reservado |
| Na recepção | Iniciar atendimento | Chegada existente. O profissional deve estar livre de outro atendimento efetivo |
| Na recepção | Registrar saída sem atendimento | Exige motivo administrativo enumerado. A jornada fica sem início e sem término |
| Em atendimento | Concluir | Exige início anterior ou igual à hora efetiva de término |
| Concluído | Registrar saída | Preserva o término e grava a saída uma única vez |

A situação de reserva continua `confirmado` durante a chegada, atendimento, conclusão e saída, com a situação operacional derivada dos marcos persistidos. Cancelamento, falta e expiração continuam estados da reserva quando aplicáveis. Uma saída normal mantém o rótulo Concluído. Saída excepcional tem rótulo próprio, sem atendimento concluído.

O horário previsto e a ocupação do recurso permanecem reservados depois de uma conclusão ou saída antecipada. Atrasos aparecem em interface e indicadores. O tempo de espera usa chegada até início ou, sem início, chegada até saída ou até a hora de referência. O cálculo é limitado a valores não negativos.

A tolerância de 15 minutos é uma regra de teste. Correção manual de horários está pendente. Os marcos operacionais e o histórico permitem futura conferência autorizada da declaração de comparecimento.
