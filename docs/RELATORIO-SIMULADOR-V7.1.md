# V7.1 — Refinamento do simulador ICON Smile Clinic

## Entrega

A rota `/simulador` preserva o hero, o layout e as imagens aprovadas. O painel ganhou etapas de processamento associadas à decodificação, à detecção e à preparação da máscara. É possível cancelar ou selecionar outra fotografia durante a análise. A comparação anterior permanece disponível após um cancelamento ou falha de decodificação.

O modal de comparação usa o mesmo tom, intensidade e posição do divisor do painel. As tonalidades e o divisor podem ser ajustados no modal. O diálogo fecha com Escape e devolve o foco ao botão de ampliação.

A exportação gera localmente um PNG lado a lado, com “Original”, “Simulação”, “ICON Smile Clinic” e o aviso “Simulação ilustrativa. Não representa previsão de resultado clínico.” O download só é iniciado após ação explícita. A utilização promocional continua sujeita à revisão ética e jurídica antes da publicação.

## Segmentação

O Face Mesh delimita o contorno interno da boca. A máscara combina erosão de borda, apoio de pixels vizinhos, rejeição de vermelho dominante e tons frios, limiar de luminância relativo à região e proteção gradual de sombras profundas e de reflexos fortes. O simulador exige uma área mínima com confiança suficiente. Caso contrário, mantém a fotografia original e sugere uma nova captura. A transformação reduz a intensidade máxima de brilho e dessaturação em relação à V7.

A máscara continua heurística. Aparelhos com reflexos quentes, restaurações, iluminação colorida, dentes parcialmente ocultos e pequenos erros no contorno podem confundir a seleção ou fazer com que somente parte do esmalte seja simulada. O teste mede localização da alteração, não precisão clínica pixel a pixel. A detecção facial roda uma vez por foto. Alterar tom ou intensidade reaplica apenas a máscara já calculada.

## Formatos, recursos e privacidade

| Formato | Caminho |
| --- | --- |
| JPEG, PNG e WebP | Decodificação nativa via `createImageBitmap`. A orientação da imagem é solicitada ao navegador. JPEG com EXIF rotacionado foi incluído nos testes. |
| HEIC e HEIF | Primeiro tenta o navegador. A alternativa usa o `libheif` local em Web Worker, carregado somente na primeira tentativa que precisar dele. O decodificador usa a imagem primária e as transformações do contêiner. Variantes de codec, sequências e metadados de orientação específicos de aparelhos ainda requerem validação física. |

O limite continua em 16 MB por arquivo. A alternativa HEIC/HEIF rejeita dimensões acima de 24 megapixels antes de alocar o buffer RGBA. A tela trabalha com no máximo 1440 px no lado maior. Arquivos indisponíveis recebem orientação de formato. Se o WebGL falhar, o painel mantém a foto original e informa que a análise local não está disponível.

O Worker isola a decodificação HEIC/HEIF e é encerrado após conclusão, falha ou cancelamento. A análise facial permanece no fluxo com DOM/WebGL do Face Mesh da V7. Se já estiver em execução, o cancelamento descarta seu resultado e a instância é encerrada assim que a inferência termina. Os canvases são zerados ao descartar a reprodução, os bitmaps são fechados depois da cópia e a URL do download é revogada. O cache HTTP contém os recursos estáticos do modelo e do leitor, sem fotografias ou landmarks.

## Arquivos

- `Simulator.tsx` e `Comparison.tsx` organizam estados, cancelamento, modal e renderização.
- `processPhoto.ts` prepara a imagem, detecta o rosto e calcula a máscara.
- `decodePhoto.ts` e `heif-worker.js` fazem a decodificação nativa e a alternativa local em Worker.
- `exportPhoto.ts` compõe e baixa o PNG.
- `simulador.css` acrescenta os estados visuais e o diálogo com suporte a movimento reduzido.
- `src/app/simulador/modelo/[asset]/route.ts`, `package.json` e `package-lock.json` fixam e servem o novo decodificador local.

## Limites antes de publicação

A demonstração é ilustrativa. Nenhum dispositivo físico foi usado. Ainda faltam câmera e seletor nativos em iPhone/iPad, compatibilidade nos demais navegadores, orientação de arquivos reais Apple e desempenho e memória em celulares de entrada. Antes de distribuir a aplicação, revisar os requisitos de distribuição do libheif (LGPL) e a política de uso promocional dos arquivos.

## Validação automatizada no Chromium

- `npm run lint` e `npm run build` concluídos com sucesso. Capturas produzidas na build de produção.
- JPEG, PNG, WebP, HEIC e HEIF decodificados. Para HEIC e HEIF, foi usado o mesmo conteúdo HEVC sintético sob extensões diferentes, com a alternativa em Worker. O JPEG rotacionado via EXIF reapareceu na orientação esperada.
- As variantes mais escura e mais clara do retrato sintético produziram alterações localizadas. A fotografia sintética com aparelho e cobertura parcial também foi processada. A amostra com dominante amarela intensa, a boca fechada e a fotografia com dois rostos ficaram sem alterações. O JPEG corrompido gerou orientação.
- Nas amostras aceitas com a imagem completa, aproximadamente 0,38% a 0,95% dos pixels foram alterados, concentrados no retângulo do sorriso. Essa medição não é uma avaliação clínica da máscara.
- O cancelamento foi exercitado durante uma inferência deliberadamente atrasada. Substituições consecutivas renderizaram a última imagem. A instrumentação contou dois Workers HEIF criados e dois encerrados antes da verificação offline. Após remover a imagem, não restaram canvases no painel. Essa inspeção não mede a memória da GPU ao longo de sessões prolongadas.
- O diálogo recebeu foco ao abrir, manteve o estado do tom e do divisor e devolveu o foco ao fechar por Escape. O PNG foi baixado localmente e conferido visualmente. O teste de falha de WebGL exibiu a mensagem esperada e manteve a foto sem simulação.
- Os seis tons mantiveram efeitos distintos, a intensidade alterou o resultado e restaurar reproduziu os pixels originais no teste com movimento reduzido.
- O monitoramento registrou somente GETs de mesma origem sem corpo de requisição. WebP e HEIC foram processados offline após o carregamento prévio dos respectivos recursos. A sessão de teste principal terminou sem erros no console.
- Foram conferidas as larguras de 360, 390, 430, 768, 1440 e 1920 px no painel e no modal, sem transbordamento horizontal. A auditoria automatizada do axe-core em 390 px não registrou violações nas regras WCAG A/AA executadas.
- A espera observada entre seleção e resultado nas imagens aceitas foi de aproximadamente 1,6 a 4,1 s no Chromium emulado com WebGL por software, incluindo 100 ms de margem de observação do teste. Os resultados não representam medições em celulares.

## Capturas

- [Desktop 1440 px](screenshots/v7.1/simulador-1440.png)
- [Desktop 1920 px](screenshots/v7.1/simulador-1920.png)
- [Mobile 390 px](screenshots/v7.1/simulador-390.png)
- [Comparação ampliada](screenshots/v7.1/comparacao-ampliada.png)
- [Exemplo de PNG exportado](screenshots/v7.1/exemplo-exportado.png)
