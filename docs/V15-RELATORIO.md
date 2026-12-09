# V15 — ICON Clinical

**Parecer técnico.** Implementação para homologação em ambiente local isolado, com dados fictícios. A homologação pessoal permanece pendente e a produção continua bloqueada.

## Implementação

- Prontuário vinculado ao identificador V14 do paciente, ao profissional responsável e, quando indicado, à consulta persistida. O perfil do paciente e os detalhes da Agenda Pro levam ao prontuário quando há acesso clínico. A Agenda já seleciona o atendimento correspondente.
- Evolução cronológica com queixa, histórico odontológico, avaliação, diagnósticos informados pelo profissional, procedimentos e observações. Rascunhos têm controle de versão. A finalização preserva o conteúdo e as correções posteriores entram como adendos com motivo, autor, data e vínculo explícito.
- Anamnese estruturada com versões completas e autoria. Respostas distinguem Sim, Não, Não informado e Não aplicável. Alergias e demais respostas relevantes são destacadas a partir do que o profissional registrou.
- Odontograma SVG com dentições permanente e decídua em FDI, superfícies anatômicas, registro observado, planejado ou realizado, histórico por dente e vínculo com a evolução. A interface reutiliza os temas claro e escuro do painel.
- Permissões clínicas explícitas com AAL2, perfil profissional ativo e consulta confirmada ou concluída no escopo assistencial. Cada profissional vê os próprios registros de atendimento, mesmo quando outro profissional atende o mesmo paciente. Recepção, Financeiro e Administrador não recebem acesso clínico por perfil.
- RPCs revalidam autorização e vínculo. Tabelas clínicas protegidas por RLS e sem acesso direto de clientes. As transações registram a versão e a auditoria juntas. O recibo idempotente por autor vale por 24 horas. O histórico clínico fica nas tabelas protegidas. A auditoria técnica registra autoria, operação e referências, sem texto clínico.

## Arquivos e preservação

- Migration incremental `supabase/migrations/20261208170000_icon_clinical.sql` e tipos do Supabase regenerados. Os hashes das 13 migrations anteriores foram conferidos.
- Rotas em `src/app/admin/(protected)/prontuarios/` e `src/app/api/admin/clinico/`. Contratos em `src/lib/admin/clinical.ts` e componentes `Clinical.tsx` e `ClinicalOdontogram.tsx`. Integrações pontuais no perfil, Agenda, navegação, permissões e CSS administrativo.
- Snapshot Git local `snapshot/v14-pre-v15`, commit `0a60864a1542e3e22d24707873fa6bac1830fcd2`.
- A 14ª migration foi validada sobre histórico fictício no ambiente isolado. A base principal continua na V14 com 13 migrations, 507 agendamentos, 244 cadastros de pacientes e duas contas administrativas. As concessões clínicas de teste foram atribuídas a um profissional fictício da base isolada.

## Validação

- `npm run lint`, `tsc --noEmit --incremental false` e `npm run build` aprovados.
- `npm run test:booking:db -- --clinical --with-history` aprovado. Verificou preservação de linhas anteriores, RLS, AAL1, separação por perfil e profissional, acesso após revogação, vínculos, revisão concorrente, recibo idempotente, finalização, adendos, versões da anamnese e eventos FDI.
- `npm run test:booking:db -- --agenda --with-history` aprovado. Preservou testes de recuperação, auditoria, sobreposição e concorrência com o agendamento público.
- `node scripts/test-admin-clinical-browser.mjs` aprovado em Chromium emulado, com MFA real, vínculos de perfil e Agenda, três telas clínicas, persistência após recarga, teclado, tema escuro, larguras 360/390/768 px, bloqueio de origem externa e recusa do Administrador. Nenhum erro inesperado apareceu no console.
- Build de produção com flags de teste retornou 404 em `/admin/prontuarios`, `/admin/agenda` e `/api/admin/clinico`, e 503 no envio público.
- Capturas com dados fictícios. [Prontuário](screenshots/v15/01-prontuario.png) · [Anamnese](screenshots/v15/02-anamnese.png) · [Odontograma](screenshots/v15/03-odontograma.png).

## Pendências

- Homologação pessoal e testes em dispositivos físicos. A base principal permanece reservada à V14 durante esta validação isolada.
- A V15.1 permanece planejada para receituário, atestado, declaração de comparecimento e horas e histórico de documentos. Os vínculos de paciente, profissional, atendimento e prontuário foram preparados para as integrações das próximas fases.
- O roadmap mantém a V17.1 Total Assurance após a V17 e antes da V18, com os refinamentos cadastrais de formato brasileiro de data, endereço estruturado e navegação por históricos extensos.
