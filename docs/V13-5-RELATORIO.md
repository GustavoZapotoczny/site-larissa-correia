# ICON Management V13.5 — Reception Pro

## A. Resumo executivo

A V13.5 conecta a Reception Pro, a Central de Solicitações e a Smart Waiting List à Agenda Pro e ao agendamento público. Os atendimentos mantêm a identidade lógica e o protocolo da V12. A saída é um marco independente do término. A lista consulta a mesma disponibilidade do site e confirma encaixes em uma transação. O ambiente usa exclusivamente dados fictícios e mantém o bloqueio de produção.

## B. Estado inicial e snapshot

A branch ativa era `work`, HEAD `ec5d53f4716a79cc4138cb9a271f8db5151aec62`. A árvore continha alterações rastreadas e não rastreadas da V13.4.1. O snapshot `snapshot/v13-4-1-pre-v13-5` aponta para `98850d7b804a02589788c55078ad1f9d42359cfa`. Os cinco snapshots anteriores foram preservados. Para consultar a base, use um checkout separado com `git worktree add --detach ../icon-v13-4-1 snapshot/v13-4-1-pre-v13-5`. O snapshot foi criado com índice alternativo, preservando a árvore de trabalho. [Comparação e hashes](tests/v13-5/PRESERVACAO.txt)

## C. Arquitetura

Uma origem Next.js usa o Supabase local e os mesmos registros de reserva. As novas leituras usam POST para manter termos de busca e protocolos fora da URL. Mutações reutilizam o contrato e o controlador recuperável da Agenda Pro. [Arquitetura](ADMIN-RECEPTION-ARCHITECTURE.md) · [Contratos](ADMIN-RECEPTION-API.md)

## D. Banco de dados

As oito migrations existentes foram verificadas por SHA-256. As novas migrations acrescentam jornada, lista, filtros e recibos. As correções incrementais desambiguam a busca por protocolo, aceitam a ausência de término antes do início e permitem que recibos da lista sem encaixe tenham escopo da clínica. A reserva, as restrições de sobreposição e as associações existentes permanecem integradas. [Schema](DATABASE-SCHEMA.md)

## E. Reception Pro

Quadro diário com quatro etapas, situações complementares, filtros, indicadores, cronômetro e painel de detalhes. A chegada, o início, o término, a saída e a falta são autorizados e carimbados pelo servidor. Saída excepcional exige motivo administrativo. Correção manual de horários ficou pendente. [Estados](ADMIN-RECEPTION-STATES.md) · [Regras](ADMIN-RECEPTION-RULES.md)

## F. Central de Solicitações

Consulta a origem pública com filtros por protocolo, data, profissional, serviço e situação. Confirmação, remarcação e cancelamento usam os contratos existentes. O vínculo leva à data no calendário. [Central](ADMIN-REQUESTS.md)

## G. Smart Waiting List

Cadastro e edição de preferências, histórico, cancelamento e encerramento. Sugestões consideram serviço, recurso, data, faixa, duração e preparação. Confirmação revalida a vaga e persiste a associação junto com o atendimento. [Lista](ADMIN-WAITING-LIST.md) · [Compatibilidade](ADMIN-WAITING-LIST-MATCHING.md)

## H. Jornada completa

Duas identidades fictícias distintas fizeram o percurso pela Home, formulário e protocolo. Administrador e Recepção confirmaram os pedidos, registraram os quatro marcos e reencontraram o histórico após recarregar. Na rodada concluída, a sessão independente refletiu a chegada em 8,32 s, sem recarregar. A captura de auditoria usa a referência do atendimento. [Rodada concluída](tests/v13-5/RECEPTION-BROWSER-3.txt)

## I. Concorrência

As mutações compartilham a trava de agenda e validam versão. A concorrência usa a combinação de trava transacional, restrição de reserva e índice de atendimento efetivo por profissional. Os testes isolados incluem 20 conexões concorrendo por uma vaga, estados incompatíveis e idempotência. [Resultados SQL](tests/v13-5/RESULTADOS.md)

## J. Idempotência

A chave e o digest do comando ficam no recibo em PostgreSQL. A tentativa de interface compartilha a chave entre módulos na mesma aba. A recuperação distingue gravação, tentativa encerrada e resultado incerto. O navegador guarda somente chave, operação e início da tentativa, com escopo por conta. [Contratos](ADMIN-RECEPTION-API.md)

## K. Permissões

A matriz cruza teto do perfil, concessão persistida, AAL2, usuário ativo e escopo. Dentista vê seu próprio recurso. Início e conclusão pela Recepção dependem de concessões específicas. Financeiro preserva acesso ao financeiro ilustrativo. [Matriz](ADMIN-PERMISSIONS.md)

## L. Segurança

