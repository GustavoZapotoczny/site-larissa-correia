# Remarcação por arraste

O gesto usa Pointer Events e captura de ponteiro. A alça tem limiar de 8 px e é a única área em que o toque deixa de rolar para poder arrastar. A célula proposta é calculada com a posição atual do elemento na viewport, incluindo o deslocamento da grade durante a rolagem. A prévia considera jornada e reservas visíveis. A disponibilidade oficial ainda é solicitada ao abrir o painel de confirmação.

Soltar abre a proposta com horário anterior, novo horário e profissional. Cancelar, sair da grade ou interromper o ponteiro elimina a prévia. O servidor grava somente após confirmação. Uma alça acionada por teclado ou o botão Remarcar oferece o mesmo fluxo pelo painel, com campos nativos de data e hora. A API recebe a origem do gesto para auditoria.

A prévia é indicativa, pois considera o recorte carregado e a duração clínica. O servidor recalcula preparo, finalização, disponibilidade e autorização. A interação pode exigir rolar a grade antes de soltar fora da área visível. O movimento reduzido segue as preferências do sistema. As capturas comparam a prévia e a persistência em Chromium. A lista de cenários executados e limites está no relatório.
