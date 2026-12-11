# V25.9 · Desempenho e disponibilidade do Caixa

A V25.8 permanece reprovada para uso comercial geral. Em 300 mil movimentos e 20 trabalhadores houve 121 solicitações, 20 respostas 200, 16 respostas 403, 74 respostas 503 e 11 timeouts. O p95 das respostas 200 foi de 12,62 s. A tentativa SQL da V25.8 foi descartada. [Evidência da V25.8](V25-8-RELATORIO.md#b--segurança-performance-e-recuperação)

## Linha de base e diagnóstico

- A V25.9 usou PostgreSQL 17.12, PostgREST 16.6 com pool 10 e aquisição em 10 s, Next.js 15.5.29 em desenvolvimento e quota compartilhada de 4 vCPU. A aplicação limita a espera por chamada de backend a 8 s e a sonda usa 13 s. A sonda Docker do Auth tentou acessar o proxy e recebeu HTTP 403. Pelo gateway local, os endpoints de saúde e configurações retornaram 200, e login, MFA e consulta autenticada passaram. A falha da sonda é distinta do estado funcional do Auth observado.
- Na massa fictícia de 60 mil movimentos, a agregação por parcela ordenou 60 mil linhas, usou merge externo de 2.472 kB com work_mem de 4 MB e levou 53,76 ms na consulta isolada. O filtro dos cartões pendentes leu 60 mil linhas e levou 5,85 ms nessa massa sem lançamentos de cartão pendentes. A folha da API continua paginada. O resumo ainda agrega o histórico necessário para calcular saldo acumulado e compromissos. [Recursos do PostgreSQL 17](https://www.postgresql.org/docs/17/runtime-config-resource.html)
- A rota Financeiro agrupava falha na leitura de autorização com recusa de acesso. Agora a indisponibilidade da verificação retorna HTTP 503. Falta de sessão retorna 401. AAL1, concessão insuficiente e origem inválida retornam 403. Limitação ou falha transitória do Auth é tratada como indisponibilidade. Uma instância com Auth deliberadamente inalcançável confirma o ramo 503. A origem de cada 403, 503 e timeout individual da V25.8 segue sem telemetria correlacionada.
- A sessão de leitura é verificada sem renovação a cada consulta. As cinco contas fictícias usam sessões AAL2 distintas. Ausência ou revogação de concessão segue sob controle do banco e do servidor. A maior concorrência medida é uma premissa de ensaio, antes de confirmar o porte real da clínica.

## Resultados

Amostras em uma clínica fictícia, na mesma base e com a mesma operação HTTP de Caixa. p95 em milissegundos até os cabeçalhos das respostas 200. O ensaio de paridade também lê os corpos completos. Duração corresponde à janela de emissão. A linha de base antecede a alteração da rota. As comparações não atribuem ao tratamento HTTP ganhos de latência.

| Movimento | Fase | Usuários | Janela | HTTP 200 / total | p95 |
| ---: | --- | ---: | ---: | ---: | ---: |
| 12.000 | Base | 1 | 20 s | 144 / 144 | 378 ms |
| 12.000 | Base | 3 | 20 s | 338 / 338 | 466 ms |
| 12.000 | Base | 5 | 20 s | 402 / 402 | 520 ms |
| 60.000 | Base | 1 | 30 s | 49 / 49 | 1674 ms |
| 60.000 | Base | 3 | 30 s | 168 / 168 | 951 ms |
| 60.000 | Base | 5 | 30 s | 194 / 194 | 1370 ms |
| 60.000 | Após correção | 1 | 45 s | 86 / 86 | 1725 ms |
| 60.000 | Após correção | 3 | 45 s | 174 / 174 | 2104 ms |
| 60.000 | Após correção | 5 | 45 s | 278 / 278 | 1491 ms |

As seis respostas completas coincidiram por SHA-256 nos filtros padrão, por período, por conta, na segunda página, no dia e em período sem dados. Os ensaios após a correção observaram 538 sucessos em 538 requisições e p95 máximo de 2,104 s. O resultado atende ao limite de latência nos recortes medidos. Essa amostra e duração são insuficientes para confirmar a meta de 99,9% para uso continuado. Conexões e sessões compartilham o mesmo host durante o ensaio.

A regressão SQL dirigida preservou idempotência, concorrência, centavos, conversões, compensações, estornos e trilhas de auditoria. Os planos e medições do porte privado não justificaram índice ou alteração de agregação nesta rodada. A massa de 300 mil e 20 usuários não foi repetida. O bloqueador comercial geral e a necessidade de ensaio na infraestrutura privada de destino permanecem registrados.
