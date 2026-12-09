# V12 — Agendamento com Supabase | ICON Smile Clinic

## Resumo executivo

A V12 conecta o formulário de seis etapas da V11 a uma agenda PostgreSQL no Supabase local. A rota calcula disponibilidade por serviço, jornada, pausas, bloqueios, antecedência, duração e capacidade. O registro transacional cria contato mínimo, pedido, evento e chave de idempotência e devolve um protocolo de teste com o estado **Solicitado**.

A demonstração da V11 continua disponível mediante configuração de desenvolvimento. A integração usa apenas dados fictícios. Produção mantém a rota de informação e o caminho de contato. O ponto local `snapshot/v11-pre-v12`, commit `4a66f07`, versionou o conteúdo existente antes das alterações sem trocar a branch ou modificar o índice de trabalho.

## Entrega e arquivos

| Grupo | Arquivos |
| --- | --- |
| Banco e execução local | `supabase/config.jsonc`, `supabase/seed.sql` e as três migrations abaixo. |
| API Next.js | `src/app/api/agendamento/{servicos,disponibilidade,solicitacoes}/route.ts`. |
| Servidor | `src/lib/agendamento/server/{config,database,database.types,http,notification-contract}.ts`. |
| Contrato e adaptadores | Novos `src/lib/agendamento/{protocolo-api,http-client}.ts`. Ajustes em `types.ts` e `validation.ts`. O adaptador demonstrativo continua separado. |
| Integração V11 | `src/app/agendamento/page.tsx`, novo `BookingTest.tsx` e ajustes em `BookingWizard.tsx`, `BookingDemo.tsx`, `AvailabilitySteps.tsx`, `BookingFields.tsx` e `BookingSummary.tsx`. |
| Dependências e manutenção | `.env.example`, `.gitignore`, `package.json`, `package-lock.json`, `README.md`, gerador de tipos e quatro suítes em `scripts/`. |
| Documentação e evidências | Oito documentos da V12, capturas em `docs/screenshots/v12/` e resultados em `docs/tests/v12/`. |

A Home, o hero, os CTAs de produção, o catálogo, as páginas institucionais, a política de publicação do blog e o simulador conservaram suas implementações. O processamento das imagens do simulador permanece local ao navegador.

### Migrations

1. `20261202000100_booking_schema.sql` cria 13 tabelas, RLS, chaves, índices e a exclusão GiST por profissional.
2. `20261202000200_booking_operations.sql` implementa quatro RPCs, cálculo em São Paulo, registro atômico, idempotência, rate limiting e gatilhos.
3. `20261202000300_booking_administration.sql` prepara autorização com segundo fator, regras de estado, remarcação, bloqueios, auditoria, anonimização e purga.

A configuração, o diagrama relacional e os contratos detalhados estão em [Supabase local](SUPABASE-SETUP.md), [Esquema](DATABASE-SCHEMA.md), [API](API-AGENDAMENTO.md), [Regras](BOOKING-RULES.md) e [Segurança](SECURITY.md).

## Testes e evidências

| Verificação | Classificação | Resultado |
| --- | --- | --- |
| Instalação, CLI, migrations, seed, tipos e reset | Implementado e testado | Supabase CLI 3.5.0, PostgreSQL 17 e tipos gerados do banco. A criação também foi verificada em PostgreSQL 17 isolado. O reset local reaplicou as três migrations e o seed. |
| Configuração e separação de ambientes | Implementado e testado | Quatro testes Node.js, modo demonstrativo explicitamente habilitado em desenvolvimento, modo com banco restrito a loopback e tentativa de habilitação em produção bloqueada. |
| Escopo do catálogo, disponibilidade, contato e recibo | Implementado e testado | API Next.js com Zod, filtros e fuso, duração por serviço, jornada, feriados, bloqueios, protocolo aleatório, e-mail opcional e sem identificação de profissional ou contato nas respostas. |
| Integridade, ocupação e idempotência | Implementado e testado | 20 conexões PostgreSQL simultâneas confirmadas pela barreira consultiva. Uma gravação, 19 conflitos e zero órfãos. Outros 20 reenvios simultâneos com a mesma chave devolveram um único protocolo. Reenvio alterado foi rejeitado. |
| Regras agregadas e administrativas | Implementado e testado | Sobreposição parcial, horários contíguos, preparo e finalização, dois profissionais, cancelamento e liberação, bloqueio concorrente e remarcação concorrente. Falha injetada após a gravação do evento provocou rollback de todos os registros associados. |
| RLS, grants e acesso privilegiado | Implementado e testado | Papéis `anon` e `authenticated` bloqueados em consultas a dados privados, status, logs e papéis administrativos. Gateway testado com chaves locais e um JWT autenticado de teste. A função interna rejeita AAL1, perfis inativos e escopo indevido. |
| Limites e tratamento de falhas | Implementado e testado | Validação de origem, campo excedente, tamanho inclusive em streaming, rate limiting persistente e respostas sanitizadas. A interrupção local do PostgREST produziu estado de erro, seguido de nova consulta ao banco durante a recuperação. |
| Fluxo V11 com API e banco | Implementado e testado | Playwright verificou seis etapas, tratamento pré-selecionado, horário tomado durante a revisão, dados preservados, pedido persistido, clique duplo, recibo recuperado após perda de resposta, encerramento e retorno de foco. |
| Responsividade e regressão | Implementado e testado | Chromium automatizado em 360, 390, 430, 768, 1280, 1440 e 1920 px, com movimento reduzido e checagem de rolagem horizontal. Foram abertas Home, Catálogo, Simulador, Blog, Sobre, Contato e Molar 3D. |
| Lint, TypeScript e build | Implementado e testado | `npm run lint`, `tsc --noEmit` e `npm run build`. A build de produção mostrou o contato no lugar do calendário e recusou os endpoints de agendamento. |
| Privacidade e retenção | Parcialmente implementado | Minimização, versão do aviso, anonimização de contato, retenção configurável e purga interna. Política definitiva, backup, restauração com dados reais e rotina de titulares dependem de aprovação e infraestrutura futuras. |
| MFA administrativo | Parcialmente implementado | TOTP habilitado na configuração local e autorização AAL2 testada via claims SQL. Matrícula, recuperação, contas reais, autorização HTTP e interface dependem da V13. |
| Notificações, CAPTCHA e V13 | Parcialmente implementado | Contrato de intenção de notificação, desenho de outbox, configuração reservada para CAPTCHA e operações internas. Provedores, worker, telas administrativas e uso público permanecem pendentes. |
| Dispositivos físicos e ativação | Pendente | As verificações de tela foram emuladas. Agenda oficial, textos, contatos, revisão de segurança, revisão jurídica e aprovação da clínica são condições para eventual piloto. |

