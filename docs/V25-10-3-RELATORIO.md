# V25.10.3 · Correções da homologação online

Base `d88270c`, branch `feature/v25-total-assurance`. O snapshot `snapshot/v25-10-2-pre-v25-10-3` aponta para a base. O proprietário confirmou a instalação anterior com 32 migrations e aprovou Agenda Pro, Recepção e as principais operações financeiras.

## Diagnóstico e correções

| Item | Evidência e resultado |
| --- | --- |
| BUG-001 · Clínica | No banco de teste, a V25.10.2 já aceita fatos e finalização com o vínculo correto após o início pela Recepção, inclusive antes do horário agendado. O odontograma selecionava o primeiro rascunho sem distinguir a consulta e reproduzia o bloqueio com outro rascunho futuro. O vínculo da ocorrência remota específica ficou sem confirmação direta. Agora é possível abrir a consulta exata pela Recepção. O prontuário destaca o início efetivo e o odontograma usa os rascunhos do atendimento em foco. As travas SQL continuam exigindo a jornada do atendimento vinculado. |
| BUG-002 · PDF | O manifesto de empacotamento traz as fontes da marca, mas omite o módulo opcional de Helvetica. Em um diretório com apenas o que o Next empacota, a inicialização padrão do PDFKit falhou antes de escolher Figtree. A geração agora começa com as fontes incorporadas da ICON. O log inclui só o tipo de PDF e a categoria da falha. |
| BUG-003 · Orçamentos | A V25.10.2 retornou propostas elegíveis pelo nome e pelo UUID e converteu aceites total e parcial. A segunda cobrança foi recusada inclusive com outra chave. A ausência relatada no Preview permanece inconclusiva. Mantida a regra financeira. A proposta aprovada abre a busca exata em Contas a receber, que informa a inelegibilidade e permite consultar parcelas já geradas. |
| BUG-004 · Versão | A busca no código de runtime não localizou `V24.10.2`. O rótulo central dos componentes de autenticação, cabeçalho, rodapé e configurações agora exibe V25.10.3. O ambiente é identificado pela configuração do servidor. |
| BUG-005 · Sessão no Estoque | O texto relatado era emitido pelo HTTP 401 de autenticação antes da validação de formulário ou da RPC. A falha foi reproduzida com token expirado no Preview simulado. O painel compartilha a renovação dentro da janela original do MFA. Leituras podem repetir uma vez. Gravações usam confirmação explícita, e respostas inconclusivas mantêm a referência para recuperação. |
| UX-001 e UX-002 | Menu **Cadastros → Cadastros financeiros**, com fornecedores, contas, categorias e formas de pagamento no catálogo existente. O formulário de estoque detalha conversão, limites, lotes e validade, incluindo o exemplo de 200 luvas por caixa. |

## Validação

- Lint, TypeScript, build e 17 testes direcionados de configuração, autorização e sessão.
- PostgreSQL descartável com as 30 migrations históricas e a Private Edition simulada. Jornada pela RPC da Recepção, bloqueio antes do início e em outra consulta do mesmo paciente, registros observado e realizado, finalização e documentos. Verificados busca e conversão integral e parcial, persistência, idempotência, bloqueio de cobrança duplicada, compra, recebimento, consumo, movimentações, contagem e ajuste.
- Chromium em configuração equivalente ao Preview, com Auth simulado e dados sintéticos exportados do PostgreSQL isolado. Verificados seleção da evolução vinculada, atalho da proposta, Cadastros, rótulo da versão e gravação após confirmação explícita. Os quatro PDFs retornaram A4 com o aviso obrigatório, modo inline e download. Verificados arquivo multipágina, ausência da dependência opcional de Helvetica e acesso negado sem MFA. A impressão pelo diálogo nativo e em impressora permanece pendente.
- Sondas HTTP em modo produção confirmaram Home disponível, acesso administrativo fechado, escrita em Estoque bloqueada, Portal fechado e agendamento público indisponível.
- A regressão de recuperação da Agenda Pro acompanha o identificador central da versão. Para perda de resposta e remarcação, permanece como referência o ensaio integral da V25.10.1. [Evidências anteriores](V25-10-1-RELATORIO.md)
- Os testes acima são locais. O Supabase remoto não foi alterado e o reteste com a conta do proprietário permanece pendente.

## Instalação e reteste no Preview

1. Confira o Preview da V25.10.3. Execute uma vez o [instalador SQL](../supabase/private/20261215000300_icon_homologation_clinical_journey.sql) com autorização no Supabase fictício. A transação exige o estado anterior de 32 migrations, preserva políticas, concessões e dados, e deve retornar **V25.10.3 instalada**, **33** migrations e agendamento público fechado.
2. Registre chegada e início de uma consulta fictícia de hoje antes do horário marcado. Abra seu prontuário pela Recepção, crie rascunho nessa consulta, lance observado e realizado e finalize. Confira que outro rascunho futuro continua restrito.
3. Abra e baixe proposta, receituário, atestado e declaração de comparecimento. Confira o aviso, o formato A4 e a impressão pelo visualizador.
4. Abra uma proposta aceita em Contas a receber, converta e confira as parcelas. Cadastre um fornecedor em **Cadastros**, registre um material e confira compra, recebimento, consumo e ajuste. Após uma sessão expirada, confirme o envio apenas quando o painel indicar que foi renovada.

SHA-256 do instalador `9c069bc6240e3c013eafdc811b08cfb31270af6aeabfd94f8e3e62af0f1fa7c7`
