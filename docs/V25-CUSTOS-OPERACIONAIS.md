# V25 · Custos operacionais e viabilidade

Modelo de planejamento em reais, consultado em 11 de dezembro de 2026. A região de referência é São Paulo, Brasil. A localização e o preço efetivo de cada contratação exigem conferência de disponibilidade, câmbio, impostos e contrato. R$ 697 por mês e R$ 9.900 de implantação para as três primeiras clínicas. R$ 897 por mês e R$ 14.900 de implantação para as seguintes.

## Referência oficial em dólar americano

A documentação do Supabase lista compute Micro em US$ 0,01344/h, Small em US$ 0,0206/h e Medium em US$ 0,0822/h. Os exemplos para aproximadamente 730 h usam US$ 10, US$ 15 e US$ 60, respectivamente. O exemplo Pro é US$ 25 por organização, com US$ 10 mensais de crédito de compute por organização, aplicados ao total dos projetos. Compute é cobrado por hora e fica fora do teto de gastos. A tabela Pro/Team informa 8 GB de disco por projeto, 250 GB de egresso e 100 mil usuários ativos mensais incluídos em nível de organização, conforme as regras da tabela. Excedentes listados de US$ 0,125/GB de disco, US$ 0,09/GB de egresso e US$ 0,00325 por usuário ativo adicional. [Documentação oficial de compute](https://github.com/supabase/supabase/blob/master/apps/docs/content/guides/platform/manage-your-usage/compute.mdx) · [Documentação oficial de cobrança](https://github.com/supabase/supabase/blob/master/apps/docs/content/guides/platform/billing-on-supabase.mdx)

O acesso às tabelas comerciais diretas do Supabase, AWS Lightsail, Google Cloud e DigitalOcean foi barrado pelo proxy. A referência oficial acima é geral em USD, sem confirmação de preço específico da região, encargos ou cotação. O modelo abaixo estima infraestrutura independente autogerida. As capacidades e valores devem ser revisados antes de fechar contrato.

## Premissas mensais do modelo

| Item | R$ por clínica | Premissa |
| --- | ---: | --- |
| Hospedagem da aplicação | 110,00 | Instância dedicada ou reserva isolada de CPU e memória. |
| Banco e Auth | 180,00 | Estimativa autogerida com reserva de CPU e memória própria. |
| Armazenamento | 30,00 | Disco de dados e crescimento inicial, sem arquivos clínicos privados. |
| Backups | 45,00 | Cópia cifrada, tráfego e guarda básica. PITR e retenção longa a cotar. |
| Monitoramento | 25,00 | Sondas, métricas e logs técnicos minimizados. |
| Tráfego | 25,00 | Faixa inicial, sem mídia clínica externa. |
| Domínio | 6,00 | Rateio mensal de renovação. |
| Licenças adicionais | 0,00 | Premissa sem licenças pagas na oferta inicial. Revisar termos de distribuições e serviços. |
| **Custos diretos** | **421,00** | Soma por clínica do cenário. |
| Suporte | 110,00 | Provisão de atendimento, conforme franquia e contrato futuros. |
| Manutenção e atualizações | 65,00 | Atualização, monitoramento ativo e restauração de ensaio. |
| Reserva para incidentes | 35,00 | Provisão por clínica. |
| **Custo variável total** | **631,00** | Custos diretos e operação por clínica. |

O modelo acrescenta R$ 1.800/mês de despesas administrativas fixas e 8% da receita bruta como provisão de tributos. A taxa é hipótese de planejamento e exige revisão contábil. IA externa custa R$ 0 no cenário operacional e permanece desativada. Um piloto futuro tem orçamento e governança próprios. [Premissas para IA externa](V25-7-PROVEDOR-EXTERNO.md)

## Cenários em reais

Implantação inclui 25 horas de configuração, 6 de treinamento, 8 de migração e 4 de revisão operacional a R$ 120/h, mais R$ 350 administrativos. Total de R$ 5.510 por cliente. O resultado de implantação aplica o custo unitário e a provisão tributária de 8% à receita inicial, separadamente do mês recorrente.

| Clínicas | Receita mensal | Custos diretos | Despesas e tributos mensais | Resultado mensal estimado | Margem mensal | Mensalidade média para 15% | Receita de implantação | Resultado de implantação |
| ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 1 | 697,00 | 421,00 | 2.065,76 | -1.789,76 | -256,78% | 3.157,14 | 9.900,00 | 3.598,00 |
| 5 | 3.885,00 | 2.105,00 | 3.160,80 | -1.380,80 | -35,54% | 1.287,01 | 59.500,00 | 27.190,00 |
| 10 | 8.370,00 | 4.210,00 | 4.569,60 | -409,60 | -4,89% | 1.053,25 | 134.000,00 | 68.180,00 |
| 25 | 21.825,00 | 10.525,00 | 8.796,00 | 2.504,00 | 11,47% | 912,99 | 357.500,00 | 191.150,00 |
| 50 | 44.250,00 | 21.050,00 | 15.840,00 | 7.360,00 | 16,63% | 866,23 | 730.000,00 | 396.100,00 |
| 100 | 89.100,00 | 42.100,00 | 29.928,00 | 17.072,00 | 19,16% | 842,86 | 1.475.000,00 | 806.000,00 |

A mensalidade média sustentável para 15% usa (631 + 1.800 ÷ número de clínicas) ÷ (1 − 8% − 15%). O ponto de equilíbrio recorrente é **13 clínicas** na composição promocional informada. A implantação gera receita separada e o resultado recorrente estimado começa negativo nos primeiros cenários. O modelo mantém a despesa fixa constante para comparação. Contratações de suporte, plantões e infraestrutura em novos domínios de falha exigem recalcular os degraus de custo.

Com aumento de 25% dos custos diretos, o ponto de equilíbrio passa a **27 clínicas** com as mesmas ofertas. Como referência de serviço gerenciado, uma organização Pro separada por clínica com Medium somaria cerca de US$ 75/mês antes de demais itens, ou R$ 412,50 ao câmbio ilustrativo de R$ 5,50/US$. Esse custo substituindo os R$ 180 de banco e Auth torna a contribuição regular negativa frente à mensalidade de R$ 897, mesmo antes da despesa fixa. A escolha de fornecedor, os termos, a viabilidade e o dimensionamento exigem validação de destino. [Prontidão comercial](V25-COMMERCIAL-READINESS.md)
