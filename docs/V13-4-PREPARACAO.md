# Preparação para a V13.4

A próxima etapa integra a Agenda Pro à infraestrutura transacional V12, sob revisão do proprietário. A V13.3 deixa a grade Dia/Semana/Mês, intervalo de 15/30/60 min, filtros, cartões por duração, suporte a múltiplas colunas por profissional, estados e painel lateral. A interface recebe `AgendaPreview` com origem explícita e um contrato de evento datado. O adaptador demonstra projeções filtradas de acordo com o escopo; suas regras não governam disponibilidade.

Na integração, defina um contrato de leitura administrativa que retorne a janela temporal consultada, a capacidade e a consulta autorizada por profissional. Mantenha UTC em trânsito e converta para São Paulo na visualização. Para criar, cancelar, bloquear ou remarcar, use os procedimentos internos e a trava comum da V12 após conferir o perfil da sessão, MFA e permissão de operação. Revise os limites e a retenção com a clínica.

Valide horário de longa duração, bloqueios e liberação, sobreposição, conflito durante arrastar-e-soltar, remarcação confirmada, concorrência, auditoria, recuperação de erro e autorização horizontal. Substitua a ação demonstrativa quando o contrato persistido estiver disponível. Exija confirmação visual para operações de escrita e preserve os dados em caso de conflito.

## Aceitação da remarcação por arrastar

Usar a grade e o painel atuais do Agenda Pro. O médico ou atendente autorizado seleciona um evento e propõe outra data, hora ou profissional permitidos. A interface deve aceitar mouse e toque e oferecer um formulário equivalente navegável por teclado. A confirmação exibe origem, destino e duração; ao cancelar ou quando houver falha, o horário original continua reservado. O servidor valida vínculo, permissão, disponibilidade, pausas, bloqueios e idempotência. Aplicar a operação transacional V12 e conciliar em caso de disputa de horário, falha de rede ou sessão inválida. Testar com dois operadores, conflito e repetição, perda de rede, teclado e retorno de foco. A V13.3.1 não movimenta nem grava eventos.