Tabelas privadas têm RLS, grants revogados e FKs. As RPCs expostas são acessíveis com papel autenticado e verificam sessão e escopo. Login e MFA permanecem protegidos antes da hidratação. O bloqueio de produção também se aplica às novas rotas. [Segurança](ADMIN-SECURITY.md)

## M. Auditoria

As categorias Jornada da recepção e Lista de espera e encaixes separam os eventos operacionais. As mutações registram autor, operação, referência, correlação, estado e horário em sua própria transação. A tela usa referências e autores abreviados. [Auditoria da jornada](screenshots/v13-5/INDICE.md)

## N. Indicadores

Os indicadores operacionais são calculados em dados persistidos. Ausência de amostra ou erro apresenta travessão. O painel financeiro continua ilustrativo. [Métricas](ADMIN-OPERATIONAL-METRICS.md)

## O. Interface

O tema claro e o tema escuro usam o design system administrativo. Os módulos compactam filtros e indicadores no celular. A Reception Pro seleciona uma etapa por vez em telas estreitas. Acessibilidade automatizada e navegação em navegador emulado constam nos resultados. [Testes](tests/v13-5/RESULTADOS.md)

## P. Desempenho

Os builds da base e da V13.5 foram repetidos com o mesmo Node e Next.js local. O quadro operacional pagina em 30 resultados e delimita os intervalos consultados. A atualização visual do cronômetro permanece no navegador. [Bundles e volume](tests/v13-5/DESEMPENHO.md)

## Q. Testes

O consolidado registra os horários de São Paulo, comandos, duração, erros intermediários e códigos de retorno. Três rodadas rápidas conferiram autenticação e leitura dos três módulos. As suítes completas têm rodadas próprias. Fica pendente repetir consecutivamente por três vezes todas as suítes completas de integração. [Consolidado](tests/v13-5/RESULTADOS.md)

## R. Preservação das versões anteriores

O formulário V12, as permissões administrativas e os controles da Agenda Pro continuam no mesmo projeto. Os hashes históricos passaram. A rodada final mediu 6,19 s para outra aba e 8,94 s para outra sessão. A regressão sobre dados acumulados revelou que um cancelamento histórico podia encobrir uma reserva ativa no mesmo horário. A grade agora prioriza a reserva e mantém a consulta ao histórico por filtros e teclado. As rodadas de navegador constam no consolidado. [Preservação](tests/v13-5/PRESERVACAO.txt)

## S. Evidências

As capturas vêm da interface local sobre dados fictícios. As montagens são identificadas no índice. Cada evidência indisponível tem sua situação indicada. [Índice visual](screenshots/v13-5/INDICE.md)

## T. Utilização local

Execute `npm run dev:integrated` com o Supabase local ativo e migrations aplicadas. A origem verificada é `http://127.0.0.1:3560`. Use conta fictícia com concessões da V13.5 e MFA. [Guia de acesso e fluxo](ADMIN-LOCAL-INTEGRADO.md)

## U. Pendências

A matriz de evidências separa verificações aprovadas em automação e cenários pendentes. Correção administrativa de horários permanece pendente. O teste isolado final também verificou encaixe concorrente com uma criação administrativa e com o encerramento da própria entrada. Permanecem na homologação futura testes em celulares físicos, revisão com leitores de tela e validação humana.

Para uso real, ainda faltam recuperação de MFA, segurança de rede e firewall, revisão da exposição das portas Docker, backups e restauração testada, retenção, purga, política de logs, revisão jurídica e de segurança e validação de dados, profissionais, serviços e jornadas oficiais. A auditoria npm registrou sete avisos de severidade baixa na cadeia de desenvolvimento, com zero alertas na execução de dependências de produção. V14 e módulos clínicos e financeiros definitivos ficam fora do escopo.

## V. Pacote de revisão

`ICON-MANAGEMENT-V13.5-REVISAO.zip` reúne fontes relevantes, migrations, testes e evidências sanitizadas. O manifesto interno usa SHA-256 por arquivo. A integridade, tamanho, total de entradas e SHA-256 do arquivo completo ficam no recibo externo publicado na entrega.

## W. Preparação para a V13.6

As tarefas futuras de homologação e a preservação de Documentos Clínicos estão documentadas. [Preparação](V13-6-PREPARACAO.md)

## Referências técnicas

A implementação usa o Supabase CLI 3.5.0. As RPCs com privilégio de definidor são limitadas ao papel autenticado, usam caminho de busca vazio e qualificam as relações privadas. A autorização é validada dentro da função. [Changelog 3.5.0](https://github.com/supabase/cli/releases/tag/v3.5.0) · [Funções PostgreSQL no Supabase](https://github.com/supabase/supabase/blob/master/apps/docs/content/guides/database/functions.mdx) · [RLS](https://github.com/supabase/supabase/blob/master/apps/docs/content/guides/database/postgres/row-level-security.mdx)
