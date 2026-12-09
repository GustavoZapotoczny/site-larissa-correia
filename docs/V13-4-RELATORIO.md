# ICON Management V13.4 — Agenda Pro

## A. Resumo executivo

A Agenda Pro usa o PostgreSQL local da V12 para ler atendimentos, criar consultas, confirmar solicitações, remarcar, cancelar, criar bloqueios e liberar horários. O site público e a administração usam a mesma disponibilidade. A interface mantém a identidade ICON e os módulos planejados. A versão segue em validação local com dados fictícios.

## B. Estado inicial e snapshot

A branch de trabalho é `work`, com HEAD inicial `ec5d53f4716a79cc4138cb9a271f8db5151aec62`. O snapshot `snapshot/v13-3-1-pre-v13-4` aponta para `5a7b95bd5dfa4793608fb1f296a9a0eeb5709a7a` e inclui as versões anteriores do workspace. A referência profissional já existente nos textos institucionais foi mantida na cópia local de recuperação. A cópia para revisão externa suprime essa identificação. Uma recuperação segura pode ser feita em checkout separado com `git worktree add --detach ../icon-v13-3-1 snapshot/v13-3-1-pre-v13-4`. A lista de alterações em relação ao snapshot está nas [evidências Git](tests/v13-4/GIT-ALTERACOES.txt).

## C. Arquitetura

O painel usa componentes especializados para calendário, gestos e operações. A API valida a origem, os campos e a sessão. O banco aplica permissões e disponibilidade no momento da escrita. A leitura é atualizada após gravação, quando a janela recebe foco e a cada dez segundos em abas visíveis. A implementação usa [o contrato HTTP](ADMIN-AGENDA-API.md) e [a arquitetura descrita](ADMIN-AGENDA-ARCHITECTURE.md).

## D. Banco de dados

As migrations `20261204172202` e `20261204173215` adicionaram o ID lógico de atendimento, a retenção de resultados idempotentes, os endpoints administrativos, concessões explícitas e mais detalhes de auditoria. O ID lógico associa as revisões da V12 ao atendimento e mantém o protocolo público original. O banco local está com as sete migrations aplicadas. Os hashes das cinco anteriores são idênticos ao snapshot. [Migrations verificadas](tests/v13-4/PRESERVACAO.txt)

## E. Agenda Pro

A grade exibe dia, semana e mês e filtra por profissional, status e busca. Eventos de 45 e 90 minutos ocupam alturas proporcionais à duração. Os intervalos de 15, 30 e 60 minutos são configurações de visualização. Os formulários consultam o servidor e apresentam erros de jornada, revisão, capacidade e acesso. A linha do horário usa o fuso de São Paulo, inclusive com o navegador em outro fuso.

## F. Drag and drop

O gesto é limitado a uma alça para preservar a rolagem e a abertura de detalhes. Pointer Events, captura de ponteiro e um limiar de oito pixels controlam a prévia. O destino abre o painel para validação e confirmação. O histórico só muda após a transação. A alternativa por teclado ou painel usa o mesmo comando. Os resultados por cenário constam das [evidências](tests/v13-4/RESULTADOS.md). [Implementação do arraste](ADMIN-AGENDA-DND.md)

## G. Integração pública

Os testes SQL e HTTP usam a disponibilidade e a criação reais da V12. A agenda local identifica a origem pública pelo protocolo e mantém esse vínculo durante o ciclo de vida. Na terceira rodada integrada, a Recepção autenticada confirmou pela interface uma solicitação registrada no site. A suíte pública validou as seis etapas, a recusa após conflito, a recuperação do protocolo após perda da resposta e a navegação responsiva. [Regressão pública](tests/v13-4/PUBLICO.txt)

## H. Concorrência e idempotência

A prova com 20 conexões aceitou uma consulta e recusou 19, com zero contatos órfãos. As corridas de duas remarcações para o mesmo destino e de uma operação administrativa contra uma solicitação pública permitiram um vencedor em cada disputa. Duas criações simultâneas em profissionais distintos completaram com sucesso. Um conflito preserva a origem e a revisão vigente. [Resultados SQL](tests/v13-4/AGENDA-DB-1.txt)

## I. Permissões e segurança

O Administrador e a Recepção podem receber concessões de escrita expressas. O Dentista tem leitura restrita ao recurso próprio por padrão. O Financeiro fica fora da agenda. A verificação ocorre na interface, na API e no banco. A sessão AAL2 e as portas loopback continuam obrigatórias. O bloqueio da build de produção permanece ativo. [Matriz](ADMIN-PERMISSIONS.md) · [Segurança](ADMIN-AGENDA-SECURITY.md)

