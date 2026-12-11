# Requisitos para uma futura integração externa do ICON Intelligence

A V25.7 mantém o adaptador determinístico local. Qualquer piloto externo depende de autorização expressa, análise de privacidade e aceite operacional por clínica. As etapas abaixo são requisitos propostos para esse piloto.

| Área | Condição antes da ativação |
| --- | --- |
| Finalidade e base legal | Limitar o recurso à explicação de indicadores gerenciais autorizados. Validar finalidade, base legal, transparência, direitos de titulares, acordos com operadores e suboperadores, incidentes e transferência internacional sob a LGPD. |
| Minimização | Selecionar no servidor apenas agregados necessários e uma intenção estruturada. Excluir texto livre, nomes, contatos, identificadores clínicos, documentos, imagens e coordenadas de prontuário. Aplicar supressão de grupos pequenos e teste de reidentificação por cruzamento de filtros. Considerar o dado pessoal enquanto persistir risco de identificação. |
| Retenção e localização | Levantar países e jurisdições de inferência, armazenamento, backups, telemetria e suporte. Exigir criptografia em trânsito, em repouso e exclusão verificável. Negociar ausência de treinamento com dados enviados, retenção mínima e prazos explícitos de purga, inclusive em backups e suboperadores. |
| Identidade e credenciais | Preservar AAL2, permissões e isolamento na origem. Manter chaves no cofre do servidor com escopo por clínica ou ambiente, acesso mínimo, rotação e revogação testada. Recusar o pedido externo diante de configuração ausente ou inválida. Restringir egresso ao destino e às portas aprovados. |
| Cotas e custos | Fixar limites por consulta, pessoa e clínica, incluindo concorrência, tokens de entrada e saída, tempo máximo e teto monetário. Reservar consumo atomicamente e reconciliar a fatura com o uso real. Impedir tentativas de repetição que ultrapassem o teto. |
| Telemetria | Registrar versão do adaptador e da política, identificador interno da requisição, clínica pseudonimizada, tokens, tempo, recusas, custo estimado e reconciliado. Restringir auditoria e retenção. Excluir prompts, respostas, detalhes pessoais e credenciais dos logs técnicos. |
| Interrupção segura | Manter chave de desativação por clínica e global, circuit breaker, cancelamento e retorno ao adaptador local sem nova transmissão em caso de erro, revogação, indisponibilidade ou orçamento excedido. Validar restauração e desligamento em ambiente fictício. |
| Integridade das respostas | Vincular afirmações a fatos autorizados, com origem, período, critério e distinção entre zero, ausência e indisponibilidade. Validar formato e referências no servidor. Rejeitar respostas com números, entidades ou conclusões sem suporte. Manter ausência de ferramentas de prescrição, diagnóstico, escrita e execução financeira. |
| Revisão humana | Exigir revisão do responsável para decisões clínicas, comerciais, financeiras ou comunicação a terceiros. Validar qualidade com dados fictícios, incluindo ambiguidades, desvios de escopo e falhas, e obter aprovação formal antes de ampliar o piloto. |

## Cenário de custo para planejamento

Premissas de exemplo por clínica e por mês, com valores em dólares americanos. São 1.000 consultas, com média de 2.000 tokens de entrada e 250 de saída por consulta. Com preços hipotéticos de US$ 2 por milhão de tokens de entrada e US$ 8 por milhão de saída, a entrada custaria US$ 4 e a saída US$ 2. A soma é US$ 6, ou US$ 7,50 com 25% de margem de planejamento.

O cenário exclui impostos, câmbio, infraestrutura, egresso, ferramentas, auditoria, suporte e retentativas. Calcular o teto com a tabela comercial, a janela de uso e a distribuição de consumo medida no piloto. O valor de consumo externo medido na V25.7 é zero, pois não houve integração externa.
