# ICON Management — Design System e direção operacional aprovada

**Aprovação visual do proprietário: 15/12/2026.** Referência de evolução V25.10.4. Os sete PNGs em `referencias/` são mockups conceituais, não telas implementadas, especificações de dados ou evidência de testes. Dados, nomes, valores, contagens e rótulos de versão dos mockups são ilustrativos; nunca copiá-los como dados de aplicação. A aprovação abrange a direção visual e a simplificação operacional; não autoriza funcionalidades novas implícitas nas imagens, uso real ou mudanças de segurança.

## Referências e precedência

| Arquivo | Aplicação |
|---|---|
| `01-ficha-produto.png` | Referência principal: cadastro, movimentação rápida, preços, saldo e histórico numa ficha integrada. |
| `02-contas-a-pagar.png` | Resumos, filtros, tabela, ações financeiras. Aplicar também a recebíveis e baixas. |
| `03-odontograma.png` | Identificação do paciente, arcada, edição direta e histórico contextual. |
| `04-compras.png` | Busca, seleção, itens, fornecedor, valores e total visível antes da confirmação. |
| `05-ficha-produto-alternativa.png` | Complemento: abas e histórico detalhado; não torna imagem de produto ou novas métricas obrigatórias. |
| `06-agenda-pro.png` | Hierarquia, filtros e painel de agendamento. **Não substituir a grade de horários por uma lista.** Preservar quadrados e drag-and-drop existentes; lista é apenas visualização complementar se já suportada. |
| `07-prontuario.png` | Cabeçalho do paciente, abas, dados agrupados, histórico e atalhos sujeitos às permissões. |

## Sistema visual

Preservar Quiet Luxury: porcelana `#FBF8F2`, areia `#E8DDCC`, champagne `#C6A875`, dourado `#A38753`, taupe `#8E8070`, marrom `#332C25`. Títulos Cormorant Garamond, textos e controles Figtree, reutilizando fontes e tokens existentes. Menu marrom com ícones consistentes, seleção dourada discreta, cabeçalhos claros, bordas finas, cartões sem excesso de sombra. Contraste WCAG AA, foco visível, estados de interação e tema escuro completo. Não copiar gradientes, rótulos, numeração FDI incorreta, imagens ilustrativas de produtos ou dados pessoais fictícios dos mockups literalmente. Odontograma deve manter anatomia, numeração FDI e legendas clínicas corretas.

Proposta técnica de escala (ajustar à base existente): espaçamentos 4/8/12/16/24/32 px, campos com min-height 40–44 px, botões alinhados aos campos, raios 8–12 px, grids responsivos com `minmax(0,1fr)`, rótulos e ajuda em linhas próprias para não deslocar controles. Formulários largos divididos por assunto; campos de mesma linha alinhados no topo, controles com mesma altura, ajuda abaixo dos controles. Evitar muitos campos comprimidos numa linha. Layout de duas colunas onde útil, uma coluna em mobile. Tabelas com valores alinhados, estados legíveis e rolagem localizada quando necessária; nenhuma rolagem horizontal da página. Usar componentes compartilhados para cabeçalho, filtros, KPIs, campos, ações, tabelas, abas, drawers, mensagens, estados vazios e de carregamento. Não criar biblioteca paralela se os componentes existentes puderem evoluir.

## Diretrizes de operação

O objetivo é reduzir navegação e cliques. Ações relacionadas devem ficar juntas, com ação primária evidente e confirmação proporcional ao risco. Não substituir operações reais por botões decorativos. Preservar contratos, autorização, histórico, validações e recuperação idempotente. Nunca misturar dados reais e fictícios. Expor somente dados que o perfil pode acessar. Estados de erro devem orientar solução e não exibir segredos.

### Estoque, compras e cadastros

Ficha única de material: dados editáveis, fornecedor, unidades e conversão, limites, localização, saldo, custo médio, preço de referência, última compra, histórico e ações rápidas. Cadastrar saldo inicial e movimentar entrada/saída/ajuste na mesma tela, inclusive sem pedido quando permitido. Cada movimento deve registrar quantidade, unidade, custo aplicável, lote/validade quando exigidos, autor, motivo e data. Não sobrescrever saldo/custo histórico nem editar diretamente movimentos consolidados; utilizar lançamentos auditados e compensações. Preço de referência não reavalia estoque retroativamente. Preço de venda apenas se aplicável e suportado, sem inventar fluxo de venda. Preservar precisão, FEFO, custo médio, bloqueios e conciliação contábil. Compra rápida opcionalmente gera obrigação financeira explícita e idempotente; não duplicar título ou entrada. Preservar fluxo de pedido e recebimento parcial. Busca no seletor com materiais disponíveis, botão novo material sem perder pedido, fornecedor preferencial sugerido (editável), subtotal, desconto, frete e total. Cadastros financeiros reutilizam catálogo existente.

### Agenda e recepção

