# V21 — ICON CRM

10 de dezembro de 2026. Homologação local com dados fictícios. Base V20 `28faad1`, branch `feature/v21-icon-crm` e snapshot `snapshot/v20-pre-v21`. Produção bloqueada.

## Entrega

- Cadastro de oportunidades por canal, com origem, interesse declarado, responsável, prioridade, próxima ação e estimativa em centavos. Solicitações do site entram por confirmação a partir da caixa de entrada do CRM.
- Pacientes existentes são referenciados. Um contato provisório fica restrito ao CRM até o vínculo confirmado. Nome, telefone e e-mail ajudam a detectar coincidências. Telefone ou e-mail exato exige reutilização ou revisão, e coincidências de nome admitem confirmação explícita.
- Funil em Kanban e lista, com busca, filtros, paginação, arraste e alternativa por teclado. Mudanças preservam autoria, data, versão e justificativas de perda ou reabertura.
- Avaliação agendada ou realizada exige o estado correspondente da Agenda. Apresentação e conversão exigem a versão comercial da V16. A confirmação no CRM preserva os estados clínicos e os lançamentos financeiros.
- Tarefas persistentes com prazo, prioridade, responsável, lembrete interno, histórico e contatos efetivamente registrados. Orçamento pendente e falta usam eventos de origem. Retorno assistencial exige profissional autorizado e atendimento concluído. A reativação promocional exige paciente com atendimento anterior e preferência vigente.
- Campanhas guardam finalidade, canal, modelo e versões. Segmentos usam apenas origem comercial e elegibilidade para o canal. O único fundamento admitido nesta versão para promoção é consentimento expresso por canal. Revogação e bloqueio global excluem o público das prévias e impedem o avanço do follow-up promocional.

## Indicadores

- Data em `America/Sao_Paulo`, com intervalo inclusivo de dias e janela inicial de 30 dias. Leads por origem contam oportunidades cadastradas na janela. Para uma solicitação do site, a data de registro no CRM define a entrada na coorte.
- Conversão por etapa usa como denominador todos os leads da coorte visível. Conta cada oportunidade uma vez por etapa atingida até o fim da janela. Tempo médio mede dias corridos entre cadastro e primeira conversão.
- Abertas e estimativa aberta usam a posição atual. Perdas contam oportunidades atualmente perdidas cuja última transição para essa etapa aconteceu no período. Desempenho usa o responsável atual e a data do cadastro ou da transição final.
- Orçamentos vinculados contam uma vez por proposta vigente. A primeira apresentação e o aceite efetivo definem as respectivas datas. Aceite parcial usa centavos da revisão aceita. Valor aprovado e estimativa aparecem em indicadores separados da receita da V17/V18.
- Follow-ups vencidos têm situação aberta e prazo anterior a hoje. Reativação conta pacientes distintos com tarefa criada no período e indica quantos já têm tarefa concluída. A conclusão representa acompanhamento, sem inferência de retorno à clínica.

## Segurança, limitações e pré-lançamento

- AAL2, RLS, revogação de privilégios diretos, autorização no servidor e no banco, histórico imutável, controle de versão e idempotência. A recepção opera no escopo atribuído, o profissional vê pacientes sob seu cuidado e o perfil financeiro permanece fora do CRM.
- As concessões novas exigem atribuição explícita a contas autorizadas. A instalação integrada preserva as concessões preexistentes. Lembretes são internos, visíveis na tela. Campanhas produzem somente prévias e contagens agregadas.
- Integração externa de WhatsApp, SMS ou e-mail exige etapa própria, autorização e validação de privacidade. A V23 mantém a auditoria específica do Portal do Paciente. A V25 mantém a Total Assurance e a revisão jurídica de campanhas, consentimento e retenção.
- Pré-lançamento obrigatório: demonstrar isolamento entre clínicas, validar provisionamento de novos clientes e exercitar backup, restauração e recuperação. A V21 valida a base fictícia de uma clínica.

## Validação

- Lint, TypeScript, build Next.js, SQL direcionado da V21 e regressão SQL direcionada da V20. A base descartável tinha histórico fictício anterior.
- SQL verificou duplicidade, histórico, Agenda, orçamento, indicadores, concorrência, idempotência, AAL2, RLS e permissões. Também verificou delegação de tarefas, retorno assistencial, consentimento, revogação e bloqueio promocional.
- Chromium confirmou MFA, cadastro, pesquisa de duplicidades, arraste e alternativa por teclado, follow-up, prévia de campanha, segregação e formato móvel. Painel e API ficaram bloqueados no build de produção.
- As 20 migrations da V20 foram preservadas. A V21 acrescenta `20261209000500_icon_crm.sql`. Os 21 identificadores coincidem com o ambiente integrado. As impressões de 73 tabelas preexistentes, incluindo contas e concessões, coincidem antes e depois da aplicação.
- [Funil](screenshots/v21/funil.png) · [Oportunidade](screenshots/v21/oportunidade.png) · [Follow-up](screenshots/v21/follow-up.png)
- [Supabase JS 2.120.0](https://github.com/supabase/supabase-js/releases/tag/v2.120.0) · [CLI 3.5.0](https://github.com/supabase/cli/releases/tag/v3.5.0) · [RLS](https://supabase.com/docs/guides/database/postgres/row-level-security) · [Privilégios de funções](https://supabase.com/docs/guides/database/functions)
