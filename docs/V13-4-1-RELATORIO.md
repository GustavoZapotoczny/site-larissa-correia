# ICON Management V13.4.1 — Integração e confiabilidade

## Resumo

O formulário público V12 e o painel Agenda Pro agora podem ser iniciados na mesma origem local com `npm run dev:integrated`. No Codex, a origem configurada é `http://127.0.0.1:3560`. A área administrativa usa AAL2 e o site usa a mesma capacidade do PostgreSQL local. A homologação pelo proprietário está pendente. O bloqueio de produção permanece em vigor.

## Snapshot e preservação

A branch era `work`, com HEAD `ec5d53f4716a79cc4138cb9a271f8db5151aec62`. O snapshot `snapshot/v13-4-pre-v13-4-1` foi criado antes dos ajustes e aponta para `542c1f3a47fc6b658420d92a81b8926a8b9aa990`. Os quatro snapshots anteriores continuam disponíveis. Para recuperação seletiva, abra um checkout separado com `git worktree add --detach ../icon-v13-4 snapshot/v13-4-pre-v13-4-1` e compare os arquivos. A base primária tinha 204 atendimentos fictícios na inspeção. Os testes preservaram essa base e usaram transações adicionais com identidades fictícias. Os testes destrutivos usaram bancos descartáveis. As sete migrations anteriores tiveram os hashes conferidos. [Estado inicial e migrations](tests/v13-4-1/PRESERVACAO.txt)

## Servidores identificados

| Instância | Código e inicialização | Estado verificado |
| --- | --- | --- |
| Porta 3550 | Cópia da V13.4 em `/tmp/icon-home-preview.3lZ5dC`, `next dev --hostname 127.0.0.1 --port 3550` | Site 200, painel 404, agendamento com aviso de indisponibilidade e API pública 503 |
| Porta 3553 | Cópia da V13.4 em `/tmp/icon-admin-preview.FBi5QC`, `next dev --hostname 127.0.0.1 --port 3553` | Painel 200, API pública 503 mesmo na origem do painel |
| Porta 3560 | V13.4.1 em Next.js development. Origem única, iniciada com `dev:integrated` | Site, catálogo, formulário, Agenda Pro e APIs locais na mesma origem |

Nos comandos usados para iniciar as duas prévias anteriores, a 3550 abriu o site com as integrações desligadas. A 3553 definiu `APP_ENV=test`, `ADMIN_TEST_ENABLED=true`, origem própria e chave publicável do Supabase local. A integração pública e seus requisitos de configuração ficaram fora dos dois processos. O HTML antigo oferecia “Abrir demonstração” porque o estado do botão consultava somente `NODE_ENV`. O modo efetivo do formulário era indisponível, com `agenda_fechada`. A porta 3550 deixava de consultar o banco pela API pública fechada. A inspeção não encontrou evidência de bancos distintos. [Respostas observadas](tests/v13-4-1/DIAGNOSTICO.txt)

Na instância integrada, `APP_ENV=test`, `ADMIN_TEST_ENABLED=true`, `BOOKING_TEST_ENABLED=true` e `BOOKING_DEMO_ENABLED=false`. A origem exata é `http://127.0.0.1:3560` e o gateway usado pelas duas interfaces é `http://127.0.0.1:54321`. A chave publicável só habilita autenticação administrativa. O servidor usa a chave privilegiada local nas RPCs públicas já aprovadas pela V12. Os valores privados ficam fora do relatório. A configuração valida as origens e o catálogo antes de iniciar. Em produção, os dois fluxos de gravação continuam fechados.

## Cinco ocorrências da homologação

| Ocorrência | Diagnóstico e alteração | Verificação |
| --- | --- | --- |
| Registrar no site e localizar | A API pública 503 impedia gravar. O CTA antigo apontava para uma rota fechada. O cabeçalho agora conduz ao seletor do Contato e o modo integrado mostra “Escolher data e horário”. Uma solicitação existente só aparece no período e escopo consultados, por isso o procedimento explica como usar a data e o protocolo. | Navegação pela Home e pelo Contato, pré-cadastro fictício, protocolo, origem e duração na agenda. Capturas 01–10. |
| Confirmar solicitação | Na tentativa relatada, o percurso público não chegou à gravação. O banco já possuía confirmações anteriores e o código de confirmação não precisou ser reescrito. A operação exige a concessão explícita, AAL2 e estado Solicitado. | Confirmação pela interface, com Administrador e Recepção, seguida de recarga e conferência da mesma referência e protocolo. Capturas 11–12. |
| Refletir a consulta administrativa no site | A API pública indisponível impedia comparar a oferta. A capacidade pertence ao recurso reservado; outro profissional elegível pode manter o horário público disponível. | Teste com clareamento, que tem um único profissional nas fixtures. Criar, remarcar, cancelar, bloquear e liberar alteram os horários esperados. Capturas 13–17. |
| Atualizar a outra aba | A revisão encontrou uma falha de implementação. Uma leitura pendente era ignorada por ciclos seguintes e pela volta do foco, sem prazo no navegador. Intervalo, foco e autorização do caso relatado não foram registrados, então o gatilho daquele episódio permanece indeterminado. | Leitura com prazo de cinco segundos, polling a cada oito segundos em abas visíveis e substituição da leitura anterior quando a aba volta ao foco. A grade que já carregou fica visível após falha temporária, com aviso. |
| Consultar auditoria | Os registros operacionais existiam no banco. A interface misturava os 40 registros mais recentes e não oferecia busca pela referência do atendimento. O acesso dependia de `admin.audit`. O perfil e o filtro usados pelo proprietário naquele teste não foram observados. | A página abre em operações da agenda, permite filtrar por operação e referência e oferece paginação e vista de acessos. O teste confirma pela interface e localiza a linha correspondente por referência. Captura 19. |

