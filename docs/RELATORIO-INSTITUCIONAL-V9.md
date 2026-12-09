# V9 — Institucional e contato | ICON Smile Clinic

## Alterações

- A Home ganhou a seção institucional “Conheça a ICON Smile Clinic”. A composição de travertino, arco e oliveira é conceitual e está identificada como ilustrativa. O hero fotográfico e a escala de clareamento continuam em uso.
- `/sobre` e `/contato` agora são páginas próprias. Sobre reúne a proposta de atendimento, três pilares, quatro etapas da primeira consulta e chamadas para avaliação e contato.
- Contato reúne seletor de motivo, WhatsApp, telefone, e-mail, Instagram, endereço, horários, mapa, Como chegar e FAQ. Os quatro canais aguardam dados confirmados. A área de mapa é uma representação gráfica e a ação Como chegar permanece desabilitada.
- Os botões de avaliação do catálogo e do simulador encaminham a `/contato` e preenchem o motivo pela URL. O endereço legado da Home com `?tratamento=` continua aceito.
- Cabeçalho, menu móvel e rodapé usam a navegação institucional. Títulos, descrições e Open Graph de Home, Sobre e Contato usam a marca confirmada. O nome profissional aparece somente na área legal do rodapé. O aviso de revisão dos tratamentos usa a função de responsável técnica.
- A galeria de fotos reais fica oculta até que a clínica cadastre fotos aprovadas. A interface oferece navegação por toque e teclado e ampliação com fechamento por Escape e restauração do foco.

## Arquivos principais

| Arquivo | Alteração |
| --- | --- |
| `src/app/sobre/page.tsx`, `src/app/contato/page.tsx`, `next.config.ts` | Rotas institucionais, metadados e substituição dos redirecionamentos provisórios. |
| `src/components/Site.tsx`, `src/app/layout.tsx` | Seção institucional na Home e metadados globais. |
| `src/components/home/{Header,Footer,Contact,BookingReason,ClinicFaq,Icon}.tsx` | Navegação, identificação legal, agendamento, perguntas frequentes e ícones. |
| `src/components/clinica/{ClinicEditorial,ClinicGallery}.tsx` | Composição ilustrativa e galeria condicionada à configuração. |
| `src/app/institucional.css`, `src/app/globals.css`, `public/images/icon-institucional.webp` | Estilos e arte conceitual em WebP, 1536 × 1024 px, cerca de 184 KiB. |
| `src/content/{clinica,tratamento-links,tratamentos}.ts`, `README.md` | Fonte dos dados, destino de avaliação, aviso de revisão e instruções de atualização. |

## Validação

- `npm run lint` e `npm run build` na versão final.
- Playwright/Chromium verificou Home, Sobre e Contato a 360, 390, 430, 768, 850, 951, 1024, 1280, 1440 e 1920 px, sem rolagem horizontal. Home manteve o molar fotográfico e os controles de tom. O catálogo abriu com 12 cards e respondeu ao filtro de Ortodontia.
- A navegação global e o menu móvel responderam à abertura por teclado, ao fechamento com Escape, ao retorno de foco e aos links. As perguntas abriram com Enter. O formulário aceitou a troca manual e preservou o preenchimento automático a partir de Implantes Dentários, do simulador e da URL antiga. Um identificador desconhecido manteve “Avaliação geral”.
- Os canais estavam sem links, o botão Como chegar estava desabilitado e nenhum mapa externo foi incorporado. A galeria foi validada em uma cópia isolada, com duas imagens ilustrativas de teste, usando toque emulado, teclado e fechamento com retorno de foco.
- Na cópia isolada, dados fictícios ativaram os quatro canais e o mapa de teste. A mensagem do WhatsApp refletiu o motivo inicial e a seleção manual. As requisições externas foram bloqueadas durante esse ensaio.
- O axe-core verificou as três páginas em desktop e mobile, além do diálogo da galeria na cópia de teste. Nenhuma violação foi apontada pelas regras WCAG 2.1 A/AA executadas. O Chromium ficou sem erros de console nos fluxos testados. Os ensaios foram emulados.

## Capturas completas

| Página | Desktop 1440 px | Mobile 390 px |
| --- | --- | --- |
| Home | [Desktop](screenshots/v9/home-desktop.png) | [Mobile](screenshots/v9/home-mobile.png) |
| Sobre | [Desktop](screenshots/v9/sobre-desktop.png) | [Mobile](screenshots/v9/sobre-mobile.png) |
| Contato | [Desktop](screenshots/v9/contato-desktop.png) | [Mobile](screenshots/v9/contato-mobile.png) |

## Pendências

Confirmar os contatos oficiais, endereço, horários, URLs do mapa, identificação legal e inscrições no CRO aplicáveis em `src/content/clinica.ts`. Cadastrar somente fotos reais aprovadas para ativar a galeria. O trabalho foi validado localmente.
