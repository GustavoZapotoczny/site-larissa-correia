# Segurança da Agenda Pro

A execução administrativa continua restrita a Next.js em desenvolvimento com ambiente de teste e origens loopback autorizadas. A chamada HTTP exige AAL2, sessão válida e perfil autorizado. A função SQL reaplica o escopo consultando sessão e perfil persistidos. O Financeiro fica fora das leituras de agenda. O vínculo limita as operações dos profissionais autorizados.

As funções usam `SECURITY DEFINER` com caminho de busca explícito, autorização interna e concessões restritas a `authenticated`. As tabelas privadas e a nova tabela de idempotência continuam com RLS e sem acesso direto pelo gateway. O POST rejeita origem externa. A agenda exibe o nome fictício de referência. A resposta não fornece telefone, e-mail ou dados de prontuário. O protocolo público fica restrito ao fluxo correspondente.

A auditoria registra operação, ator, ID lógico, situação e origem do acionamento. As capturas destinadas à revisão ocultam identificadores internos de atendimento e sessão. Os testes usam contas e pacientes fictícios.
