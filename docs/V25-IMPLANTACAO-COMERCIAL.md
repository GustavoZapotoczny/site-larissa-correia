# V25 · Implantação comercial por clínica

A arquitetura recomendada usa uma base de código e um artefato imutável por versão, com instalações independentes por clínica. Aplicação, banco, Auth, chaves, sessões, redes, quotas, backups e trilhas pertencem à instalação. Operações administrativas e submissão pública seguem bloqueadas no build atual. A ativação comercial exige aprovação separada e ensaio na infraestrutura escolhida.

## Registro de provisionamento

Crie um registro por instalação e vincule a referência do contrato, operador responsável, responsável pela privacidade, UUID da clínica, ambiente, região, domínio, versão do artefato, SHA-256, versão da migration, referência ao cofre, política de backup e estado de aceite. O registro guarda referências do cofre. Valores de credenciais ficam no cofre. A personalização compreende logotipo, domínio, textos oficiais, dados de contato e aparência Quiet Luxury, com aprovação da clínica.

| Ordem | Procedimento reproduzível | Prova de saída |
| --- | --- | --- |
| 1 | Registre o UUID único e inventarie domínio e subdomínios previstos. Defina ambiente, fronteiras de rede e proteção da identidade. A clínica aprova marca, contato, CRO/UF e avisos. | Inventário por clínica e aprovação de dados institucionais. |
| 2 | Gere artefato a partir de commit remoto confirmado, com lint, TypeScript, build, hashes e registro de migrations. Guarde uma versão anterior recuperável e uma matriz de compatibilidade do esquema. | SHA-256, registro do pipeline e instruções de recuperação. |
| 3 | Provisione aplicação, Postgres e Auth independentes. Gere chaves de assinatura, senhas, HMAC e segredos internos exclusivos. Separe segredos de gateway, banco, Auth, REST e eventual integração. Valide rotação e revogação. | Referência do cofre, verificação de assinaturas distintas e RPC de identidade correspondente. |
| 4 | Vincule domínio e HTTPS no gateway autorizado. Exponha somente as portas intencionais no proxy. Restrinja Postgres, administração da infraestrutura e métricas a rede privada. Valide certificados, DNS, redirecionamentos, cache, cabeçalhos e política de egresso. | Aceite de TLS e origem, firewall e visibilidade externa previstos e registrados. |
| 5 | Aplique migrations incrementais sobre cópia fictícia primeiro. Depois provisionamento e migração precisam passar com dados fictícios em duas instalações. Crie titular inicial, MFA, papéis e concessões. Teste revogação e auditoria. | Catálogo de migrations, matriz de privilégios e ensaio bidirecional independente. |
| 6 | Defina quotas de CPU, memória, disco, conexões, tráfego e backups por instalação. Configure sondas de aplicação, Auth e banco, percentis, taxa de falhas, saturação, espaço, idade dos backups e auditoria central minimizada. | Alarmes exercitados, limites mensuráveis e plano de isolamento físico. |
| 7 | Configure backup cifrado e cópias versionadas em domínio de falha separado. Defina custodiante e rotação da chave, retenção, teste de restauração, metas de RPO/RTO e requisitos de PITR. | Restore com comparação, MFA novo, revogação de sessões, RPO/RTO observados e teste de outra clínica ativa. |
| 8 | Se houver autorização de importação, valide base legal, mapeamento, escopo, duplicidades, dados obrigatórios, saldo inicial e titularidade. Use amostra fictícia, lotes rastreáveis, pausa e recuperação antes de movimentar dados autorizados. | Aceites do dono, jurídico, clínico e contábil. Contagens, totais e plano de retorno. |
| 9 | Atualize por grupo piloto com janela comunicada. Compare integridade e métricas. Reponha o artefato anterior apenas se compatível com o esquema atual. Se houver incompatibilidade, execute a recuperação já homologada com decisão explícita sobre os dados gravados após o checkpoint. | Registro de mudança, rollback exercitado e estado de cada clínica. |
| 10 | No encerramento, valide responsável, revogue contas, sessões, chaves, acessos de suporte e integrações. Entregue exportação autorizada com inventário, integridade e transferência privada. Aplique guarda contratual e legal, descarte verificável e expiração de cópias. | Recibo de portabilidade, política e comprovante de revogação e descarte. |

A receita de homologação já exercitada usa `scripts/provision-clinic-local.mjs`, `scripts/test-clinic-isolation.mjs` e `scripts/v25/recovery.sh` em instalações descartáveis. A sequência comercial depende da abertura futura de configuração segura para domínios, cookies e serviços reais, com revisão independente e aprovação expressa. [Procedimento local](V25-MANUAL-DO-PROPRIETARIO.md) · [Provisionamento anterior](V25-PROVISIONAMENTO.md)

## Matriz de infraestrutura

O ensaio local da V25.5 observou p95 da clínica vizinha passar de 371 ms a 2.894 ms sob competição. O checkpoint B da V25.8 encontrou falhas e p95 acima do limite com o Caixa em 20 trabalhadores, mesmo com duas instalações separadas logicamente. As unidades abaixo descrevem decisões e experimentos de capacidade, sem estimativa linear de clientes por host.

| Clínicas | Estrutura a projetar | Ensaio obrigatório antes de oferecer |
| ---: | --- | --- |
| 1 | Instalação dedicada com recursos reservados, backup externo cifrado e monitoramento por componente. Classe inicial de laboratório de 4 vCPU e 8 GiB como hipótese. | Validar Caixa, Auth, IOPS e recuperação na classe escolhida, com TLS e uso sustentado. |
| 5 | Instalações independentes distribuídas em ao menos dois domínios de falha para o teste. Reservas de recursos conforme pico e tamanho da clínica. | Pico simultâneo entre grupos, restauração de uma instalação e resposta das demais. |
| 10 | Provisionamento automatizado com inventário, quotas, chaves e políticas de atualização por clínica. | Concorrência de backups e capacidade de disco, rotação e incidentes por instalação. |
| 25 | Centralização de monitoramento com separação de dados, operação escalonada e janela de manutenção por grupos pequenos. | Picos correlacionados, proteção de egresso e recuperação em infraestrutura externa. |
| 50 | Planejamento por faixas de carga e múltiplas fronteiras físicas, com disponibilidade e suporte medidos. | Saturação, incidentes de host, restauração concorrente, isolamento e custos com margem de capacidade. |
| 100 | Operação multi-host, plantão e controle de versão por instalação, com reservas de resposta e recuperação. | Teste sustentado representativo por faixa e revisão independente de capacidade, privacidade e operação. |

Armazenamento clínico, comunicações externas, pagamentos integrados e IA generativa permanecem indisponíveis para lançamento. A demonstração local do Copilot usa fontes autorizadas. [Capacidade anterior](V25-CAPACIDADE.md) · [Evidências V25.8](V25-8-RELATORIO.md)
