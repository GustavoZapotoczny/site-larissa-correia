# V13.5 — Validação complementar

## Escopo e linha de base

O ambiente integrado local foi testado com Chromium via Playwright, Supabase Auth com senha e MFA reais para as contas fictícias, POSTs às APIs do Next.js e leituras independentes no PostgreSQL. Os testes SQL destrutivos usaram bases descartáveis com seed original e cópia do histórico. O banco principal manteve os registros preexistentes. A janela das verificações diretas inclui os testes antes e depois dos ajustes de código. [Base anterior](tests/v13-5-homologacao/base-anterior.txt) · [Leitura final](tests/v13-5-homologacao/logs/POSTGRES.txt) · [SQL reproduzível](tests/v13-5-homologacao/consulta-persistencia.sql)

As 11 migrations continuam aplicadas e têm os mesmos SHA-256 de antes da homologação. A Agenda Pro, o fluxo de arraste, as APIs, as RPCs, RLS, AAL2 e as permissões mantiveram os controles. Um build de produção isolado, servido apenas em loopback durante a verificação, respondeu 404 para as rotas e APIs administrativas e 503 para envio público, mesmo com as flags de teste definidas. [Comparação das migrations](tests/v13-5-homologacao/logs/PRESERVACAO.txt) · [Bloqueio de produção](tests/v13-5-homologacao/logs/PRODUCAO-ENTREGA.txt)

## Problemas encontrados e alterações

| Evidência de partida | Causa observada | Alteração e nova evidência |
| --- | --- | --- |
| [Recepção antes do ajuste](tests/v13-5-homologacao/logs/BASE-R1-RECEPCAO.txt) · [Reprodução com JavaScript retardado](tests/v13-5-homologacao/logs/MOTIVO-ANTES.txt) | O seletor permitia escolher Outro antes dos eventos do React estarem ativos. O link conservava Avaliação geral, e a consulta da primeira jornada foi gravada com o serviço errado. A segunda jornada parou sem vaga para esse serviço. | `BookingReason.tsx` aguarda a hidratação para habilitar o seletor. O teste retardado confirmou o serviço selecionado no link. [Depois](tests/v13-5-homologacao/logs/MOTIVO-DEPOIS.txt) |
| [Abertura do menu em emulação](tests/v13-5-homologacao/logs/MOBILE-TOQUE-FINAL.txt) | Um toque no botão já renderizado podia chegar antes de o menu estar pronto. | `Shell.tsx` vincula a ativação ao estado de inicialização já usado em Notificações. [Interação por toque](tests/v13-5-homologacao/logs/MOBILE-TOQUE-VALIDADO.txt) |
| [Administração, teclado](tests/v13-5-homologacao/logs/BASE-R2-ADMIN.txt) | A suíte sempre escolhia a primeira coluna com um botão e pressupunha um segundo botão na mesma coluna. O histórico da data tornou essa escolha variável. | `scripts/test-admin.mjs` seleciona uma coluna com pelo menos dois horários livres. As verificações de seta, Enter e Escape foram mantidas. |
| [Agenda, axe-core](tests/v13-5-homologacao/logs/BASE-R2-AGENDA.txt) | Um evento iniciado no meio do intervalo cobriu parte do botão de horário livre, reduzindo a área efetiva abaixo de 24 px. | `AgendaTimeline.tsx` identifica as células com coexistência de botão e evento. `admin.css` reserva 32 px ao lado dos eventos afetados, com a mesma régua de horários e os mesmos destinos do arraste. |
| [Integração, primeiro retorno de foco](tests/v13-5-homologacao/logs/BASE-R1-PUBLICA.txt) · [Diagnóstico](tests/v13-5-homologacao/logs/FOCO-DIAGNOSTICO.txt) | Na primeira passagem, a sincronização de outros contextos ocorreu em 6319 ms e 6899 ms. Uma asserção separada expirou aos 3500 ms enquanto havia leitura retida. No diagnóstico, as três emissões explícitas de foco receberam HTTP 200 em 91 a 211 ms. Três trocas de guia no modo headless não emitiram evento nativo e expiraram. A causa exata do primeiro timeout não foi isolada. | A suíte original de integração manteve o prazo e as asserções. As três rodadas registram o resultado do mesmo cenário, e a troca de contexto de Recepção para Agenda foi verificada separadamente. |
| [Ajustes da emulação de toque](tests/v13-5-homologacao/logs/MOBILE-TOQUE-ESTAVEL.txt) · [Fluxo de toque](tests/v13-5-homologacao/logs/MOBILE-TOQUE-VALIDADO.txt) | A transição entre rotas fez o Chromium emulado perder o indicador de ponteiro grosso, com a largura mantida em 390 px. O teste reaplicou a emulação após navegar. Na checagem de console da rodada de toque foi registrado HTTP 404 para o favicon automático do navegador. | As três interações por toque foram concluídas. O resultado do console foi preservado no log, junto das capturas. O teste de dimensões e axe já abrangia 7 larguras. |

