# V20 — ICON Lab

9 de dezembro de 2026. Homologação técnica local com dados fictícios. Base V19 `5b1744b`, snapshot `snapshot/v19-pre-v20`, branch `feature/v20-icon-lab`. Produção bloqueada.

## Entrega

- Central com busca, filtros, paginação, trabalhos por etapa, previsões, atrasos, tempo médio de produção, custos, retrabalhos e desempenho por laboratório.
- Parceiros e catálogos versionados sobre o cadastro de fornecedores do Financeiro e do Estoque. Incluem especialidades, contatos, prazos, condições comerciais e preços de referência.
- Ordens numeradas e versionadas, com paciente, profissional, atendimento, prontuário, plano e item de tratamento. Incluem dentes FDI ou arcada, material, cor, especificações, quantidade, preço contratado, prazos e referências internas.
- Fluxo do rascunho à instalação ou ao cancelamento, com autoria, justificativa e histórico. O acompanhamento registra provas, recebimento, conferência, divergências, atrasos, devoluções, retrabalhos e garantias.
- Provas e instalações usam horários autorizados da Agenda Pro. A instalação exige confirmação profissional vinculada a um atendimento iniciado. O recebimento laboratorial preserva o estado clínico do procedimento.
- Consumo de materiais efetivamente usados passa pelas regras de lote, saldo e custo da V19. O registro mantém o vínculo com a ordem, o procedimento e o atendimento autorizado.
- AAL2, RLS, autorização por operação, trilha de auditoria, verificação de versão e recuperação por chave idempotente. Financeiro recebe dados comerciais e contábeis. Ordens clínicas respeitam a concessão e o vínculo assistencial.

## Custos e limitações para a V25

- Quantidade multiplicada pelo valor unitário em centavos determina o custo contratado. A obrigação na V17 e o reconhecimento de custo exigem autorizações separadas após conferência, sem devolução ou divergência aberta, em período financeiro aberto.
- Cada ordem gera até uma obrigação e um reconhecimento. A DRE por competência usa o lançamento laboratorial explícito. A DRE de caixa considera os pagamentos efetivos do título. O custo do estoque consumido tem lançamento próprio.
- Retrabalhos e garantias têm histórico próprio. Homologue critérios contábeis para frete, tributos, divergências com notas, reemissão, estornos após reconhecimento e devoluções após pagamento. A regularização desses casos exige análise contábil.
- Referências internas de moldagens, modelos, fotos e STL são identificadores opacos. O Storage está desativado. Upload, acesso externo de parceiros, retenção e descarte seguro dependem de infraestrutura e revisão de privacidade.
- A V25 inclui homologação humana dos papéis, cenários de garantia e custos, acessibilidade, dispositivos físicos, compatibilidade entre navegadores e carga. A auditoria específica do Portal do Paciente permanece na V23.

## Validação

- Lint, TypeScript e build Next.js.
- SQL da V20 com histórico fictício. Verificados versões, fluxo, vínculos, agenda, recebimento, ocorrências, consumo, custos, DRE, fechamento, AAL2, RLS, permissões, concorrência e idempotência.
- Regressão SQL direcionada da V19 após a migration incremental `20261209000400_icon_lab.sql`. As 19 migrations anteriores foram preservadas. No ambiente integrado, os 20 identificadores conferem com os arquivos e as impressões das 61 tabelas verificadas antes e depois coincidem, incluindo contas, concessões e dados clínico-financeiros fictícios.
- Chromium com MFA, parceiro, catálogo, ordem clínica, recebimento, obrigação financeira, custo, segregação em tela móvel e bloqueio do painel e da API em build de produção.
- [Central laboratorial](screenshots/v20/central-laboratorial.png) · [Ordem de serviço](screenshots/v20/ordem-servico.png) · [Acompanhamento](screenshots/v20/acompanhamento.png)
- [Documentação oficial de RLS](https://supabase.com/docs/guides/database/postgres/row-level-security) · [Funções PostgreSQL no Supabase](https://supabase.com/docs/guides/database/functions)