As correções de configuração e navegação envolvem `scripts/dev-integrated.mjs`, `BookingReason.tsx`, `Contact.tsx`, `Header.tsx` e `src/app/agendamento/page.tsx`. O painel concentra as leituras em `useAgendaData.ts` e a recuperação em `useAgendaCommand.ts`. A página de auditoria e a migration incremental `20261207124401` mantêm a consulta vinculada às permissões existentes.

## Recuperação de gravação e segurança

A V13.4 guardava a chave de uma tentativa no componente do painel. Fechar ou recarregar descartava esse estado e uma nova tentativa podia receber uma chave nova quando o resultado anterior ainda era desconhecido. A V13.4.1 guarda por aba apenas um UUID aleatório, a categoria da operação e o horário de início. O armazenamento é separado por conta autenticada. O formulário e seus contatos ficam fora desse armazenamento.

**Verificar operação anterior** consulta o resultado vinculado ao autor autenticado, à permissão da operação e ao escopo armazenado. O PostgreSQL usa a mesma trava transacional do agendamento. Se a gravação já terminou, o painel recupera sua referência. Se a tentativa ainda não virou registro e está na janela verificável, o banco a encerra para rejeitar uma requisição original atrasada. Após o prazo de retenção, o painel informa a incerteza e exige conferência da agenda e da auditoria. A nova tabela fica com RLS e sem acesso direto por papéis do gateway.

Um teste de navegação encontrou também um envio nativo do login por GET antes da hidratação. A reprodução ocorreu com uma conta fictícia descartada. Os formulários de login e MFA agora declaram POST e aguardam a hidratação para enviar. O teste em navegador com JavaScript desativado valida o estado inicial. Nenhuma credencial da reprodução integra o pacote.

## Validação e evidências

- Na rodada final, a outra aba recebeu a alteração em 5,99 s e a sessão independente da Recepção em 8,04 s. As duas estavam visíveis e a atualização ocorreu sem recarga. Um evento de foco emulado testou separadamente a substituição de uma leitura pendente. [Execução integrada](tests/v13-4-1/INTEGRADO.txt)
- A regressão da Agenda Pro cobriu criação de 90 e 45 minutos, persistência, remarcação pelo painel, arraste entre horários, dias e profissionais, dez remarcações seguidas, conflitos, cancelamento e bloqueios. Os resultados incluem teclado, toque emulado, larguras de 360 a 1920 px e axe-core. [Agenda Pro](tests/v13-4-1/AGENDA-REGRESSAO.txt) · [Arraste](tests/v13-4-1/DND.txt)
- Uma instância local do build de produção devolveu 404 para o login e a API administrativa e 503 para o envio público, mesmo com as flags de teste ativas. A produção continua bloqueada. [Verificação](tests/v13-4-1/PRODUCAO-FINAL.txt)
- [Consolidado de testes, resultados e limitações](tests/v13-4-1/RESULTADOS.md)
- [Índice das evidências visuais](screenshots/v13-4-1/INDICE.md)
- [Comparação com o snapshot e lista de arquivos alterados](tests/v13-4-1/GIT-ALTERACOES.txt)
- [Instruções para Windows e Codex](ADMIN-LOCAL-INTEGRADO.md)
- [Manifesto de arquivos da revisão](tests/v13-4-1/MANIFESTO-ZIP.txt)

Prontuários, Documentos Clínicos e Orçamentos mantêm suas rotas planejadas. A V13.5 fica fora desta entrega. O ambiente utiliza apenas dados fictícios. Homologação em aparelhos físicos e aceite pelo proprietário permanecem pendentes.

A documentação técnica foi consultada na versão instalada do Supabase CLI 3.5.0. [Changelog do CLI](https://github.com/supabase/cli/releases/tag/v3.5.0) · [Funções no banco](https://github.com/supabase/supabase/blob/master/apps/docs/content/guides/database/functions.mdx) · [RLS](https://github.com/supabase/supabase/blob/master/apps/docs/content/guides/database/postgres/row-level-security.mdx)
