# Relação de critérios da V13.4

| Critério | Situação local | Evidência |
| --- | --- | --- |
| V13.3.1, ZIP e snapshot | Preservação verificada | [Hashes, branch e snapshot](PRESERVACAO.txt) |
| Cinco migrations anteriores | Preservação verificada byte a byte | [Hashes](PRESERVACAO.txt) |
| Leitura de eventos persistidos | Implementada e testada | [PostgreSQL](AGENDA-DB-1.txt) |
| Criação por formulário | Implementada e testada | [Capturas 08–10](../../screenshots/v13-4/INDICE.md) |
| Consultas de 90 e 45 minutos | Implementadas e testadas | [Altura no navegador e SQL](AGENDA-DB-1.txt) · [arraste](ARRASTE.md) |
| Recusa de sobreposição | Implementada e testada | [SQL](AGENDA-DB-1.txt) · [captura 11](../../screenshots/v13-4/INDICE.md) |
| Contiguidade, pausa, preparo e finalização | Implementados e testados | [SQL](AGENDA-DB-1.txt) · [arraste](DND.txt) |
| Remarcação pelo painel | Implementada e testada | [Captura 13](../../screenshots/v13-4/INDICE.md) |
| Arraste repetido | Implementado e testado | [Dez gestos sucessivos alternados](DND.txt) |
| Cancelamento da proposta | Implementado e testado | [Captura 18](../../screenshots/v13-4/INDICE.md) |
| Falha de remarcação preserva a origem | Implementada e testada | [Competição transacional](AGENDA-DB-1.txt) · [comunicação](DND.txt) |
| Bloquear e liberar horários | Implementados e testados | [Capturas 19–21](../../screenshots/v13-4/INDICE.md) |
| Cancelar preservando histórico | Implementado e testado | [SQL](AGENDA-DB-1.txt) · [captura 22](../../screenshots/v13-4/INDICE.md) |
| Solicitação pública na Agenda Pro | Implementada e testada | [Capturas 23–25](../../screenshots/v13-4/INDICE.md) |
| Operações afetam disponibilidade pública | Implementadas e testadas | [Concorrência e capacidade](AGENDA-DB-1.txt) · [captura 26](../../screenshots/v13-4/INDICE.md) |
| Persistência após recarga | Implementada e testada | [Captura 16](../../screenshots/v13-4/INDICE.md) |
| Duas sessões e concorrência | Implementadas e testadas | [Um vencedor e 19 recusas](AGENDA-DB-1.txt) |
| Idempotência e perda de resposta | Implementadas e testadas | [Retentativa com mesma revisão](DND.txt) |
| Permissões no servidor e AAL2 | Implementadas e testadas | [Retirada de autorização, RLS e escopo](AGENDA-DB-1.txt) |
| Auditoria operacional | Implementada e testada | [SQL e capturas](../../screenshots/v13-4/INDICE.md) |
| Temas claro e escuro | Preservados e testados | [Capturas 01–02](../../screenshots/v13-4/INDICE.md) |
| Mobile e acessibilidade | Testes emulados concluídos na regressão. Validação física e leitor de tela permanecem pendentes | [Regressão administrativa](ADMIN-1.txt) |
| Site público | Preservado e testado | [Regressão V12](PUBLICO.txt) · [bundles](BUNDLES.txt) |
| Módulos planejados e Documentos Clínicos | Preservados e testados | [Perfis e rotas](ADMIN-1.txt) |
| Produção | Bloqueio validado | [HTTP e build local](HTTP.txt) · [regressão](ADMIN-1.txt) |
| Aceite do proprietário | Pendente de homologação | [Relatório](../../V13-4-RELATORIO.md) |
