# Home V4 — Refinamento visual

A V4 parte da Home aprovada e das diferenças registradas na auditoria V3. A estrutura, os arquivos do molar, o monograma, as cores e os fluxos existentes seguem como base. A inserção do bloco do simulador ocorre entre Sobre e FAQ.

## Alterações

| Área | Refinamento |
| --- | --- |
| Hero | Sombra localizada nas duas raízes, brilho de contorno do lado do refletor, feixe suave e arco dourado mais discreto. O cenário recebeu redução de saturação para suavizar o mármore. Os dois arquivos do molar foram conferidos por SHA-256 e coincidem com a V3. |
| Desktop | Coluna do título mais fluida e tamanho máximo ligeiramente menor. A configuração mantém três linhas do título em 1280, 1440 e 1920 px. Pedestal, molar e painel da escala receberam ajuste vertical para evitar sobreposição. |
| Mobile | Enquadramento vertical próprio do cenário com o pedestal alinhado às raízes. A escala fica abaixo do molar. Menu em gaveta nativa com linhas de 48 px e fechamento por Escape. Botões dos tons e controles principais receberam conferência de dimensões. |
| Movimento | GSAP na entrada do texto, na profundidade da luz sob o cursor e na revelação de seções. Na consulta, a linha e os quatro ícones se iluminam em sequência. O arco e o feixe fazem dois ciclos suaves e param. Motion refina a imagem e a seta dos cards. O modo de movimento reduzido usa os estados estáticos. |
| Tratamentos | Recortes existentes preservados com ajustes de saturação, contraste e brilho. Os nomes e o enquadramento ganharam espaço. Os cards mantêm o caminho para consulta de disponibilidade. |
| Sobre e simulador | Composição editorial com moldura em arco reservada para retrato real. O simulador aparece como projeto em desenvolvimento em uma ilustração de celular. O botão leva à escala ilustrativa funcional. |
| FAQ, agendamento e rodapé | Accordion nativo com indicador de expansão, foco e navegação por teclado. O bloco de agendamento organiza o seletor existente e os dados disponíveis. O rodapé agrupa navegação, tratamentos, contato e responsabilidade técnica. |

## Problemas observados e corrigidos

- Em 1920 px, a coluna da V3 produzia uma quarta linha no título e deslocava os botões. O ajuste de tipografia e coluna foi conferido nas três larguras desktop.
- Em 390 px, a escala da V3 cobria parte das raízes. A primeira revisão da V4 abriu espaço, porém deixou o pedestal abaixo do ponto de contato. O enquadramento final reposicionou o pedestal e preservou espaço entre o molar e a escala.
- Em 1280 px, a escala ainda se aproximava demais das raízes no primeiro teste. O espaçamento foi revisto nas três larguras desktop.

## Validação

- `npm run lint` e `npm run build` passaram. A versão de produção foi servida localmente para os testes e as capturas.
- Playwright com Chromium testou 1280, 1440, 1920, 360, 390 e 430 px. As seis larguras ficaram sem rolagem horizontal. O título manteve três linhas nos três tamanhos desktop.
- Nos três tamanhos mobile, a área da imagem termina 22 px antes da escala. O menor botão de tom mediu aproximadamente 46 × 45 px em 360 px. Os controles principais e os itens da gaveta passaram na verificação de 44 px.
- Foram verificados os seis tons por clique, o ajuste pelo teclado, os destinos dos botões, o seletor de motivo, a abertura de outros tratamentos, o FAQ com Enter e Espaço, as quatro etapas da consulta, a abertura do menu e o fechamento por Escape e seleção de link.
- A iluminação reagiu ao cursor no desktop. A linha e os ícones da consulta responderam à rolagem. Em movimento reduzido, o arco ficou estático e os efeitos de cursor e rolagem ficaram inativos.
- A verificação foi executada em Chromium com viewports emulados. A resposta óptica, o desempenho e o toque em aparelhos físicos ainda não foram medidos.

## Capturas

- [Home completa em 1920 px](screenshots/v4/home-1920.png)
- [Home completa em 1440 px](screenshots/v4/home-1440.png)
- [Home completa em 390 px](screenshots/v4/home-390.png)
- [Home completa em 360 px](screenshots/v4/home-360.png)

## Ativos e conteúdo ainda necessários

- Retrato profissional aprovado da doutora, vertical em WebP ou AVIF de aproximadamente 1200 × 1500 px, para preencher a moldura em `public/images/dra-larissa.webp`.
- Uma série fotográfica dos quatro tratamentos com luz de estúdio e recortes consistentes é uma possibilidade de acabamento futuro. A V4 usa as imagens existentes, harmonizadas por CSS.
- O celular é uma ilustração de apresentação. As telas reais do simulador dependem de sua implementação em fase própria.
- Contatos, registro profissional e conteúdo legal dependem de confirmação. O rodapé reserva um espaço para essas informações e usa somente destinos disponíveis na Home.
