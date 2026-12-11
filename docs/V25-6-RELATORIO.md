# V25.6 — ICON Design, UX & Accessibility Assurance

**Parecer técnico parcial.** Correções e retestes de interface concluídos no Chromium. Compatibilidade entre motores, leitor de tela e homologação em aparelhos físicos permanecem pendentes. Produção bloqueada.

## Base e escopo

- Checkout atualizado por fast-forward a `39a290c2f863ba785a2bfd70e752610201ac87c3`, também apontado pelo snapshot `snapshot/v25-5-pre-v25-6` no GitHub.
- As 28 migrations do snapshot tiveram os hashes SHA-256 conferidos. O SHA-256 do manifesto produzido por `sha256sum supabase/migrations/*.sql` é `39d2a32baa504a973df4e69d2feb181f1dc6e2862319b63df96a8f21d9210970`. A clínica fictícia A está com o catálogo de 28 migrations. A base histórica ficou fora da rodada.
- Inventário confirmado por comparação entre `src/app` e o TSV versionado. São 57 arquivos de página e 24 handlers, totalizando 81. Grupos de layout e sitemap são classificados à parte. [Inventário](v25/rotas-componentes.tsv)
- O Visual Showcase da V25.3 registra a composição aprovada como referência visual. Os resultados desta etapa serão vinculados às execuções V25.6. [Relatório anterior](V25-5-RELATORIO.md)

| Área | Páginas | Handlers | Cobertura desta rodada |
| --- | ---: | ---: | --- |
| Site e agendamento | 10 | 4 | 26 caminhos renderizados, incluindo 12 tratamentos e seis artigos em prévia local. Navegação, calendário e recursos de imagem exercitados |
| Administração | 45 | 18 | 44 páginas renderizadas com sessão ou perfil apropriado. O segmento genérico exibiu a página de rota inexistente |
| Portal do Paciente | 2 | 2 | 11 caminhos, incluindo entrada, MFA, convite, recuperação e áreas autenticadas em AAL2 |

Os 24 handlers tiveram arquivo e métodos conferidos. Houve verificações HTTP e chamadas normais nos fluxos direcionados. A matriz por rota distingue renderização, inventário de handlers e a resposta da rota genérica. [Cobertura completa](v25/COBERTURA-V25-6.tsv)

## Achados e retestes do site

- O atalho transferia a navegação até a âncora com o foco ainda fora do conteúdo principal. As páginas públicas tornaram o `main` programaticamente focável. Chromium confirmou Tab e Enter na Home, no catálogo e no agendamento.
- O cabeçalho ultrapassava o viewport em 2 px a 1024 px e em 45 px a 1051 px na Home. O menu compacto passou a cobrir a faixa estreita e a navegação de desktop adjacente recebeu espaçamento mais contido. O reteste de Home, agendamento e simulador passou em 1024, 1051, 1151 e 1440 px.
- Menu móvel com Escape e retorno de foco aprovado. A análise axe-core 4.11.1 na Home, no catálogo, no agendamento e no contato ficou sem violações reportadas no recorte. O simulador abriu uma imagem de teste e manteve a interação offline, com zero envios HTTP de fotografia. O molar voltou da apresentação estática por movimento reduzido ao modelo interativo.
- Uma abertura do simulador em 768 px falhou durante a atualização do servidor de desenvolvimento. O reteste isolado passou. O fallback com WebGL indisponível também passou.
- O agendamento passou na navegação por teclado entre motivo, data e horários. Envio e persistência mantêm as evidências da jornada V25.5.

## Achados do painel e do Portal

- Os atalhos no login e no perfil do Portal tinham a mesma perda de foco do site. O `main` recebeu o mesmo ajuste.
- A primeira célula da Agenda mensal tinha o contorno cortado pelo contêiner de rolagem. O contorno passou para dentro da célula. Ao abrir um dia, o foco acompanha o controle de visão diária, que fica disponível mesmo durante o carregamento da grade.
- A prévia de atestado atingia 1,07:1 nos títulos em tema escuro. Os títulos passaram a herdar a tinta escura do papel da prévia, preservando as cores do painel e o PDF.

| Reteste | Resultado |
| --- | --- |
| Portal, atalhos no login e perfil | Foco transferido ao conteúdo ao pressionar Enter |
| Agenda mensal | Contorno dentro da célula e foco transferido para o botão **Dia** |
| Agenda Pro em 390 px | Toque abriu consulta, remarcação e formulário de vaga livre. O gesto de arraste abriu a remarcação na vaga-alvo, sem gravar uma mudança |
| Atestado em temas claro e escuro | Contraste mínimo do conteúdo da prévia de **8,39:1** em ambos |
| Odontograma | 32 dentes permanentes, 20 decíduos e 52 na dentição mista. Teclado e seleção gráfica sincronizada com as caixas de seleção. Dentição mista em 390 px sem rolagem horizontal da página |
| axe-core 4.11.1 | 11 superfícies após os ajustes, com zero violações reportadas no recorte WCAG 2.0, 2.1 e 2.2 configurado |

O primeiro teste de arraste encontrou uma consulta sem vaga próxima na parte visível da grade. O reteste usou duas vagas fictícias próximas e passou. A regressão de movimentação persistida permanece documentada nas fases anteriores.

## Verificação e reprodução

- `npm run lint`, `npx tsc --noEmit --incremental false` e `npm run build` passaram. A build gerou 48 saídas estáticas. Os hashes das 28 migrations coincidiram com a leitura da base remota.
- Sonda da build local com `APP_ENV=production` e flags de teste propositalmente ativadas. Quatro páginas públicas retornaram 200, cinco páginas privadas e três APIs privadas retornaram 404. O envio de agendamento retornou 503.
- Roteiro Chromium `node scripts/v25/ux-browser.mjs inventory public layout booking media private touch`. Para superfícies privadas, configure a clínica fictícia A no loopback, `ICON_QA_DB_CONTAINER=supabase_db_icon-v2511-homologacao`, `ICON_QA_API_PORT=54821` e `SUPABASE_STATUS_ENV` com o arquivo privado correspondente. As chaves ficam fora do relatório. Use `PLAYWRIGHT_CHROMIUM_EXECUTABLE=/usr/bin/chromium` para o navegador instalado e `ICON_UX_AXE_PATH` para o `axe.min.js` de axe-core 4.11.1.
- O roteiro aceita grupos para retestes direcionados e `ICON_UX_RESULTS` para guardar JSON local. As capturas usam `ICON_UX_CAPTURE_DIR`. [Foco no Portal](screenshots/v25-6/01-portal-foco.png) · [Agenda no celular emulado](screenshots/v25-6/02-agenda-toque.png) · [Atestado no tema escuro](screenshots/v25-6/03-atestado-tema-escuro.png)

## Limites da execução

- Chromium 156.0.8078.79 no Linux, com teclado e emulação de toque. Firefox e WebKit do Playwright tiveram HTTP 403 nos hosts de download. O Firefox ESR 153.8.0, obtido do Debian, iniciou com erro `EROFS` na inicialização do sandbox e o GeckoDriver ficou sem sessão até o limite de 42 s. WebKit local estava ausente.
- Leitor de tela e aparelhos físicos ficaram fora do recorte disponível. O axe-core e os testes de teclado cobrem as superfícies indicadas neste relatório. O Portal usa o tema claro existente.
- A carga, a restauração, o isolamento bidirecional e a jornada completa aproveitam os resultados da V25.5. O próximo checkpoint depende de autorização.
