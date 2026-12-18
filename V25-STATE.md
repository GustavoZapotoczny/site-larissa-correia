# V25 — Estado da Total Assurance

**V25.13.3 · Preparação controlada do destino.** Na branch `feature/v25-13-3-target-preparation`, a partir de `3c104b5`, foi validado o pré-voo da instalação nova em PostgreSQL descartável. Os hashes da base, a ordem dos complementos, o rollback induzido e as negativas do auditor foram conferidos. O ensaio no dispositivo de Larissa, a borda Vercel, o Auth gerenciado e a recuperação no destino exigem evidência após autorização de teste. [Procedimento](docs/V25-13-3-PROVISIONAMENTO.md) · [Provas e continuidade](docs/V25-13-3-HOMOLOGACAO.md)

**V25.13.2 · Integração privada.** Snapshot `snapshot/v25-13-1-pre-v25-13-2` na base `35500ea`. O recorte Agenda, Recepção e Pacientes foi validado em instalação descartável com duração ajustada, horários semanais e excepcionais, autorização individual e 13 RPCs específicas. O contrato Next.js fica desativado por padrão e separado do Preview. Produção, Portal, agendamento público e uso clínico real continuam fechados. [Relatório](docs/V25-13-2-RELATORIO.md)

**V25.13.1 · Preparação técnica.** Snapshot `snapshot/v25-13-pre-v25-13-1` na base `9faa405`. Candidato SQL do recorte privado fechado por padrão, fora da sequência automática de migrations e ensaiado com a base versionada inicial, sem fixtures anteriores. Passaram cadastro, consulta, remarcação, jornada da Recepção, bloqueios, recuperação e restore lógico descartável. A branch `feature/v25-13-1-private-preparation` preserva o gate de produção do Next.js. Compatibilidade da interface, Auth gerenciado, rede, recuperação do destino e aceites humanos permanecem pendentes. [Relatório](docs/V25-13-1-RELATORIO.md) · [Checklist](docs/V25-13-1-CHECKLIST.md)

**V25.13 · Release Readiness.** Base verificada `54197db3d625e5a6cbfe606a9cf4fdf4b093a401` em `feature/v25-total-assurance`. Parecer de preparação para 18/12/2026. Site estático separável após aceite e autorização. Uso real do painel bloqueado por contrato de produção privada, validações de destino e aceites por recorte. A operação definitiva depende de autorização expressa do proprietário. [Relatório](docs/V25-13-RELATORIO.md) · [Matriz](docs/V25-13-MATRIZ-BLOQUEADORES.md) · [Checklist](docs/V25-13-CHECKLIST-FINAL.md)

**V25.12.1 · ICON Pharma — Homologação humana concluída.** O proprietário confirmou a V25.12 em **11/11** e a V25.12.1 em **12/12 em 18/12/2026**, sem ajustes solicitados. Migration 40 instalada, curadoria do proprietário ativa e Central de revisão acessível na homologação. O Simulax passou por pesquisa, seleção, preenchimento, edição individual e preservação do padrão original. A aprovação é funcional e fictícia. As 67 fichas permanecem pendentes de validação farmacológica profissional. [Relatório técnico](docs/V25-12-1-RELATORIO.md) · [Procedimento e reversão](docs/V25-12-1-ACESSO-PROPRIETARIO.md)

Histórico **V25.11 — Easy Experience**. A regressão integrada local aprovou o instalador privado 36 e os fluxos de Agenda e jornada. A homologação visual, a instalação no destino e o reteste no Preview seguem pendentes. [Entrega V25.11](docs/V25-11-RELATORIO.md)

V25.8 concluída com homologação técnica parcial e parecer de lançamento não apto. Base V25.7 `e0f7250`, preservada pelo snapshot `snapshot/v25-7-pre-v25-8`. Branch `feature/v25-total-assurance`. [Relatório final](docs/V25-RELATORIO-FINAL.md)

## Checkpoints