## J. Auditoria

As operações registram ator, evento lógico, profissional, situação e origem. A remarcação distingue acionamento por painel ou arraste. As reexecuções idempotentes retornam o resultado existente e preservam o histórico. A auditoria do Supabase no ambiente local fica acessível ao perfil autorizado.

## K. Interface

A versão mantém sidebar, cabeçalho, contraste, temas, tipografia e superfícies do protótipo administrativo. A agenda exibe pausas e a origem pública, com leitura diária como padrão no celular. A interação foi exercitada em Chromium desktop e larguras emuladas. A validação física permanece pendente.

## L. Desempenho

A build de referência e a V13.4 foram comparadas com gzip por arquivo do manifesto do App Router. A Home ficou em 161,41 KiB e o agendamento em 146,96 KiB, contra 144,79 KiB da base. A Agenda Pro passou de 110,32 para 144,91 KiB, com validação dos contratos e a interface de operações persistidas. A inspeção de 69 artefatos estáticos confirmou ausência das chaves privadas locais no cliente. As medições do endpoint público aquecido foram p50 de 50 ms e p95 de 137 ms em 12 leituras locais. Em outras 12 requisições por caso, a leitura semanal autenticada apresentou p50 de 90 ms e p95 de 190 ms. A consulta de horários apresentou p50 de 77 ms e p95 de 763 ms durante a execução concorrente dos testes locais. Latência externa e carga em produção permanecem fora da medição. [Bundles públicos](tests/v13-4/BUNDLES.txt) · [Bundle administrativo](tests/v13-4/BUNDLE-ADMIN.txt) · [HTTP](tests/v13-4/HTTP.txt) · [Medições administrativas](tests/v13-4/PERFORMANCE-ADMIN.txt)

## M. Testes

As três rodadas consecutivas de regressão administrativa e as três rodadas concluídas da suíte integrada passaram. Os comandos, durações, resultados reais e falhas intermediárias constam no [consolidado](tests/v13-4/RESULTADOS.md). Os testes SQL usaram bancos descartáveis isolados no PostgreSQL Docker. A rodada histórica introduziu dados antes das migrations da Agenda Pro. O site e a autenticação foram testados com Next.js local e Chromium emulado.

## N. Preservação da V12 e V13.3.1

Os hashes confirmam a integridade das cinco migrations anteriores. O relatório de bundles também verifica o sitemap, o bloqueio administrativo e a ausência do código administrativo nos chunks de entrada das rotas públicas. Prontuários, Orçamentos e Documentos Clínicos permanecem planejados no menu compatível com o perfil. [Comparação Git](tests/v13-4/GIT-ESTATISTICA.txt)

## O. Evidências

As 40 capturas reais, a demonstração em vídeo e as descrições estão no [índice visual](screenshots/v13-4/INDICE.md). Os logs sanitizados estão em [docs/tests/v13-4](tests/v13-4/RESULTADOS.md).

## P. Instruções locais

Use as credenciais do próprio Supabase local e um perfil fictício provisionado pelo projeto. Execute as migrations pendentes contra o stack local pelo comando `npx --no-install supabase migration up`. Inicie `npm run dev` e abra `/admin/login` na origem loopback configurada em `NEXT_PUBLIC_SITE_URL`. Para repetir os testes, configure `SUPABASE_STATUS_ENV` com a saída privada de status da instância. [Setup oficial do projeto](ADMIN-LOCAL-SETUP.md)

## Q. Pendências e aceite

A [matriz de aceite](tests/v13-4/ACEITE.md) e o [consolidado](tests/v13-4/RESULTADOS.md) diferenciam o que foi implementado e testado, os cenários parciais e a cobertura ainda pendente. A homologação depende da revisão independente e do aceite do proprietário. Uso em produção permanece bloqueado.

## R. Pacote de revisão

O ZIP reúne fontes relevantes, todas as migrations, tipos, scripts, evidências e documentação. Identificações pessoais foram suprimidas da cópia de conteúdo usada para a revisão. O manifesto relaciona o tamanho e o hash de cada entrada. A mensagem de entrega informa o tamanho e SHA-256 do arquivo completo. [Manifesto](tests/v13-4/MANIFESTO-ZIP.txt)

## S. Preparação da V13.5

O trabalho se limita ao documento de [preparação da V13.5](V13-5-PREPARACAO.md), que registra as decisões sobre recepção, fila e encaixe para uma etapa futura.
