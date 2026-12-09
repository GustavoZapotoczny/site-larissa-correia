# V10 — Blog editorial da ICON Smile Clinic

## Implementação

- `/blog` usa o cabeçalho e o rodapé da clínica, breadcrumb, hero editorial, destaque, busca por título e corpo do texto, filtros por categoria, contagem, estado vazio e paginação de três resultados. O destaque fica fora da lista inicial para evitar repetição e entra nos resultados quando o visitante busca ou filtra.
- Cards totalmente clicáveis, com foco visível, alturas consistentes por linha, zoom de 5% com ponteiro compatível e transições de 280 ms. As animações respeitam a preferência por movimento reduzido.
- `/blog/[slug]` usa o mesmo template para todos os artigos. Inclui capa, autoria institucional, tempo de leitura calculado a 190 palavras por minuto, sumário navegável, perguntas frequentes, links de referência, artigos relacionados, tratamentos e CTA de avaliação. A largura de leitura é limitada a 720 px. No celular, o sumário fica acima do texto.
- O CTA envia o slug do tratamento principal para o fluxo de avaliação da V9. A seção editorial da Home exibe até três artigos públicos. O link Blog aparece no cabeçalho, menu mobile e rodapé quando existe ao menos um artigo público.
- Os metadados incluem Open Graph e controle de indexação. A configuração do domínio habilita canonical, URLs absolutas para as imagens sociais, JSON-LD de Article e BreadcrumbList e o sitemap editorial. O sitemap inclui a página do blog e os artigos públicos.
- O hero da Home, o catálogo de tratamentos, o simulador, Sobre, Contato e a rota experimental do molar continuam disponíveis com seus componentes e fluxos.

## Arquivos principais

| Arquivo | Função |
| --- | --- |
| `src/content/blog/types.ts` e `src/content/blog/artigos.ts` | Tipos, categorias e seis rascunhos. |
| `src/lib/blog.ts` e `src/app/sitemap.ts` | Regra de visibilidade, tempo de leitura, metadados, dados estruturados e sitemap. |
| `src/app/blog/{layout,page,blog.css}` e `src/app/blog/[slug]/page.tsx` | Layout, listagem, artigos individuais e estilos editoriais. |
| `src/components/blog/{ArticleCard,BlogCatalog,BlogHome}.tsx` | Card, filtros, pesquisa, paginação e seção da Home. |
| `src/components/Site.tsx`, `src/components/home/{Header,HeaderNavigation,Footer,Icon}.tsx` e `src/app/layout.tsx` | Entradas condicionais, ícone de busca e estilos compartilhados. |
| `public/images/icon-blog-editorial.webp` | Arte original do hero editorial, 1536 × 961 px e cerca de 222 KiB. |

## Rascunhos e referências indicadas

As referências abaixo foram selecionadas para revisão clínica. A política de rede deste ambiente negou acesso aos domínios externos, portanto nesta sessão não foi possível consultar seu conteúdo ou confirmar o status HTTP de cada página. As URLs foram cadastradas nos rascunhos como candidatas à conferência antes da aprovação.