| Checkpoint | Estado | Evidência ou condição de retomada |
| --- | --- | --- |
| V25.1 · Inventário e revisão técnica | Entregue com pendência | Inventário técnico, pendências históricas, achados, correção do executor SQL e validações focadas. Revisão independente em aberto. [Inventário](docs/V25-INVENTARIO.md) · [Evidências](docs/v25/VALIDACAO-V25-1.md) |
| V25.2 · Segurança e isolamento entre clínicas | Entregue no escopo local | Duas instâncias fictícias, chaves ES256 separadas, ACLs explícitas e validação HTTP do isolamento. [Relatório](docs/V25-2-RELATORIO.md) · [Provisionamento](docs/V25-PROVISIONAMENTO.md) |
| V25.3 · Homologação funcional | Parcial | Jornada de 23 etapas, 12 lotes SQL e retestes Chromium aprovados. Sem reteste bidirecional naquela rodada. A V25.4 revalidou o isolamento na versão atual. Homologação humana em aberto. [Relatório](docs/V25-3-RELATORIO.md) · [Matriz](docs/V25-MATRIZ-FUNCIONAL.md) |
| V25.4 · Integridade clínica e financeira | Entregue com parecer técnico parcial | Odontograma, PDFs, valoração de estoque, correções de lint SQL, regressões e isolamento local bidirecional. Aceites especializados e operações sem política em aberto. [Relatório](docs/V25-4-RELATORIO.md) |
| V25.5 · Performance e recuperação | Entregue com parecer técnico parcial | Carga, ajuste do Caixa, restauração efetiva e RPO/RTO locais. Latência de pico e infraestrutura comercial abertas. [Relatório](docs/V25-5-RELATORIO.md) |
| V25.6 · UX, acessibilidade e dispositivos | Entregue com parecer técnico parcial | 81 rotas inventariadas, correções de foco, largura e contraste retestadas no Chromium. Firefox, WebKit, leitor de tela e aparelhos físicos pendentes. [Relatório](docs/V25-6-RELATORIO.md) |
| V25.7 · Inteligência artificial | Entregue com parecer técnico parcial | Cálculos independentes, SQL, Chromium e bloqueio de produção aprovados. Pendentes o reteste em duas instalações e a seleção do serviço de avaliação geral na RPC. [Relatório](docs/V25-7-RELATORIO.md) |
| V25.8 · Homologação humana e preparação comercial | Entregue com parecer técnico parcial | Firefox, WebKit, leitores de tela, aparelhos físicos, implantação, custos, validações humanas e especializadas, matriz de lançamento, relatório final e ZIP sanitizado. |

## V25.8 · Checkpoints de retomada

Base validada `e0f7250` e snapshot `snapshot/v25-7-pre-v25-8`. As 28 migrations da base continuam intactas.

| Checkpoint | Estado | Evidência ou condição |
| --- | --- | --- |
| A · Correções técnicas | Entregue | Resolução da avaliação geral pelo slug canônico, regressão SQL e isolamento dirigido em `1f48461`. [Relatório](docs/V25-8-RELATORIO.md) |
| B · Segurança, performance e recuperação | Entregue com parecer parcial | Isolamento bidirecional e restauração da massa maior aprovados em `4fb7db6`. Latência do Caixa, PITR e revisão independente seguem abertos. [Relatório](docs/V25-8-RELATORIO.md) |
| C · Compatibilidade e homologação | Entregue com parecer parcial | Chromium dirigido aprovado em `8d5373d`. Firefox, WebKit, aparelhos, leitores de tela e aceites especializados continuam em aberto. [Homologação humana](docs/V25-HOMOLOGACAO-HUMANA.md) |
| D · Implantação e infraestrutura | Documentado, homologação de destino pendente | Procedimento e matriz para 1 a 100 clínicas em `b10075f`. [Implantação](docs/V25-IMPLANTACAO-COMERCIAL.md) |
| E · Viabilidade e operação | Documentado, contratação pendente | Seis cenários, minuta e procedimentos de operação em `0746765`. [Custos](docs/V25-CUSTOS-OPERACIONAIS.md) |
| F · Consolidação e pacote | Entregue | Matriz, parecer de lançamento não apto, pacote sanitizado e tag `snapshot/v25-8-final`. [Relatório final](docs/V25-RELATORIO-FINAL.md) |