A densidade de consultas históricas consumiu as vagas que as suítes exigiam em horários fixos. Os casos interrompidos por falta de vaga continuam nos logs. Na instância isolada, a primeira passagem da Administração chegou ao fim dos testes administrativos e excedeu o prazo de carregamento da Home durante compilação inicial. A primeira passagem da Recepção foi interrompida porque a nova asserção de rótulo correspondia a dois elementos. O localizador passou a ser exato, e a automação passou a aguardar a rota de Contato estabilizada e o link com o motivo correto antes do clique. As falhas e as repetições ficaram em arquivos separados. [Administração](tests/v13-5-homologacao/logs/ISO-R1-ADMIN.txt) · [Recepção](tests/v13-5-homologacao/logs/ISO-R1-RECEPCAO.txt) · [Repetição com capturas](tests/v13-5-homologacao/logs/ISO-RECEPCAO-FINAL.txt)

A primeira suíte de arraste gravou dez movimentos e parou na seleção de uma data anterior ao mês aberto. O auxiliar de navegador passou a escolher a direção do calendário pelo mês de destino. [Falta de vaga](tests/v13-5-homologacao/logs/R2-ADMIN.txt) · [Arrastes antes da correção do auxiliar](tests/v13-5-homologacao/logs/R1-DND.txt)

Os arquivos de aplicação e teste alterados estão no ZIP com [comparação antes e depois](tests/v13-5-homologacao/ALTERACOES.patch). As alterações se limitam à habilitação dos controles após a hidratação, à área de toque na célula com sobreposição e à escolha de uma precondição de teclado verificável e à navegação bidirecional de meses no teste de arraste. A rodada de diagnóstico anterior à correção foi encerrada após registrar as falhas acima e está identificada nos logs como `BASE-*`. As três rodadas na versão ajustada estão na matriz do relatório principal. Os resultados com falha aparecem nas células correspondentes.

## Segurança, concorrência e recuperação

- O navegador confirmou situação AAL1, proteção contra requisições sem sessão e papéis sem escopo. As suítes de autorização rejeitaram adulteração de metadados, acesso a profissional fora do escopo, concessões retiradas e acesso de perfis inadequados. [Administração](tests/v13-5-homologacao/logs/R1-ADMIN.txt) · [Conta original](tests/v13-5-homologacao/logs/DONO-AAL1.txt) · [SQL da Agenda](tests/v13-5-homologacao/logs/SQL-AGENDA.txt)
- Os testes SQL de concorrência usaram até 20 conexões independentes. Foram verificadas disputas entre site e administração, encaixe concorrente, horário já ocupado, encerramento e versão antiga. A auditoria, a capacidade compartilhada e os registros de recuperação foram conferidos no banco. [SQL da Agenda](tests/v13-5-homologacao/logs/SQL-AGENDA.txt) · [SQL da Recepção](tests/v13-5-homologacao/logs/SQL-RECEPCAO.txt)
- Nas provas de recuperação do navegador, a resposta foi retida ou perdida em pontos explícitos. A gravação comprometida foi realizada por RPC real, seguida por consulta ao banco. A validação conferiu a referência original, ausência de segunda escrita, isolamento por autor, idempotência e recuperação após recarga. [Integração](tests/v13-5-homologacao/logs/R1-PUBLICA.txt) · [Lista de espera](tests/v13-5-homologacao/logs/R1-LISTA.txt) · [Arraste](tests/v13-5-homologacao/logs/R1-DND.txt)
- O teste independente de arraste registrou a série adicional de 10/10 movimentos com duração e referência preservadas. As rodadas principais incluem arraste com ponteiro, Escape, teclado, alteração de profissional e gesto por toque com cancelamento. [Arraste adicional](tests/v13-5-homologacao/logs/DND-ADICIONAL.txt)
- O levantamento npm retornou zero advisories na árvore de produção. A árvore completa retornou sete avisos de severidade baixa na cadeia de desenvolvimento do ESLint/Next. [Produção](tests/v13-5-homologacao/logs/AUDIT-PROD.txt) · [Árvore completa](tests/v13-5-homologacao/logs/AUDIT.txt)

## Resultados dos comandos complementares

