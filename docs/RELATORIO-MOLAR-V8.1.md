# V8.1 — Refinamento do molar 3D

## Resultado visual

A V8.1 roda em `/molar-3d`, no cenário champagne e travertino da ICON Smile Clinic. A primeira imagem da solicitação orientou a anatomia. A segunda orientou o acabamento da porcelana. O modelo segue experimental. A fotografia aprovada continua na Home e tem reflexos mais ricos, variações internas de cor mais naturais e uma transição mais orgânica entre coroa e raízes.

| Versão | Anatomia e silhueta | Material e integração com o cenário |
| --- | --- | --- |
| Fotografia aprovada | Coroa mais larga na vista frontal, cúspides arredondadas e duas raízes visíveis | Reflexos em várias camadas e transições de cor mais naturais no esmalte |
| V8 | Duas raízes, coroa mais simétrica, sulcos rasos e pouco visíveis no ângulo inicial | Brilho difuso relativamente uniforme e sombra concentrada no centro |
| V8.1 | Três raízes de comprimentos diferentes e trajetórias curvas, cúspides assimétricas, fossas e sulcos ramificados na própria malha | Brilho do refletor à direita, variação de rugosidade e microrelevo, sombras que acompanham a posição das raízes |

## Geometria, porcelana e iluminação

- Coroa, colo e raízes formam uma superfície contínua e fechada. A escultura inicial tinha 296.672 triângulos. Após a revisão em três quartos e oclusal, a malha foi reduzida para 28.000 triângulos, com normais suavizadas. Na verificação topológica final, todas as arestas pertenciam a duas faces e a malha formava um único componente.
- O material no navegador usa IOR 1,49, metalicidade zero, rugosidade de base 0,218 e camada de brilho de 0,57. A variação de rugosidade e as irregularidades finas de normal são calculadas na superfície do modelo. A microtextura perde intensidade quando fica menor que um pixel. A escala interpola a cor real do material, de A3 a BL1.
- Comparei transmissão física de 0% e 4,5% no Blender usando o mesmo enquadramento e iluminação. A diferença média no recorte de coroa e colo foi de aproximadamente 1,9 por canal RGB de 8 bits. O GLB preserva a opção de 4,5% para inspeção. No navegador, a porcelana usa material opaco com brilho em camadas. A transmissão na cena WebGL exigiria uma etapa adicional de renderização e não reproduziria a luz espalhada dentro do esmalte.
- O ambiente de reflexos local combina fontes amplas, dois reflexos circulares do refletor e preenchimento mais quente do pedestal. Uma sombra ampla assenta o volume no cenário e três sombras mais próximas acompanham as raízes. A câmera mostra mais da superfície de mastigação.

## Arquivos

| Arquivo | Alteração |
| --- | --- |
| `public/models/molar.glb` | GLB final da V8.1 com 505.540 bytes (494 KiB), 14.002 vértices, 28.000 triângulos e índices de 16 bits. Material PBR com extensões de brilho, IOR e transmissão. |
| `public/models/molar-v8.glb` | GLB anterior preservado para comparação, com 213.764 bytes (209 KiB) e 11.800 triângulos. |
| `scripts/model_molar_v81.py`, `scripts/export-molar.py` | Escultura reproduzível e exportação. Execute `python3 scripts/model_molar_v81.py` com NumPy, SciPy, scikit-image e Blender 4. O argumento `--triangles 0` preserva a malha densa. |
| `scripts/model-molar.py` | O caminho de saída padrão aponta para o arquivo da V8, mantendo a versão anterior reproduzível. |
| `src/components/home/MolarViewport.tsx` | Material, iluminação, câmera e sombras exclusivos do visor experimental. |

## Validação

- `npm run lint` e `npm run build` passaram. O servidor de produção local respondeu com HTTP 200 para a Home, o estudo e o GLB.
- Playwright em Chromium verificou o estudo nas larguras de 360, 390, 430, 768, 1280, 1440 e 1920 px. Não houve rolagem horizontal, erros no console durante os fluxos testados ou densidade de canvas acima de 1,4.
- O arraste por mouse e toque, a rotação pelo teclado e o retorno automático responderam como previsto. O gesto vertical por toque continuou rolando a página. O recorte medido no canvas apresentou seis cores distintas e o canal azul médio avançou de 170,7 em A3 para 221,2 em BL1.
- A fotografia permaneceu visível enquanto a requisição do GLB estava suspensa. Movimento reduzido e memória baixa simulada dispensaram o GLB. Desativar WebGL ou perder o contexto restaurou a fotografia. A contagem de desenhos parou quando o visor saiu da tela.
- Os ensaios usaram Chromium com WebGL por software e toque emulado. Fluidez em GPUs móveis, consumo térmico e Safari em iPhone físico seguem sem medição.

## Desempenho observado

Foram feitas cinco navegações por página, com viewport de 1440 × 900 px, cache do navegador reiniciado entre amostras e servidor local de produção. A V8 foi medida na fase anterior com o mesmo método. O LCP abaixo representa o conteúdo inicial da página. O instante em que a interface sinaliza o canvas pronto é medido separadamente.

| Página ou versão | FCP mediano | LCP mediano | Faixa de LCP | CLS mediano | JS transferido | GLB transferido |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Home da fase V8 | 620 ms | 668 ms | 536–1644 ms | 0,00055 | 221.150 B | 0 B |
| Home nesta fase | 600 ms | 600 ms | 532–2356 ms | 0,00055 | 221.151 B | 0 B |
| Estudo V8 | 576 ms | 576 ms | 492–1388 ms | 0,00099 | 499.176 B | 186.007 B |
| Estudo V8.1 | 648 ms | 648 ms | 516–1440 ms | 0,00099 | 500.239 B | 439.754 B |

O arquivo cresceu 291.776 bytes no disco. A transferência do modelo subiu 253.747 bytes na rota experimental. O canvas da V8.1 sinalizou pronto em 3,19 s na mediana, com faixa de 2,69 a 4,23 s com WebGL por software. A V8 não registrou essa métrica. A dispersão das amostras limita a comparação dos tempos. A Home permaneceu sem requisição de GLB.

## Entrega visual

- [Prancha do GLB em cinco vistas](screenshots/v8.1/prancha-cinco-vistas.webp) com frontal, três quartos, lateral, posterior e oclusal. As imagens foram renderizadas diretamente do GLB em Blender Cycles.
- [Comparação lado a lado](screenshots/v8.1/comparacao-foto-v8-v81.webp) entre a fotografia aprovada, a V8 e a V8.1 no cenário ICON, com o tom A1.
- Capturas no cenário ICON em [1440 px](screenshots/v8.1/experimental-1440.png), [1920 px](screenshots/v8.1/experimental-1920.png) e [390 px](screenshots/v8.1/experimental-390.png).
- [Modelo em rotação](screenshots/v8.1/experimental-rotacao.png) e [fallback fotográfico sem WebGL](screenshots/v8.1/fallback-sem-webgl.png).
