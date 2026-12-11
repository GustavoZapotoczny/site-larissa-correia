# V25.5 · Desempenho e estabilidade

## Ambiente e método

Codex Cloud em host compartilhado, quota de 4 vCPU (5 visíveis), 32 GiB por cgroup, sem swap. Disco de 63 GiB, 44 GiB livres no início. Docker local com rede isolada e 64 MiB de memória compartilhada por contêiner Postgres. Node 24.22.3, Next 15.5.29, CLI Supabase 3.5.0 e PostgreSQL 17.12. O ensaio usou versões instaladas e dados fictícios. Os trabalhadores usam sessões autorizadas por papel, sem baixar controles de segurança.

Build controlada em 42,14 s. Amostra HTTP dessa build com produção fechada: 20 requisições, p50/p95/p99 de 16,1/85,3/222,0 ms, 32,76 req/s, resposta média de 26,6 kB. Os 404 e 503 intencionais foram os esperados; 10 respostas públicas foram 200. A primeira compilação em desenvolvimento e abertura de A levou 7,5 s até o Next pronto. B relatou 1,96 s para inicialização do servidor. A primeira ronda de APIs privadas sem o cookie de refresh foi inválida para comparar latência autenticada e foi excluída das faixas. Sequências aquecidas e mistura autorizada ficaram no modo de desenvolvimento, com custo de autenticação, chamadas SQL, HTTP e transferência de resposta.

## Carga mista inicial · 27 migrations

Cada célula de latência usa milissegundos. P99 com amostras curtas é descritivo. Faixas não executadas foram cortadas pelo limite de interrupção.

| Massa | VUs | N | p50 | p95 | p99 | req/s | Erros técnicos | Bytes médios | Resultado |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | --- |
| Pequena | 1 | 40 | 159.3 | 1459.2 | 7661.8 | 1.67 | 0 | 42213 | Aprovado na amostra |
| Pequena | 5 | 40 | 229.6 | 435.2 | 495.4 | 19.6 | 0 | 42209 | Aprovado na amostra |
| Pequena | 10 | 40 | 382 | 796.2 | 901.9 | 22.17 | 0 | 42242 | Aprovado na amostra |
| Pequena | 15 | 40 | 519.9 | 1337.8 | 1345.3 | 20.85 | 0 | 42242 | Aprovado na amostra |
| Pequena | 25 | 50 | 878.9 | 1920.3 | 1995.7 | 22.53 | 0 | 49918 | Aprovado na amostra |
| Pequena | 50 | 100 | 1969.6 | 4554.8 | 4808.8 | 20.71 | 0 | 42236 | Reprovado no limite |
| Média | 1 | 40 | 87.1 | 375.9 | 561.8 | 7.77 | 0 | 42752 | Aprovado na amostra |
| Média | 5 | 40 | 394.7 | 3473.1 | 3574.7 | 6.09 | 0 | 42768 | Aprovado na amostra |
| Média | 10 | 40 | 464.9 | 1029.2 | 1255.9 | 16.11 | 0 | 42784 | Aprovado na amostra |
| Média | 15 | 40 | 714 | 1918.9 | 2001.5 | 15.07 | 0 | 42751 | Aprovado na amostra |
| Média | 25 | 50 | 1365.3 | 3127.2 | 3227.2 | 13.86 | 0 | 50383 | Aprovado na amostra |
| Média | 50 | 100 | 2387.1 | 4972.2 | 5250.6 | 17.51 | 0 | 42777 | Reprovado no limite |
| Grande | 1 | 40 | 109.1 | 890.9 | 2766.3 | 3.48 | 0 | 42952 | Aprovado na amostra |
| Grande | 5 | 40 | 240.4 | 564 | 2516 | 13 | 1 | 42852 | Parcial |
| Grande | 10 | 40 | 548.1 | 1106 | 3634.6 | 10.51 | 1 | 42868 | Parcial |
| Grande | 15 | 40 | 732.3 | 1641.6 | 3149.8 | 12.69 | 1 | 42868 | Parcial |
| Grande | 25 | 50 | 1836.1 | 3805.2 | 4010.8 | 11.93 | 1 | 50555 | Reprovado no limite |

