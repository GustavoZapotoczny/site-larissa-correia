# V23 — ICON Patient & Security Assurance

10 de dezembro de 2026. Base V22 `d9edb00`, branch `feature/v23-icon-patient` e snapshot `snapshot/v22-pre-v23`. Homologação local com pacientes, contas e documentos fictícios. Produção bloqueada.

## Entrega

- Portal mobile-first integrado ao site em `/portal`. Cookies próprios, autenticação Supabase em duas etapas, expiração limitada, revogação local e global e bloqueio administrativo. A autorização usa sessão, AAL2 e vínculo aprovado no banco.
- O painel `/admin/portal-paciente` vincula uma conta fictícia previamente criada ao cadastro V14 após conferência da identidade. O convite individual possui 30 minutos de validade, código de uso único armazenado como hash e revogação explícita.
- A página inicial mostra a próxima consulta. A agenda lista consultas próprias e registra solicitações de agendamento, remarcação, cancelamento e confirmação de comparecimento. A equipe aprova mudanças pela Agenda Pro, que verifica o horário e a versão do atendimento na mesma transação.
- Profissionais publicam explicitamente etapas de tratamento e orientações. Realização e acompanhamento exigem realização registrada. O prontuário e as notas internas permanecem no módulo clínico.
- Financeiro apresenta parcelas, vencimentos, saldo, pagamentos e estornos próprios. Orçamentos e comprovantes dependem de liberação explícita. O portal realiza consultas, sem fluxo de pagamento externo.
- Documentos finais autorizados geram PDFs fictícios sob demanda, com versão, profissional e campos permitidos. Substituição, cancelamento ou retirada bloqueiam downloads. Identificadores vão no corpo da solicitação autorizada.
- Comunicação, atualização cadastral e pedidos de acesso, correção ou privacidade entram em uma fila interna. A equipe faz as alterações cadastrais pelo fluxo autorizado da V14. Consentimento, revogação e bloqueio de marketing atualizam a fonte comum do CRM.

## Provisionamento e limites

- No ambiente fictício, gere o status do Supabase local em arquivo privado e aponte `SUPABASE_STATUS_ENV` para ele. Execute `node scripts/provision-patient-portal.mjs` em terminal interativo, com e-mail `@example.invalid` e senha fictícia. O painel exige conta, paciente e confirmação de conferência para emitir o convite.
- Recuperação digital depende de infraestrutura e validação operacional. Nesta versão, a página orienta contato com a clínica e mantém recuperação automatizada bloqueada. Entrega de credenciais permanece presencial ou pelo canal fictício validado.
- Upload, Storage público, representação por responsáveis, integrações externas e aplicativo nativo permanecem fora da homologação. Dados sujeitos à retenção seguem nos módulos de origem.
- A Total Assurance da V25 mantém homologações humana, jurídica, clínica e contábil, carga, dispositivos físicos e recuperação de desastres. Isolamento entre clínicas, provisionamento seguro, backup, restauração e recuperação continuam obrigatórios antes da comercialização.

## Validação

- Lint, TypeScript e build Next.js. As 22 migrations anteriores permanecem idênticas. A migration incremental foi aplicada à base de teste: os 23 identificadores conferem e as impressões de 84 tabelas anteriores, incluindo contas e concessões, coincidem antes e depois.
- SQL direcionado em base descartável com duas identidades fictícias e papéis administrativo, clínico, financeiro e de recepção. Verificados convites, sessões, autorizações, recursos de outros pacientes, Agenda Pro, cancelamento de documentos, financeiro, consentimento, auditoria e concorrência.
- Regressões de Clínica e Documentos, da V21 e da V22. Chromium validou dois pacientes, entrada via MFA e convite, escopo por objeto, Agenda Pro, tratamento, financeiro, PDF, consentimento, recuperação bloqueada e bloqueio de produção.
- O Supabase Advisors local e a auditoria npm das dependências de execução reportaram zero avisos. O linter do schema exposto passou. A revisão humana externa permanece pendente.
- [Início](screenshots/v23/inicio-portal.png) · [Tratamento](screenshots/v23/tratamento-portal.png) · [Financeiro](screenshots/v23/financeiro-portal.png)
- [Supabase JS 2.120.0](https://github.com/supabase/supabase-js/releases/tag/v2.120.0) · [CLI 3.5.0](https://github.com/supabase/cli/releases/tag/v3.5.0) · [MFA](https://supabase.com/docs/guides/auth/auth-mfa) · [Checklist oficial](https://supabase.com/docs/guides/deployment/going-into-prod)
- [Matriz, achados e limitações da auditoria](V23-SECURITY.md)