| Artigo | Categoria | Referências indicadas |
| --- | --- | --- |
| Como funciona o clareamento dental? | Estética | [MouthHealthy / ADA — Whitening](https://www.mouthhealthy.org/all-topics-a-z/whitening) e [NHS — Teeth whitening](https://www.nhs.uk/conditions/teeth-whitening/) |
| Por que a limpeza profissional é importante? | Prevenção | [NIDCR — Gum (Periodontal) Disease](https://www.nidcr.nih.gov/health-info/gum-disease) |
| Lentes dentais e facetas: quais são as diferenças? | Estética | [MouthHealthy / ADA — Veneers](https://www.mouthhealthy.org/all-topics-a-z/veneers) |
| Como funcionam os alinhadores transparentes? | Ortodontia | [AAO — Clear Aligners](https://aaoinfo.org/treatments/clear-aligners/) e [NHS — Orthodontics](https://www.nhs.uk/conditions/orthodontics/) |
| O que você precisa saber sobre implantes dentários | Reabilitação | [FDA — Dental Implants: What You Should Know](https://www.fda.gov/medical-devices/dental-devices/dental-implants-what-you-should-know) e [MouthHealthy / ADA — Implants](https://www.mouthhealthy.org/all-topics-a-z/implants) |
| Bruxismo: sinais, causas e cuidados | Saúde bucal | [NIDCR — Bruxism](https://www.nidcr.nih.gov/health-info/bruxism) |

## Aprovação e publicação

1. Para revisar, rode `npm run dev` e acesse `/blog` diretamente. O modo de desenvolvimento rotula os rascunhos e usa `noindex` nas páginas individuais pendentes.
2. Em `src/content/blog/artigos.ts`, revise texto, fontes, capa, direitos da imagem, alt e vínculo com o tratamento. O texto inicial não inclui data fictícia, identificação pessoal ou atribuição de revisão clínica.
3. Após aprovação, registre no artigo `revisao: 'aprovada'`, `publicacao: 'publicado'` e a data efetiva em `dataPublicacao` no formato `AAAA-MM-DD`. Informe `dataAtualizacao` quando houver atualização editorial real. Os três primeiros campos são verificados em conjunto no servidor. Data futura, inválida ou ausente mantém o artigo fora da build pública.
4. Defina `NEXT_PUBLIC_SITE_URL` como a origem oficial antes da publicação e gere uma nova build. Home, navegação, metadados e sitemap usam a mesma regra. Para retirar um artigo, volte seu estado para rascunho e gere outra build.

A V10 contém seis rascunhos e nenhum artigo público. Em produção, `/blog` mostra o estado vazio com `noindex`, os seis endereços individuais retornam 404 e a Home, a navegação e o sitemap ficam sem esses conteúdos. O site permanece local.

## Validação

- `npm run lint` e `npm run build` concluídos.
- Playwright/Chromium verificou os seis artigos no modo de desenvolvimento, a busca pelo corpo e pelo título, os cinco filtros, a contagem, o estado vazio, a paginação, o foco e a abertura por teclado. Foram verificadas a ampliação de 5% no hover e a ausência de deslocamento quando preferências de movimento reduzido estão ativas.
- O sumário alcança as seções, a FAQ abre por teclado, os vínculos chegam aos tratamentos e o CTA preenche o motivo de clareamento em Contato. A Home manteve a escala funcional e as rotas da V9, do simulador e do molar continuaram respondendo.
- Foram verificadas as larguras de 360, 390, 430, 768, 1280, 1440 e 1920 px no catálogo e nos três artigos capturados. A rodada final também verificou erros no console do navegador e regras WCAG 2.1 A/AA com axe-core.
- Na build do projeto, os seis rascunhos retornaram 404. Uma build isolada com dados fictícios para teste expôs somente os dois registros que atendiam à regra. Casos com revisão pendente, estado de rascunho, data ausente ou data futura permaneceram bloqueados. A mesma cópia permitiu conferir canonical, Open Graph, JSON-LD, links da Home e menu mobile, relacionados e sitemap.

## Capturas completas

| Página | Desktop 1440 px | Mobile 390 px |
| --- | --- | --- |
| Blog | [Desktop](screenshots/v10/blog-desktop.png) | [Mobile](screenshots/v10/blog-mobile.png) |
| Clareamento | [Desktop](screenshots/v10/clareamento-desktop.png) | [Mobile](screenshots/v10/clareamento-mobile.png) |
| Lentes e facetas | [Desktop](screenshots/v10/lentes-e-facetas-desktop.png) | [Mobile](screenshots/v10/lentes-e-facetas-mobile.png) |
| Implantes | [Desktop](screenshots/v10/implantes-desktop.png) | [Mobile](screenshots/v10/implantes-mobile.png) |

## Imagens e limitações

Os seis rascunhos usam as capas ilustrativas WebP do catálogo, com `next/image` e texto alternativo descritivo. As capas podem ser usadas em revisão. As pautas para capas exclusivas são um sorriso natural sem comparação antes/depois, instrumentos de limpeza em travertino, cerâmica e resina em uma mesma composição, alinhadores em sequência, componentes do implante separados e uma placa de proteção ao lado de um modelo de arcada. Para capas e cards, o formato de produção é WebP ou AVIF horizontal de pelo menos 1440 × 900 px, com o assunto no centro para permitir os recortes.

A pesquisa recebe o índice dos artigos elegíveis e roda no navegador. A paginação limita o que aparece na grade e a arquitetura de conteúdo continua local. Os testes foram executados em Chromium emulado. As referências, as imagens exclusivas e a revisão clínica dos seis artigos seguem pendentes.
