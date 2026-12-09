# V11 — Solicitação de avaliação | ICON Smile Clinic

## Fluxo e composição

A rota `/agendamento` segue a referência visual com hero em porcelana e travertino, painel de seis etapas, calendário, horários em cards e resumo lateral no desktop. O formulário e o resumo passam para uma coluna no celular. A fotografia do hero é uma composição ilustrativa exclusiva desta rota.

1. **Motivo** — avaliação geral, outros cuidados e os temas do catálogo centralizado. Os procedimentos são assuntos para discutir durante a avaliação, sujeitos a confirmação. O parâmetro `tratamento` aceita somente um identificador conhecido.
2. **Data** — calendário por mês, com destaque de hoje, dias anteriores indisponíveis e navegação por setas, Home, End, Page Up e Page Down. O dia de referência é calculado em `America/Sao_Paulo`.
3. **Horário** — cards por período com estados de disponibilidade, seleção, carregamento e lista vazia. Todas as janelas são ilustrativas. A demonstração permite explorar os próximos 90 dias.
4. **Contato** — nome completo, telefone com DDD e máscara, e-mail opcional e ciência do aviso de privacidade. Inclui preenchimento de exemplo com dados fictícios. O formulário usa Zod para validar a entrada.
5. **Revisão** — mostra todas as escolhas e permite editar motivo, data, horário e contato. Voltar ou editar preserva os campos. Trocar motivo invalida dia e horário e trocar dia invalida o horário anterior.
6. **Solicitação** — o serviço local demonstra sucesso, falha e nova tentativa. O resultado informa que nenhuma reserva foi criada. O protocolo, o estado e as ações de cancelar ou remarcar só são exibidos quando uma implementação futura entrega um resultado autenticado do servidor com essas informações.

Os CTAs compartilhados apontam para a demonstração somente em desenvolvimento. As páginas de tratamentos, os artigos, o simulador e o seletor de Contato preservam o motivo. A Home, o cabeçalho e Sobre abrem o fluxo geral. O catálogo mantém o caminho do card à página individual do tratamento. Em produção, os links e o contato aprovado permanecem disponíveis. A rota de agendamento exibe o estado de indisponibilidade sem calendário, formulário ou envio.

## Código

| Arquivo | Papel |
| --- | --- |
| `src/app/agendamento/page.tsx` e `agendamento.css` | Rota, bloqueio demonstrativo de produção, metadados, hero, estilo e layout responsivo. |
| `src/components/agendamento/BookingDemo.tsx` | Instancia o adaptador e o horizonte da demonstração. |
| `src/components/agendamento/BookingWizard.tsx` | Progresso, edição, validação, cancelamento, submissão e estado da sessão. |
| `src/components/agendamento/AvailabilitySteps.tsx` | Calendário acessível, cartões de horário, falha, nova tentativa e carregamento. |
| `src/components/agendamento/{BookingFields,BookingSummary}.tsx` | Motivo, contato, resumo lateral, revisão, indicador de progresso e recibo. |
| `src/lib/agendamento/{types,calendar,validation,demo}.ts` | Contrato do serviço, tipos de estado, fuso, validação, máscara e adaptador local. |
| `src/content/{agendamento,tratamento-links}.ts` | Motivos gerais, associação com tratamentos e roteamento condicional dos CTAs. |
| `src/components/home/{Hero,Footer,BookingReason,Icon}.tsx` e `src/app/contato/page.tsx` | Integração dos CTAs e ícones. A arte do hero da Home segue aprovada. |
| `public/images/icon-agendamento.webp` | Capa ilustrativa de 1680 × 560 px, cerca de 63 KiB. |

## Validação

