# V25 · Suporte e manutenção

Procedimento operacional proposto para instalações independentes. Prazos contratuais, plantão, limites de atuação e preços precisam de aprovação após o teste da infraestrutura e o cálculo de capacidade.

| Etapa | Atividade | Registro de saída |
| --- | --- | --- |
| Onboarding | Conferir responsável, clínica, região, inventário, domínio, papéis e autorização de importação. Aprovar marca e textos oficiais. Configurar MFA e orientar a clínica sobre recuperação. | Escopo, aceite do ambiente fictício e contatos responsáveis. |
| Treinamento inicial | Ensaiar agenda e recepção, prontuário e documentos, financeiro e Portal por perfil, com dados fictícios. Registrar os limites do Copilot e dos itens futuros. | Presença, exercícios e pontos em aberto por papel. |
| Recebimento de chamado | Registrar instalação, módulo, horário, impacto, recorrência, versão, estado anterior e meio de retorno autorizado. Use capturas sanitizadas com autorização. | Protocolo, prioridade e responsável. |
| Triagem técnica | Reproduzir na instalação fictícia, cruzar versão e permissões e verificar disponibilidade, RLS, logs técnicos, erros e integridade. Priorizar separação de eventual falha de segurança. | Evidência, hipótese, decisão de escalonar e comunicação autorizada. |
| Manutenção preventiva | Rever uso, quotas, disco, backup, acesso administrativo, MFA, certificados e eventos de auditoria. Verificar idade da cópia externa e testar restauração na periodicidade contratual. | Relatório do ciclo, vencimentos, capacidade e histórico de restauração. |
| Atualizações | Classificar impacto, ensaiar a versão em uma clínica fictícia e verificar compatibilidade de dados. Publicar checkpoints, atualizar em grupos pequenos e conservar plano de recuperação. | Versão por clínica, janela, smoke test e decisão de rollback quando aplicável. |
| Incidente | Isolar apenas o componente e a clínica afetados quando possível. Preservar evidência, revogar credenciais comprometidas, informar responsáveis e acionar tratamento jurídico e de privacidade conforme política aprovada. | Linha do tempo, responsável, impacto, decisão e revisão posterior. |
| Recuperação | Use cópia íntegra e cifrada, banco separado e comparação. Revogue sessões, rotacione segredos, exija MFA novo e observe RPO/RTO antes de reabrir. | Resultado dos testes, dados posteriores ao snapshot e autorização de retorno. |
| Acompanhamento | Revise adoção por papel, chamados recorrentes, capacidade, custos, atualizações e pendências. Confirme a continuidade ou o encerramento do serviço. | Revisão periódica, ações e responsáveis. |

| Prioridade proposta | Critério | Encaminhamento |
| --- | --- | --- |
| P1 · crítica | Indício de vazamento, perda de integridade, indisponibilidade ampla ou impossibilidade de recuperar dados | Escalonamento imediato para segurança e operação. Contenção e preservação de evidências. |
| P2 · alta | Fluxo essencial parado em uma clínica, sem alternativa operacional validada | Diagnóstico prioritário da instalação e comunicação com o responsável. |
| P3 · normal | Defeito com alternativa temporária ou dúvida de uso | Fila de suporte, prazo alinhado e validação da correção. |
| P4 · melhoria | Sugestão, treinamento adicional ou alteração de escopo | Avaliação de custo, autorização e planejamento de versão. |

Exporte somente o necessário para reprodução. Registre o encerramento, a evidência da correção e a confirmação da clínica. [Implantação e rollback](V25-IMPLANTACAO-COMERCIAL.md) · [Homologação por papel](V25-HOMOLOGACAO-HUMANA.md)
