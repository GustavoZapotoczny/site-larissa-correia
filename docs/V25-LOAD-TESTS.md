# V25.5 · Matriz de carga

O gerador usa somente clínicas descartáveis V25.5, com chaves distintas. As massas cumulativas usam UUIDs válidos, consultas sem colisão, jornadas da Recepção, documentos versionados, títulos, parcelas, baixas, compras, laboratório, CRM e auditoria. As pequenas diferenças entre a meta e os totais incluem o seed e as fixtures de isolamento. Os dados de carga vieram de [performance-fixtures.sql](../scripts/v25/performance-fixtures.sql). As operações de negócio e concorrência usam os caminhos normais de teste.

| Clínica | Pacientes | Profissionais | Consultas | Movimentos financeiros | Prontuários | PDFs cadastrados | Mov. estoque | Lab | CRM | Banco |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Pequena | 1.004 | 4 | 5.002 | 10.000 | 201 | 201 | 500 | 201 | 201 | 35,9 MB |
| Média | 5.004 | 11 | 30.002 | 60.000 | 1.001 | 1.001 | 2.500 | 1.001 | 1.001 | 116,2 MB |
| Grande | 20.004 | 31 | 150.002 | 300.000 | 4.001 | 4.001 | 10.000 | 4.001 | 4.001 | 492,8 MB |

## Incidência por módulo

| Módulo | Carga e evidência de integridade | Resultado |
| --- | --- | --- |
| Site, Catálogo e Agendamento | Navegação pública, catálogo e disponibilidade. Jornada de 23 etapas, capacidade e disputa exercitadas nas suítes. | Aprovado localmente |
| Agenda e Recepção | API de sete dias e página de Recepção. SQL verifica reenvio, contenção, encaixes, jornada, verificação de autoria e cronologia. | Aprovado localmente |
| Patients, Clínica e odontograma | Pesquisa, prontuário com seção de odontograma, PDF e regressão SQL clínica. Interações no desenho reutilizam o Chromium da V25.4. | Parcial |
| Orçamentos | Lista e regressão SQL da aprovação, conversão concorrente, idempotência e centavos. Jornada reexecutada. | Aprovado localmente |
| Finance e Controller | Listas, caixa, DRE e extrato. Regressões de baixa, estorno integral, conciliação, divergência, fechamento e reabertura. | Parcial |
| CSV e OFX | 495 linhas por formato e 49.995 centavos. Duas importações da mesma chave retornaram 200. Chave nova para a mesma importação recebeu 409. Arquivo de 501 linhas recusado pelo parser. | Aprovado |
| Estoque e Lab | Movimentações e ordens paginadas. SQL de consumo concorrente, custo inicial, compras, recebimento, períodos, instalação e DRE sem dupla incidência. | Aprovado localmente |
| CRM | Lista em histórico sintético. Integração com a mesma origem de captação na jornada e relatório BI. | Aprovado localmente |
| BI e Copilot | Indicadores de operação, histórico autorizado e reserva de orçamento do adaptador testada no SQL. A ordem de conclusão da Recepção usa a migration V25.3. | Aprovado localmente |
| Portal | Leitura com MFA, sessões próprias, escritas e idempotência no SQL, publicação e comprovantes na jornada. | Aprovado localmente |
| 100 trabalhadores e sessão nova por trabalhador | Não executado após os limites de p95. Sessões compartilhadas por papel no ensaio misto. | Não executado |
| Tráfego misto de escrita prolongado | Concorrência exercitada por regressões específicas, em bancos isolados. Carga geral combinou principalmente leituras. | Parcial |

As faixas foram 1, 5, 10, 15, 25 e 50 trabalhadores, com corte por p95 acima de 3.500 ms, erros acima de 10%, disco abaixo de 5 GiB ou memória disponível abaixo de 2 GiB. O timeout do cliente é 8 s. A base grande interrompeu a progressão a 25 na linha inicial. Após o ajuste, passou por 15 e 25 sem erros e ultrapassou o limite em 50, com p95 de 6.353 ms e sem 503 na amostra. Os testes mantiveram perfis e AAL2 e usaram dados fictícios. [Métricas e condição de execução](V25-PERFORMANCE.md)

## Reprodução

1. Provisione A e B com `ICON_CLINIC_ROUND=v255` e rode [test-clinic-isolation.mjs](../scripts/test-clinic-isolation.mjs). Isso cria a massa mínima por módulo e os papéis de teste. Preserve arquivos privados.
2. Execute [performance-fixtures.sql](../scripts/v25/performance-fixtures.sql) via `psql -v ON_ERROR_STOP=1` somente no contêiner A ou B da V25.5, informando `clinic` e `actor` a partir do provisionamento privado, além de `patients`, `staff`, `visits` e `posts`. Use a mesma data local em cada escalada. O gerador protege a versão clínica e usa intervalos não coincidentes por tier.
3. Execute `node scripts/v25/performance.mjs "$clinic_b" small`, depois `medium` e `large`. O modo `peer` aceita a outra clínica como terceiro argumento. O modo `import` executa o teste de fronteira. Guarde o JSON localmente e registre os percentis e resultados na documentação.
4. Reexecute demandas de escrita concorrente no runner SQL com `ICON_SQL_TEST_CONTAINER` apontado para a clínica descartável. O runner cria e remove somente bancos efêmeros próprios. Use `--with-history` nas suítes Finance, Recepção, Estoque, Lab, Controller, Portal, Intelligence e BI.
