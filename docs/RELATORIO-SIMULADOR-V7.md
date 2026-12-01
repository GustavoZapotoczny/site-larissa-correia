# V7 — Simulador de clareamento ICON Smile Studio

## Entrega

A rota `/simulador` usa o cabeçalho, o rodapé, as cores e as fontes da Home. O mockup orientou o hero com travertino, o painel de comparação com controles ao lado, as três etapas e o bloco editorial. A página começa com um exemplo sintético identificado como ilustrativo. O molar aprovado foi reaproveitado nas composições do hero e da seção editorial.

O seletor aceita JPEG, PNG e WebP de até 16 MB. Em telas estreitas ou dispositivos com ponteiro de toque, “Usar câmera” abre o seletor nativo com preferência pela câmera frontal. É possível enviar, substituir, remover e restaurar a foto original. Os seis tons e a intensidade atualizam a comparação. O divisor funciona por mouse, toque e teclado. O CTA retorna ao contato da Home com “Clareamento dental” selecionado. A conclusão do agendamento pelo WhatsApp continua condicionada ao número oficial.

## Processamento e privacidade

- A versão fixada do MediaPipe Face Mesh vem do pacote npm. JavaScript, modelo e WebAssembly são servidos como arquivos estáticos do próprio site. A etapa de detecção roda no navegador.
- A imagem é decodificada localmente e limitada a 1440 px no lado maior. O Face Mesh identifica até dois rostos e delimita o contorno interno dos lábios. O canvas combina esse contorno com critérios de luminância e cor para reduzir a chance de alterar lábios, gengiva ou sombras.
- A simulação ajusta somente os pixels elegíveis na máscara. O ajuste varia com a intensidade e a tonalidade, preservando os demais pixels. Fotos sem máscara utilizável permanecem no estado original e exibem orientação.
- Fotos, máscaras e coordenadas ficam em memória. Não são enviados a APIs, registrados em analytics nem gravados em armazenamento persistente. Ao remover a foto, a interface descarta os buffers e o canvas correspondente. O bitmap é fechado após a cópia para o canvas e o detector é encerrado ao final de cada análise.

## Arquivos

| Arquivo | Papel |
| --- | --- |
| [page.tsx](../src/app/simulador/page.tsx) e [simulador.css](../src/app/simulador/simulador.css) | Rota, metadados, hero, blocos editoriais e layout responsivo. |
| [Simulator.tsx](../src/components/simulador/Simulator.tsx) | Controles, estado, comparação, ações de foto, feedback e CTA. |
| [processPhoto.ts](../src/components/simulador/processPhoto.ts) e [tones.ts](../src/components/simulador/tones.ts) | Decodificação local, detecção, máscara e seis tonalidades. |
| [Rota dos recursos do modelo](../src/app/simulador/modelo/%5Basset%5D/route.ts) | Lista explícita de recursos estáticos do Face Mesh em mesma origem. |
| [Hero.tsx](../src/components/home/Hero.tsx), [Header.tsx](../src/components/home/Header.tsx), [Footer.tsx](../src/components/home/Footer.tsx), [Icon.tsx](../src/components/home/Icon.tsx) e [Site.tsx](../src/components/Site.tsx) | Navegação, remoção do selo de desenvolvimento e ícones. |
| `public/images/icon-simulador-estudio.webp` e `public/images/icon-simulador-exemplo.webp` | Cenário editorial e exemplo sintético. |
| `package.json` e `package-lock.json` | Versão fixada do MediaPipe Face Mesh. |

## Validação

- `npm run lint` e `npm run build` passaram.
- Playwright com Chromium verificou upload, substituição, remoção, restauração e rejeição de formato incompatível. Uma imagem sem rosto, uma com boca fechada e outra com dois rostos geraram mensagens específicas e mantiveram a imagem original.
- Os seis tons produziram alterações distintas no canvas. A intensidade aumentou a alteração e restaurar devolveu a saída aos mesmos pixels do original. Na foto sintética completa de teste, cerca de 0,61% dos pixels mudaram no ajuste forte testado.
- Foram verificados o arraste com mouse e toque emulado, o teclado, o modo de movimento reduzido, os seis alvos da escala com dimensões mínimas de 44 px no celular e o CTA com o motivo preenchido.
- Foram conferidas as larguras de 360, 390, 430, 768, 1280, 1440 e 1920 px sem rolagem horizontal. O axe-core não encontrou violações nas regras WCAG A/AA automatizadas executadas no mobile.
- O monitoramento de rede registrou apenas GETs de mesma origem, sem corpo de requisição. Uma nova seleção foi processada em modo offline depois do carregamento inicial dos recursos. A execução terminou sem erros no console.

## Limitações e pendências

- A máscara é heurística. Reflexos fortes, aparelhos, dentes parcialmente cobertos, ângulo lateral e iluminação ruim podem reduzir a área reconhecida. O Face Mesh pode deixar de identificar rostos muito pequenos ou ocluídos.
- O primeiro acesso precisa baixar a biblioteca e os recursos do modelo. A análise depende de WebGL e da capacidade de decodificação do navegador. HEIC não está entre os formatos aceitos.
- A câmera foi conferida como controle nativo no navegador emulado. A captura com câmera física e o desempenho em celulares de entrada ainda precisam de validação.
- O exemplo e o cenário são ilustrativos. O resultado real depende de avaliação clínica.

## Capturas completas

- [Desktop 1440 px](screenshots/v7/simulador-1440.png)
- [Desktop 1920 px](screenshots/v7/simulador-1920.png)
- [Mobile 390 px](screenshots/v7/simulador-390.png)
