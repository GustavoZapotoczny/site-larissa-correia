# Design do ICON Management

A referência conceitual são as cinco capturas homologadas da V13.2 fornecidas nesta tarefa. A lateral escura com categorias, o cabeçalho claro, a visão executiva em painéis e o calendário com cartões proporcionais seguem a organização da referência. O código-fonte do protótipo não estava presente para uma comparação pixel a pixel.

O tema claro usa porcelana, areia e dourado da marca. O tema escuro usa carvão quente, marfim e champagne. A tipografia reaproveita `--heading` para títulos em Cormorant e `--body` para operação em Figtree. Variáveis semânticas `--adm-*` representam superfícies, bordas, foco, texto, avisos e categorias de status.

- `AdminShell` organiza menu, cabeçalho, perfil e notificações. A lateral recolhida mantém o nome acessível e o tooltip nativo. A navegação mobile abre um diálogo próprio.
- Os componentes em `Primitives.tsx` fornecem títulos, campos, botões, métricas, tabela, avisos, estado vazio e módulo planejado. `AdminInput` oferece formatos de texto, busca, senha, data, hora e moeda. Os formatos operacionais aguardam os módulos que persistirão seus dados.
- `AdminDrawer` usa diálogo nativo com Escape, bloqueio de foco e retorno ao acionador. A grade e a tabela podem rolar dentro de suas regiões.
- Cada cartão de agenda mostra título, horários e situação, com texto e nome acessível. Âmbar, verde, laranja, lilás, azul, taupe e vermelho ajudam a leitura.
- Tema e menu são armazenados como duas preferências de cookie. O servidor lê esses valores antes da renderização inicial e nenhum dado de sessão é guardado em armazenamento local.

O escopo validado por testes automatizados não substitui a revisão com leitores de tela físicos nem a revisão visual do proprietário.
