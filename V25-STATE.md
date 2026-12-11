# V25 — Estado da Total Assurance

V25.5 executada em instalações fictícias independentes. Base V25.4 `bf26103`, preservada pelo snapshot `snapshot/v25-4-pre-v25-5`. Branch `feature/v25-total-assurance`.

## Checkpoints

| Checkpoint | Estado | Evidência ou condição de retomada |
| --- | --- | --- |
| V25.1 · Inventário e revisão técnica | Entregue com pendência | Inventário técnico, pendências históricas, achados, correção do executor SQL e validações focadas. Revisão independente em aberto. [Inventário](docs/V25-INVENTARIO.md) · [Evidências](docs/v25/VALIDACAO-V25-1.md) |
| V25.2 · Segurança e isolamento entre clínicas | Entregue no escopo local | Duas instâncias fictícias, chaves ES256 separadas, ACLs explícitas e validação HTTP do isolamento. [Relatório](docs/V25-2-RELATORIO.md) · [Provisionamento](docs/V25-PROVISIONAMENTO.md) |
| V25.3 · Homologação funcional | Parcial | Jornada de 23 etapas, 12 lotes SQL e retestes Chromium aprovados. Sem reteste bidirecional naquela rodada. A V25.4 revalidou o isolamento na versão atual. Homologação humana em aberto. [Relatório](docs/V25-3-RELATORIO.md) · [Matriz](docs/V25-MATRIZ-FUNCIONAL.md) |
| V25.4 · Integridade clínica e financeira | Entregue com parecer técnico parcial | Odontograma, PDFs, valoração de estoque, correções de lint SQL, regressões e isolamento local bidirecional. Aceites especializados e operações sem política em aberto. [Relatório](docs/V25-4-RELATORIO.md) |
| V25.5 · Performance e recuperação | Entregue com parecer técnico parcial | Carga, ajuste do Caixa, restauração efetiva e RPO/RTO locais. Latência de pico e infraestrutura comercial abertas. [Relatório](docs/V25-5-RELATORIO.md) |
| V25.6 · UX, acessibilidade e dispositivos | Aguardando autorização | Navegadores, temas, teclado, leitor de tela e distinção entre emulação e aparelhos reais. |
| V25.7 · Inteligência artificial | Programado | Avaliação do adaptador local, segregação e requisitos para eventual provedor. |
| V25.8 · Homologação humana e preparação comercial | Programado | Implantação, custos, validações humanas e especializadas, matriz de lançamento, relatório final e ZIP sanitizado. |

## Retomada

- A V25.6 aguarda autorização expressa. As 27 migrations anteriores permanecem intactas. A V25.5 introduziu a 28ª para a consulta de Caixa. A jornada da V25.3 foi reexecutada com sucesso, inclusive com uma janela pública futura. [Relatório da V25.5](docs/V25-5-RELATORIO.md)

- Preserve a base integrada fictícia nas 24 migrations e use instâncias descartáveis para escopo adicional. A migration V25.2 foi exercitada somente nas clínicas fictícias. Use as chaves e processos separados de cada instância. [Hashes históricos](docs/v25/migrations.sha256) · [Matriz de isolamento](docs/V25-ISOLAMENTO.md)
- Reaproveite lint, TypeScript, build, configuração, bloqueio de produção, regressões SQL direcionadas e matriz HTTP conforme revisão da versão. Use evidência da V25.3 para a jornada funcional e os cenários de exceção. [Validação V25.1](docs/v25/VALIDACAO-V25-1.md) · [Relatório V25.2](docs/V25-2-RELATORIO.md)
- Para uma decisão comercial, valide a infraestrutura externa de cada clínica, os segredos internos de serviços, o bind histórico fora do escopo da demonstração, backup e restauração, e os controles jurídicos e de privacidade. [Segurança](docs/V25-SECURITY.md)
- Conserve abertas as pendências de homologação independente, humana e especializada. A produção permanece bloqueada. O uso real e a autorização comercial pertencem ao proprietário. [Pendências históricas](docs/v25/PENDENCIAS-HISTORICAS.md)
