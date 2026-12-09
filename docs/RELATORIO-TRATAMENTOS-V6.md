# V6 — Tratamentos ICON Smile Clinic

## Entrega

O catálogo em `/tratamentos` reúne 12 procedimentos e oferece filtros por Estética, Prevenção, Reabilitação, Ortodontia e Clínica geral. A contagem anuncia o resultado dos filtros e cada card leva à página correspondente. A Home V5 conserva a composição e o hero. Seus oito cards, incluindo os de “Outros cuidados”, agora levam aos detalhes e a navegação principal abre o catálogo.

| Procedimento | Rota |
| --- | --- |
| Clareamento dental | `/tratamentos/clareamento-dental` |
| Implantes dentários | `/tratamentos/implantes-dentarios` |
| Ortodontia e alinhadores | `/tratamentos/ortodontia-e-alinhadores` |
| Lentes de contato dental | `/tratamentos/lentes-de-contato-dental` |
| Facetas em resina | `/tratamentos/facetas-em-resina` |
| Restaurações estéticas | `/tratamentos/restauracoes-esteticas` |
| Limpeza e prevenção | `/tratamentos/limpeza-e-prevencao` |
| Tratamento de canal | `/tratamentos/tratamento-de-canal` |
| Odontopediatria | `/tratamentos/odontopediatria` |
| Extração de siso | `/tratamentos/extracao-de-siso` |
| Próteses dentárias | `/tratamentos/proteses-dentarias` |
| Bruxismo e placa de proteção | `/tratamentos/bruxismo-e-placa-de-protecao` |

Cada página usa o cabeçalho e o rodapé da Home, breadcrumb, hero com imagem própria, explicação, possíveis indicações, funcionamento, três etapas, cuidados, FAQ e tratamentos relacionados. O botão de avaliação abre o contato da Home com o procedimento como motivo. O cadastro dos textos e imagens fica em [tratamentos.ts](../src/content/tratamentos.ts), com campos tipados para validar a estrutura de cada procedimento durante a build.

## Revisão e metadados

O catálogo e os detalhes incluem o aviso de revisão pela Dra. Larissa Andrade e confirmação da disponibilidade. Cada detalhe gera título, descrição, Open Graph e dados estruturados do procedimento e do FAQ. O endereço canônico e o breadcrumb em dados estruturados dependem da URL oficial em `NEXT_PUBLIC_SITE_URL`. O Open Graph usa a URL local durante a prévia quando essa variável está ausente. As rotas de tratamentos usam `noindex, follow` enquanto os textos e a disponibilidade aguardam revisão.

## Imagens

Os quatro tratamentos em destaque reaproveitam as artes da V5. Os outros oito receberam imagens ilustrativas de estúdio, convertidas em WebP e entregues com `next/image`. As imagens têm função editorial e não representam pacientes, resultados clínicos nem instalações da clínica.

Os 12 procedimentos já têm imagem para a prévia. Para uma versão editorial com fotografia própria, continuam pendentes imagens clínicas aprovadas ou licenciadas e a revisão profissional das ilustrações anatômicas. Nenhuma foto clínica real é necessária para navegar pela V6.

## Capturas completas

| Página | Desktop 1440 px | Mobile 390 px |
| --- | --- | --- |
| Catálogo | [Desktop](screenshots/v6/catalogo-desktop.png) | [Mobile](screenshots/v6/catalogo-mobile.png) |
| Clareamento | [Desktop](screenshots/v6/clareamento-dental-desktop.png) | [Mobile](screenshots/v6/clareamento-dental-mobile.png) |
| Implantes | [Desktop](screenshots/v6/implantes-dentarios-desktop.png) | [Mobile](screenshots/v6/implantes-dentarios-mobile.png) |
| Ortodontia | [Desktop](screenshots/v6/ortodontia-e-alinhadores-desktop.png) | [Mobile](screenshots/v6/ortodontia-e-alinhadores-mobile.png) |
| Lentes | [Desktop](screenshots/v6/lentes-de-contato-dental-desktop.png) | [Mobile](screenshots/v6/lentes-de-contato-dental-mobile.png) |

## Validação

- `npm run lint` e `npm run build` passaram. O Next.js gerou estaticamente o catálogo e os 12 detalhes.
- Playwright com Chromium verificou os oito links dos cards da Home, os cinco filtros e seus totais, o retorno para “Todos”, as 12 rotas, as imagens, os metadados, os relacionados, a escala da Home, o menu móvel e a resposta 404 para slug inexistente.
- O FAQ foi operado com Enter e Espaço. A avaliação foi aberta a partir de cada um dos 12 tratamentos e o motivo correspondente apareceu selecionado na Home.
- A primeira rodada detectou rolagem horizontal no hero em 768 px. Após o ajuste da moldura, as 12 páginas foram verificadas em 360 e 768 px sem transbordamento. O catálogo e as páginas de amostra também passaram nas larguras complementares da rodada.
- O axe-core não registrou violações nas verificações automatizadas WCAG A/AA executadas no catálogo e em clareamento, em 1440 e 390 px. Essa verificação cobre as amostras no Chromium e não substitui uma auditoria integral com dispositivos físicos.
