# V25.7 — ICON AI Governance & Assurance

**Parecer técnico parcial favorável à continuidade local.** Cálculos e controles verificados com dados fictícios. Permanecem em aberto a disponibilidade de avaliação geral no Copilot, a revalidação em duas instalações nesta rodada e a homologação humana.

## Base e checkpoints

- Branch `feature/v25-total-assurance`, snapshot `snapshot/v25-6-pre-v25-7` no commit `a61028d533a8b68f5528d2c15a7e0ce128902cd3`. Checkpoints remotos `97a4311`, `673e23d` e `7dead8a`.
- As 28 migrations mantiveram os hashes SHA-256 da base. Suítes SQL rodaram em bancos separados e a suíte Chromium usou a clínica fictícia A. A base histórica permaneceu intacta.

## Matriz de verificação

| Recorte | Resultado e evidência |
| --- | --- |
| Financeiro e períodos | SQL aprovado. Custos de 123.456 e 34.567 centavos em competência produziram diferença independente de 88.889 centavos. Receita líquida observada de zero foi distinguida da ausência de fluxo de caixa. Custo em regime de caixa permaneceu sem dados. |
| Operações e escopo | SQL aprovado. Trinta minutos ocupados em 240 resultaram em 12,5%. O profissional viu um atendimento concluído e o administrador autorizado viu dois. As faltas no escopo profissional foram zero. |
| Comercial e metas | SQL aprovado. Duas estimativas somaram 120.000 centavos, sem valor aprovado. Conversão de zero com dois leads e meta mensal de três conferidas. A revogação da concessão de valores ocultou a estimativa e o histórico daquele escopo. |
| Critérios, tendências e alertas | A fonte, o recorte, a definição de cada indicador e o regime foram conferidos. O comparativo só indica direção quando ambos os períodos têm valor. A regressão do BI cobriu inadimplência, ocupação, CRM, estoque e laboratório. O adaptador só sugere ações a partir de fatos presentes no contexto autorizado. |
| Linguagem e integridade | Teste do adaptador aprovado. Recusas para pedidos ambíguos, períodos sem suporte, interpretação clínica, instruções para mudar o comportamento e tentativas de obter dados privados. Foram rejeitadas referências e afirmações sem fato correspondente, inclusive durante falha e timeout do adaptador. |
| Autorização, histórico e exportação | SQL e HTTP exercitaram AAL1 e AAL2, ausência de concessão, escopo por profissional, revogação, RLS e ACLs, histórico restrito ao autor, cache privado desabilitado e recusa de comandos de exportação no Copilot. As fontes do BI mantêm permissões próprias de exportação. |
| Consumo, falhas e governança | SQL aprovado para duas reservas concorrentes com limite individual de uma, cotas preservadas após exclusão, expiração, retenção, desligamento e auditoria da política. Nenhuma alteração nas consultas concluídas, lançamentos financeiros ou oportunidades testados pela auditoria. |
| Isolamento entre clínicas | Evidência reaproveitada da V25.2, que incluiu Copilot em A e B, e do reteste bidirecional da V25.4. A V25.7 retestou permissões e escopos na clínica A. O Docker recusou criar a segunda instalação descartável por falta de espaço no driver VFS. [V25.2](V25-2-RELATORIO.md) · [V25.4](V25-4-RELATORIO.md) |
| Lint, TypeScript, build e bloqueio | `npm run lint`, `npx tsc --noEmit --incremental false` e `npm run build` aprovados. Na build final, Home 200, painel, Copilot, API financeira e Portal 404, envio público 503. |
| Chromium | Aprovado na clínica fictícia A com MFA, consulta em centavos, recortes, histórico, governança, teclado e modo escuro. A largura de 390 px foi emulada. A nova mensagem de horários foi exercitada pela interface. |

## Achados e correções

1. O interpretador podia escolher silenciosamente uma métrica ou usar o mês atual para pedidos de períodos sem suporte. Passou a recusar combinações ambíguas de métrica, período e regime e a pedir reformulação. O seguimento “E no mês passado?” continua disponível.
2. A Agenda tinha horários fictícios para avaliação geral enquanto o Copilot retornava lista vazia. O agendamento encontra o serviço por slug e a RPC do Copilot exige correspondência pelo slug de tratamento. A interface agora informa a ausência de retorno da fonte e orienta verificar a Agenda Pro. A correção da seleção na RPC requer alteração incremental e reteste do escopo. As 28 migrations foram preservadas.
3. O Copilot usa dados agregados das fontes, com lista de indicadores permitidos e observações com estado e valor. O histórico guarda intenção estruturada e fatos filtrados. A inspeção da rota e do adaptador local encontrou apenas leitura das fontes, gravação do próprio histórico e operações de governança autorizadas. O modelo local continua identificado como demonstração.

## Provedor externo e pendências

- Foram documentados finalidade, LGPD, minimização, anonimização, retenção, residência, trânsito, credenciais, limites, monitoramento, desligamento, revisão humana e cenário de custos com premissas. Nenhuma API externa foi habilitada ou recebeu informações. [Requisitos](V25-7-PROVEDOR-EXTERNO.md)
- Continuam pendentes Firefox, WebKit, leitores de tela, dispositivos físicos, validação independente e homologação humana e especializada na V25.8, sujeita a autorização. Produção segue bloqueada. [V25.6](V25-6-RELATORIO.md) · [Pendências](v25/PENDENCIAS-HISTORICAS.md)
