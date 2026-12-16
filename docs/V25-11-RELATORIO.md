# V25.11 · ICON Management Easy Experience

Base `be65840` preservada em `snapshot/v25-10-5-pre-v25-11`. O inventário inicial registrou 84 arquivos de entrada de páginas e APIs. A V25.11 acrescenta a visão financeira e a API de pesquisa. [Matriz](design-system/v25.11/MATRIZ.md) · [Design System](design-system/ICON-DESIGN-SYSTEM.md)

- **Visão geral e busca.** KPIs diários consultados nas fontes autorizadas, próximos atendimentos, pendências, tarefas e ações rápidas. Ctrl+K pesquisa pacientes, consultas (14 dias anteriores e 27 seguintes), orçamentos por paciente, materiais, fornecedores e funcionalidades. CPF exige consulta pelo número completo e perfil cadastral autorizado.
- **Agenda e recepção.** Cadastro dentro do agendamento mantém serviço, data, hora e profissional. Duração administrativa ajustável de 10 a 240 minutos permanece associada à reserva na remarcação. A fila e a ficha resumida estão acessíveis na mesma área. O cadastro rápido mantém nascimento e telefone obrigatórios e as regras de responsável legal.
- **Clínica.** Resumo, anamnese, odontograma e evolução preservam o paciente selecionado. Atalhos por tipo de documento preenchem o atendimento quando a RPC confirma elegibilidade. A emissão e seus requisitos continuam sujeitos ao profissional e ao estado do registro.
- **Orçamentos e financeiro.** Criação em painel lateral, pesquisa de procedimentos no plano, total estimado e navegação financeira integrada. Valores definitivos e aceites financeiros são validados pelo banco.
- **Estoque, laboratório e gestão.** Pesquisa abre a ficha de material. Nova guia laboratorial usa painel lateral mantendo plano e vínculos. Tarefas do CRM e encaixes aparecem na rotina diária. Configurações agrupam atalhos já autorizados.
- **Referências.** Quatro pranchas renderizadas foram consideradas separadamente. Os seis PNGs originais citados em caminhos do Windows aguardam upload como arquivos acessíveis. [Registro](design-system/v25.11/referencias/README.md)

## Instalação privada

[SQL transacional único revisado](../supabase/private/20261215000600_icon_admin_easy_experience.sql) · SHA-256 `924533c2c778c2217caa3fbdd01f9783f6ad7e3cb3c6137dbd0c9d1e9c06a83e` · MD5 `fd86200474922f30678c8901456e15a0`.

O instalador exige a migration 35 e o agendamento público fechado. Se o destino ainda tiver 34 migrations, depende primeiro da instalação autorizada da V25.10.5. Em uma base com 35, a saída esperada é `V25.11 instalada | 36 | true`. O SQL modifica apenas as definições listadas e mantém separada a duração de catálogo. A instalação e o reteste no Supabase remoto aguardam autorização.

A revisão preventiva tornou as nove comparações de definições tolerantes a variações de formatação, com exigência de correspondência única. `node scripts/v25/homologation-owner-db.mjs --installer-compatibility` validou a instalação 35 → 36, rollback por definição incompatível e as regressões de CPF e da duração no PostgreSQL descartável.

## Validação

| Área | Resultado |
| --- | --- |
| Lint, TypeScript e build | `npm run lint`, `npx --no-install tsc --noEmit` e `npm run build` aprovados. |
| Configuração e sessão | 10 testes aprovados, com verificação de origem, AAL2, recuperação e perfis do Preview. |
| PostgreSQL | Instalação 36, CPF exato, bloqueio de acesso indevido, duração persistida, arraste, idempotência, conflito e 20 leituras autorizadas aprovados em instância descartável. A jornada cobriu FDI, documentos, conversões total e parcial, compras, recebimento, lote, movimentação, Financeiro, Controladoria, Laboratório, CRM e Copilot. |
| Teclado e cabeçalho | `Ctrl+K`, pesquisa por CPF, fechamento com `Escape` e devolução do foco aprovados na compilação final. Perfil compacto e nome completo no menu verificados a 360 e 390 px. |
| Produção simulada | Home `200`, painel, pesquisa administrativa e Portal `404`, envio de solicitação pública `503`. |
| Migrações | As migrations históricas mantêm o conteúdo de `be65840`. O novo SQL fica em `supabase/private`. |
| Chromium | Cadastro dentro da Agenda, rascunho preservado, duração real de 45 min, ficha resumida na Recepção, odontograma permanente e decíduo, atendimento e PDF, orçamento, tema escuro, estoque e guia de laboratório. Layout sem rolagem horizontal da página em 360, 390, 768, 1440 e 1920 px na Agenda, Recepção, Pacientes e Financeiro. As recusas por escopo e AAL1 passaram. |

O ensaio inicial da Agenda ficou sem vagas próximas da meia-noite. A fixture passou a escolher um dia com janela suficiente, mantendo a data local para os testes financeiros. A regressão completa passou com a mudança.

O Chromium executou a interface Next.js com sessão fictícia e transporte local para as RPCs reais do PostgreSQL. O ensaio do Preview com TOTP dos operadores fica para a homologação remota. [Capturas](design-system/v25.11/capturas/README.md)

O checkpoint de código `0fbf8e9` recebeu status de build bem-sucedido da Vercel. O funcionamento no Supabase remoto depende da instalação autorizada e da homologação. [Preview privado](https://vercel.com/zapotoczy/icon-private/CG66mFjJr7FdCMwovsXp2uyYbgjv) · [Comparativo](design-system/v25.11/COMPARATIVO.md)

## Roteiro de homologação

1. Entre no Preview privado com MFA. Busque um paciente fictício por nome, telefone e CPF e confira os resultados permitidos com a conta profissional.
2. Abra a Agenda no fim de semana e cadastre um paciente a partir de uma consulta já preenchida. Ajuste a duração, confirme, remarque por arraste e confira a persistência e a recusa de sobreposição.
3. Abra o paciente pela Recepção. Consulte a evolução e os documentos do atendimento correto. Valide a prévia, a impressão e o download do PDF.
4. Prepare um orçamento e revise o total. Confira o recebimento com confirmação explícita e a emissão de uma guia laboratorial. Use estoque e compras pelos fluxos integrados.
5. Confirme os dois temas, os atalhos de teclado e a separação do site institucional.

## Limites

- A área de exames e imagens segue pendente de armazenamento clínico autorizado. Os itens orçados continuam vinculados ao plano. A ficha rápida oferece atalhos para as áreas autorizadas e o detalhamento financeiro permanece em sua tela de origem.
- BI, CRM e laboratório aproveitam as telas e regras existentes. A cobertura de navegação e os estados capturados estão documentados na matriz. O prazo, o custo e a transição da guia continuam sujeitos ao plano e às permissões aplicáveis.
- Produção administrativa e agendamento público permanecem bloqueados. A homologação no navegador físico e o desempenho no destino remoto seguem pendentes.
