# V22 — ICON Business Intelligence

10 de dezembro de 2026. Homologação local com dados fictícios. Base V21 `99ebda4`, snapshot `snapshot/v21-pre-v22`, branch `feature/v22-icon-bi`. Produção bloqueada.

## Entrega e critérios dos indicadores

- Painel executivo em `/admin/indicadores` com análises, recortes compatíveis, gráficos navegáveis por teclado, tabelas paginadas, alertas internos e exportações protegidas. A consulta informa fonte, critério, data de atualização e período de comparação.
- Datas inclusivas em America/Sao_Paulo. Mês, trimestre e ano comparam janelas de calendário consecutivas. Recorte personalizado compara o mesmo número de dias anteriores. Séries agrupam semanas em recortes curtos e meses nos demais. Cada indicador distingue ausência de dados, indisponibilidade e zero observado.
- Financeiro adota a DRE da V18 em caixa ou competência. Custos de estoque e laboratório entram uma vez pelas regras originais. O caixa operacional usa eventos efetivados da V17, incluindo liquidações e estornos, com transferências e saldos de abertura fora do fluxo.
- Títulos emitidos, aceites da V16 e recebimentos efetivos têm datas e indicadores próprios. Um aceite histórico é contado por proposta, inclusive quando ela é substituída depois. As estimativas comerciais ficam fora da receita. A inadimplência divide saldo vencido por saldo a receber no corte. Metas financeiras somam meses completos com cobertura integral.
- Rentabilidade por centro usa a DRE classificada. Contribuição direta por tratamento exige título de item único, registro de realização e custos diretos com vínculo verificável no período. Tributos, rateios indiretos e custos de vínculos ambíguos seguem para homologação contábil.
- Novos pacientes usam cadastro ativo. Atendidos e recorrentes contam pessoas distintas, com recorrência a partir de duas visitas concluídas na janela. Retorno exige visita concluída anterior ao período. Comparecimento divide visitas concluídas pela soma de concluídas e faltas.
- Ocupação divide os minutos reservados dentro das janelas úteis pelos minutos configurados após bloqueios. Horários concorrentes são unidos antes da soma. Tempo efetivo, espera e duração usam apenas os marcos registrados nas jornadas concluídas. A métrica clínica conta finalizações no próprio escopo profissional, sem conteúdo do prontuário.
- No CRM, o funil divide etapas atingidas até o corte por oportunidades da coorte. Conversões e perdas no período usam eventos distintos. A atribuição usa o responsável no evento. Estimativas de oportunidades abertas e follow-ups são posições atuais. Ticket médio usa o aceite de propostas vinculadas, em centavos.
- Estoque usa saldo e custo histórico de movimentos, com compensações e quantidades por unidade de consumo. Alertas usam mínimo, saldo e validade no corte. Laboratório usa primeiro recebimento, previsão registrada nesse evento, ordens abertas atrasadas, retrabalhos e custos reconhecidos. A visão de desempenho exibe entregas e pontualidade por fornecedor.
- Metas mensais para leads, conversões, atendimentos e entregas têm concessão explícita, histórico imutável e justificativa. Os recortes organizacionais completos exibem as metas, e os alertas são determinados pelos valores das fontes.

## Segurança, limitações e pré-lançamento

- AAL2 e concessão de BI com interseção das permissões de origem. Os filtros usam dimensões autorizadas. Dentistas têm escopo próprio. Privilégios diretos das tabelas, funções auxiliares e fontes internas permanecem restritos. Concessões preexistentes seguem preservadas.
- CSV protege células contra fórmulas. PDF tem identificação fictícia. Ambos incluem indicadores, critérios, comparação e detalhamento da página solicitada. Os cálculos permanecem no banco.
- Histórico de capacidade, estoque e saldos deriva de eventos disponíveis e das configurações vigentes. Alterações antigas de jornada, bloqueio ou cadastro podem limitar a reconstrução. O dashboard não estima margem integral por tratamento, CAC ou ROI sem atribuição verificável.
- Isolamento entre clínicas, provisionamento, backup, restauração e recuperação continuam obrigatórios antes do lançamento. A V23 mantém a auditoria do Portal do Paciente, e a V25 mantém a Total Assurance.

## Validação

- Lint, TypeScript e build Next.js. SQL da V22 em base descartável com histórico fictício, incluindo verificações independentes de DRE, estornos, transferências, arredondamentos, atribuição, denominadores e controle de acesso.
- Regressões direcionadas da V21 e da V20. Revisão de código dos caminhos de autorização, agregação, datas, filtros, granularidade e exportação.
- Chromium confirmou MFA, navegação por teclado, gráficos, filtros, CSV protegido, PDF, tema escuro, tela móvel e bloqueio de produção.
- As 21 migrations anteriores permanecem idênticas. Aplicada `20261210000100_icon_bi.sql` exclusivamente à base integrada de teste. Os 22 identificadores conferem, e as impressões dos dados de 83 tabelas anteriores coincidem antes e depois, incluindo contas e concessões.
- [Dashboard executivo](screenshots/v22/dashboard-executivo.png) · [Análise financeira](screenshots/v22/analise-financeira.png) · [Análise operacional](screenshots/v22/analise-operacional.png)
- [Supabase JS 2.120.0](https://github.com/supabase/supabase-js/releases/tag/v2.120.0) · [CLI 3.5.0](https://github.com/supabase/cli/releases/tag/v3.5.0) · [RLS](https://supabase.com/docs/guides/database/postgres/row-level-security) · [Funções](https://supabase.com/docs/guides/database/functions)
