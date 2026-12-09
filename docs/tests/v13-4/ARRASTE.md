# Matriz de remarcação

Cenários em Chromium por mouse, salvo indicação. Os testes verificam o resultado persistido pela API autorizada.

| Caso | Verificação |
| --- | --- |
| 1–3 | Mudança de horário, dia e profissional em sequência de dez operações |
| 4–5 | Preservação da duração em arrastes de 90 e 45 minutos |
| 6–8 | Grades de 15, 30 e 60 minutos |
| 9–10 | Gesto após rolagem vertical e horizontal da grade |
| 11–12 | Gesto após alterar filtros, tema e vista |
| 13 | Disputa por destino preenchido, com recusa e permanência no horário original. A suíte integrada também exercita o destino já ocupado ao iniciar o gesto |
| 14–16 | Destino bloqueado, pausa e horário fora da jornada recusados |
| 17 | Recurso fora do escopo ausente da grade do Dentista. API e banco rejeitam tentativa direta fora do escopo |
| 18–19 | Cancelamento explícito e Escape na confirmação |
| 20–21 | Confirmação persiste. Disputa posterior ao gesto mantém a origem |
| 22–23 | Falha de rede antes da gravação e perda da resposta após commit. A nova tentativa conserva chave e revisão |
| 24–25 | Recarga mantém a alteração. Sequência de dez gestos persistidos |
| 26–27 | Teclado e painel lateral oferecem caminhos equivalentes |
| 28 | Arraste por toque em Chromium emulado. Dispositivos físicos ainda pendentes |

A [demonstração de 45 minutos](../../screenshots/v13-4/remarcacao-45-min.mp4) foi montada com quadros reais do navegador durante o gesto. A leitura da reserva em seguida é verificada no [log da suíte avançada](DND.txt).
