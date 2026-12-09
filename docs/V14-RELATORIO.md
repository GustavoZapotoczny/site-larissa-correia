# V14 — ICON Patients

## Preparação e preservação

- Snapshot local pré-V14 `snapshot/v13-6-pre-v14` em `165d41f401d5c6731e81ecaf83852b0345f4a5c4`. O snapshot foi criado com índice alternativo e preservou a branch de trabalho.
- A migration da V13.6 `20261208130000` foi aplicada à base principal local. A comparação antes e depois confirmou os mesmos 507 agendamentos, 244 contatos e contas. A concessão `reception.correct` foi atribuída apenas à conta fictícia autorizada, com repetição idempotente.
- A migration incremental `20261208150000_icon_patients.sql` foi validada isoladamente e aplicada à base principal. Os hashes das onze migrations da V13.5 e da migration V13.6 permaneceram iguais. A base principal possui 13 migrations. Os 507 agendamentos e os campos históricos dos 244 contatos conservaram os mesmos hashes.
- As concessões da V14 foram atribuídas individualmente à mesma conta fictícia na base principal. As demais contas conservaram as concessões existentes.

## Implementação

- `/admin/pacientes` oferece busca, filtros de situação e cadastro pendente, paginação, criação e edição. O cadastro contém nome civil e social, nascimento, CPF opcional, contato, endereço, CEP, responsável legal quando aplicável, preferência, observações administrativas e situação. O CPF tem dígitos verificadores e unicidade quando preenchido.
- `/admin/pacientes/[id]` reúne resumo cadastral, contato autorizado, próximas consultas, histórico de agendamentos, comparecimento e jornada, lista de espera e histórico administrativo autorizado. O perfil usa a identidade e os temas existentes.
- Os registros mínimos da V12 permanecem na tabela de pacientes original e aparecem como cadastro pendente. Ao completar um registro, preservam-se o identificador, o protocolo e os vínculos anteriores. A Agenda Pro e a Lista de Espera permitem selecionar um paciente ativo. Os fluxos legados de contato mínimo continuam disponíveis.
- A verificação de duplicidade considera CPF, telefone, e-mail e nome com nascimento. A interface apresenta os perfis candidatos para revisão. Um CPF já vinculado impede outro cadastro com o mesmo CPF. Contatos compartilhados podem ser confirmados como cadastros distintos. Não há fusão automática.
- A inativação preserva o histórico, retira o paciente da seleção para novas operações e impede encaixe enquanto inativo. A anonimização existente também limpa os campos acrescentados. O módulo oferece inativação e preserva a restrição de exclusão física de pacientes com vínculos.
- `patients.read`, `patients.write`, `patients.link` e `patients.history` são concessões explícitas. Administrador e Recepção têm acesso às operações atribuídas. Dentista com concessão vê apenas os pacientes e eventos vinculados ao seu escopo, com dados cadastrais mínimos. Financeiro permanece sem acesso. RLS, AAL2, autorização no banco, versionamento, idempotência e auditoria seguem ativos. A auditoria nova registra a operação e a mudança de situação, sem copiar os dados cadastrais.

## Validação

| Verificação | Resultado |
| --- | --- |
| ESLint, TypeScript e build | Aprovados. |
| SQL isolado de pacientes com histórico | Aprovado. Cadastro, edição, CPF, duplicidade, filtros, paginação, AAL2, RLS, escopo profissional, auditoria, idempotência, disputa de versões, anonimização e vínculos. |
| SQL isolado de Recepção com histórico | Aprovado. Jornada, correções, concorrência, recuperação, encaixe e disponibilidade pública. |
| Chromium via Playwright | Aprovado. Cadastro, edição persistida, alerta de duplicidade, seleção real na Agenda e Lista de Espera, confirmação dos vínculos no banco, perfil, tema escuro, largura de 390 px e recusa ao Financeiro. |
| Regressão HTTP do agendamento público | Aprovada na instância V14. Solicitação, idempotência, conflito e disponibilidade passaram com gravação real. |
| Build em modo produção | Aprovado. Rotas e API de pacientes retornaram HTTP 404 e o envio público HTTP 503. |

O primeiro teste SQL tentou preparar a vaga por uma função interna com um perfil sem acesso direto. A preparação passou a usar o executor da base descartável e as operações continuaram autenticadas. A primeira automação de navegador parou no localizador do campo Profissional. A rotulagem explícita dos seletores resolveu a etapa e a repetição manteve as asserções.

[Central de pacientes](screenshots/v14/01-central.png) · [Formulário](screenshots/v14/02-formulario.png) · [Perfil individual](screenshots/v14/03-perfil.png)

A instância principal está na porta 3560. A verificação confirmou a identificação V14 no login, o redirecionamento da rota de pacientes sem sessão e o catálogo público disponível.

## Parecer e pendências

**Apta à homologação local.** A homologação humana e os testes em aparelhos físicos permanecem pendentes. O perfil mostra até 20 próximas consultas, 30 agendamentos históricos, 20 entradas da lista de espera e 30 eventos administrativos. Para mais registros, a Agenda e a Lista de Espera mantêm suas consultas operacionais.

Produção permanece bloqueada. Prontuário e odontograma continuam na V15. Receituário, atestado, declaração de comparecimento e histórico de documentos continuam na V15.1. Orçamentos e financeiro aparecem como áreas planejadas. A V15 aguarda autorização. [Roadmap](../ROADMAP-ICON-MANAGEMENT.md)
