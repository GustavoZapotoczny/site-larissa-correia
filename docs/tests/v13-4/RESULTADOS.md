# Evidências consolidadas da V13.4

Todas as execuções usaram arquivos temporários, dados fictícios e processos locais. O ambiente estava em São Paulo para as regras de negócio. A hora da tabela está em BRT.

| Comando | Ambiente | Conclusão BRT | Duração | Resultado |
| --- | --- | --- | --- | --- |
| `npm run lint + npx tsc --noEmit + npm run test:admin:config + npm run test:admin:refinement + npm run test:booking:config` | Node local | 04/12/2026 15:00:56 | 15 s | [Passou · código 0](STATIC-FINAL.txt) |
| `npm run build` | cópia local de produção | 04/12/2026 14:36:04 | 55 s | [Passou · código 0](BUILD.txt) |
| `npx --no-install tsc --noEmit` | cópia seletiva extraída do ZIP de revisão | 04/12/2026 15:02:03 | 7 s | [Passou · código 0](ZIP-TYPES.txt) |
| `supabase db lint --schema booking,booking_api --fail-on error` | PostgreSQL local | 04/12/2026 14:50:28 | 6 s | [Passou · código 0](SQL-LINT.txt) |
| `npm run test:booking:db` | banco isolado, seed original | 04/12/2026 14:33:22 | 13 s | [Passou · código 0](DB-V12-1.txt) |
| `npm run test:booking:db` | segundo banco isolado, seed original | 04/12/2026 14:33:37 | 15 s | [Passou · código 0](DB-V12-2.txt) |
| `npm run test:booking:db -- --with-history` | banco isolado com ocupação prévia | 04/12/2026 14:33:52 | 15 s | [Passou · código 0](DB-V12-HISTORICO.txt) |
| `npm run test:booking:db -- --agenda` | banco isolado, seed original | 04/12/2026 14:51:55 | 26 s | [Passou · código 0](AGENDA-DB-1.txt) |
| `npm run test:booking:db -- --agenda` | segundo banco isolado, seed original | 04/12/2026 14:52:19 | 24 s | [Passou · código 0](AGENDA-DB-2.txt) |
| `npm run test:booking:db -- --agenda --with-history` | migração de solicitação preexistente em banco isolado | 04/12/2026 14:52:39 | 20 s | [Passou · código 0](AGENDA-DB-HISTORICO.txt) |
| `npm run test:booking:http` | HTTP loopback e stack local | 04/12/2026 14:36:30 | 13 s | [Passou · código 0](HTTP.txt) |
| `npm run test:booking:browser` | Chromium emulado, desenvolvimento e build local | 04/12/2026 14:38:23 | 126 s | [Passou · código 0](PUBLICO.txt) |
| `npm run test:admin` | Chromium emulado, Supabase local e falhas Auth injetadas | 04/12/2026 14:52:16 | 289 s | [Passou · código 0](ADMIN-1.txt) |
| `npm run test:admin` | Chromium emulado, Supabase local e falhas Auth injetadas | 04/12/2026 14:56:30 | 254 s | [Passou · código 0](ADMIN-2.txt) |
| `npm run test:admin` | Chromium emulado, Supabase local e falhas Auth injetadas | 04/12/2026 14:59:45 | 195 s | [Passou · código 0](ADMIN-3.txt) |
| `npm run test:admin:agenda` | Chromium emulado, Next.js e Supabase locais | 04/12/2026 14:56:09 | 254 s | [Passou · código 0](AGENDA-BROWSER-1.txt) |
| `npm run test:admin:agenda` | Chromium emulado, Next.js e Supabase locais | 04/12/2026 15:01:12 | 148 s | [Passou · código 0](AGENDA-BROWSER-2.txt) |
| `npm run test:admin:agenda` | Chromium emulado, Next.js e Supabase locais | 04/12/2026 15:04:14 | 87 s | [Passou · código 0](AGENDA-BROWSER-3.txt) |
| `TZ=Asia/Tokyo npm run test:admin:time` | Node local, meia-noite e virada do ano em São Paulo | 04/12/2026 14:58:44 | 1 s | [Passou · código 0](TIMEZONE.txt) |
| `npm run test:admin:dnd` | mouse e toque emulado, Chromium local | 04/12/2026 14:52:07 | 132 s | [Passou · código 0](DND.txt) |
| `node /tmp/icon-v134/measure-admin.mjs` | Next.js local, HTTP autenticado, 12 amostras por caso | 04/12/2026 14:59:47 | 21 s | [Passou · código 0](PERFORMANCE-ADMIN.txt) |
| `npm audit --json` | registro configurado pelo npm | 04/12/2026 14:41:14 | 1 s | [Passou · código 0](AUDIT.txt) |
| `node /tmp/icon-v134/bundles.mjs` | artefatos V13.3.1 e V13.4 | 04/12/2026 14:40:52 | 2 s | [Passou · código 0](BUNDLES.txt) |
| `env OMP_THREAD_LIMIT=1 python /tmp/icon-v134/screen-privacy.py` | PNG do Chromium e todos os quadros do vídeo | 04/12/2026 14:56:47 | 32 s | [Passou · código 0](IMAGENS.txt) |

