# V25.7 — ICON AI Governance & Assurance

**Checkpoint inicial.** Auditoria do Copilot determinístico local e de suas fontes em andamento na branch `feature/v25-total-assurance`.

- Base `a61028d533a8b68f5528d2c15a7e0ce128902cd3` confirmada no GitHub. O snapshot `snapshot/v25-6-pre-v25-7` fixa essa base. As 28 migrations tiveram os hashes SHA-256 registrados antes da execução.
- Os testes usam dados fictícios e instalações descartáveis. As evidências de carga, restauração, jornada e acessibilidade das fases anteriores serão reaproveitadas conforme o recorte. [V25.5](V25-5-RELATORIO.md) · [V25.6](V25-6-RELATORIO.md)
- As fontes autorizadas permanecem no BI e o adaptador em demonstração local. Produção permanece bloqueada. [Relatório V24](V24-RELATORIO.md)
- A regressão inicial V24 passou. Um teste novo reproduziu a escolha silenciosa de receita em “receita e custo”. O interpretador passou a pedir esclarecimento para métricas e recortes conflitantes e a recusar pedidos clínicos e transacionais reconhecidos. Os testes direcionados do adaptador passaram após a correção.
- As regressões SQL do Copilot e do BI passaram usando as 28 migrations em bancos descartáveis. As contas independentes das fixtures confirmaram diferença de 88.889 centavos entre períodos, ocupação profissional de 12,5% e estimativa comercial de 120.000 centavos, em contraste com o valor aprovado sem dados.
- A consulta de horários reproduziu uma divergência entre Agenda e Copilot na avaliação geral. A mensagem com resultado vazio agora informa que a fonte não retornou horários e orienta a conferência na Agenda Pro. A seleção de serviço na RPC segue registrada como pendência.
- Requisitos de uma futura integração, incluindo o orçamento hipotético, foram documentados. [Provedor externo](V25-7-PROVEDOR-EXTERNO.md)
