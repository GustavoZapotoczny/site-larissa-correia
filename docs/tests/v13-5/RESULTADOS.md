# Resultados automatizados

Execução em ambiente local com fixtures sintéticas. Horários registrados em São Paulo. As falhas intermediárias permanecem no pacote.

| Comando | Ambiente | Término | Duração | Resultado |
| --- | --- | --- | --- | --- |
| `npm run lint` | árvore final após correção da grade | 2026-12-07 14:23:17 -03 | 6 s | [Passou · 0](LINT-POS-CORRECAO.txt) |
| `npm run lint, npx tsc --noEmit, test:admin:config, test:booking:config, test:admin:refinement e test:admin:time` | Node local | 2026-12-07 14:14:09 -03 | 30 s | [Passou · 0](STATIC-FINAL.txt) |
| `npm run build na V13.4.1` | snapshot local | 2026-12-07 11:37:35 -03 | 45 s | [Passou · 0](BUILD-BASE.txt) |
| `npm run build` | produção local isolada | 2026-12-07 14:20:03 -03 | 37 s | [Passou · 0](BUILD-FINAL.txt) |
| `npx tsc --noEmit --incremental false` | fontes sanitizadas extraídas do ZIP | 2026-12-07 14:17:48 -03 | 6 s | [Passou · 0](ZIP-TYPES.txt) |
| `npm run booking:types` | Supabase CLI | 2026-12-07 11:44:53 -03 | 5 s | [Passou · 0](TIPOS.txt) |
| `supabase db lint --schema booking,booking_api --fail-on error` | Supabase local | 2026-12-07 11:44:58 -03 | 5 s | [Passou · 0](SQL-LINT.txt) |
| `npm run test:booking:db` | PostgreSQL descartável | 2026-12-07 11:39:09 -03 | 16 s | [Passou · 0](V12-SQL.txt) |
| `npm run test:booking:db -- --agenda` | PostgreSQL descartável | 2026-12-07 11:28:36 | — | [Passou · 0](BASE-SQL.txt) |
| `npm run test:booking:db -- --agenda --with-history` | PostgreSQL descartável com histórico | 2026-12-07 14:03:03 -03 | 13 s | [Passou · 0](AGENDA-HISTORY.txt) |
| `npm run test:booking:db -- --reception` | jornada, lista, concorrência | 2026-12-07 11:41:52 -03 | 19 s | [Passou · 0](RECEPTION-SQL.txt) |
| `npm run test:booking:db -- --reception --with-history` | histórico de agendamento | 2026-12-07 14:02:50 -03 | 37 s | [Passou · 0](RECEPTION-HISTORY.txt) |
| `npm run test:booking:db -- --reception` | disputa público × encaixe e volume | 2026-12-07 14:15:14 -03 | 68 s | [Passou · 0](RECEPTION-SQL-MORE.txt) |
| `npm run test:booking:db -- --reception` | disputas de encaixe, desvinculação e cancelamento concorrente | 2026-12-07 14:22:31 -03 | 27 s | [Passou · 0](RECEPTION-RACECHECK.txt) |
| `npm run test:booking:db -- --reception --with-history` | PostgreSQL descartável com solicitação preexistente e volume sintético | 2026-12-07 14:09:19 -03 | 59 s | [Passou · 0](RECEPTION-HISTORY-FINAL.txt) |
| `npm run test:booking:http` | desenvolvimento e produção local | 2026-12-07 11:42:23 -03 | 26 s | [Passou · 0](V12-HTTP.txt) |
| `npm run test:booking:browser` | Chromium, desenvolvimento, demo e produção | 2026-12-07 14:16:37 -03 | 151 s | [Passou · 0](V12-BROWSER-FINAL.txt) |
| `npm run test:booking:integrated-links` | Chromium, tratamentos e simulador | 2026-12-07 11:42:31 -03 | 34 s | [Passou · 0](LINKS.txt) |
| `npm run test:admin` | Chromium e axe-core | 2026-12-07 11:44:47 -03 | 170 s | [Passou · 0](ADMIN.txt) |
| `npm run test:admin:agenda` | Chromium e agenda integrada | 2026-12-07 14:10:37 -03 | 327 s | [Passou · 0](AGENDA-4.txt) |
| `npm run test:admin:dnd` | Chromium, arraste, teclado e toque emulado | 2026-12-07 14:16:11 -03 | 162 s | [Passou · 0](DND-5.txt) |
| `node scripts/test-agenda-stacking.mjs` | Chromium, cancelamento e reserva sobrepostos | 2026-12-07 14:20:24 -03 | 16 s | [Passou · 0](STACKING-FINAL.txt) |
| `npm run test:admin:integrated` | Chromium, regressão ponta a ponta da V13.4.1 | 2026-12-07 14:21:32 -03 | 149 s | [Passou · 0](V1341-BROWSER-FINAL.txt) |
| `npm run test:admin:reception` | Chromium, duas jornadas reais | 2026-12-07 11:46:29 -03 | 101 s | [Passou · 0](RECEPTION-BROWSER-3.txt) |
| `npm run test:admin:reception-surfaces` | Chromium, sete larguras, estados e perfis | 2026-12-07 14:14:38 -03 | 167 s | [Passou · 0](SURFACES-4.txt) |
| `npm run test:admin:requests` | Chromium, remarcação, cancelamento e indisponibilidade | 2026-12-07 14:06:31 -03 | 38 s | [Passou · 0](REQUESTS.txt) |
| `npm run test:admin:waiting` | Chromium, encaixe, conflito e recuperação | 2026-12-07 14:09:21 -03 | 147 s | [Passou · 0](WAITING-4.txt) |
| `npm run test:admin:reception -- --smoke, três execuções` | Chromium | 2026-12-07 14:15:16 -03 | 97 s | [Passou · 0](SMOKE.txt) |
| `Build com flags de teste e verificação HTTP` | produção local isolada | 2026-12-07 14:20:05 -03 | 2 s | [Passou · 0](PRODUCAO.txt) |
| `npm audit --json` | registro npm do ambiente | 2026-12-07 11:36:53 -03 | 3 s | [Sete alertas baixos · 1](AUDIT.txt) |
| `npm audit --omit=dev --json` | dependências de produção | 2026-12-07 14:13:30 -03 | 1 s | [Passou · 0](AUDIT-PROD.txt) |
| `redação de protocolos reconhecíveis` | capturas locais | 2026-12-07 14:16:15 -03 | 27 s | [Passou · 0](MASCARAS.txt) |
| `OCR e análise de metadados` | capturas e vídeos locais | 2026-12-07 14:17:25 -03 | 31 s | [Passou · 0](IMAGENS.txt) |