## Resultados e limitações

- 40 de 40 capturas presentes no [índice visual](../../screenshots/v13-4/INDICE.md).
- Implementado e testado no PostgreSQL e no Chromium. Leituras persistidas, consultas de 45 e 90 minutos, remarcação, cancelamento, bloqueio, regras de acesso, idempotência, concorrência e integração pública.
- Implementado e testado em Chromium. Dez arrastes seguidos alternaram horário, data e profissional, mantendo a referência. A cobertura avançada inclui falha antes do envio, perda da resposta depois de gravar, teclado, Escape e toque emulado.
- Implementado com validação parcial de acessibilidade. Os testes cobrem axe-core, teclado, foco e movimento reduzido. A revisão manual com leitor de tela, a validação em aparelhos físicos e a homologação do proprietário permanecem pendentes.
- Fora do escopo. Recepção, fila, prontuários e financeiro operacionais. A documentação da V13.5 descreve preparação.
- Bloqueador de produção. Administração e gravação pública permanecem restritas ao ambiente de teste. A revisão técnica externa e o aceite do proprietário são pendentes.

## Falhas intermediárias e resolução

- A primeira migration aplicada localmente registrou uma associação ambígua na auditoria de remarcação. Uma migration incremental corrigiu a vinculação e os cenários foram reexecutados.
- O teste de histórico usava o primeiro dia disponível, também ocupado pela própria fixture. A suíte passou a aplicar a migration sobre os dados antigos e usar outro dia para os cenários independentes.
- Os ajustes no navegador alinharam o cenário à jornada e aos serviços de cada profissional, aguardaram mudanças do calendário e recarregaram o site depois do recibo para preservar o motivo selecionado.
- A regressão administrativa foi ajustada para esperar as respostas do calendário persistido e medir total e conteúdo do mês na mesma atualização. A suíte de agenda passou a aguardar a mensagem de conflito antes de pressionar Escape. A seleção automatizada passou a considerar toda a janela de 35 dias após as repetições preencherem os horários sintéticos do primeiro recorte. As verificações anteriores de sessão e permissões permanecem.
- O primeiro OCR concorrente excedeu o tempo local. O controle de threads permitiu reprocessar a inspeção sem alterar imagens.

## Método de prova

O teste de 20 conexões usa processos PostgreSQL separados. O teste de arraste usa ponteiros e teclado do Chromium e compara a gravação com a API autorizada. Para a perda de resposta, o navegador encaminha a requisição, interrompe apenas a resposta e confirma que a repetição mantém a revisão e a chave da operação. As falhas e limitações de cada comando constam no log correspondente.