| Checagem | Código e duração |
| --- | --- |
| ESLint da entrega | [Aprovado · 8 s](tests/v13-5-homologacao/logs/LINT-ENTREGA.txt) |
| Build Next.js da entrega | [Aprovado · 35 s](tests/v13-5-homologacao/logs/BUILD-ENTREGA.txt) |
| Bloqueio de produção na build da entrega | [Aprovado · 1 s](tests/v13-5-homologacao/logs/PRODUCAO-ENTREGA.txt) |
| npm audit de produção | [Aprovado · 2 s](tests/v13-5-homologacao/logs/AUDIT-PROD.txt) |
| V12 · seed original | [Aprovado · 32 s](tests/v13-5-homologacao/logs/SQL-V12.txt) |
| V12 · histórico preservado | [Aprovado · 33 s](tests/v13-5-homologacao/logs/SQL-V12-HIST.txt) |
| Agenda · seed original | [Aprovado · 23 s](tests/v13-5-homologacao/logs/SQL-AGENDA.txt) |
| Agenda · histórico preservado | [Aprovado · 19 s](tests/v13-5-homologacao/logs/SQL-AGENDA-HIST.txt) |
| Reception Pro · seed original | [Aprovado · 39 s](tests/v13-5-homologacao/logs/SQL-RECEPCAO.txt) |
| Reception Pro · histórico preservado | [Aprovado · 33 s](tests/v13-5-homologacao/logs/SQL-RECEPCAO-HIST.txt) |
| Perfis, conflitos de jornada, axe-core e sete larguras | [Aprovado · 126 s](tests/v13-5-homologacao/logs/SUPERFICIES.txt) |
| Horário, espera real, outras abas, cancelamento e indicadores | [Aprovado · 92 s](tests/v13-5-homologacao/logs/COMPLEMENTAR.txt) |
| Três módulos navegados por toque a 390 px | [Falhou, saída 1 · 38 s](tests/v13-5-homologacao/logs/MOBILE-TOQUE-VALIDADO.txt) |
| Repetição após os ajustes, com persistência real | [Aprovado · 105 s](tests/v13-5-homologacao/logs/COMPLEMENTAR-ENTREGA.txt) |
| Repetição da Recepção com capturas na instância isolada | [Aprovado · 123 s](tests/v13-5-homologacao/logs/ISO-RECEPCAO-FINAL.txt) |
| Motivo público com JavaScript retardado após a correção | [Aprovado · 5 s](tests/v13-5-homologacao/logs/MOTIVO-DEPOIS.txt) |
| Sequência extra de dez arrastes com jeitos de entrada e recuperação | [Falhou, saída 1 · 15 s](tests/v13-5-homologacao/logs/DND-ADICIONAL.txt) |
| Links do site para solicitar avaliação | [Falhou, saída 1 · 33 s](tests/v13-5-homologacao/logs/LINKS-PUBLICOS.txt) |
| Contrato HTTP público e proteção do gateway | [Aprovado · 15 s](tests/v13-5-homologacao/logs/V12-HTTP.txt) |
| Fluxo público V12 no navegador | [Falhou, saída 1 · 85 s](tests/v13-5-homologacao/logs/V12-NAVEGADOR.txt) |
| Persistência PostgreSQL e permissões de relação | [Aprovado · 0 s](tests/v13-5-homologacao/logs/POSTGRES.txt) |
| Dez arrastes adicionais na instância isolada | [Aprovado · 39 s](tests/v13-5-homologacao/logs/ISO-DND-ADICIONAL.txt) |
| Persistência PostgreSQL na instância isolada | [Aprovado · 0 s](tests/v13-5-homologacao/logs/ISO-POSTGRES.txt) |
| Axe e verificação do alvo de 32 × 37 px | [Aprovado · 11 s](tests/v13-5-homologacao/logs/ALVO.txt) |
| Integridade das migrations e inventário de fontes | [Aprovado · 0 s](tests/v13-5-homologacao/logs/PRESERVACAO.txt) |

## Leitura das evidências

- As capturas são da interface real. Áreas com credenciais, referências e protocolos de teste foram protegidas, assim como a assinatura profissional pública nas evidências do site. Os logs foram copiados com supressão de credenciais e formatação de terminal. [Índice de capturas](screenshots/v13-5-homologacao/INDICE.md)
- A classificação da matriz avalia cada cenário específico. Os resultados da suíte completa aparecem separadamente e preservam falhas de preparação, infraestrutura e aplicação. A ausência de novo MFA da conta do proprietário é declarada no relatório principal. [Relatório principal](V13-5-HOMOLOGACAO-TECNICA.md)
- A experiência móvel foi avaliada no Chromium emulado em 360, 390, 430, 768, 1280, 1440 e 1920 px. Ficam pendentes a homologação pessoal, os toques em dispositivo físico e as observações do responsável. A versão permanece local.
