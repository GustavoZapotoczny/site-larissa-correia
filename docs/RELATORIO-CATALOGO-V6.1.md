# ICON Smile Studio — Catálogo V6.1

## Alterações

- Os cards mantêm as imagens e os textos aprovados. A grade usa três colunas no desktop, duas no tablet e uma no celular. O contêiner de imagem usa proporção 16:10 com recorte. Flexbox mantém os conteúdos completos e ancora a seta no canto inferior direito de cada card.
- Os cards do catálogo, os relacionados e os destaques da Home usam a mesma interação. Em mouse ou trackpad compatível com hover, a imagem aproxima de 1 para 1,05 em 600 ms com `cubic-bezier(.2,.8,.2,1)`. O card sobe até 3 px, recebe sombra e desloca a seta. As transformações não alteram as dimensões do card nem a posição dos vizinhos.
- A superfície inteira é um link Next.js com foco visível. Inclui os cards textuais em “Outros cuidados”. A Home continua usando os cards horizontais aprovados.
- A filtragem usa Motion por 320 ms para entrada, saída e reorganização. As entradas e saídas combinam opacidade com até 8 px de deslocamento. A contagem usa uma região de status, as categorias usam `aria-pressed` e os cards em saída ficam inertes durante a transição.
- No template compartilhado das 12 páginas, os textos corridos de procedimentos usam 16 px e entrelinha de 1,6 nas larguras móveis aferidas. Títulos fluidos, FAQ com alvos maiores, espaçamento e cards relacionados seguem a identidade da Home.
- Com movimento reduzido, o catálogo troca de categoria sem movimento e o hover conserva sua posição.

## Arquivos modificados

| Arquivo | Mudança |
| --- | --- |
| [Catalog.tsx](../src/components/tratamentos/Catalog.tsx) | Animação da grade, contagem acessível e estado vazio. |
| [Treatments.tsx](../src/components/home/Treatments.tsx) | Links completos na Home e uso das microinterações compartilhadas. |
| [tratamentos.css](../src/app/tratamentos/tratamentos.css) | Alturas, alinhamento, espaçamento, tipografia móvel e estado vazio. |
| [globals.css](../src/app/globals.css) | Hover, foco e ajustes nos links de “Outros cuidados”. |

O componente `TreatmentCard` e a rota dinâmica `/tratamentos/[slug]` continuaram como base compartilhada. Os arquivos de mídia, os slugs e o hero da Home foram preservados.

## Validação

- `npm run lint` e `npm run build` concluíram com sucesso.
- Playwright abriu os 12 detalhes a partir do catálogo. Na amostra de clique por área, imagem, título, descrição e seta abriram o detalhe correto. Tab, foco visível e Enter foram conferidos.
- Os filtros retornaram 3 itens em Estética, 3 em Prevenção, 2 em Reabilitação, 1 em Ortodontia, 3 em Clínica geral e 12 em Todos. O documento manteve a mesma instância durante a filtragem. As categorias atuais têm resultados. O estado vazio está preparado para uma categoria sem procedimentos.
- Foi verificado o zoom máximo de 1,05, a duração de 600 ms, o recorte, a elevação de 3 px, a seta e a estabilidade das dimensões. A Home também foi testada com hover e clique nos destaques e com clique na descrição de “Outros cuidados”.
- Em 360, 390, 430, 768, 1280, 1440 e 1920 px, a grade manteve alturas iguais por linha e alinhamento das setas, com ausência de rolagem horizontal. As 12 páginas individuais foram abertas em 360, 390 e 430 px e conferidas para largura, fonte e entrelinha.
- Os filtros tiveram alvos de pelo menos 44 px. O Chromium executou as verificações sem erros no console. O axe-core não registrou violações nas regras WCAG A/AA executadas no catálogo de 390 px.

A validação usou Chromium com dispositivos emulados. Permanece pendente a revisão clínica já registrada na V6.

## Capturas e demonstração

| Página | Desktop 1440 px | Mobile 390 px |
| --- | --- | --- |
| Catálogo | [Desktop](screenshots/v6.1/catalogo-desktop.png) | [Mobile](screenshots/v6.1/catalogo-mobile.png) |
| Clareamento dental | [Desktop](screenshots/v6.1/clareamento-dental-desktop.png) | [Mobile](screenshots/v6.1/clareamento-dental-mobile.png) |
| Implantes dentários | [Desktop](screenshots/v6.1/implantes-dentarios-desktop.png) | [Mobile](screenshots/v6.1/implantes-dentarios-mobile.png) |
| Ortodontia e alinhadores | [Desktop](screenshots/v6.1/ortodontia-e-alinhadores-desktop.png) | [Mobile](screenshots/v6.1/ortodontia-e-alinhadores-mobile.png) |
| Lentes de contato dental | [Desktop](screenshots/v6.1/lentes-de-contato-dental-desktop.png) | [Mobile](screenshots/v6.1/lentes-de-contato-dental-mobile.png) |

[Demonstração de hover e filtragem, MP4 de 6 segundos](screenshots/v6.1/demonstracao-hover-filtros.mp4)