O p95 passou de 3.500 ms em 50 VUs nas massas pequena e média, e em 25 VUs na massa grande. A massa grande inicial apresentou um HTTP 503 no Caixa em cada faixa de 5–25 VUs. Em 15 VUs a página clínica, Recepção e Home ficaram entre as rotas mais lentas na amostra inicial. A Agenda retornou cerca de 518 kB por resposta em 15 VUs, a qual merece medição em distribuição real de horários antes de ajustar a API.

## SQL e recursos

Com dados carregados, EXPLAIN ANALYZE somente em leituras descartáveis. A Agenda usou índice de início e processou o recorte em 0,217 ms; pesquisa textual teve varredura de 4,128 ms; recorte de movimentos usou índice por data e levou 1,355 ms. O plano do Caixa revelou **300.001** buscas laterais por parcela e levou 1.807,975 ms no extrato de compromissos. O plano de agregação conjunta dos movimentos levou 1.202,911 ms em diagnóstico equivalente. As durações são execuções SQL selecionadas, sem conversão em SLO.

PostgreSQL configurado com 100 conexões; amostras após os ensaios mostraram entre 2 e 22 conexões de clientes, dependendo da instalação e fase. Não foram registrados deadlocks em `pg_stat_database`. O snapshot de Docker em carga grande indicou aproximadamente 375% de CPU e 11,17 GiB de memória aparentes repetidos entre contêineres. Use esses números somente como sinal de atividade compartilhada, pois a visão do ambiente não separou o consumo por processo. O disco ficou com 33 GiB livres após o ensaio. O banco grande atingiu 492,8 MB.

## Competição física

Em outra clínica, 24 requisições públicas a 2 VUs tiveram p95 de 371,1 ms sozinhas e 2.893,9 ms durante a carga de 15 VUs de uma clínica vizinha, sem erro nas duas amostras públicas. O throughput observado caiu de 15,17 a 4,19 req/s. Isso indica competição pelo mesmo host, apesar de redes, bancos e identidades próprios.

## Otimização

A V25.5 troca no fluxo de caixa as buscas por parcela pela agregação em conjunto, preservando identificadores, filtros, compensações e autorização. O reteste intermediário encontrou erro PostgreSQL `53100` por falta de espaço em memória compartilhada; a configuração do RPC passa a desabilitar paralelismo só durante sua execução. A configuração global, as concessões e o limite de recursos do ensaio não mudaram. Seis respostas completas do Caixa, incluindo conta filtrada, página e períodos distintos, foram comparadas por hash antes e depois.

[Escopo e volumes](V25-LOAD-TESTS.md) · [Capacidade](V25-CAPACIDADE.md)

| Ensaio no banco grande | n | p50 (ms) | p95 (ms) | p99 (ms) | req/s | Erros |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| RPC Caixa original, 1 VU | 12 | 2.069,8 | 3.825,4 | 3.825,4 | 0,44 | 0 |
| RPC Caixa ajustado, 1 VU | 12 | 2.055,9 | 2.746,8 | 2.746,8 | 0,46 | 0 |
| RPC Caixa ajustado, 5 VUs | 12 | 3.453,4 | 4.889,6 | 4.889,6 | 1,16 | 0 |
| Carga mista ajustada, 15 VUs, com regressão concorrente no host | 40 | 1.847,1 | 4.436,1 | 6.261,8 | 5,6 | 0 |
| Carga mista ajustada, 15 VUs, após término da regressão | 40 | 1.112,4 | 3.330,6 | 4.216,5 | 6,99 | 0 |
| Carga mista ajustada, 25 VUs, após término da regressão | 50 | 1.133,8 | 2.454,1 | 3.434,3 | 12,34 | 0 |
| Carga mista ajustada, 50 VUs, após término da regressão | 100 | 2.530,4 | 6.353,4 | 6.964,4 | 12,07 | 0 |

O Caixa com 1 VU reduziu em 28% a cauda amostrada. A mediana quase não mudou. Os 503 recorrentes no Caixa grande não apareceram no reteste curto. A latência sob concorrência ainda excedeu o limite, e o cenário misto pós-ajuste também sofreu competição com outros processos. A carga mista avançou a 50 após os retestes sem concorrência externa de suites. O Caixa isolado com 5 VUs e a carga mista com 50 VUs estouraram o critério de p95.
