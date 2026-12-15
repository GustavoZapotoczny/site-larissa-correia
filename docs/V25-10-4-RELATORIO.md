# V25.10.4 — Refinamento visual e simplificação operacional

Validação técnica local com dados fictícios. Aprovação visual do resultado e homologação no Preview pendentes. A entrega está na branch `feature/v25-total-assurance`. A base `ed3f486` está em `snapshot/v25-10-3-pre-v25-10-4`. As sete referências foram analisadas individualmente e registradas em `edd0ea6`, fora de `public/`. [Design System](design-system/ICON-DESIGN-SYSTEM.md)

## Alterações

| Área | Resultado |
| --- | --- |
| Estoque | Ficha reúne dados do material, saldo inicial com custo, entrada, saída, contagem, preços, lote, última compra e histórico. Preço de referência e custo médio têm papéis distintos. |
| Compras | Seleção de material ativo, cadastro no pedido sem limpar o rascunho, sugestão de fornecedor, subtotais, descontos, frete e total. Na entrada rápida com pagamento a prazo, pedido, recebimento e conta a pagar pertencem à mesma transação idempotente. |
| Clínica | Odontograma FDI com vistas permanente, decídua e mista, seleção de superfícies, histórico e criação guiada de evolução ligada à consulta. Correções preservam a trilha. Evolução finalizada recebe adendo. A ficha do paciente tem atalhos conforme as permissões. |
| Agenda e Recepção | A Agenda interna aceita horários a partir do minuto atual, incluindo criação, remarcação e encaixe. Regras de capacidade, bloqueio e conflito permanecem. A grade dia/semana/mês e a remarcação por arraste seguem disponíveis. A Recepção mantém o acesso ao atendimento exato. |
| Financeiro | Indicadores calculados com os registros de origem, filtros alinhados e ações de pagamento e recebimento junto aos títulos. A ficha do paciente abre os recebíveis da pessoa selecionada após a instalação. |
| Componentes compartilhados | Cabeçalhos, ficha de identificação, abas, botões, KPIs, campos e tabelas seguem a direção Quiet Luxury. Os demais módulos recebem os ajustes de base e mantêm seus fluxos. |

Arquivos centrais em `src/components/admin/{Inventory,Clinical,ClinicalOdontogram,PatientProfile,Agenda,AgendaTimeline,Finance,Primitives}.tsx`, `src/app/admin/admin.css`, rotas administrativas, contratos em `src/lib/admin/` e regressões em `scripts/v25/`.

## Validação

| Verificação | Resultado |
| --- | --- |
| Compilação | `npm run lint`, `npx --no-install tsc --noEmit`, `npm run build` e `git diff --check`. |
| PostgreSQL isolado | Instalador aplicado sobre 33 migrations equivalentes. AAL1 e emissor indevido recusados, perfil profissional preservado, agendamento público fechado. Regressão de Agenda, Recepção, prontuário, adendo, orçamento, financeiro e estoque. |
| Integridade | Conflito de agenda, repetição idempotente, recusa de retroação, saldo inicial, FEFO, ajuste, custo, rollback da compra com categoria inválida, conta única, conversão total/parcial e vínculo clínico com o profissional correto. |
| Produção | Sondas locais com configuração de produção confirmaram Home 200, Agenda/Estoque/Portal 404 e envio público indisponível (503). |
| Chromium | 6 telas a 1440, 1920, 768, 390 e 360 px sem transbordamento da página. Foco por teclado, tema escuro, grade e confirmação após arraste. Ficha preenchida, troca de unidades, rascunho de compra preservado, filtros, dentições e vínculo clínico. |
| Sessão | 17 testes de configuração e autenticação. No Chromium, a sessão renovada exigiu nova confirmação, com uma única chamada de gravação à RPC. |
| Contraste | Dez pares principais verificados em temas claro e escuro. Contraste de texto secundário de 6,07:1 e 7,16:1. Ações primárias de 6,27:1 e 8,12:1. |
| PDFs | Três documentos clínicos e uma proposta em A4, com marca de documento fictício. Respostas de download e impressão verificadas. A proposta recusou acesso sem MFA. |

O Chromium executou as interfaces reais com dados sintéticos exportados do ensaio SQL e respostas controladas de autenticação/RPC. Persistência, autorização e integridade foram verificadas separadamente no PostgreSQL. Dispositivos físicos, leitor de tela e aceite do proprietário seguem pendentes.

## Capturas reais

- [Ficha integrada de estoque](design-system/capturas/01-ficha-integrada-1440.png) · [Compras](design-system/capturas/02-compras-1440.png) · [Contas a pagar](design-system/capturas/03-contas-a-pagar-1440.png)
- [Odontograma](design-system/capturas/04-odontograma-1440.png) · [Ficha do paciente](design-system/capturas/05-ficha-paciente-1440.png)
- [Grade da Agenda](design-system/capturas/06-agenda-grade-1440.png) · [Nova consulta](design-system/capturas/07-agenda-agendamento-1440.png)
- [Odontograma mobile](design-system/capturas/08-odontograma-mobile-390.png) · [Financeiro em tema escuro](design-system/capturas/09-financeiro-tema-escuro-1920.png)

## Instalador de homologação

- [SQL incremental único](../supabase/private/20261215000400_icon_admin_workspaces.sql) · SHA-256 `e704e3f4690987d17d0c75f01bf94281bb3754f2d926f1af73d57f15d852624f` · MD5 `345ec6966be2720ecbba6b5f6539616e`.
- As 30 migrations da pasta histórica e os instaladores privados anteriores permaneceram intactos. O PostgreSQL descartável reproduziu a variante clínica informada pelo proprietário. A nova pré-condição verifica uma única ocorrência semântica com tolerância a espaçamento e confirma os dois gatilhos clínicos ativos. O arquivo histórico do Preview e seu hash exato não foram obtidos.
- Após autorização, confira o hash e execute o arquivo inteiro uma única vez no SQL Editor do projeto fictício, com 33 migrations e o agendamento público fechado. A saída esperada é `V25.10.4 instalada`, `34` e `agendamento_publico_fechado = true`. Se uma pré-condição falhar, preserve a base e encaminhe o erro sanitizado para revisão.
- O Supabase remoto ficou sem alterações nesta etapa. Os novos comandos e filtros dependentes de banco só podem ser homologados depois da instalação.

## Reteste no Preview após a instalação

1. Com a conta autorizada e MFA, abra a Agenda. Crie uma consulta fictícia no curto prazo, remarque pela grade e confirme a ausência de conflito. Abra a consulta exata pela Recepção.
2. Na ficha, abra o odontograma, crie o rascunho vinculado, registre uma superfície e confira o histórico. Valide download e impressão A4 dos documentos fictícios e proposta.
3. Em estoque, registre saldo inicial, saída e ajuste. Faça uma entrada com conta a pagar e confira o vínculo e o total no Financeiro. Confira também o filtro de recebíveis na ficha.
4. Repita com a conta profissional para verificar os limites de acesso. Confirme o agendamento público fechado. Uso real segue bloqueado.
