# Home V5 — ICON Smile Studio

A V5 aplica a identidade ICON Smile Studio aos componentes da V4. A direção visual usa Cormorant Garamond, Figtree, porcelana, areia, champagne, dourado, taupe e marrom. A identificação profissional permanece Dra. Larissa Andrade. O nome da marca aparece na navegação, no rodapé, nos metadados e no favicon.

## Comparação com o protótipo

| Área | Resultado |
| --- | --- |
| Marca | Vetorização para web a partir das imagens fornecidas. Mantém a silhueta do dente, a rosca do implante, a estrela e a assinatura ICON Smile Studio. |
| Hero | A composição preserva texto à esquerda, molar à direita, pedestal de travertino, refletor e luz dourada. O cenário foi produzido separadamente com base na referência exibida na conversa. O molar usa os mesmos arquivos aprovados, conferidos por SHA-256. |
| Tratamentos | Quatro novas imagens de catálogo com o mesmo material de base e direção de luz. Os cards usam títulos editoriais e mantêm os destinos da V4. |
| Primeira consulta | Faixa em marrom e dourado com quatro etapas, ícones claros e linha que progride com a rolagem. |
| Simulador | A fotografia editorial do smartphone champagne sobre o travertino ilustra a proposta. A ausência de controles na fotografia e o aviso explícito indicam que a experiência com foto está em desenvolvimento. O botão leva à escala disponível. |
| Sobre, FAQ e contato | Moldura em arco à direita no desktop e espaço reservado ao retrato. O FAQ, o menu, o bloco de agendamento e o rodapé usam a nova paleta. |

As imagens da conversa serviram de referência para a composição e para o símbolo. O cenário e as outras fotografias são ativos independentes. A posição do refletor, a textura do travertino e os recortes podem diferir do protótipo. A Home mantém as áreas de FAQ, contato e rodapé que continuam após o trecho apresentado no protótipo. A página 404 também recebeu o tema da marca e um link para voltar à Home. O App Router não tinha outras páginas internas publicadas para atualizar.

## Ativos e conteúdo pendentes

- Retrato profissional aprovado da Dra. Larissa Andrade para a moldura em arco.
- Arquivo vetorial mestre da marca, caso a proprietária tenha entregue uma versão oficial em curvas. A aplicação atual já está em SVG e foi desenhada a partir da referência fornecida.
- Arte da interface real do simulador, quando o fluxo com foto for desenvolvido.
- Dados profissionais e de contato ainda aguardam confirmação. O WhatsApp continua condicionado ao número oficial.

## Validação

- `npm run lint` e `npm run build` passaram.
- Playwright e Chromium verificaram 360, 390, 430, 768, 1280, 1440 e 1920 px, sem rolagem horizontal. Os controles da escala mediram pelo menos 44 px de largura nos tamanhos de toque testados.
- Conferi os seis tons por clique e o controle deslizante por teclado. Também foram verificados o menu móvel, Escape, as âncoras de tratamentos e agendamento, outros cuidados, FAQ por teclado, as quatro etapas da consulta, a reação da luz ao cursor, movimento reduzido, metadados, favicon e o retorno da 404 à Home.
- O axe-core não apontou violações nas regras automatizadas WCAG A/AA executadas em 1440 e 390 px. Combinações representativas foram calculadas separadamente. O texto marrom sobre porcelana tem 12,97:1, o dourado escurecido sobre porcelana tem 6,93:1 e o branco no extremo mais claro do botão principal tem 5,27:1. O axe sinalizou fundos compostos para revisão manual de contraste. A verificação em Chromium não equivale a uma auditoria integral nem a testes em dispositivos físicos.

## Capturas completas

- [Desktop 1920 px](screenshots/v5/home-1920.png)
- [Desktop 1440 px](screenshots/v5/home-1440.png)
- [Celular 390 px](screenshots/v5/home-390.png)
- [Celular 360 px](screenshots/v5/home-360.png)
