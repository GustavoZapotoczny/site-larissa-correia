# Privacidade e pendências de LGPD

A base de teste recebe somente nome fictício, telefone fictício, e-mail opcional e seleções do agendamento. O motivo é potencialmente sensível e permanece em tabela restrita. A V12 evita CPF, documentos, nascimento, endereço residencial, histórico clínico e imagens. As fotos do simulador continuam no dispositivo do visitante.

A solicitação registra a versão do aviso cuja leitura foi declarada. O checkbox de ciência começa desmarcado. A ciência não define a base legal definitiva. A clínica e sua assessoria precisam aprovar a versão publicada do aviso, a finalidade, o papel de cada operador, a base legal e o canal para titulares.

| Tema | Preparação técnica | Decisão pendente |
| --- | --- | --- |
| Identificação e titularidade | Contato mínimo, esquema privado, sem busca por telefone na API. | Como confirmar a identidade do solicitante e processar acesso, correção, oposição e exclusão. |
| Retenção | Configuração anulável de retenção de contatos. Chaves de teste duram 24 h. A purga interna remove chaves vencidas e contadores antigos sob execução autorizada. | Prazos, exceções jurídicas, expiração de pedidos e agendamento da rotina de manutenção. Os prazos fictícios não são política. |
| Anonimização | Função interna remove nome, telefone, e-mail e chaves associadas após o encerramento, com auditoria. | Tratar risco de reidentificação do motivo e do histórico. Validar se eliminação adicional é necessária e como aplicar a cópias de segurança. |
| Auditoria | Eventos de estado, auditoria de mutações administrativas e verificação de regra de acesso. | Política de auditoria de leitura, acesso aos logs e rotina de revisão. |
| Backups e restauração | Migrations e seed recompõem a base fictícia. | Retenção, criptografia, controle de acesso, recuperação e testes periódicos no ambiente futuro. |
| Incidentes | Segredos de servidor e falhas sanitizadas. Banco fora do alcance anônimo. | Responsáveis, detecção, processo de revogação, prazo e canal de comunicação aplicáveis. |
| Transporte e fornecedores | Loopback e ausência de provedores de mensagens na V12. | TLS, localização e contratos de operadores, segurança de fornecedores e política de rastreamento. |
| Marketing | Fora do processo de solicitação. | Se houver marketing futuro, separar propósito, opção, armazenamento e revogação. |

A V12 não trata dados reais. Use a rotina de reset local para limpar os dados fictícios depois de validar a entrega. Decisões legais dependem da clínica e de revisão especializada.
