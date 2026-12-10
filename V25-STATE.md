# V25 — Estado da Total Assurance

10 de dezembro de 2026. Checkpoint V25.1 encerrado no escopo de inventário e revisão técnica local, com pendência de revisão independente. A base de referência é a V24 `a0fd0eb115665db32753ea1d2c02a0841bf3ee36`, na tag `snapshot/v24-pre-v25`. Branch de trabalho `feature/v25-total-assurance`.

## Checkpoints

| Checkpoint | Estado | Evidência ou condição de retomada |
| --- | --- | --- |
| V25.1 · Inventário e revisão técnica | Entregue com pendência | Inventário técnico, pendências históricas, achados, correção do executor SQL e validações focadas. Revisão independente em aberto. [Inventário](docs/V25-INVENTARIO.md) · [Evidências](docs/v25/VALIDACAO-V25-1.md) |
| V25.2 · Segurança e isolamento entre clínicas | Aguardando autorização | Comparar estratégias, demonstrar separação de duas clínicas fictícias e validar provisionamento, matriz de privilégios, privacidade e perímetro. |
| V25.3 · Homologação funcional | Programado | Regressão integral, jornadas ponta a ponta e matriz por cenário. |
| V25.4 · Integridade clínica e financeira | Programado | Cenários técnicos independentes, validação de cálculos, documentos e cobertura dos casos de fronteira. |
| V25.5 · Performance e recuperação | Programado | Carga local, recuperação efetiva, integridade, percentis, RPO e RTO observados. |
| V25.6 · UX, acessibilidade e dispositivos | Programado | Navegadores, temas, teclado, leitor de tela e distinção entre emulação e aparelhos reais. |
| V25.7 · Inteligência artificial | Programado | Avaliação do adaptador local, segregação e requisitos para eventual provedor. |
| V25.8 · Homologação humana e preparação comercial | Programado | Implantação, custos, validações humanas e especializadas, matriz de lançamento, relatório final e ZIP sanitizado. |

## Retomada

- Preserve a base integrada fictícia e use instâncias descartáveis para escopo adicional. A instalação limpa reproduziu o catálogo efetivo da integrada nas 24 migrations. [Catálogo](docs/v25/catalogo-banco.json) · [Hashes](docs/v25/migrations.sha256)
- Reaproveite lint, TypeScript, build, configuração, bloqueio de produção e as regressões SQL base, V17 e V24 conforme a validade descrita na evidência. A execução local desta fase não cobre a regressão integral. [Validação V25.1](docs/v25/VALIDACAO-V25-1.md)
- A instância de homologação da V25.1 foi reservada para testes fictícios. Para a V25.2, prepare duas clínicas independentes no ambiente local e registre o que cada demonstração comprova. Avalie as ACLs herdadas, a coerência do menu do Copilot, configuração de portas, sessões, logs e arquivos. [Achados](docs/V25-INVENTARIO.md#achados-e-decisões)
- Conserve abertas as pendências de homologação independente, humana e especializada. A produção permanece bloqueada. O uso real e a autorização comercial pertencem ao proprietário. [Pendências históricas](docs/v25/PENDENCIAS-HISTORICAS.md)