Remover antecedência mínima para criação, remarcação e encaixe administrativos (horário atual e curto prazo), em interface, APIs, RPCs e disponibilidade. Não relaxar automaticamente regras de agendamento público, que segue fechado. Preservar sobreposição, bloqueios, jornada, capacidade, duração, permissões e idempotência; não inferir autorização para retroagir consultas. Manter grade dia/semana/mês, intervalos e arraste. Recepção com ações claras e acesso direto ao prontuário da consulta exata; preservar horários efetivos, não confundir com horário previsto.

### Clínica

Ficha do paciente com atalhos para anamnese, evolução, odontograma, documentos, planos, orçamentos e financeiro conforme perfil. Odontograma com ação Editar/Registrar, criação guiada do rascunho vinculado à consulta em foco sem trocar de aba, seleção de dente/superfície, condição e procedimento, situação e histórico. Correções em rascunho preservam trilha; finalizados somente via adendo previsto, nunca reescritos. Manter vínculo correto, regras de início efetivo e sigilo. Não simplificar removendo requisitos de integridade clínica. Documentos fictícios sem validade formal; preservar PDF A4, download, impressão e autorização.

### Financeiro e demais módulos

Contas a pagar/receber, cartão e caixa: resumos calculados pelo sistema, filtros alinhados, ações próximas, detalhes de títulos, pagamentos, estornos, histórico, conversão de orçamento sem cobrança duplicada. Controladoria, DRE, conciliação, laboratório, CRM, indicadores, Intelligence, lista de espera, solicitações, configurações, auditoria, catálogo, planos, documentos, portal ensaio e visão geral: aplicar os mesmos componentes e hierarquia sem inventar regras ou funcionalidades novas. Portal público continua fechado. Site institucional mantém design já aprovado; alterações aqui são no painel administrativo.

## Estado e limites

Base relatada `ed3f486` (V25.10.3), branch `feature/v25-total-assurance`; verificar HEAD e documentos antes de editar. Supabase de homologação com 33 migrations conforme evidência do proprietário. Instalador clínico 20261215000300 foi adaptado na execução remota para aceitar whitespace por regex, com exatamente uma ocorrência e mesmas verificações; conciliar/documentar variante no GitHub, sem reaplicar ou falsificar histórico. Reteste V25.10.3 ainda não foi consolidado: não declarar corrigidos online PDF, evolução, conversão, estoque e sessão sem evidência. Agenda/Recepção aprovadas anteriormente; nova ocorrência de antecedência deve ser resolvida. Superadministrador exclusivo do Preview fictício; MFA, RLS, auditoria, proteção Vercel e bloqueios de produção preservados. Não alterar Supabase remoto nem publicar produção sem autorização. Sem novos projetos, sem novas contas. Não tornar imagens públicas: referências em `docs/`, não em `public/`.

## Critérios de aceite e entrega

1. Snapshot pré-V25.10.4 e revisão dos componentes e contratos existentes.
2. Implementar componentes comuns e módulos prioritários (estoque/compras, clínica, Agenda/Recepção, financeiro); aplicar padrão progressivamente ao restante com checkpoints, sem reconstruir módulos.
3. Verificar desktop 1440/1920, tablet 768 e mobile 390/360; claro/escuro, teclado, contraste, labels longos, estados de erro, alinhamento e ausência de overflow. Capturas reais comparáveis aos PNGs aprovados, incluindo fluxos abertos e preenchidos. Não usar mockup como evidência de implementação.
4. Lint, TypeScript, build, testes direcionados de banco/HTTP/Chromium, regressão de Agenda drag-and-drop/recepção/financeiro, testes de estoque (saldo inicial, entradas, consumo, ajuste, custos e duplicidades), clínica (vínculo, edição guiada, adendo), PDF e sessão. Testar permissões profissional e proprietário e bloqueio de produção.
5. Se houver migration, entregar instalador único transacional, testado contra estado equivalente às 33 migrations remotas, pré e pós-condições, registro de histórico e SHA-256. Não alterar migrations históricas nem banco remoto. Documentar divergências e instruções precisas de execução.
6. Publicar somente na branch autorizada, relatório V25.10.4, screenshots reais, lista do que foi efetivamente testado, pendências, roteiro reduzido de reteste e atualização de AGENTS.md/PROJECT-STATE.md/V25-STATE.md para referenciar este design system. Produção segue NO-GO até modo definitivo, destino, segurança, restauração e aceites necessários.

## V25.11 · Easy Experience

A hierarquia parte da rotina do dia. O cabeçalho oferece pesquisa universal por teclado. Resultados usam rótulos curtos e ações autorizadas. A seção ativa mantém o contexto do paciente, atendimento ou item. Use o componente de painel lateral existente para tarefas simples, preserve o rascunho original ao abrir um cadastro auxiliar e recolha campos complementares. Confirme gravações com a resposta real da operação. Vazio, falha e valor zero têm estados distintos.

A paleta Quiet Luxury, Cormorant Garamond, Figtree, foco visível e contraste em ambos os temas se aplicam também aos atalhos e painéis novos. Preserve o desenho e a anatomia aprovados do odontograma e as regras clínicas e financeiras existentes. [Pranchas e observações](v25.11/referencias/README.md) · [Matriz de telas](v25.11/MATRIZ.md)
