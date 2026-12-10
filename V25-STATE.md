# V25 — Estado da Total Assurance

10 de dezembro de 2026. V25.3 executada na clínica fictícia A. Jornada integrada, regressão SQL e retestes Chromium aprovados. Base V25.2 `b7353dd`, tag `snapshot/v25-2-pre-v25-3`. Branch `feature/v25-total-assurance`.

## Checkpoints

| Checkpoint | Estado | Evidência ou condição de retomada |
| --- | --- | --- |
| V25.1 · Inventário e revisão técnica | Entregue com pendência | Inventário técnico, pendências históricas, achados, correção do executor SQL e validações focadas. Revisão independente em aberto. [Inventário](docs/V25-INVENTARIO.md) · [Evidências](docs/v25/VALIDACAO-V25-1.md) |
| V25.2 · Segurança e isolamento entre clínicas | Entregue no escopo local | Duas instâncias fictícias, chaves ES256 separadas, ACLs explícitas e validação HTTP do isolamento. [Relatório](docs/V25-2-RELATORIO.md) · [Provisionamento](docs/V25-PROVISIONAMENTO.md) |
| V25.3 · Homologação funcional | Parcial | Jornada de 23 etapas, 12 lotes SQL e retestes Chromium aprovados. Permanecem o reteste bidirecional e a homologação humana. [Relatório](docs/V25-3-RELATORIO.md) · [Matriz](docs/V25-MATRIZ-FUNCIONAL.md) |
| V25.4 · Integridade clínica e financeira | Programado | Cenários técnicos independentes, validação de cálculos, documentos e cobertura dos casos de fronteira. |
| V25.5 · Performance e recuperação | Programado | Carga local, recuperação efetiva, integridade, percentis, RPO e RTO observados. |
| V25.6 · UX, acessibilidade e dispositivos | Programado | Navegadores, temas, teclado, leitor de tela e distinção entre emulação e aparelhos reais. |
| V25.7 · Inteligência artificial | Programado | Avaliação do adaptador local, segregação e requisitos para eventual provedor. |
| V25.8 · Homologação humana e preparação comercial | Programado | Implantação, custos, validações humanas e especializadas, matriz de lançamento, relatório final e ZIP sanitizado. |

## Retomada

- Retomar o reteste bidirecional e a homologação humana. A V25.4 aguarda autorização. As 25 migrations anteriores permaneceram iguais e a 26ª corrige a contagem de conclusões do BI. [Execução](docs/V25-TESTES.md)

- Preserve a base integrada fictícia nas 24 migrations e use instâncias descartáveis para escopo adicional. A migration V25.2 foi exercitada somente nas clínicas fictícias. Use as chaves e processos separados de cada instância. [Hashes históricos](docs/v25/migrations.sha256) · [Matriz de isolamento](docs/V25-ISOLAMENTO.md)
- Reaproveite lint, TypeScript, build, configuração, bloqueio de produção, regressões SQL direcionadas e matriz HTTP conforme revisão da versão. Registre jornadas funcionais e casos de exceção na V25.3. [Validação V25.1](docs/v25/VALIDACAO-V25-1.md) · [Relatório V25.2](docs/V25-2-RELATORIO.md)
- Para uma decisão comercial, valide a infraestrutura externa de cada clínica, os segredos internos de serviços, o bind histórico fora do escopo da demonstração, backup e restauração, e os controles jurídicos e de privacidade. [Segurança](docs/V25-SECURITY.md)
- Conserve abertas as pendências de homologação independente, humana e especializada. A produção permanece bloqueada. O uso real e a autorização comercial pertencem ao proprietário. [Pendências históricas](docs/v25/PENDENCIAS-HISTORICAS.md)
