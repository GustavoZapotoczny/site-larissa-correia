# Contrato HTTP do agendamento

As rotas funcionam apenas com a combinação de servidor e banco autorizada para testes. Respostas usam `Cache-Control: private, no-store`. A API não depende de cookies de autenticação.

| Rota | Entrada | Resposta de sucesso |
| --- | --- | --- |
| GET `/api/agendamento/servicos` | Sem parâmetros. | `{ hoje, limite, avisoVersao, motivos }`. A lista contém `id`, `label`, `tratamento` editorial opcional e `procedimento`. |
| GET `/api/agendamento/disponibilidade` | Exatamente `mes=AAAA-MM` ou `data=AAAA-MM-DD`. Cabeçalho `X-Booking-Service` com slug habilitado. | Mês retorna `[{ data, disponivel }]`. Dia retorna `[{ id, inicio, duracaoMinutos, padraoIntervaloMinutos, vagasRestantes }]`. `id` é UTC e `inicio` é horário local. |
| POST `/api/agendamento/solicitacoes` | JSON de até 4096 bytes com `motivoId`, `data`, `horarioId`, `avisoVersao` e `contato` com `nome`, `telefone`, `email` (string vazia para omitir) e `ciente`. Exige `Origin` local exata e `Idempotency-Key` UUID v4. | HTTP 200 com `{ protocolo, estado: "solicitado" }` tanto para criação quanto para repetição idempotente. O protocolo de teste é `TST-` seguido por 32 caracteres hexadecimais. |

A pré-seleção V11 `?tratamento=` permanece um identificador editorial validado contra o catálogo e vinculado aos motivos habilitados. O motivo submetido fica no corpo. Dados de contato nunca entram na URL. Ignorar cookies nos requests do navegador evita acoplamento com futura autenticação administrativa.

## Erros

| HTTP | Códigos |
| --- | --- |
| 400 | `data_invalida`, `requisicao_invalida` |
| 403 | `origem_invalida` |
| 409 | `horario_indisponivel`, `servico_indisponivel`, `idempotencia_conflito`, `aviso_atualizado` |
| 413 | `requisicao_grande` |
| 415 | `formato_invalido` |
| 422 | `contato_invalido` |
| 429 | `limite_requisicoes` com `Retry-After: 60` |
| 500 | `erro_inesperado` |
| 503 | `agenda_fechada`, `configuracao_incompleta`, `falha_banco` |
| 504 | `tempo_esgotado` |

O formato de erro é `{ erro, mensagem }`. Falhas internas ficam fora da resposta. A validação rejeita campos adicionais, inclusive tentativas de enviar status, profissional e duração pelo cliente. GET calcula disponibilidade momentânea. O POST revalida o horário na transação.

O servidor limita catálogo e disponibilidade a 120 solicitações por minuto em contadores separados, e POST a 30 por minuto. O catálogo renderizado pela página compartilha o primeiro limite. Na V12 cada ambiente usa um bucket compartilhado. A API preserva a confidencialidade da origem e põe limites de volume sem confiar nos cabeçalhos de IP.
