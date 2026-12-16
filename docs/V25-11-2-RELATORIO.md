# V25.11.2 — ICON Prescrição | Easy Experience

Base V25.11.1 em `8a3e68f`, preservada em `snapshot/v25-11-1-pre-v25-11-2`.
Branch `feature/v25-total-assurance` · entrega `snapshot/v25-11-2-final`.
Escopo de homologação privada com dados fictícios. Produção e agendamento público bloqueados.

## Uso

1. Em Documentos clínicos, abra **Medicamentos e modelos → Novo medicamento**. Nome, DCB, concentração, forma e categoria bastam. O profissional confere a classificação. O cadastro não deduz a categoria pelo nome.
2. **Meu padrão de prescrição** é opcional. Quantidade, unidade, via, duração, período e posologia podem ser reaproveitados. Escolha **Outra** para personalizar uma opção. A duração estruturada usa número e período juntos.
3. Para prescrever, selecione um atendimento com evolução finalizada. Confira identificação, alergias e tipo de receita. Pesquise por nome ou DCB, use as setas e Enter ou clique no resultado. **+ Novo** retorna ao item de origem sem limpar os demais.
4. Os dados copiados são editáveis. A opção de salvar na biblioteca grava uma cópia junto com o rascunho. Favoritar implica salvar. Para alterar um modelo, use **Editar → Atualizar modelo**. Histórico, duplicação e arquivamento mantêm as versões anteriores.
5. Para reutilizar CRO, telefone e endereço, marque **Salvar dados profissionais**. O perfil é versionado por autor e profissional do atendimento. O CRO digitado não comprova habilitação. Idade e endereço do paciente vêm do cadastro quando disponíveis. Sexo exige conferência manual.
6. O botão Salvar permanece acionável para revelar os campos pendentes. A validação destaca os erros, conserva o preenchimento e posiciona o foco no primeiro campo inválido.

## Instalador privado 38

- [SQL transacional](../supabase/private/20261216000200_icon_rx_easy.sql) · SHA-256 `1d8003be34e5f1f24a6fcb8f0811925aaf43a333b435646096b00a7d76bee5fd`.
- As 37 migrations anteriores permanecem intactas. A 38 reutiliza a biblioteca da 37, adiciona perfis com RLS e separa as regras de cadastro individual das exigências clínicas. Substitui a definição da RPC sem comparar sua formatação.
- A mesma transação grava o documento, as cópias solicitadas e o perfil opcional. Preserva verificação de escopo, autoria, histórico, chave de operação e conflito de versão.
- Remoto sem alterações. Antes de usar o novo fluxo no Preview, após autorização, executar o arquivo inteiro uma vez no SQL Editor da homologação privada com 37 migrations e agendamento desativado. Resultado esperado `V25.11.2 instalada | 38 | true`. Em caso de erro, não remover as pré-condições.
- Retestar no Preview protegido com MFA e dados fictícios. Conferir cadastro mínimo, padrão, inclusão no rascunho e reutilização após novo acesso.

## Testes locais

| Cobertura | Resultado |
|---|---|
| Qualidade | Lint sem avisos, TypeScript sem erros e build do Next.js aprovado. A verificação independente de tipos foi repetida após a regeneração de .next/types pelo build. |
| PostgreSQL 16 | `node scripts/v25/homologation-owner-db.mjs --v25-11-2` aprovou instalação até 38, rollback induzido, leitura do item anterior, cadastro mínimo, recusa de DCB vazia e recusa de rascunho incompleto ou controlado. |
| Segurança e integridade | AAL1 e outro emissor recusados, acesso direto ao perfil bloqueado, repetição sem nova cópia, perfil persistente, conflito de versão sem documento residual, revisão obrigatória e proteção de finalizados. |
| Chromium | [Cenários](../scripts/v25/prescription-easy-browser.mjs) aprovados com aplicação local, sessão e transporte Supabase simulados, RPCs e persistência em PostgreSQL descartável. Sem autenticação remota. |
| Biblioteca | Cadastro sem paciente, recarga, favoritos, duplicação, arquivo, histórico, busca por nome e DCB, original preservado, modelo de dois itens e atualização explícita. |
| Prescrição | Inclusão em linha, preenchimento automático, rascunho preservado, seletores e quatro campos personalizados, dados do prescritor, validação por campo e foco inicial. |
| Apresentação | Alinhamento das linhas em desktop, temas claro e escuro e larguras de 360, 390, 768, 1024, 1440 e 1920 px sem transbordamento horizontal nos formulários. Viewports emulados. |
| PDF | `scripts/v25/prescription-pdf.mjs` confirmou aviso fictício por página, simples em uma via, antimicrobiano em duas vias na ordem paciente e retenção, propostas de 1, 3, 10 e 30 itens. |
| Regressões | Agenda, arraste e jornada de fim de semana, escopo, auditoria, prontuário, odontograma, documentos, orçamentos, Financeiro, Controladoria, Estoque, Laboratório, CRM e Copilot no banco local. |

## Evidências e limites

[Cadastro](design-system/v25.11.2/capturas/01-novo-medicamento.png) · [Formas](design-system/v25.11.2/capturas/02-formas.png) · [Erros](design-system/v25.11.2/capturas/03-validacao.png) · [Prescrição](design-system/v25.11.2/capturas/04-prescricao.png) · [Padrão](design-system/v25.11.2/capturas/05-padrao.png) · [Unidades](design-system/v25.11.2/capturas/06-unidades.png) · [Tema escuro](design-system/v25.11.2/capturas/07-prescricao-escura.png).

O controle especial admite somente cadastro. Emissão controlada, notificações especiais e prescrição eletrônica seguem bloqueadas. A proteção textual anterior para receita simples é parcial. A conferência da categoria, das alergias e da prescrição cabe ao profissional. Sem sugestões terapêuticas automáticas.
Permanecem pendentes instalação remota, homologação humana, aparelhos físicos e revisão normativa definitiva. Documentos exclusivamente fictícios, sem validade clínica.
