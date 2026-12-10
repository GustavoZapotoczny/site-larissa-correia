# V24 — ICON Intelligence & AI Governance

## Entrega

- Copilot administrativo em `/admin/intelligence`, com perguntas em português, sugestões de perguntas, continuidade por período e histórico do próprio usuário.
- Análise executiva com alertas, comparação com o período anterior e metas. Os cartões distinguem fatos observados, estimativas comerciais, ausência de dados, indisponibilidade e valores zero. As sugestões dependem de decisão humana.
- Governança com estado da demonstração, uso da janela corrente, limites configuráveis, histórico e exclusão autorizada. O módulo fica restrito ao ambiente local de testes com dados fictícios.
- Base V23 confirmada no GitHub em `be408f33d6413e1367a3a479f0f041014d915374`. A branch `feature/v24-icon-intelligence` parte da tag `snapshot/v23-pre-v24`.

## Fontes e regras

| Fonte | Evidência |
| --- | --- |
| Financeiro e Controladoria | Receita líquida, custo, margem, fluxo, inadimplência, títulos e metas. Caixa e competência seguem a V22, com valores em centavos. |
| Agenda e Recepção | Ocupação, comparecimento, faltas, espera e atendimentos. Os horários livres de avaliação geral vêm da Agenda Pro nos próximos sete dias e respeitam o escopo profissional. |
| CRM e Orçamentos | Conversão, oportunidades, follow-ups, estimativas e aprovações versionadas. As regras da V22 separam coorte histórica, estado atual e receita. |
| Estoque e Laboratório | Materiais críticos, validade, valor de estoque, entregas, prazos, retrabalho e custo laboratorial conforme concessão de origem. |
| Metas | Alvos e realizados da V18 e V22 conforme disponibilidade do recorte, indicador e concessões. |

- Esta etapa compara duas janelas usando o calendário da V22. A interface mostra período, momento da consulta e critério oficial. As tendências representam diferenças observadas entre as janelas.
- Os alertas verificam recebíveis em atraso, faltas, tarefas vencidas, materiais críticos, lotes vencidos e entregas laboratoriais atrasadas. As sugestões usam regras fixas, incluindo ocupação observada inferior a 70% como ponto de revisão administrativa.

## Demonstração e integração externa

- O adaptador determinístico local seleciona referências de indicadores e sugestões de um catálogo fechado. Consultas desconhecidas falham com orientação de uso. O adaptador recebe valores agregados e identificadores fixos de métricas, com timeout e resposta degradada que preserva a evidência oficial.
- Integração externa não homologada. Chamadas externas desativadas. Custo real e estimativa monetária indisponíveis. O uso é medido em consultas e bytes da evidência estruturada reservada.
- Documentação oficial consultada para a stack instalada. [Supabase JS 2.120.0](https://github.com/supabase/supabase-js/releases/tag/v2.120.0) · [Supabase CLI 3.5.0](https://github.com/supabase/cli/releases/tag/v3.5.0) · [RLS do Supabase](https://supabase.com/docs/guides/database/postgres/row-level-security) · [Contrato de referência para a futura integração OpenAI](https://github.com/openai/openai-node#readme)

## Segurança e privacidade

- Acesso via AAL2 e concessão explícita `intelligence.read`, com interseção das permissões de origem. Alterar a política exige também `intelligence.manage` e perfil administrativo. As concessões existentes foram preservadas, sem atribuição automática da V24.
- RPCs em lista fechada, RLS nas tabelas internas, origem validada no servidor e respostas privadas sem cache. O histórico verifica autoria e escopo atual. O Portal do Paciente conserva os controles da V23.
- O catálogo limita o assistente a consultas agregadas. Texto digitado, detalhes clínicos e contatos ficam fora do histórico e do adaptador. Estados, números e referências retornados passam por validação antes da exibição. O adaptador tem acesso somente à evidência em memória.
- O orçamento usa uma janela móvel e bloqueia chamadas além do limite por requisição, usuário ou clínica. Inclui reserva atômica, contenção de concorrência, timeout e recuperação de reserva vencida em 30 segundos. A política e suas alterações são auditadas.
- A retenção de histórico é configurável entre 1 e 30 dias, com expiração na leitura e limpeza sob demanda em consultas aceitas e ao atualizar a política. Recibos de consumo ficam separados do histórico e são elegíveis à purga após 30 dias em consultas aceitas. Excluir histórico preserva fontes e contadores.

## Validação

- Lint, TypeScript e build Next.js concluídos. Lint do schema `booking_api` e verificação local dos Supabase Security Advisors retornaram zero achados reportados.
- SQL isolado V24 validou igualdade dos centavos com a V22, ausência de dados, escopo e AAL2, concorrência, consumo, idempotência de reserva, retenção, trilha da política e integridade das fontes. As regressões direcionadas do BI V22 e do Portal V23 passaram sobre dados sintéticos preexistentes.
- Os testes locais do contrato verificaram redução de contexto, proteção contra instruções e operações indevidas, rejeição de referências e conteúdo inventados, falha do adaptador e timeout com cancelamento.
- O Chromium verificou MFA, centavos na interface, ausência de dados, escopo, origem da requisição, histórico, governança, teclado, tema escuro, mobile e bloqueio de produção. A API local do Supabase exigiu um filtro explícito para a atualização da política. A gravação foi corrigida e retestada.
- O code review de segurança conferiu as concessões, as assinaturas das RPCs, a validação de saída, a persistência e o bloqueio de comandos e egress do adaptador. Os 23 arquivos históricos seguem iguais e a migration incremental foi aplicada na base fictícia integrada, com 24 versões e os registros de 92 tabelas preexistentes conferidos por contagem e impressão digital.

### Capturas

- [Copilot](screenshots/v24/copilot.png) · [Análise executiva](screenshots/v24/analise-executiva.png) · [Governança](screenshots/v24/governanca.png)

## Pendências para a V25

- A homologação humana deve medir precisão e utilidade por perfil, incluindo consultas ambíguas, dados ausentes, estimativas e sugestões administrativas. O catálogo local cobre temas e períodos suportados. A disponibilidade se restringe à avaliação geral no horizonte informado.
- Validar isolamento entre clínicas, provisionamento, carga, acessibilidade e leitores de tela, políticas de retenção em backups, restauração, revisão independente e controles operacionais. O ambiente local usa a clínica única existente.
- Para um futuro provedor, validar base legal, contratos, residência, retenção, egress, credenciais, custo real e limites financeiros, incidentes e segurança de entradas e saídas. O protocolo econômico e os requisitos da Total Assurance seguem em vigor. [Roadmap](../ROADMAP-ICON-MANAGEMENT.md)
