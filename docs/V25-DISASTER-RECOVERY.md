# V25.5 · Disaster Recovery

Os tempos abaixo são de ambiente local descartável. A aplicação e o banco histórico ficaram fora da injeção de falhas. Cada cronômetro inclui a recuperação observada da fase indicada.

| Cenário | Medida | Evidência | Resultado |
| --- | --- | --- | --- |
| Backup lógico consistente, cifrado | 1,57 s e 1.252.911 bytes | Dump do banco fictício B com verificação do manifesto | Aprovado localmente |
| Arquivo truncado | Recusado antes da criação do banco de destino | 100 bytes de ciphertext com manifesto original | Aprovado |
| Restauração em C | 1,61 s para o banco | Restore transacional e 105 impressões coincidentes após normalizar a ordem das ACLs | Aprovado localmente |
| Ativação em C | 1,66 s para troca do banco e reinício do Auth/REST | Banco inicial preservado. Conta recuperada, nova chave de assinatura, senha rotacionada, novo MFA e escrita idempotente verificados em seguida | Aprovado localmente |
| Perda temporária do banco de C | RTO de 2,06 s | API de serviços devolveu 503 em C, 200 na outra clínica em paralelo, 200 em C após retorno | Aprovado localmente |
| Interrupção do processo da aplicação em C | RTO de 7,33 s | Conexão indisponível após TERM. Primeira resposta 200 após reinício | Aprovado localmente |
| Perda lógica posterior ao snapshot | Janela de RPO ensaiada de 105 s e um registro | Marcador posterior ao backup permaneceu na origem e não apareceu em C | Aprovado para o cenário |
| Resposta perdida após commit | Reenvio devolveu o mesmo ID | HTTP autorizado pós-restore e consulta de recuperação da mesma chave | Aprovado |
| Interrupção do processo de backup/restore com dump grande e promoção automatizada | Sem ensaio de falha no meio da operação pesada | A recusa de pacote truncado testou o pré-restore. Failover físico e recuperação comercial continuam em aberto | Não executado |

RTO e RPO comerciais ainda precisam de metas acordadas e ensaios na infraestrutura de destino. O tempo total de recuperação inclui detecção, decisão, acesso a cópia externa, transferência, reconfiguração, validação e reabertura. Os tempos de restore e ativação locais são etapas isoladas.

## Política para avaliação antes da operação real

- Proposta inicial de backup integral diário, retenção de 14 pontos diários e oito semanais, com revisão jurídica e operacional do período. Backup diário sozinho pode deixar até 24 horas entre pontos recuperáveis. Para RPO menor, avaliar arquivamento WAL/PITR em infraestrutura compatível, com teste efetivo de replay e retenção.
- Mantenha cópia cifrada e imutável em outro domínio de falha. Guarde a chave separadamente, com custódia identificada, rotação e trilha de uso. Monitore ausência de backup, digest divergente, crescimento, idade do último restore validado, tempo de recuperação e falhas de log.
- Teste restauração por clínica trimestralmente e após mudanças relevantes de schema, Auth ou infraestrutura. Separe restauração dos arquivos privados, ainda desativados. Registre quem autorizou a reabertura e como foram revogadas as sessões anteriores.

[Procedimento de backup e restauração](V25-BACKUP-RESTORE.md)
