# V25.12 · ICON Pharma & Prescrição Premium

**Parecer técnico local favorável à homologação fictícia após instalação autorizada.** Uso clínico, produção e agendamento público bloqueados. Sem alteração no Supabase remoto. A validação farmacológica e normativa está pendente.

## Entrega

- Branch `feature/v25-total-assurance`. Base `5c28ba2` em `snapshot/v25-11-2-pre-v25-12`. Entrega em `snapshot/v25-12-final`.
- Em Documentos Clínicos → Medicamentos e modelos, abra Catálogo, Favoritos, Meus medicamentos ou Modelos de prescrição.
- [Catálogo](v25.12/01-catalogo.png) · [Ficha](v25.12/02-ficha.png) · [Prescrição integrada](v25.12/03-integracao.png).
- PDFs de teste com identificação fictícia em todas as páginas. [Simples](v25.12/simples.pdf) · [Antimicrobiano](v25.12/antimicrobiano.pdf) · [Comprovante](v25.12/comprovante.pdf).
- [Inventário](v25.12/INVENTARIO.md) · [Matriz de páginas](v25.12/PAGINAS.md) · [Bibliografia](v25.12/REFERENCIAS.md) · [Inconsistências](v25.12/INCONSISTENCIAS.md) · [Validação](v25.12/VALIDACAO.md).

## Fonte e segurança clínica

UFJF, Campus Governador Valadares, Curso de Odontologia e LAPCOM. *Manual de Prescrição Medicamentosa em Odontologia*. 2021. ISBN 978-65-00-21122-1. Reprodução com citação conforme p. 3 digital. Modelo simples na p. 10 digital, 6 impressa.

- Extração e triagem editorial das 99 páginas com `python3 scripts/v25/pharma.py <PDF>` e pdftotext. Hash do arquivo conferido. 12 capítulos, quatro subdivisões no capítulo 1, 68 blocos em 67 fichas. Bibliografia nas páginas 93–99. Espaços e quebras normalizados. O índice de busca e de formas não substitui a leitura da fonte.
- **Nenhuma ficha validada.** O proxy recusou acesso às fontes oficiais. Todas iniciam aguardando revisão. Sem protocolo, cálculo, prescrição ou classificação regulatória inferida do manual.
- A revisão tem autoria, data, motivo e versão. Validação exige revisão anterior, concessão explícita de curadoria, permissão de finalização, fonte oficial e prazo. A revisão vencida ou substituída não permite nova cópia. O conteúdo original continua separado.
- Seleção reconfirma a versão e transfere somente nome, DCB, concentração, forma, via e categoria conferidos. Conduta a cargo do profissional ou de seus modelos. Revisão da receita obrigatória. Cadastro rápido, personalização e rascunho preservados.
- Alergias, idade e anamnese conforme vínculo autorizado. Ausência de informação é distinta de resposta negativa. Amamentação e funções renal e hepática dependem da leitura dos campos livres. Sem interpretação automática.
- A duplicidade compara componentes textuais normalizados. Não reconhece toda combinação, sinônimo ou marca. Sem base validada de interações ou contraindicações. Ausência de alerta não assegura segurança.
- Controle especial e emissão eletrônica bloqueados. A barreira suplementar por nomes não cobre todas as substâncias ou grafias. Não há formulário azul.
- PDF novo somente para novas finalizações identificadas pelo instalador. A receita antiga mantém o renderizador anterior. Uma via simples, duas antimicrobianas na ordem paciente e farmácia. Cidade em branco para preenchimento. Identificação e contatos limitados aos fatos disponíveis, sem inventar especialidade, documento ou assinatura.
- O arquivo do comprovante vincula o modelo à versão imutável. Não registra assinatura, aceite ou entrega. O documento independente se destina ao prontuário.

## Banco

[Instalador único 39](../supabase/private/20261217000100_icon_pharma.sql) · SHA-256 `b55c4fcb942e3986453e0d816cc8064f82d3cc279ee375772d260efae761ba9a`.

1. Somente após autorização, conferir o hash e o destino de homologação privada com 38 migrations, incluindo `20261216000200`, proprietário único e agendamento desativado.
2. Executar o SQL completo uma vez. A transação registra `20261217000100`, cria tabelas com RLS para curadores, favoritos, revisões e comprovantes, além da RPC e proteção de emissão. As 38 migrations permanecem intactas.
3. Conferir `V25.12 instalada | 39 | true`. Diante de divergência, interromper sem contornar pré-condições. A aplicação atualizada depende da RPC nova para o catálogo e o contexto da receita.
4. Reabrir o Preview autenticado com MFA, testar uma ficha, uma receita fictícia e seu comprovante. Nenhum curador é concedido automaticamente.

## Evidências locais

| Área | Resultado |
|---|---|
| Código e configuração | Lint, TypeScript sem emissão e build Next aprovados. 10/10 testes de Preview, escopo, renovação e bloqueios. |
| Catálogo | Extração, IDs, cobertura, busca parcial, acentos, marca, DCB sintética, classes, formas, expiração, revogação e rejeição de campos terapêuticos aprovadas. |
| PostgreSQL 16 descartável | Sequência até 39, rollback induzido, RLS, AAL1 recusado, escopo profissional, autoria, repetição, conflito de versão, curador temporário de teste, favoritos, bloqueio preventivo e comprovante por versão aprovados. |
| Regressão dirigida | Consultas de 20 módulos e operações selecionadas de Agenda, jornada, pacientes, documentos, planos, financeiro, controladoria, estoque, laboratório, CRM e Copilot aprovadas. |
| Chromium local | Interface real, identidade e origem de teste simuladas, RPCs em PostgreSQL. Busca, teclado, favoritos persistentes, revisão, ficha sem cópia, rascunho, modelo, anamnese, duplicidade e arquivo aprovados. Temas claro e escuro, 360, 390, 768, 1024 e 1440 px. Capturas em 1440 × 980. |
| PDF | A4, logo, vias, textos extensos, marca de teste, comprovante e legado. 1, 3 e 16 itens simples em 1, 1 e 6 páginas. Propostas de 1, 3, 10 e 30 itens em regressão. Inspeção digital em cinza. |

## Pendências

- Instalação remota autorizada, reteste de ponta a ponta com sessão real protegida e aceite visual do proprietário.
- Revisão por profissional habilitado com fontes atuais, conferência das exigências de identificação e análise jurídica antes de qualquer uso real.
- Impressão física, dispositivos reais e avaliação humana de acessibilidade não executadas. O build privado não substitui essas verificações.
