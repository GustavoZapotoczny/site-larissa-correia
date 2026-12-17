# V25.12.1 · ICON Pharma — Prescrições personalizadas

**Parecer favorável aos testes fictícios após a instalação autorizada da migration 40.** Uso clínico, produção e agendamento público continuam bloqueados. Não houve acesso ao banco remoto.

- Branch `feature/v25-total-assurance`. Base `0a46807` em `snapshot/v25-12-pre-v25-12-1`. Entrega em `snapshot/v25-12-1-final`.
- O proprietário informou 39 migrations instaladas e 11/11 itens aprovados na V25.12. A nova versão ainda requer aceite humano.
- Os 12 capítulos e as 67 fichas permanecem idênticos à base, SHA-256 `0c804eb47996e5d505d5f8b31477462b9c122645a5a82f077ef2d3f30485d5b1`.
- [Matriz individual](v25.12.1/MATRIZ-67.md) · [Fontes, divergências e importador](v25.12.1/EVIDENCIAS.md) · [Código de importação](../src/lib/admin/pharma-import.ts).
- O proxy bloqueou os sete destinos da Anvisa. Nenhum arquivo oficial foi obtido. Não há fichas entregues com aprovação clínica.

## Uso

1. Entre em **Documentos Clínicos → Medicamentos e modelos**. As quatro abas da V25.12 permanecem disponíveis.
2. **Catálogo → Consultar → Personalizar e salvar**. Selecione a apresentação previamente aprovada, dê nome ao padrão e informe os parâmetros habituais. Sem apresentação aprovada, prepare um rascunho pessoal pendente. Para ativá-lo, edite e vincule explicitamente a versão aprovada.
3. Em **Meus medicamentos**, consulte os padrões agrupados por apresentação. É possível editar, duplicar, favoritar, arquivar, ver o histórico e salvar outros padrões. O cadastro próprio continua disponível.
4. Na prescrição, pesquise pelo padrão ou medicamento. Confira cada campo e a anamnese. A edição é individual. Somente **Atualizar padrão** seguido de confirmação altera a biblioteca. A nova versão preserva a anterior.
5. Em **Novo modelo**, dê um nome, selecione padrões, adicione, remova ou reordene itens de categoria compatível. **ICON Pharma · Meus modelos** abre os modelos completos durante a prescrição. Substituir itens preenchidos pede confirmação.

## Revisão e segurança

- A central exige acesso clínico, escopo de prescrição, MFA/AAL2, finalização e cadastro explícito em `booking.pharma_curators`. Nenhum usuário recebeu concessões pelo instalador. O perfil administrativo sozinho não autoriza curadoria.
- Use a fila ou o importador. A conferência documental e a aprovação são atos separados. A aprovação exige mesma versão, fonte oficial, prazo vigente, conferência individual e registro de autoria. A aprovação global da ficha não libera apresentações.
- Cada revisão cria uma versão imutável. A apresentação mantém vínculo com a ficha, composição, identificação, forma, concentração, via, unidade, registro quando informado, origem, categoria, datas e autor. O banco confere a versão e a classificação de novo ao gravar e finalizar.
- A cópia do catálogo é restrita aos campos farmacológicos. O profissional define quantidade, duração e conduta. Mudanças de identidade, concentração, forma, via, unidade ou categoria exigem correspondência com uma apresentação aprovada para manter o vínculo.
- A biblioteca pessoal e os modelos usam o histórico de `rx_library`. Os favoritos do catálogo e o histórico da V25.12 permanecem preservados. Revisão, gravação e emissão conservam escopo e controles transacionais.
- Não há recomendação autônoma, emissão controlada ou eletrônica. Busca textual e bloqueios preventivos não identificam necessariamente todas as marcas, associações ou grafias. A ausência de alerta não assegura segurança.

## Instalação em homologação

[SQL único e transacional](../supabase/private/20261217000200_icon_personal_patterns.sql) · SHA-256 `c6db60b637fdb25f69bdfa906a55d8fece808edafabfb2ad71a04b6d4ba7ff27`.

1. Após autorização, conferir hash, projeto privado, 39 migrations incluindo `20261217000100`, proprietário único e agendamento desligado.
2. Executar o arquivo inteiro uma vez. Resultado esperado `V25.12.1 instalada | 40 | true`. Em caso de divergência, interromper e conferir o ambiente sem remover proteções.
3. Reabrir o Preview com MFA. Conferir se o profissional destinado à curadoria já possui a concessão específica. Caso esteja ausente, o responsável autorizado deverá revisar a identidade e provisionar a concessão separadamente.
4. Confirmar permissões com uma segunda sessão sem curadoria, revisar uma ficha fictícia e testar um modelo. Não utilizar dados reais.

## Testes dirigidos

| Ensaio | Resultado |
|---|---|
| Lint, TypeScript sem emissão e build Next.js | Aprovados. 50 páginas estáticas geradas. |
| Segurança de Preview | 10/10 testes de configuração, identidade, renovação e bloqueios aprovados. |
| Catálogo e importação | 67 IDs, 12 capítulos, CSV, TSV, JSON, campos descartados, origem, conflitos, expiração e revogação aprovados com arquivos sintéticos. |
| PostgreSQL 16 descartável | Instalação até 40, rollback induzido, reinstalação recusada, integridade anterior, RLS, AAL1 recusado, segregação, idempotência, conflito, aprovação individual e revogação antes de finalizar aprovados. |
| Biblioteca e prescrição | Dois padrões por apresentação, favoritos, persistência, histórico, modelo múltiplo, busca, preenchimento, alteração isolada, reordenação, cancelamento e rascunho pendente aprovado como teste de bloqueio. |
| PDFs | Código preservado. Testes de simples, antimicrobiana, comprovante, layout anterior, instruções extensas, paginação e carimbo fictício aprovados. |
| Regressão | Consultas de 20 módulos e operações dirigidas de Agenda, recepção, pacientes, prontuário, orçamentos, financeiro, controladoria, estoque, laboratório, CRM e Copilot aprovadas. |
| Chromium | Interface real servida localmente, sessão e origem simuladas, RPCs reais em PostgreSQL. Novas telas em larguras de 360 a 1440 px. Formulários anteriores até 1920 px, claro e escuro. |

## Capturas e limites

[Central](v25.12.1/01-central.png) · [Personalização](v25.12.1/02-personalizacao.png) · [Padrões](v25.12.1/03-padroes.png) · [Seleção](v25.12.1/04-selecao.png).

As capturas usam concessão de curadoria temporária, medicamentos e conferências fictícias em banco descartável. Os indicadores nelas não representam o Supabase. Faltam homologação remota após instalação, conferência de arquivos oficiais, revisão profissional e normativa e testes em dispositivos físicos.
