# V16 — ICON Treatment Plans & Budgets

**Parecer.** Módulo implementado para homologação local isolada com dados fictícios. O bloqueio de produção permanece ativo.

## Preservação

- Snapshot local `snapshot/v15-1-pre-v16`, commit `bb443dd014953b6ec4c06d153ef5a86f91aa7bf3`.
- A migration pendente da V15.1, `20261208180000_icon_clinical_documents.sql`, foi aplicada à base principal local. A comparação do conteúdo de 23 tabelas confirmou a preservação dos 507 agendamentos, 244 pacientes, duas contas administrativas e concessões.
- Os hashes das 15 migrations históricas permanecem idênticos. A nova migration `20261208190000_icon_treatment_plans_budgets.sql` foi aplicada na base isolada.

## Implementação

- **Catálogo.** Cadastro persistente com código interno, nome, categoria, descrição, preço de referência em centavos, duração e situação. O catálogo público de agendamento continua responsável pela disponibilidade.
- **Plano.** Vínculo com paciente, profissional e evolução, organização por etapa e prioridade, dentes e superfícies FDI, quantidades e observações. A importação copia dente e superfícies de registros planejados após confirmação, com procedimento escolhido pelo dentista.
- **Realização.** A aceitação atual atualiza somente a situação comercial do plano. Registrar realização exige ação do dentista e vínculo com evolução finalizada. O prontuário e o odontograma mantêm seus registros originais.
- **Orçamento.** Filtros por paciente, profissional, período e situação. Rascunho, revisão, apresentação, aprovação total ou parcial, recusa, expiração, cancelamento e proposta substituta. Preços, itens, totais, decisões e versões permanecem no histórico. Itens já orçados ficam protegidos contra edição clínica silenciosa.
- **Cálculos.** O PostgreSQL valida os valores em centavos. O desconto global na aprovação parcial é proporcional ao subtotal líquido aceito, com arredondamento na metade para cima. A entrada fica limitada ao valor aceito. Os centavos residuais vão para as primeiras parcelas.
- **Segurança.** AAL2, RLS, verificações de escopo e permissão no servidor e no banco, bloqueio concorrente por plano, versões imutáveis e idempotência por autor. Recepção depende de concessões comerciais explícitas. Financeiro pode receber leitura comercial isolada. A API comercial omite as observações clínicas, a evolução, a anamnese e os dados anatômicos do odontograma.
- **PDF.** Proposta A4 protegida com logotipo oficial, tipografia e paginação da V15.1. Inclui valores, itens, parcelamento, identificação e versão, com **MODELO FICTÍCIO — SEM VALIDADE** em todas as páginas.
- **Arquivos centrais.** Rotas de procedimentos, planos de tratamento e orçamentos, componentes `TreatmentPlans.tsx` e `Budgets.tsx`, contratos em `src/lib/admin/treatment.ts`, RPCs da migration e infraestrutura de PDF compartilhada.
- **Contrato futuro.** A versão aceita guarda identificadores do orçamento e do plano, itens aceitos, valor aprovado, entrada, parcelas, manifestação, autor e data. A fase financeira permanece planejada para a V17.

## Validação

- Lint, TypeScript e build aprovados.
- Chromium com MFA verificou o cadastro de procedimentos, o vínculo com o prontuário, a importação FDI, a aprovação parcial, o PDF A4 paginado e a recusa de download ao Administrador sem concessão comercial. Em 390 px, também foram verificados o filtro por paciente e situação, a ausência de rolagem horizontal da página e o acesso da Recepção com concessão de leitura.
- O build de produção, mesmo com as flags locais configuradas, retornou 404 para as rotas administrativas e o PDF e 503 no envio público.
- Capturas fictícias. [Plano de tratamento](screenshots/v16/01-plano-tratamento.png) · [Orçamento](screenshots/v16/02-orcamento.png) · [Primeira página da proposta comercial](screenshots/v16/03-proposta-comercial.png).
- Teste SQL em base descartável sobre histórico fictício. Catálogo, proteção do prontuário, vínculo e confirmação do odontograma, preços anteriores, arredondamento, parcelas, aprovados parciais e totais, concorrência, idempotência, substituição, recusa, cancelamento, expiração, AAL2, RLS e separação de perfis. A suíte preserva os testes clínicos e documentais pertinentes.

## Pendências

- Homologação pessoal, testes em aparelhos físicos e concessões em contas preexistentes. A V16 permanece isolada e a base principal está na V15.1.
- A V17 aguarda autorização. A V17.1 Total Assurance continua obrigatória após a V17 e antes da V18. O roadmap registra revisão jurídica, assinatura, identificação profissional, layout e apresentação dos Documentos Clínicos.