## V25.9 · Private Edition

A preparação para uso exclusivo da Dra. Larissa Correia parte de `e934270`, preservado pelo snapshot `snapshot/v25-8-pre-v25-9-private`. Prazo-alvo de 18/12/2026. O parecer comercial geral da V25.8 permanece vigente. [Relatório](docs/V25-9-RELATORIO.md)

| Checkpoint | Estado |
| --- | --- |
| A · Caixa | Ensaio privado, diagnóstico de disponibilidade e regressão dirigida. [Desempenho](docs/V25-9-PERFORMANCE-CAIXA.md) |
| B · Configuração individual | Ensaio local aprovado em banco exclusivo, com dois perfis AAL2, catálogo e navegação do agendamento, Caixa e oito restrições validadas na API e no banco. [Configuração](docs/V25-9-RELATORIO.md#b--configuração-individual) |
| C · Infraestrutura e segurança | Instruções e custos registrados. Backup AES-256 restaurado na segunda instalação fictícia, com 105 verificações e controles privados coincidentes. Aceite no destino em aberto. [Infraestrutura](docs/V25-9-INFRAESTRUTURA.md) |
| D · Homologação prática | Bancada fictícia em loopback, roteiro de um dia, teste Chromium em duas larguras e fichas por aparelho preparados. Acesso compartilhado, aparelhos físicos e aceites humanos pendentes. [Homologação](docs/V25-9-HOMOLOGACAO.md) |
| E · Decisão de implantação | Matriz, manual e checklist entregues. Parecer restrito à preparação da homologação fictícia. Uso real depende de destino, aceites, validação operacional e autorização específica. [Decisão](docs/V25-9-LIBERACAO.md) |
| F · Homologação remota | Candidato de Preview privado, auditoria SQL e roteiro de publicação preparados. A comprovação no Supabase remoto, acesso Vercel dos dois avaliadores e MFA individual permanecem pendentes. [Checkpoint F](docs/V25-9-HOMOLOGACAO-REMOTA.md) |

## V25.10 · Finalização privada

Base V25.9-F `991d7eb`, preservada em `snapshot/v25-9-f-pre-v25-10`. A auditoria SQL e a jornada fictícia local passaram. A comprovação remota permanece em aberto por bloqueio do proxy. [Checklist externo](docs/V25-10-ACESSO.md)

| Checkpoint | Estado |
| --- | --- |
| A · V25.9-F | Auditoria consolidada verificada em banco descartável. Metadados do GitHub confirmaram o deployment F. MFA e escopo dos operadores remotos seguem pendentes. |
| B · Jornada integrada | Chromium, HTTP, RPC e banco local confirmaram cadastro, arraste, conflito, atendimento, prontuário, plano, orçamento e financeiro com dois perfis fictícios. |
| C · Site institucional | Plano publicado. Build e sondas locais confirmaram páginas institucionais abertas, painel e Portal fechados e envio público bloqueado. [Plano](docs/V25-10-PUBLICACAO.md) |
| D · Operação real | Instalação sem seed validada em Postgres descartável. Modo real, infraestrutura, backup, recuperação e aceites no destino seguem pendentes. |
| E · GO/NO-GO | Preparação entregue. Uso real permanece NO-GO. [Relatório](docs/V25-10-RELATORIO.md) · [Matriz](docs/V25-10-OPERACAO.md) |

## V25.10.1 · Agenda Pro remota

Base `397a020`. Fix da Agenda interna com o agendamento público fechado e recuperação idempotente validada localmente. O Preview precisa da migration incremental no Supabase de homologação após autorização. [Causa, arquivos e validação](docs/V25-10-1-RELATORIO.md)

## V25.10.2 · Homologação completa

Base `97371a2`. O proprietário confirmou 32 migrations no destino, a concessão de homologação, Agenda Pro, Recepção e as principais operações financeiras. [Relatório](docs/V25-10-2-RELATORIO.md)

## V25.10.3 · Correções da homologação online

Base `d88270c`, preservada em `snapshot/v25-10-2-pre-v25-10-3`. Testes dirigidos da jornada clínica, PDFs, conversão, estoque e sessão foram executados localmente. Instalação incremental e reteste no Preview pendentes. Produção segue bloqueada. [Relatório e SQL](docs/V25-10-3-RELATORIO.md)

## V25.10.4 · Design System e simplificação operacional

Base `ed3f486` no snapshot `snapshot/v25-10-3-pre-v25-10-4`, entrega em `f7b7b03`. O proprietário confirmou a migration 34 na homologação e aprovou o padrão visual dos módulos avaliados. [Design System](docs/design-system/ICON-DESIGN-SYSTEM.md) · [Relatório](docs/V25-10-4-RELATORIO.md)

## V25.10.5 · Ajuste final da Agenda Pro

Base `f7b7b03` no snapshot `snapshot/v25-10-4-pre-v25-10-5`. Semana de segunda a domingo, jornadas administrativas por dia e exceções por data. Ensaios SQL e Chromium locais aprovados. A migration privada 35 aguarda aplicação autorizada e reteste no Preview. Produção bloqueada. [Relatório](docs/V25-10-5-RELATORIO.md)

## V25.11 · Easy Experience

Base `be65840`, preservada em `snapshot/v25-10-5-pre-v25-11`. Checkpoints `7f6bfc4` (inventário e referências), `e368fe4` (rotinas integradas e migration 36), `94fdd1a` (fixture e comparativo) e `0fbf8e9` (teclado e cabeçalho móvel). A publicação institucional continua em branch própria. A instalação da migration 36 no Supabase e a aprovação visual permanecem pendentes. [Relatório](docs/V25-11-RELATORIO.md) · [Matriz](docs/design-system/v25.11/MATRIZ.md)

## Revisão dos instaladores 35 e 36

Compatibilidade de formatação e correspondência única verificadas sobre uma base descartável com 34 migrations. A sequência até 36, o rollback em divergências e as regressões de Agenda, CPF, AAL2, escopo e RLS passaram. A última contagem informada na homologação remota é 34. [Migration 35](docs/V25-10-5-RELATORIO.md) · [Migration 36](docs/V25-11-RELATORIO.md)

## Retomada

- A V25.7 preservou os hashes das 28 migrations. A jornada da V25.3 foi reexecutada na V25.5, inclusive com uma janela pública futura. [Relatório da V25.5](docs/V25-5-RELATORIO.md)

- Preserve a base integrada fictícia nas 24 migrations e use instâncias descartáveis para escopo adicional. A migration V25.2 foi exercitada somente nas clínicas fictícias. Use as chaves e processos separados de cada instância. [Hashes históricos](docs/v25/migrations.sha256) · [Matriz de isolamento](docs/V25-ISOLAMENTO.md)
- Reaproveite lint, TypeScript, build, configuração, bloqueio de produção, regressões SQL direcionadas e matriz HTTP conforme revisão da versão. Use evidência da V25.3 para a jornada funcional e os cenários de exceção. [Validação V25.1](docs/v25/VALIDACAO-V25-1.md) · [Relatório V25.2](docs/V25-2-RELATORIO.md)
- Para uma decisão comercial, valide a infraestrutura externa de cada clínica, os segredos internos de serviços, o bind histórico fora do escopo da demonstração, backup e restauração, e os controles jurídicos e de privacidade. [Segurança](docs/V25-SECURITY.md)
- Conserve abertas as pendências de homologação independente, humana e especializada. A produção permanece bloqueada. O uso real e a autorização comercial pertencem ao proprietário. [Pendências históricas](docs/v25/PENDENCIAS-HISTORICAS.md)
