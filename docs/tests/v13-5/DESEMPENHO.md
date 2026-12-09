# Comparação de bundles e volume sintético

Valores de First Load JS arredondados pelo próprio Next.js 15.5.29. Os dois builds usaram o mesmo cache de dependências local e os mesmos ativos.

| Rota | V13.4.1 | V13.5 |
| --- | ---: | ---: |
| Home | 165 kB | 165 kB |
| Agendamento público | 150 kB | 151 kB |
| Agenda Pro | 149 kB | 155 kB |
| Reception Pro | — | 151 kB |
| Central de Solicitações | — | 151 kB |
| Lista de espera | — | 149 kB |

No PostgreSQL descartável com histórico, o teste acrescentou 1.000 entradas sintéticas e conferiu dez leituras de 30 resultados. A mediana foi de 379 ms e a maior leitura foi de 632 ms, incluindo Docker e a abertura do processo psql. A rodada final com seed também mediu dez leituras, com mediana de 98 ms e máxima de 406 ms. A amostra local não representa latência de produção.

[Build base](BUILD-BASE.txt) · [Build final](BUILD-FINAL.txt) · [Teste com volume](RECEPTION-HISTORY-FINAL.txt)
