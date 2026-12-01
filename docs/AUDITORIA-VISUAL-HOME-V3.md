# Auditoria visual da Home V3

A Home preserva a estrutura, a hierarquia e a paleta da referência. A maior diferença visual está na integração do molar com o estúdio. O arquivo aprovado pelo usuário tem detalhes convincentes de porcelana, mas a luz, a sombra de contato e os reflexos do cenário não acompanham o molar. A composição fica mais próxima da referência em 1440 px. Em 1920 px, a moldura de conteúdo permanece em 1290 px enquanto o fundo se alarga, o que muda as proporções entre o texto, o pedestal e o refletor.

## Capturas

As capturas foram produzidas no Chromium a partir da Home de produção servida localmente, com as imagens decodificadas e as fontes carregadas. A referência mede 1199 × 1312 px e termina dentro da seção de primeira consulta. Ela oferece comparação direta até essa faixa. A análise de 390 px considera a adaptação da mesma composição. [Referência visual](../REFERENCIA-VISUAL.png)

| Captura | Dimensões do arquivo |
| --- | --- |
| [Desktop, área visível](screenshots/desktop-1920x1080.png) | 1920 × 1080 px |
| [Desktop, página inteira](screenshots/home-1920-completa.png) | 1920 × 3209 px |
| [Desktop, página inteira a 1440 px](screenshots/home-1440-completa.png) | 1440 × 3055 px |
| [Mobile, página inteira](screenshots/home-390-completa.png) | 390 × 3766 px |
| [Hero isolado em 2×](screenshots/hero-3840.png) | 3840 × 1740 px |

A seção isolada inclui o texto, as ações, o molar, a escala e a faixa de benefícios. Os 3840 px correspondem à densidade da captura. O cenário e o molar mantêm a resolução de suas imagens de origem.

## Comparação visual

| Aspecto | Diferença observada | Impacto |
| --- | --- | --- |
| Iluminação do hero | Na referência, o refletor é maior e projeta um feixe diagonal mais aberto. O brilho envolve o molar e reaparece no pedestal. Na Home, o refletor fica mais distante, o feixe é localizado e o arco dourado é fino e inclinado. | A cena atual tem profundidade, mas o foco de luz parece menos intenso e menos conectado ao produto. |
| Realismo do molar | O arquivo aprovado mostra sulcos e reflexos detalhados. Na referência o molar é mais largo em relação à altura, tem raízes visualmente mais curtas e recebe um brilho de contorno. A referência também divide o dente em duas tonalidades. Na Home, a escala altera o molar inteiro. | O molar atual é reconhecível como porcelana. O efeito de comparação simultânea entre os dois lados da referência é diferente da interação atual. |
| Pedestal e piso | A referência usa um pedestal rosa acetinado com um ponto de luz forte sob as raízes. Na Home, o pedestal ocupa uma faixa mais larga, com acabamento marmorizado e reflexo de piso mais evidente. A sombra do molar é difusa e o ponto de contato pouco marcado. | A base compete mais com o molar, especialmente em 1920 px. Uma sombra precisa nas pontas das raízes melhoraria a sensação de apoio. |
| Tipografia | Sora e Figtree estão carregadas. O texto solicitado para a V3 é diferente do da referência. O título ocupa três linhas em 1440 px, com Sora de 54,72 px, e quatro linhas em 1920 px, com 60,8 px na mesma coluna de 576 px. Em 390 px são três linhas a 31,59 px. | A densidade de texto é próxima em 1440 px. Em 1920 px, a quarta linha desloca o subtítulo e os botões e deixa o lado esquerdo mais pesado. |
| Proporções e espaçamentos | Em 1440 px, os tratamentos começam em y=890 e a consulta em y=1295. Na referência redimensionada para 1440 px, começam aproximadamente em y=920 e y=1311. Em 1920 px, os cartões de tratamentos começam em y=1160, abaixo da área visível de 1080 px. | O ritmo vertical é próximo em 1440 px. O enquadramento em 1920 px dá mais espaço ao cenário e mostra apenas o início da seção de tratamentos na primeira tela. |
| Cor | As duas versões combinam vinho, rosa e marfim. A Home tem um véu marfim mais claro e uniforme à esquerda e rosa mais saturado no pedestal. A referência tem uma transição mais difusa entre o claro e o vinho, com pontos de luz mais quentes. | A leitura do texto permanece clara. A referência tem mais contraste localizado e uma atmosfera mais luminosa. |
| Cabeçalho e controles | O monograma está menor e tem desenho tipográfico próprio. Os botões são mais compactos. Na escala, a Home traz seis tons com rótulos visíveis, contorno no selecionado e aviso de simulação. A referência concentra os rótulos nos extremos e tem uma barra mais discreta. | Os controles atuais deixam a seleção mais explícita, mas a escala ocupa mais altura e chama mais atenção para si. |
| Cards de tratamentos | A grade horizontal e o posicionamento das imagens seguem a referência. Os recortes atuais têm variação de escala, luz e fundo. O implante tem rosca prateada exposta e os alinhadores aparecem como duas bandejas em vez do arranjo da referência. | As categorias são fáceis de distinguir. Uma série fotográfica com a mesma luz, o mesmo enquadramento e fundos menos saturados daria unidade à fileira. |
| Primeira consulta | A faixa vinho e a linha com ícones circulares retomam a referência. A Home mostra as quatro etapas do documento de projeto. A referência mostra três, com mais espaço para cada uma e um arco luminoso mais marcado no canto direito. | As quatro etapas atendem à V3. No desktop, os textos são mais compactos. No celular, a lista vertical acomoda melhor os ícones e as descrições. |
| Mobile a 390 px | O texto e as ações ficam acima da cena. A escala sobe sobre o molar e cobre parte das raízes, enquanto o refletor aparece cortado no alto à direita. Os benefícios ficam em lista e os cards em uma grade 2 × 2. | A proposta funciona em uma coluna. A área de melhora é a relação entre o molar e a escala. Um enquadramento próprio para mobile deixaria mais da silhueta e do pedestal visíveis. |

