# V15.1 — ICON Clinical Documents

**Parecer.** Módulo implementado para homologação local com registros fictícios. A produção permanece bloqueada.

## Preservação

- Snapshot local `snapshot/v15-pre-v15-1`, commit `0d92be2d366be786342121c403d3906a9c068ea2`.
- A migration V15 `20261208170000` foi aplicada à base principal. A comparação antes e depois confirmou os mesmos 507 agendamentos, 244 pacientes, duas contas administrativas e concessões, incluindo o conteúdo das linhas.
- Os hashes das 14 migrations históricas permanecem idênticos. A 15ª, `20261208180000_icon_clinical_documents.sql`, foi aplicada no ambiente isolado para homologação.
- Consultas futuras admitem rascunho e planejamento. Finalização e registros observados ou realizados exigem que a data prevista tenha chegado ou que o atendimento já tenha sido efetivamente iniciado. Eventos novos de odontograma precisam ser vinculados a rascunhos. O conteúdo clínico finalizado continua preservado por adendos.

## Entrega

- Página `/admin/documentos-clinicos` com busca por paciente e profissional, filtros por tipo, data e situação e histórico paginado.
- Receituário comum com múltiplos itens informados pelo dentista, atestado com período determinado pelo profissional e observações autorizadas, e declaração de comparecimento com chegada, saída e permanência derivadas da Reception Pro.
- Rascunho, revisão, prévia, finalização interna de teste, cancelamento com motivo e documento substituto vinculado. Cada versão guarda conteúdo, autoria, data e motivo quando aplicável. Correções de jornada feitas após a prévia exigem revisão do rascunho antes da finalização.
- PDF A4 com marca oficial, fontes da identidade, paginação e aviso **MODELO FICTÍCIO — SEM VALIDADE** em cada página. A visualização antes de finalizar, a abertura para impressão e o download passam pelas mesmas verificações de acesso.
- AAL2, RLS, vínculo assistencial, escopo profissional e concessões granulares. Recepção pode operar declarações mediante concessão específica. A auditoria guarda operação, autor, versão e identificadores, sem registrar o conteúdo do documento.
- Mudanças concentradas na migration, nos tipos do Supabase, em `Documents.tsx`, nas rotas de Documentos Clínicos, nos contratos e gerador PDF em `src/lib/admin/` e nos vínculos da Agenda e do prontuário.

## Validação

- Lint, TypeScript e build aprovados.
- Chromium com MFA real aprovou a criação e a visualização dos três tipos, históricos e cancelamento, PDF A4 extraído com Poppler, paginação de texto longo, aviso em todas as páginas, abertura para impressão, recusa de PDF sem sessão ou fora do escopo e visão móvel emulada a 390 px.
- Build de produção testado com flags locais. As rotas administrativas e do PDF retornaram 404, e o envio público retornou 503.
- Capturas fictícias. [Receituário](screenshots/v15.1/01-receituario-previa.png) · [Atestado](screenshots/v15.1/02-atestado-previa.png) · [Declaração](screenshots/v15.1/03-declaracao-previa.png).
- Banco isolado com histórico fictício. Cadastro dos três tipos, recusa de jornada incompleta, correção auditada, finalização e versões, cancelamento justificado, substituição única, concorrência de revisões, idempotência, auditoria, RLS, AAL2, recusa por perfil e proteção clínica para consulta futura e odontograma finalizado.
- Reutilizadas as evidências válidas da V15 para as interfaces anteriores à V15.1. A regressão clínica passou em SQL e Chromium com MFA, vínculo da Agenda e do perfil, edição e adendo, anamnese, odontograma vinculado ao rascunho, teclado e emulação de 360, 390 e 768 px.

## Pendências

- Homologação presencial e testes físicos. A 15ª migration permanece isolada, com a V15 já aplicada à base principal.
- Revisão por profissional habilitado e revisão jurídica antes de qualquer uso real. Validar identificação e registro profissional, confidencialidade do diagnóstico/CID, autorização do paciente, guarda documental e requisitos de assinatura eletrônica. Receituários de controle especial dependem de validação específica.
- Finalização interna representa somente o encerramento do fluxo fictício. A V16 segue pendente de autorização. A V17.1 Total Assurance continua obrigatória após a V17 e incorpora as revisões clínica, anatômica e jurídica registradas no roadmap.