## Limitações e correções intermediárias

- A primeira busca por protocolo encontrou conflito entre o nome do parâmetro SQL e a coluna. Foi corrigida por migration incremental.
- A primeira chegada encontrou uma restrição que rejeitava o término ausente antes do início. A migration de correção também passou a admitir recibos de preferências com escopo da clínica.
- A instância de demonstração foi reconfigurada para o modo development exigido pelo contrato V12. A instância integrada segue com APP_ENV=test e demonstração desligada.
- Rodadas iniciais de navegador encontraram capacidade ocupada pelo histórico da V13.4.1. A busca de fixtures foi ampliada dentro do horizonte local. A navegação aguarda o carregamento após troca do mês.
- A introdução da referência da jornada alterou a ordem visual dos identificadores no painel. A regressão passou a localizar o texto exato do protocolo, sem depender da posição.
- Registros cancelados com o mesmo horário interceptaram a abertura de uma reserva ativa. A grade mantém a reserva à frente e preserva o acesso ao histórico por filtro ou teclado.
- Alguns processos Next de desenvolvimento ficaram sem resposta após a retomada do ambiente. As repetições usaram servidor reiniciado na mesma origem.
- O teste opcional da parada física do PostgREST não foi executado na instância compartilhada. Indisponibilidade e perda de resposta foram simuladas nos contratos locais.
- Três rodadas rápidas de leitura autenticada são distintas das suítes completas de jornada, disponibilidade e arraste. As rodadas completas estão registradas individualmente.
- A automação usou Chromium. Aparelhos físicos, leitores de tela e aceite do proprietário seguem pendentes.
- 51 de 51 situações solicitadas com arquivo numerado. O índice identifica lacunas, se houver.
