# V25.11 · Comparativo de uso

Base V25.10.5 `be65840`. Os números de ações abaixo contam cliques a partir do ponto inicial indicado. A comparação estrutural exclui digitação, seleção de data e confirmação de operações irreversíveis. Os tempos dependem de ensaio controlado e são registrados separadamente.

| Fluxo | V25.10.5 | V25.11 | Campos e validação |
| --- | --- | --- | --- |
| Abrir ficha desde a visão geral | Pacientes, Buscar, Abrir perfil. Três cliques e duas mudanças de página. | `Ctrl+K`, digitar e abrir o resultado. Um clique e uma mudança de página. | Um termo. Para CPF, correspondência exata e autorização cadastral. |
| Cadastrar paciente completo enquanto agenda | Abrir Pacientes, Novo paciente, voltar à Agenda e selecionar o cadastro. A operação sai da Agenda e pode exigir novo preenchimento. | Cadastrar e salvar dentro da consulta. Dois cliques, sem mudança de página. A consulta conserva serviço, profissional, data e hora. | Nome, nascimento e telefone. Responsável quando aplicável. Dados de complementação recolhidos. |
| Abrir ficha desde a fila | A lista cadastral fica em outra rota. | Pacientes, Buscar e Abrir ficha. A fila conserva o contexto. | Nome, telefone ou CPF sujeito ao perfil. |
| Emitir declaração para atendimento elegível | Abrir Documentos, selecionar o tipo e localizar o atendimento. | Atalho do prontuário abre o rascunho com tipo e atendimento selecionados. | Elegibilidade e escopo obrigatórios. |
| Elaborar proposta com plano existente | Formulário em linha e consulta dos itens na lista. | Painel lateral, filtro dos itens e total visível enquanto se edita. | Plano, itens e condições sujeitos à validação anterior. |
| Localizar ficha de material | Estoque, filtro e abertura de ficha. | Resultado de pesquisa abre o material diretamente. | Pesquisa pelo termo. Operações de saldo mantêm suas validações. |

A hierarquia de navegação e as superfícies claras seguem as referências recebidas. Os painéis preservam a densidade de informação em desktop e empilham suas áreas em telas estreitas. Valores, nomes, estados e textos das pranchas são ilustrativos. A cobertura de telas pelo teste está na matriz. [Matriz de telas](MATRIZ.md)

## Tempo observado

No Chromium local, a abertura da mesma ficha por nome levou **7,17 s** na V25.10.5 e **9,64 s** na V25.11. Foi uma amostra por versão, após aquecimento da leitura cadastral, de início da busca até o título da ficha. Os processos dividiram a máquina e o transporte local chama PostgreSQL por processos de teste. O tempo observado foi maior mesmo com dois cliques e uma mudança de página a menos. Os demais fluxos da tabela foram comparados por sequência de interações. O desempenho no Preview segue pendente.
