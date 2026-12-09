# V17.1 — ICON Management Technical Checkpoint

9 de dezembro de 2026. Base validada `140a900`, branch `feature/v17-icon-finance` e snapshot leve `snapshot/v17-pre-v17-1`.

**Parecer.** Nenhum bloqueador técnico para iniciar a V18 foi identificado no escopo avaliado. O avanço depende de autorização expressa. Produção continua bloqueada.

## Planejamento oficial

- A V17.1 é um checkpoint direcionado de segurança, integridade financeira e integração.
- A V23 terá auditoria específica de segurança e privacidade do Portal do Paciente.
- A Total Assurance integra a V25, com o escopo completo preservado. O protocolo econômico continua até essa etapa. Falhas críticas de segurança ou integridade exigem correção imediata. [Roadmap](../ROADMAP-ICON-MANAGEMENT.md)

## Evidências reutilizadas da V17

As alterações deste checkpoint são documentais. O código, as suítes de teste e as migrations são idênticos ao snapshot. Os resultados abaixo pertencem à V17.

| Área | Evidência válida |
| --- | --- |
| Integridade e conversão | SQL em base fictícia isolada verificou centavos, arredondamento das parcelas, aprovações integrais e parciais, vínculo à versão aceita e rejeição de duplicidade e sobreposição. |
| Movimentações | SQL verificou baixas, pagamentos parciais, liquidação líquida, estornos, cancelamentos, transferências e saldo de caixa. Chromium confirmou a conversão, a liquidação, o pagamento parcial e o saldo. |
| Concorrência e idempotência | SQL verificou disputa entre dois operadores pela mesma parcela, repetição com a mesma chave e recuperação restrita ao autor. Chromium confirmou recuperação após perda da resposta. |
| Segurança | SQL e Chromium verificaram MFA, bloqueio em AAL1, AAL2, RLS, privilégios, escopo clínico e segregação entre Financeiro, Recepção e Dentista. |
| Integração e produção | Passaram regressões de agendamento e das V15–V16, testes HTTP, três caminhos do site para o agendamento e bloqueio da rota e da API financeiras na build de produção. Lint, TypeScript, build e 11 testes de configuração e lógica também passaram. |

[Relatório e evidências da V17](V17-RELATORIO.md)

## Verificações complementares do checkpoint

- **Git e banco.** Os 17 arquivos de migration são idênticos aos do snapshot. As 16 migrations anteriores também são idênticas à V16. Os 17 identificadores do histórico de migrations do Supabase local correspondem aos arquivos do snapshot.
- **Catálogo PostgreSQL, em leitura.** RLS ativa nas cinco tabelas financeiras, ausência de políticas nessas tabelas e de acesso direto nas tabelas e visões para os papéis de API verificados. RPCs financeiras executáveis por `authenticated` e sem concessão de execução a `public`, `anon` e `service_role`. Gatilhos de imutabilidade, vínculo à versão do orçamento, unicidade de orçamento por título, de parcelas por título, de eventos relacionados por tipo e de recibos por autor e chave presentes.
- **Ambiente integrado, em leitura.** Site e login responderam 200, catálogo do agendamento retornou serviços, tela financeira exigiu login e APIs financeira e clínica retornaram 401 sem sessão. O endpoint do Supabase Auth respondeu 200 diretamente. A checagem interna do contêiner Auth continua com estado `unhealthy` no ambiente, com 403 do proxy registrado na V17.
- **Triagem.** Nenhuma falha crítica de segurança ou integridade foi identificada nessas evidências e verificações direcionadas. O checkpoint dispensou repetição de suítes, auditoria visual completa e carga extensiva.

## Limitações e riscos conhecidos

- Cartão tem uma previsão e uma liquidação manual por baixa. O estorno é integral e o cancelamento atua por parcela. Repasses múltiplos, divergências, chargebacks e estornos parciais permanecem na homologação abrangente.
- A previsão usa saldos atuais e vencimentos mensais. Fechamento, competência, retroatividade, correção de saldos iniciais e transferências, além de históricos extensos, exigem homologação operacional.
- Contas preexistentes, dispositivos físicos, acessibilidade, compatibilidade, desempenho sob carga, recuperação e restauração, revisões especializadas e aceite humano continuam pendentes para a V25. A auditoria específica do Portal do Paciente ocorre na V23.
- Os resultados são locais e usam dados fictícios. O parecer se limita à abertura técnica da V18. A autorização de produção permanece expressa.
