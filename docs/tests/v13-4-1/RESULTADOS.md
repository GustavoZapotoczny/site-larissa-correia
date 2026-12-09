# Evidências da V13.4.1

A API pública e o painel usaram o Next.js em 127.0.0.1:3560 e o Supabase fictício local. Os testes de produção usaram outra instância local. Horários em São Paulo.

| Comando | Ambiente | Conclusão | Duração | Resultado |
| --- | --- | --- | --- | --- |
| `npm run lint + npx tsc --noEmit + suítes de configuração e refinamento` | Node local | 07/12 10:08:17 | 13 s | [Passou · código 0](STATIC.txt) |
| `npm run build` | cópia de produção local, Next 15.5.29 | 07/12 10:00:58 | 71 s | [Passou · código 0](BUILD-FINAL.txt) |
| `supabase db lint --schema booking,booking_api --fail-on error` | CLI 3.5.0, Supabase local | 07/12 09:48:48 | 1 s | [Passou · código 0](SQL-LINT.txt) |
| `npm run booking:types` | schemas locais | 07/12 09:48:15 | 1 s | [Passou · código 0](TIPOS.txt) |
| `npx tsc --noEmit` | conteúdo seletivo extraído do ZIP | 07/12 10:08:27 | 7 s | [Passou · código 0](ZIP-TYPES.txt) |
| `npm run test:booking:db -- --agenda` | banco PostgreSQL isolado, seed | 07/12 10:01:51 | 32 s | [Passou · código 0](AGENDA-SQL.txt) |
| `npm run test:booking:db -- --agenda --with-history` | migrations sobre fixture preexistente | 07/12 10:02:14 | 23 s | [Passou · código 0](AGENDA-SQL-HISTORICO.txt) |
| `npm run test:booking:db` | banco PostgreSQL isolado, seed | 07/12 09:49:30 | 11 s | [Passou · código 0](V12-SQL.txt) |
| `npm run test:booking:db -- --with-history` | banco PostgreSQL isolado, histórico | 07/12 09:54:12 | 13 s | [Passou · código 0](V12-SQL-HISTORICO.txt) |
| `npm run test:booking:http` | desenvolvimento integrado e produção local | 07/12 09:56:59 | 7 s | [Passou · código 0](V12-HTTP.txt) |
| `npm run test:booking:integrated-links` | Chromium, tratamentos e simulador | 07/12 10:04:21 | 28 s | [Passou · código 0](LINKS.txt) |
| `npm run test:booking:browser` | Chromium, desenvolvimento, demonstração e produção | 07/12 09:58:28 | 89 s | [Passou · código 0](V12-BROWSER.txt) |
| `npm run test:admin` | Chromium com autenticação local e axe-core | 07/12 10:03:31 | 224 s | [Passou · código 0](ADMIN.txt) |
| `npm run test:admin:agenda` | Chromium local e banco fictício | 07/12 10:06:06 | 155 s | [Passou · código 0](AGENDA-REGRESSAO.txt) |
| `npm run test:admin:dnd` | Chromium com mouse, teclado e toque emulado | 07/12 10:09:25 | 39 s | [Passou · código 0](DND.txt) |
| `npm run test:admin:integrated` | Chromium, abas, sessões independentes e perda de resposta | 07/12 10:12:07 | 97 s | [Passou · código 0](INTEGRADO.txt) |
| `node scripts de verificação de produção` | build final local com flags de teste | 07/12 10:04:17 | 3 s | [Passou · código 0](PRODUCAO-FINAL.txt) |
| `npm audit --json` | registro npm configurado | 07/12 09:53:47 | 2 s | [7 apontamentos baixos · código 1](AUDIT.txt) |
| `python /tmp/icon-v1341/screen-privacy.py` | metadados e OCR offline nas evidências | 07/12 10:13:21 | 11 s | [Passou · código 0](IMAGENS.txt) |

## Evidências e ressalvas

- 25 das 25 capturas estão no [índice visual](../../screenshots/v13-4-1/INDICE.md).
- As regressões cobrem criação, duração e persistência, remarcação por painel e arraste e disponibilidade por profissional. Consulte [Agenda Pro](AGENDA-REGRESSAO.txt), [gestos e teclado](DND.txt) e [concorrência e capacidade](AGENDA-SQL.txt).
- A execução usou navegador emulado. A interação em aparelho físico permanece pendente.
- O pacote preserva o relatório e as migrations. O código institucional incluído para revisão mascara a referência pessoal da identificação profissional.
- O teste V12 de parada física do PostgREST é opcional e ficou fora da instância compartilhada. Os fluxos de rede, perda de resposta, ausência de gravação e recuperação foram testados por interceptação local e PostgreSQL.
- A auditoria npm encontrou sete apontamentos de severidade baixa e nenhum moderado, alto ou crítico nesta consulta. Atualizações de dependências estão fora da correção de integração. [Resultado](AUDIT.txt)

## Falhas intermediárias

- O primeiro pré-cadastro automatizado usava dígitos no sufixo dos nomes fictícios. O validador V12 recusou a fixture. A repetição usou nomes fictícios compostos por letras.
- Uma recarga de desenvolvimento recebeu 500 enquanto arquivos de evidência e a verificação estática mudavam no mesmo checkout. As suítes passaram a usar uma cópia de prévia com o código atual, enquanto escrevem os arquivos no checkout principal.
- A automação clicou antes da hidratação e reproduziu o envio nativo por GET no login. A conta descartável foi removida. O login e MFA passaram a declarar POST e a liberar o envio somente após hidratar.
- No cenário de arraste após a troca para a grade de 60 minutos, uma rodada não observou o POST. A repetição passou a conferir data, recurso, horário e disponibilidade no painel antes de confirmar.
- A primeira verificação da remarcação pública usou horários cujos intervalos de preparo e finalização se sobrepunham. O banco manteve a indisponibilidade conforme a regra. A fixture passou a separar os dois intervalos.
- A documentação oficial do Supabase retornou bloqueio de acesso no domínio principal. As mesmas páginas oficiais em Markdown e o changelog versionado foram consultados pelo GitHub.