As seções sobre a profissional, perguntas frequentes, contato e rodapé aparecem nas capturas completas após o trecho coberto pela referência. Elas mantêm a hierarquia tipográfica da Home. A seção sobre a profissional é predominantemente textual, com espaço para um retrato aprovado.

## O molar é 3D?

O molar atual é uma **imagem estática com transparência**. Acima de 700 px, o navegador usa `public/images/hero-molar-desktop.webp` (1086 × 1448 px). Em telas menores, usa `public/images/hero-molar.webp` (540 × 720 px). A escala faz uma transição de filtro CSS. O tom inicial do desktop mostra a arte sem filtro. A aparência de volume, brilho e relevo vem dos pixels do arquivo. A Home atual não renderiza o molar em WebGL.

## Ativos gráficos pendentes

| Ativo | Especificação e destino propostos |
| --- | --- |
| Contexto de luz para o molar aprovado | Camada WebP com transparência para sombra de contato, rebatimento do refletor e reflexo no pedestal, alinhada ao estúdio de 1536 × 1024 px. Destino: `public/images/hero-lighting.webp`. |
| Enquadramento específico para mobile | Versão do cenário de aproximadamente 780 × 760 px em WebP ou AVIF, com o foco ajustado para deixar raízes e escala legíveis. Destino: `public/images/hero-studio-mobile.webp`. |
| Série unificada de tratamentos | Quatro artes de 600 × 600 px em WebP ou AVIF com o mesmo fundo, luz e escala de produto. Os arquivos atuais já cobrem os quatro cards. Destino: `public/images/`. |
| Retrato profissional | Foto fornecida e aprovada pela doutora, recorte vertical de 1200 × 1500 px em WebP ou AVIF. Destino: `public/images/dra-larissa.webp`. |
| Marca oficial, se houver | Monograma ou assinatura vetorial em SVG para usar a identidade aprovada. Destino: `public/images/monograma-la.svg`. |
| Molar volumétrico, caso o projeto volte a exigir rotação real | GLB com material PBR e malha otimizada, idealmente até 300 KB. Destino: `public/models/molar.glb`. A arte estática aprovada já cobre o hero atual. |
