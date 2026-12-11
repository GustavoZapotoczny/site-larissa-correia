# V25.5 · Capacidade e escala comercial

Cinco CPUs visíveis, com quota efetiva de quatro; carga e bancos dividiram o mesmo host, com limite de 32 GiB. Uma faixa de usuários virtuais representou concorrência **dentro de uma clínica**. Os trabalhadores virtuais compartilharam sessões de demonstração por papel. O ensaio independente A/B verificou identidade, processos, bancos, chaves e portas. Compartilhar CPU, memória, disco e daemon Docker mantém risco de interferência física.

Na execução de pequena e média massa, 50 trabalhadores ultrapassaram o limite de 3,5 s no p95. As rodadas foram curtas e incluem consultas, PDFs e páginas do modo de desenvolvimento. Elas não homologam volume de tráfego, saturação sustentada ou SLO comercial. [Métricas](V25-PERFORMANCE.md) · [Carga](V25-LOAD-TESTS.md)

| Clínicas | Hipótese de planejamento | Confirmação necessária |
| --- | --- | --- |
| 1 | Uma instalação por clínica com banco, Auth, aplicação, chave e backup próprios. Ensaiar em classe inicial de 4 vCPU e 8 GiB dedicados ou equivalente isolado. | Rodada sustentada, IOPS, TLS, percentis, provisionamento, backup externo e operação humana. |
| 5 | Cinco instalações independentes. Ensaiar em dois domínios físicos e medir competição, sem assumir 5× a carga de uma clínica nem recursos reservados a todos ao mesmo tempo. | Pico simultâneo de dois perfis, testes de isolamento físico e restore de uma instalação com as demais ativas. |
| 10 | Provar capacidade de provisionamento e coleta de métricas por instalação. Planejar pools de infraestrutura com quotas e armazenamento por clínica. | Medir picos correlacionados e medir fila e throughput de backup simultâneo. |
| 25 | Reavaliar uso de banda de backups, reserva de crescimento e tempo de onboarding com operadores e alertas dedicados. | Limites operacionais, restauração em infraestrutura externa, falha de um domínio e fila de atendimentos. |
| 50 | Capacidade depende de distribuição de tamanho das clínicas, horários e operações. Dimensionar em lotes apenas após calibração do piloto. | Revisão independente de disponibilidade, custos, capacidade e autosserviço seguro de recuperação. |
| 100 | Hipótese exploratória. Ausência de medições para este número. | Rodadas multi-host, perfil de tráfego real aprovado, recuperação concorrente e resposta operacional demonstradas. |

As faixas são hipóteses de planejamento. Orçamento final precisa incluir CPU de pico, RAM por serviço, armazenamento útil, crescimento de WAL, IOPS de restore, rede para cópias cifradas e margem de falhas. Os resultados locais não justificam extrapolação linear por quantidade de clientes.
