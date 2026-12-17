# V25.12.1 · Evidências farmacológicas e divergências

A rede recusou as sete tentativas abaixo, inclusive com a verificação fora do sandbox. Não houve download de arquivo oficial ou consulta substantiva de norma. Vigência, alterações, restrições e autorização de uso permanecem pendentes.

| Fonte solicitada | O que conferir | Resultado |
|---|---|---|
| [DCB](https://www.gov.br/anvisa/pt-br/assuntos/farmacopeia/dcb) | Nomes, sais e associações | CONNECT 403 |
| [Bulário Eletrônico](https://www.gov.br/anvisa/pt-br/sistemas/bulario-eletronico) | Composição, forma, concentração, vias, restrições e atualizações | CONNECT 403 |
| [Registro de medicamentos](https://www.gov.br/anvisa/pt-br/sistemas/consulta-a-registro-de-medicamentos/) | Regularidade e apresentação registrada | CONNECT 403 |
| [Substâncias controladas](https://www.gov.br/anvisa/pt-br/assuntos/medicamentos/controlados/lista-substancias) | Listas, adendos e exceções em vigor | CONNECT 403 |
| [Legislação sanitária](https://www.gov.br/anvisa/pt-br/assuntos/fiscalizacao-e-monitoramento/sngpc/legislacao) | Vigência, alterações e retenção de vias | CONNECT 403 |
| [Modelos de receituários](https://www.gov.br/anvisa/pt-br/assuntos/medicamentos/controlados/sncr/modelos-de-receituarios/modelos-vigentes) | Modelo aplicável e requisitos formais | CONNECT 403 |
| [CMED](https://www.gov.br/anvisa/pt-br/assuntos/medicamentos/cmed/precos) | Indícios de apresentações comerciais | CONNECT 403 |

A [triagem de inconsistências da UFJF](../v25.12/INCONSISTENCIAS.md) continua em aberto. Nenhuma unidade, posologia, composição ou classificação foi corrigida por inferência. A DCB identifica uma denominação. A CMED pode sugerir apresentações para conferência. A decisão profissional depende de registro, bula e normas vigentes.

## Importação local por profissional autorizado

1. Em **Documentos Clínicos → Medicamentos e modelos → Catálogo → Central de revisão**, abra **Importar arquivo oficial**.
2. Use apenas arquivos públicos de referência, sem dados de pacientes. Aceita CSV com vírgula ou ponto e vírgula, TSV ou lista JSON de objetos, em UTF-8 ou Windows-1252. Limite de 20 MB e 50 mil registros. Se a fonte for uma planilha, exporte as colunas necessárias como texto, preservando zeros de registros. Guarde o original à parte.
3. Exemplo de cabeçalho aceito, sem conteúdo clínico.

```text
Produto;DCB;Substância;Nome comercial;Concentração;Forma farmacêutica;Via;Unidade;Registro;Fonte oficial
```

4. A prévia roda no navegador. Uma coluna de apresentação descritiva aparece para conferência manual. A importação não interpreta doses, posologia ou categoria. Um nome, marca, DCB ou componente identificador é necessário. Confira os cabeçalhos antes de aceitar. Formatos não reconhecidos requerem mapeamento manual.
5. Use **Revisar esta linha**. Confira a ficha, valores e resumos. **Confirmar importação como rascunho** envia apenas os campos selecionados, identificação da ficha, SHA-256 do arquivo lido e posição lógica. CSV conta o cabeçalho, JSON começa em 1. Uma conversão de formato muda o hash. Registre a procedência do original na revisão.
6. Salve o progresso. Antes da conferência, resolva as divergências, justifique as correções, informe URL oficial e prazo. Compare individualmente com fontes vigentes. A URL sozinha não atesta a veracidade dos dados.
7. Após **Concluir conferência documental**, reabra a versão, examine as informações e registre a decisão individual. Apenas uma versão conferida, inalterada e vigente admite aprovação. Revogação ou substituição invalida o vínculo prévio. O arquivo de uma ficha requer revogar antes suas aprovações.

| Situação de teste | Tratamento |
|---|---|
| Mesmo conteúdo na seleção ou mesma linha de arquivo já vinculada | Duplicidade sinalizada. Banco valida conflitos novamente. |
| Nome sem vínculo inequívoco ou referências divergentes | Escolher ficha manualmente. |
| DCB ausente, descrição livre ou apresentação incompleta | Sinalizar para conferência. Sem cálculo ou decomposição automática. |
| Registro já associado a dados diferentes | Divergência para exame individual. |
| Colunas clínicas adicionais ou não reconhecidas | Ignorar na cópia. Cabeçalho duplicado e contagens inconsistentes são recusados. |
| Categoria controlada ou texto reconhecido como restrito | Impedir aprovação ou emissão conforme a operação. A detecção textual não esgota as listas oficiais. |

Os ensaios usaram arquivos sintéticos. Não há validação de compatibilidade com uma edição real específica da Anvisa. A aprovação registrada em teste descartável não deve ser reproduzida no ambiente da clínica.
