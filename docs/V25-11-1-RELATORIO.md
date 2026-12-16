# V25.11.1 · ICON Prescrição & Easy Experience

Base privada `feature/v25-total-assurance` em `fcbca70`, preservada em `snapshot/v25-11-pre-v25-11-1`. O proprietário confirmou 36 migrations. O snapshot da entrega é `snapshot/v25-11-1-final`. Produção e agendamento público permanecem bloqueados. Sem alteração remota de dados.

## Escopo e decisões

- [Cinco referências](design-system/v25.11.1/referencias/) analisadas individualmente. 01 orientou a divisão paciente/prescritor e classificação por item. 02 orientou as duas colunas da biblioteca. 03 teve as vias corrigidas. 04 orientou a tabela compacta da proposta. 05 orientou a busca integrada de compras. Marca oficial preservada.
- Auditoria inicial identificou receituário genérico sem separação de categoria, biblioteca ou endereço no PDF. O fluxo anterior de finalização, versões, cancelamento e substituição continua no servidor. Rascunhos antigos exigem revisão. Arquivos finalizados anteriores permanecem consultáveis.
- Dados do atendimento, nome do profissional, nascimento convertido em idade e endereço disponíveis são reutilizados. Sexo, endereço profissional, telefone e CRO para teste exigem conferência manual. A identificação digitada não comprova habilitação. Alergias usam a última anamnese do profissional vinculado. Ausência de resposta não equivale a ausência de alergias.
- Biblioteca inicialmente vazia por autor com pesquisa, favoritos, versões imutáveis, duplicação, arquivo, cópia editável e atualização explícita. O payload do modelo exclui campos pessoais. Não digitar dados de paciente em texto livre. Sem recomendação automática.
- PDF simples de teste e PDF de antimicrobiano com via do paciente antes da via de retenção. Sem assinatura, certificado, número sanitário ou integração eletrônica. Categorias de controle especial, notificações e outras retenções indisponíveis.
- Proposta A4 com versão, data, validade, código, quantidade, preço, desconto, total, parcelamento e aceitação conforme os dados da proposta. Sem alteração da conversão em recebíveis.
- Inventário de ações revisadas. Em compras, Localizar e a segunda seleção foram substituídos por busca incremental. O desconto opcional fica recolhido. O último custo de entrada líquido de estornos é convertido por unidade, podendo incluir frete e descontos. Preço editável. Pedido e recebimento continuam distintos. Novo material preserva o rascunho.
- Em documentos, o modelo só é gravado por ação própria. Revisão e finalização têm propósitos distintos. No CRM, ajuste de grade e altura apenas na nova oportunidade. Lista de espera e laboratório sem redesenho. Ctrl+K usa o paciente da rota ou abre seleção autorizada.

## Validação local com dados sintéticos

| Verificação | Resultado |
|---|---|
| Lint, TypeScript, build | Aprovados com npm run lint, tsc --noEmit e npm run build. |
| PostgreSQL 16 isolado | `node scripts/v25/homologation-owner-db.mjs --v25-11-1` aprovou a sequência até 37, falha induzida com rollback, segunda instalação recusada, RLS, AAL2, escopo, idempotência e conflito de versão. |
| Biblioteca | Duas identidades autorizadas em momentos separados, mesmo UUID de modelo, versões independentes. Perfil sem concessão recusado. Modelo múltiplo, histórico, arquivamento e rejeição de campo de paciente aprovados. |
| Clínica | Evolução, FDI, declaração, atestado, prescrições simples e antimicrobiana, recusa de edição de finalizado, categoria divergente, ausência de revisão, quantidade inválida e campos ausentes. Download sem permissão retornou 403. |
| Agenda | Sete colunas e gesto de sexta para sábado até confirmação no Chromium, cancelado sem alteração. RPC testou persistência entre dias e domingo, duração ajustada, encaixe, auditoria e conflito. |
| Operação | Orçamento total e parcial, conversão idempotente, estoque, lotes e CRM no banco. Compra no teclado por código, 2 caixas a R$ 30,00, subtotal R$ 60,00 e preservação do pedido ao abrir cadastro no navegador. |
| Ctrl+K | Cinco buscas locais com acento, sem acento e sinônimos até a exibição do resultado, 816, 803, 804, 800 e 804 ms, mediana 804 ms incluindo espera de digitação. Seleção e abertura do odontograma. CPF exato preservado no banco. |
| PDFs | `node --conditions=react-server scripts/v25/prescription-pdf.mjs <fixture> <destino>`, com JSON sintético da variável ICON_FIXTURE_REPORT. Propostas de 1, 3 e 10 itens em uma página e 30 em duas. Texto extraído, códigos, acentos, linhas extensas, aviso por página e ordem das vias verificados. |
| Navegador | Chromium headless, Next local e transporte de autenticação simulado contra RPCs reais no PostgreSQL descartável. Verificação de largura em 360, 390, 768, 1024, 1440 e 1920 px. Formulário claro e biblioteca escura. Downloads locais confirmados. Sem aparelho físico. |

[Capturas](design-system/v25.11.1/capturas/) · [PDFs sintéticos](design-system/v25.11.1/amostras/) · [Matriz normativa e divergências](design-system/v25.11.1/MATRIZ-NORMATIVA.md)

## Instalação e reteste privado

1. Após autorização, executar apenas o [instalador transacional 37](../supabase/private/20261216000100_icon_prescription.sql) no SQL Editor da homologação com 36 migrations e agendamento fechado. SHA-256 `a089bb69216e2b6b5a3af1b0e9bc362976a12c3f1a184939569d0463e012d732`. Não compara texto de funções. Resultado esperado V25.11.1 instalada, 37, true.
2. Com MFA, abrir Documentos Clínicos e cadastrar um modelo sintético. Usar em consulta com jornada iniciada e evolução finalizada. Alterar a cópia, revisar, salvar e verificar o original. Testar as duas vias, a recusa por perfil e download no Preview. A conta profissional privada não ganhou permissões adicionais.
3. Conferir o odontograma com e sem paciente, verificar o preço de uma caixa em Compras, revisar a oportunidade e imprimir a proposta em A4.
4. Laboratório, roteiro reproduzido em base isolada pela suíte V20. Cadastrar fornecedor e parceiro fictícios, serviço V20-SIM, prazo de 9 dias e R$ 91,50. Vincular paciente, consulta, evolução final e item de plano. Solicitar duas unidades, enviar, produzir, provar, ajustar, concluir, receber, conferir, instalar com confirmação do dentista e registrar garantia. Conferir uma única conta e histórico. A corrida de envio teve apenas um vencedor.

## Parecer e limites

Apto somente para avaliação fictícia local. O Preview remoto e a impressão física não foram validados. A instalação remota do SQL continua pendente. Nenhuma publicação de produção.
O proxy bloqueou as consultas oficiais com HTTP 403. A classificação declarada é conferida por item e existe uma barreira parcial por nome, sem catálogo sanitário oficial atualizado. É possível classificar incorretamente texto livre. Revalidação normativa, identificação do prescritor, listas vigentes e aprovação do responsável técnico são indispensáveis antes de qualquer uso real.
