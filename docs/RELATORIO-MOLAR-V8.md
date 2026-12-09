# V8 — Estudo tridimensional do molar ICON Smile Clinic

## Decisão visual

A Home mantém o molar fotográfico aprovado. O estudo `/molar-3d` reutiliza a composição do hero, o pedestal de travertino, o cenário champagne e a escala de clareamento. A rota experimental usa o mesmo fallback e está fora da indexação.

A referência anatômica orientou a largura da coroa, a fossa oclusal, os sulcos ramificados e a separação das raízes. A segunda referência orientou a porcelana. O GLB reproduz a silhueta geral e tem volume em todas as vistas. A vista oclusal mostra a fossa e as cúspides, enquanto a lateral mostra a sobreposição das raízes. Em comparação com a fotografia aprovada, a coroa do estudo tem sulcos mais regulares, os filetes anatômicos são mais simples e a porcelana tem menos variação interna e reflexos menos ricos. O estudo ainda não atinge o acabamento fotográfico necessário para se tornar o padrão da marca.

## Origem, licença e geometria

- A malha é original, produzida para o projeto a partir de superfícies implícitas e exportada no Blender. A consulta ao catálogo externo de modelos ficou indisponível pela rede. Nenhum modelo de terceiros foi incorporado ou declarado como licenciado.
- O arquivo `public/models/molar.glb` tem 213.764 bytes, 5.902 vértices, 11.800 triângulos, índices de 16 bits e uma única malha conectada. Cada aresta pertence a duas faces. A coroa, o colo e as raízes fazem parte da mesma superfície fechada.
- O GLB contém zero texturas e usa `KHR_materials_clearcoat`. Nenhuma imagem de referência foi usada como textura. As duas referências visuais exibidas na conversa guiaram a modelagem.
- A biblioteca gera os reflexos com um ambiente local de 128 px em tempo de execução. O estudo não baixa mapas HDR ou decodificadores externos.

## Material, luz e desempenho de renderização

O navegador usa React Three Fiber, Three.js e Drei. O material de porcelana usa metalicidade zero, IOR 1,49, roughness 0,25 e clearcoat 0,40. Os seis tons atualizam a cor real do material por interpolação. O material foi mantido opaco para evitar a aparência de vidro.

O refletor simulado fica acima e à direita, com luz de preenchimento à esquerda e luz de retorno quente por trás. A sombra suave no plano do modelo se soma à sombra de contato do cenário. A câmera ortográfica é fixada no pedestal. O visitante controla apenas a rotação em torno do eixo vertical. A inclinação do reflexo e a resposta ao cursor são discretas. O toque horizontal gira o molar, e o gesto vertical conserva a rolagem.

O módulo 3D é carregado sob demanda na rota de estudo. A densidade está limitada a 1,4. A renderização em demanda é limitada pelo intervalo de 40 ms e suspensa fora da área visível. Movimento reduzido, falta de WebGL 2, perda de contexto e sinais de baixo desempenho mantêm a variante fotográfica.

## Arquivos

| Arquivo | Papel |
| --- | --- |
| `public/models/molar.glb` | Malha tridimensional original com material PBR. |
| `scripts/model-molar.py`, `scripts/export-molar.py` | Geração da malha, ajuste de normais, redução e exportação reproduzível. Rodar `python3 scripts/model-molar.py` em um ambiente com NumPy, SciPy, scikit-image e Blender 4. |
| `src/components/home/MolarViewport.tsx` | Câmera, material, luz, animação, controle por ponteiro e teclado e fallback WebGL. |
| `src/components/home/Hero.tsx` | Integração opcional da escala e do visor no hero existente. |
| `src/app/molar-3d/page.tsx`, `src/app/molar-3d/molar.css` | Rota experimental e estilos locais. |
| `package.json`, `package-lock.json` | Drei fixado na versão 10.7.7, compatível com React 19, R3F 9 e Three 0.172. |

## Comparação de desempenho

Cinco navegações por variante em Chromium headless, viewport de 1440 × 900, cache de navegador reiniciado entre navegações, servidor local de produção e WebGL por software. LCP, FCP e CLS foram coletados pela API PerformanceObserver. Transferência é a soma das entradas de rede do navegador, que pode diferir do tamanho dos arquivos no disco.

| Variante | FCP mediano | LCP mediano | LCP mín.–máx. | CLS mediano | JS transferido | GLB transferido |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Home antes | 620 ms | 620 ms | 516–2396 ms | 0,00055 | 218.140 B | 0 B |
| Home depois | 620 ms | 668 ms | 536–1644 ms | 0,00055 | 221.150 B | 0 B |
| Estudo experimental | 576 ms | 576 ms | 492–1388 ms | 0,00099 | 499.176 B | 186.007 B |

A Home manteve a imagem como elemento principal e não solicitou o GLB. O JS transferido cresceu cerca de 3 KB. O LCP mediano variou 48 ms entre as duas medições da Home. A dispersão das amostras impede atribuir essa diferença exclusivamente à mudança. O custo do carregamento do visor é específico da rota de estudo. Essas medidas não são um benchmark em rede móvel ou em dispositivos físicos.

## Testes

- `npm run lint` e `npm run build` concluídos com sucesso. A Home, o catálogo, o simulador, a rota experimental e o GLB retornaram HTTP 200 na build local.
- No Chromium, verifiquei carregamento progressivo com o GLB suspenso temporariamente. O texto e a fotografia permaneceram visíveis antes da primeira renderização. As versões antes e depois da Home foram capturadas para comparação.
- A rotação respondeu ao mouse, ao teclado e ao arraste horizontal por toque emulado. O modelo voltou ao centro após a pausa e o gesto vertical continuou permitindo rolagem. A rodada inicial identificou um encerramento prematuro do arraste por transferência da captura de ponteiro do canvas para o visor. O caso foi corrigido e retestado.
- As seis tonalidades produziram cores distintas no canvas. No recorte medido da coroa, o canal azul médio passou de 142,7 em A3 a 208,6 em BL1. A observação confirmou o efeito no render, além do estado do controle.
- Verifiquei a pausa de chamadas de desenho fora da tela após a estabilização da rolagem. Movimento reduzido e memória baixa simulada não solicitaram o GLB. WebGL desativado e perda deliberada de contexto mostraram a fotografia.
- A rota experimental passou por 360, 390, 430, 768, 1280, 1440 e 1920 px sem rolagem horizontal. A rodada de navegação e interações terminou sem erros no console.
- Não foram usados dispositivos físicos. Ficam pendentes fluidez em celulares intermediários, Safari/iOS com toque físico, comportamento térmico e aprovação visual da porcelana e da textura anatômica antes de ativar o modelo na Home.

## Entrega visual

- [Prancha do GLB real em quatro vistas](screenshots/v8/estudo-quatro-vistas.png), na ordem frontal, três quartos, lateral e oclusal.
- [Estudo 1440 px](screenshots/v8/experimental-1440.png) · [Estudo 1920 px](screenshots/v8/experimental-1920.png) · [Estudo mobile 390 px](screenshots/v8/experimental-390.png)
- [Rotação no cenário](screenshots/v8/experimental-rotacao.png) · [Fallback sem WebGL](screenshots/v8/fallback-sem-webgl.png)
- [Home antes](screenshots/v8/home-estatica-antes.png) · [Home depois](screenshots/v8/home-estatica-depois.png)
- [Vídeo de rotação e troca de tons](screenshots/v8/demonstracao-molar.mp4), 1280 × 760 px, 8,9 segundos.