- `npm run lint` e `npm run build` concluídos. Testes executados em Chromium com Playwright no servidor de desenvolvimento e na build de produção.
- O fluxo percorreu as seis etapas, preseleção, transição entre meses, teclas de navegação no calendário, bloqueio de opções indisponíveis, máscara e validação, e-mail vazio, revisão, retorno, edição, cancelamento e reinício. Um teste isolado usou relógio controlado e o navegador no fuso de Tóquio para verificar que um dia anterior permanecia bloqueado segundo a data de São Paulo.
- Os cenários de disponibilidade com falha, dia sem horários e falha transitória de envio foram testados via `?cenario=falha-disponibilidade`, `?cenario=sem-horarios` e `?cenario=falha-envio`. Na build de produção esses parâmetros não habilitam a demonstração. Conferi os scripts referenciados por `/agendamento` em produção e o código demonstrativo não foi incluído.
- Foram verificadas larguras de 360, 390, 430, 768, 1280, 1440 e 1920 px, navegação por teclado, Escape, retorno de foco no diálogo e movimento reduzido. As capturas incluem desktop a 1440 px e mobile a 390 px.
- Verifiquei a escala da Home, o catálogo, o simulador, o blog em desenvolvimento, Sobre e Contato. Os links de avaliação em produção continuam levando ao atendimento existente. Nenhuma operação de agendamento real foi executada.
- A auditoria axe-core não apontou violações nas regras WCAG 2.1 A/AA verificadas. A execução monitorou console, erros de página e requisições. O fluxo demonstrativo não fez POST, não colocou dados pessoais em URL e não usou localStorage ou sessionStorage. Os dados fictícios ficam apenas em memória e são descartados ao cancelar, concluir ou restaurar a página do cache de navegação.

## Capturas

| Etapa | Desktop | Mobile |
| --- | --- | --- |
| 1. Motivo | [Desktop](screenshots/v11/01-motivo-desktop.png) | [Mobile](screenshots/v11/01-motivo-mobile.png) |
| 2. Data | [Desktop](screenshots/v11/02-data-desktop.png) | [Mobile](screenshots/v11/02-data-mobile.png) |
| 3. Horário | [Desktop](screenshots/v11/03-horario-desktop.png) | [Mobile](screenshots/v11/03-horario-mobile.png) |
| 4. Contato | [Desktop](screenshots/v11/04-contato-desktop.png) | [Mobile](screenshots/v11/04-contato-mobile.png) |
| 5. Revisão | [Desktop](screenshots/v11/05-revisao-desktop.png) | [Mobile](screenshots/v11/05-revisao-mobile.png) |
| 6. Solicitação | [Desktop](screenshots/v11/06-solicitacao-desktop.png) | [Mobile](screenshots/v11/06-solicitacao-mobile.png) |
| Simulação concluída | [Desktop](screenshots/v11/06-concluida-desktop.png) | [Mobile](screenshots/v11/06-concluida-mobile.png) |

## V12 — Supabase, segurança e pendências

- **Agenda oficial** — confirmar profissionais, tratamentos, horários, duração por motivo, intervalos, feriados, bloqueios, capacidade, antecedência e horizonte da agenda. O servidor deve calcular a disponibilidade oficial no fuso `America/Sao_Paulo` e persistir instantes em UTC. O adaptador HTTP pode implementar `ServicoAgendamento` sem trocar os componentes de seleção e revisão.
- **Transação atômica e concorrência** — revalidar procedência dos identificadores, intervalo, capacidade e bloqueios dentro da transação que registra o pedido. Serializar a disputa por profissional, intervalo ou unidade de capacidade. Usar restrições no banco para impedir sobreposição e reservas duplicadas, e chave de idempotência para evitar duplicação por repetição de POST. Definir como os pedidos pendentes consomem capacidade, quando ela é liberada e como a remarcação transfere a capacidade atomicamente.
- **Controle de acesso** — RLS com menor privilégio. Expor ao público somente datas e capacidade sem identificação de outros pacientes. Isolar o registro de contato. Proteger o estado e transições administrativas por identidade, escopo e auditoria do servidor. Gerar o protocolo no servidor e exigir autenticação ou token de escopo limitado para consultar, cancelar ou solicitar remarcação.
- **Validação e spam** — validar novamente as entradas no servidor, limitar tamanho do corpo e volume por origem e janela de tempo. Preparar proteção contra abuso verificada no servidor e respostas que evitem revelar se determinado contato existe. Retornar falhas de concorrência sem expor dados de terceiros. Manter segredos e chave de serviço fora do bundle público.
- **Privacidade** — revisar aviso, base legal, retenção e exclusão antes de tratar dados reais. Minimizar dados persistidos, usar TLS e revisar políticas de acesso, backups e registros. Evitar nomes, telefones e e-mails em URLs, logs, analytics ou mensagens de erro. Qualquer notificação deve ser integrada e autorizada separadamente.
- **Ativação** — aprovar agenda, integrações e textos oficiais, validar concorrência e falhas do servidor, confirmar contatos e configurações jurídicas da clínica e revisar acessibilidade em dispositivos físicos antes de habilitar o envio. A versão entregue é local e ilustrativa.