Comandos e saídas no diretório [evidências automatizadas](tests/v12/). A tabela de pendências jurídicas está em [LGPD](LGPD-PENDENCIAS.md). A próxima fase tem os contratos descritos em [Preparação para V13](V13-PREPARACAO.md).

## Desempenho local

As 12 consultas HTTP aquecidas de disponibilidade registraram p50 de 19 ms e p95 de 37 ms. Uma gravação de teste levou 36 ms. A amostra foi coletada em desenvolvimento com Supabase local. [Medições HTTP](tests/v12/HTTP.txt) O plano de 31 dias registrou cerca de 8,5 ms de execução no PostgreSQL com a base fictícia. A consulta de sobreposição usou o índice GiST da constraint em um `Index Only Scan`. O cálculo de disponibilidade usa uma consulta em conjunto, sem consultas por profissional a partir do Node.

A build indicou cerca de 165 kB de JavaScript inicial para a Home e 136 kB para `/agendamento`. A inspeção de chunks verificou o isolamento dos segredos. O SDK fica em módulos `server-only`. Os resultados descrevem o ambiente local. Tráfego real, escalabilidade da trava global de uma clínica e latência de serviços futuros exigem medições próprias. [Planos SQL](tests/v12/PLANOS-SQL.txt) · [Build](tests/v12/BUILD.txt) · [Bundle](tests/v12/BUNDLE.txt)

## Capturas

- [Conexão de teste](screenshots/v12/01-conexao-desktop.png), [calendário](screenshots/v12/02-calendario-desktop.png), [horários](screenshots/v12/03-horarios-desktop.png) e [revisão com campo de contato mascarado](screenshots/v12/04-revisao-desktop.png).
- [Horário ocupado durante a revisão](screenshots/v12/05-horario-ocupado-desktop.png), [solicitação registrada e protocolo de teste](screenshots/v12/06-solicitacao-registrada-desktop.png) e [falha real do serviço](screenshots/v12/07-falha-servidor-desktop.png).
- [Calendário mobile](screenshots/v12/08-calendario-mobile.png), [horários mobile](screenshots/v12/09-horarios-mobile.png) e [produção bloqueada](screenshots/v12/10-producao-bloqueada.png).

## Ambiente e próximos requisitos

O proxy da nuvem rejeitou a verificação interna de saúde do Auth e o registro inicial de imagens do CLI. O próprio CLI obteve as imagens pelo registro oficial alternativo. A API do Auth respondeu 200 em uma verificação direta, o PostgREST e o banco passaram nos testes e o CLI reaplicou as migrations localmente. Nenhum projeto, migration ou serviço remoto foi usado para o agendamento.

Antes de ativar um fluxo real, a clínica precisa definir agenda, vínculos profissionais, serviços, prazos e resposta a solicitações. A abertura exige uma etapa explícita de implementação e validação para as rotas de produção, os protocolos e a base oficial. Também precisa aprovar o aviso, a política de retenção, o processo de titulares, a confirmação de consultas, os contatos oficiais e os canais de notificação. A infraestrutura futura deve passar por revisão jurídica e de segurança, testes em dispositivos físicos e testes no ambiente de destino com TLS, backups e proteção de borda.
