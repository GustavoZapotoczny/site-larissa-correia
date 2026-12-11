# V25 · Matriz final de aprovação

Esta matriz avalia a entrega técnica e o uso comercial separadamente. O segundo depende dos aceites formais. Estados usados neste documento correspondem à evidência do requisito indicado.

| Área e requisito | Situação | Evidência ou condição de resolução | Responsável |
| --- | --- | --- | --- |
| Funcional · jornada e regressões | Aprovado no recorte local | Jornada de 23 etapas reaproveitada, regressões direcionadas de agendamento, clínica, financeiro e Copilot. [Jornada](V25-JORNADA-INTEGRADA.md) · [V25.8](V25-8-RELATORIO.md) | Engenharia |
| Técnica · versão, build, banco | Aprovado | 28 migrations históricas intactas e uma incremental. Lint, TypeScript, build, checagens estruturais e bloqueio HTTP. [V25.8](V25-8-RELATORIO.md) | Engenharia |
| Segurança · MFA, RLS, papéis, logs e cache | Aprovado no recorte local | Sessões, AAL2, RLS, escopos, chaves, cache e logs validados em contexto fictício. [Isolamento](V25-ISOLAMENTO.md) · [V25.8](V25-8-RELATORIO.md) | Engenharia e segurança |
| Segurança · revisão independente | Não executado | Revisão de código, ameaças e implantação por avaliador independente permanece obrigatória. [Segurança](V25-SECURITY.md) | Proprietário e revisor independente |
| Isolamento · clínica contra clínica | Aprovado no recorte local | Duas instalações, UUIDs coincidentes e sessões cruzadas recusadas. A homologação comercial depende de repetir na topologia de destino. [V25.8](V25-8-RELATORIO.md) | Engenharia e infraestrutura |
| Clínica · integridade do fluxo e documentos | Parcial | Testes de escopo e versionamento passaram no recorte. Anatomia, assinatura, CRO/UF e receituário exigem parecer. [Aceite clínico](V25-ACEITE-CLINICO.md) | Dentista habilitado |
| Financeira e contábil · integridade e regras | Parcial | Centavos, concorrência e versões passaram no recorte. DRE, repasses, estornos parciais, chargebacks, estoque e laboratório pedem aceite. [Aceite contábil](V25-ACEITE-CONTABIL.md) | Contabilidade e proprietário |
| Jurídica e privacidade · LGPD e termos | Não executado | Fichas e minuta preparadas. Validar base legal, assinatura, consentimento, retenção, consentimento revogado, direitos do titular e contratos. [Homologação](V25-HOMOLOGACAO-HUMANA.md) | Jurídico e privacidade |
| Performance · Caixa sob concorrência sustentada | Reprovado | 20 de 121 pedidos tiveram HTTP 200 no cenário base com 300 mil movimentos. O p95 dos sucessos foi 12,62 s. [V25.8](V25-8-RELATORIO.md) | Engenharia e infraestrutura |
| Recuperação · restore com dados maiores | Aprovado no recorte local | Ciframento, interrupção, restauração, identidade, 105 comparações, revogação e MFA novo. [V25.8](V25-8-RELATORIO.md) | Infraestrutura |
| Recuperação · destino, arquivos privados e PITR | Bloqueado | Exercitar cópias externas, custódia, política de retenção, PITR e recuperação operacional na infraestrutura autorizada. [Implantação](V25-IMPLANTACAO-COMERCIAL.md) | Infraestrutura e privacidade |
| Acessibilidade · Chromium | Parcial | Foco, teclado, reflow e clínica passaram no recorte. Automação e emulação têm cobertura delimitada. [V25.8](V25-8-RELATORIO.md) | Engenharia |
| Compatibilidade · Firefox e WebKit | Bloqueado | Downloads HTTP 403 no ambiente. [V25.8](V25-8-RELATORIO.md) | Infraestrutura de homologação |
| Acessibilidade · leitores e aparelhos físicos | Não executado | Roteiros para Windows, macOS, iPhone, iPad e Android. [Homologação](V25-HOMOLOGACAO-HUMANA.md) | Proprietário e usuários avaliadores |
| IA · adaptador local | Aprovado no recorte local | Fontes autorizadas, escopo, cotas, recusas e correção de disponibilidade. [V25.7](V25-7-RELATORIO.md) · [V25.8](V25-8-RELATORIO.md) | Engenharia e proprietário |
| IA · provedor externo | Bloqueado | Sem aprovação de fornecedor, custo, proteção de dados e governança externa. [Requisitos](V25-7-PROVEDOR-EXTERNO.md) | Proprietário, jurídico e segurança |
| Operação · provisão, suporte e aceites | Parcial | Procedimentos e fichas prontos. TLS, domínio, quotas, suporte, operação de incidentes e aceite permanecem em aberto. [Implantação](V25-IMPLANTACAO-COMERCIAL.md) · [Suporte](V25-SUPORTE-E-MANUTENCAO.md) | Operação e proprietário |
| Comercial · lançamento e sustentabilidade | Bloqueado | Cenários ilustrativos e minuta disponíveis. Capacidade, custos de destino e aprovações exigem comprovação. [Custos](V25-CUSTOS-OPERACIONAIS.md) · [Prontidão](V25-COMMERCIAL-READINESS.md) | Proprietário e contabilidade |

**Parecer final de lançamento — Não apto.** O Caixa sob carga, a recuperação em infraestrutura comercial, a revisão independente e os aceites obrigatórios impedem a comercialização. A lista de pendências abrange ainda compatibilidade, aparelhos, leitores de tela, critérios clínicos e contábeis e verificações jurídicas e de privacidade.
