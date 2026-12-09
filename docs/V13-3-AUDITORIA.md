# ICON Management V13.3.1 — Auditoria da fundação

## 1. Resumo executivo

A Etapa A revisou o código, o banco fictício local e as telas da V13.3. Prontuários e Orçamentos existem como páginas planejadas com acesso reservado ao perfil Dentista. Documentos Clínicos e o adendo V15.1 estão ausentes. A Agenda Pro funciona como demonstração de leitura e navegação, com prévias de ações. A remarcação por arraste do protótipo não está na fundação. O código público e as três migrations originais são idênticos ao snapshot V12. As propostas abaixo aguardam revisão antes de qualquer alteração.

## 2. Estado atual do projeto

| Item | Estado |
| --- | --- |
| Branch e HEAD | work, ec5d53f4716a79cc4138cb9a271f8db5151aec62 |
| Snapshot local V12 | snapshot/v12-pre-v13-3, 97f8834dded379ef553bfb0d545c95a2d70d3ad2 |
| Árvore | 259 registros de status inicial com arquivos não rastreados expandidos. A V13.3 está na árvore local. O HEAD antecede as entregas locais. |
| Diferenças para V12 | 86 arquivos diferentes. A comparação usa índice temporário com o conteúdo atual. |
| Runtime | Node 24.22.3, npm 11.19.1, Next.js 15.5.29, React e React DOM 19.3.1, TypeScript 5.9.3, Supabase CLI 3.5.0, SDK Auth e PostgREST 2.120.0, PostgreSQL 17.12, Playwright 1.62.1 e Chromium 156. |
| Migrations locais | 20261202000100, 20261202000200, 20261202000300 e 20261203000100. |

Os arquivos modificados desde a V12 são .env.example, README.md, next.config.ts, package.json, scripts/test-booking-db.mjs e src/lib/agendamento/server/database.types.ts. A lista individual dos acréscimos inclui rotas, APIs, componentes, bibliotecas, migration incremental, scripts e evidências. [Estado inicial](tests/v13-3-audit/GIT-ESTADO-INICIAL.txt) · [Lista e comparação](tests/v13-3-audit/GIT-COMPARACAO.txt) · [Versões](tests/v13-3-audit/VERSOES.txt) · [CLI](tests/v13-3-audit/MIGRATIONS.txt)

## 3. Auditoria visual

O painel mantém o menu escuro, a assinatura ICON e os acentos dourados do protótipo. A Agenda Pro usa cor, texto e legenda para os estados. O cartão de 30 minutos tem menos espaço para texto do que os de 60 e 90, com elipse. O painel lateral apresenta as informações completas. São referências visuais enviadas na etapa anterior. O código do protótipo não estava disponível para comparação funcional. [Semana](screenshots/v13-3-audit/06-agenda-semanal-desktop.png) · [Tema claro](screenshots/v13-3-audit/04-dashboard-claro.png) · [Tema escuro](screenshots/v13-3-audit/05-dashboard-escuro.png)

### Dashboard e fonte dos dados

| Informação | Regra atual |
| --- | --- |
| Recebimentos, despesas, resultado | R$ 3.200,00, R$ 1.200,00 e R$ 2.000,00 literais. A diferença aritmética é coerente e o código não a calcula. |
| Ocupação | 25% literal para quem vê finanças e agenda. Não há capacidade, duração ou denominador calculados. Financeiro vê “6 meses” nesse cartão. |
| Série financeira | Pares 38/26, 53/34, 49/39, 65/42, 72/44 e 81/47, de julho a dezembro, usados como porcentagens da altura. Sem escala, valores, unidade ou filtro. |
| Agenda de hoje | Filtra pela data de São Paulo, exclui bloqueios, ordena pelo início e mostra até cinco exemplos. |
| Central de atenção | Solicitações contam situações solicitadas na amostra do perfil. O total de espera é a constante 2. Os links levam a áreas planejadas. |
| Perfis | Administrador fictício vê o conjunto financeiro e operacional. Financeiro vê série e cartões financeiros. Recepção e Dentista veem agenda e KPIs autorizados. Persistem apenas identidade, vínculos e auditoria administrativa. |

Uma tabela textual dos valores e filtros por período fazem sentido após definir fonte, unidade e fórmula. O gráfico usa parte relevante da altura na visão executiva. A alternativa textual também resolveria a falta de valores acessíveis. [Fonte do dashboard](<../src/app/admin/(protected)/page.tsx>)

## 4. Auditoria da Agenda Pro

| Controle | Resultado |
| --- | --- |
| Dia, semana, mês | Funcionais. Dia admite finais de semana, semana tem segunda a sexta. Mês mostra células de datas vizinhas e abre dia ao selecionar. Hoje volta ao dia de referência. |
| Intervalos | 15, 30 e 60 min geram 40, 20 e 10 linhas entre 08h e 18h em BRT. Em mês ficam desativados. |
| Eventos e colunas | Colunas combinam dia e profissional. 90 min ocuparam 228, 114 e 57 px nos três intervalos. A linha de referência tem 38 px. O bloqueio usa cor e rótulo. |
| Almoço e horário atual | Almoço hachurado de 12h–13h. Linha vermelha fixa em 08h45 no dia de referência, acompanhada de texto que a identifica como simulada. |
| Busca e profissional | Busca por título e procedimento após Buscar ou Enter. Limpar restaura. O primeiro profissional autorizado é padrão. A seleção de todos mostrou dez colunas, duas por dia, e 11 eventos contra dez com um profissional. |
| Contagem no período | Dia e semana respeitam busca e profissional, incluindo bloqueios como eventos. No mês de fronteira testado, apareceram nove no anúncio e dez na soma dos dias renderizados. O total usa o mês focal; a grade inclui células externas. |
| Indicadores | Consultas de hoje excluem bloqueios. Recepção e atendimento filtram suas situações de hoje. Solicitações contam toda a amostra do perfil. Próximo período com zero eventos e busca com um evento mantiveram 6/2/1/1. Os rótulos não explicitam essa diferença de escopo. Canceladas e faltas entrariam no total de consultas se presentes na amostra. |
| Painel lateral | Evento abre informações fictícias por clique, toque ou Enter. Escape e fechar devolvem foco. |
| Nova consulta, Encaixes e células vazias | Apenas abrem avisos de prévia. Nenhum formulário de criação, remarcação ou bloqueio. As células vazias têm tabIndex=-1. |
| Rolagem | Região focável com eixos próprios. Coluna de horas fixa à esquerda e cabeçalho fixo no topo, confirmados com deslocamentos de 130 px na horizontal e 140 px na vertical. |

O posicionamento absoluto é calculado por coluna. A posição usa início menos abertura em proporção ao turno de 600 minutos, e a altura usa duração sobre o mesmo turno. Há um trilho por dia e profissional. [Geometria e interação](tests/v13-3-audit/VISUAL-FINAL.txt)

### Remarcação por arrastar e soltar

Agenda.tsx:22–56 usa botões de evento com onClick para detalhes. Não há atributo draggable, eventos de arraste, captura de ponteiro, transformação do gesto em slot, pacote DnD específico ou alternativa por teclado para remarcar. Motion e GSAP estão instalados para outras partes do site. Arrastar com mouse manteve posição e produziu zero escritas. Toque e teclado abrem os detalhes. A remarcação relatada na V13.2 permanece pendente da integração transacional prevista para V13.4.

## 5. Auditoria mobile

| Largura | Altura dos indicadores | Início da grade | Área útil / grade | Menu |
| --- | ---: | ---: | ---: | --- |
| 360 px | 188 px | 785 px | 330 / 646 px | Diálogo |
| 390 px | 188 px | 763 px | 360 / 646 px | Diálogo |
| 430 px | 188 px | 763 px | 400 / 646 px | Diálogo |
| 768 px | 192 px | 608 px | 544 / 646 px | Lateral desktop |

As quatro larguras ficaram sem rolagem horizontal de página no Chromium emulado. Menus e painel foram acionados por toque em 390 px. A largura mínima observada nos botões da barra foi cerca de 41 px. Título de evento em 12,48 px e detalhes em 10,08 px. Em celular, quatro cartões e controles deixam pouca altura da grade na dobra. Um início em Dia reduziria a rolagem lateral; Semana e Mês devem permanecer à mão, e uma escolha posterior deve ser preservada. Avaliar também filtros compactos, alvos maiores e leitor de tela. [Mobile 360](screenshots/v13-3-audit/22-agenda-mobile-360.png) · [Mobile 390](screenshots/v13-3-audit/23-agenda-mobile-390.png) · [Mobile 430](screenshots/v13-3-audit/24-agenda-mobile-430.png) · [Medições](tests/v13-3-audit/VISUAL-FINAL.txt)

## 6. Auditoria do menu

- Prontuários e Orçamentos estão em src/lib/admin/navigation.ts:30–33 com admin.plan.clinical. Shell.tsx:24–38 filtra itens. A página de módulos planejados valida a mesma permissão no servidor. A migration V13.3:49–66 inclui esse direito no teto do Dentista e exclui do Administrador. O Administrador foi recusado por URL direta e o Dentista abriu as duas páginas previstas. Visualizar uma página de planejamento tem finalidade distinta de ler dados clínicos.
- Configurações e Auditoria constam em Sistema e exigem admin.settings e admin.audit, respectivamente. Os dois links aparecem no perfil Administrador auditado.
- A barra lateral mede 100dvh, tem overflow-y:auto e rolagem independente. A 720 px de altura, rolou 357 px com o documento em 0. O menu recolhido preservou os nomes acessíveis e persistiu após recarga. [Menu completo](screenshots/v13-3-audit/13-menu-administrador-completo.png) · [Sistema](screenshots/v13-3-audit/14-menu-sistema.png) · [Recolhido](screenshots/v13-3-audit/15-menu-recolhido.png)

## 7. Documentos Clínicos

O adendo está ausente da navegação, configuração de rotas, matriz e roadmap. O endereço /admin/documentos-clinicos mostrou “Página não encontrada”, com HTTP 200 após o início da resposta em streaming. A rota dinâmica só reconhece itens de planejamento cadastrados. A evidência 29 está marcada como ausente. A pendência inclui receituário odontológico, atestado, declaração de comparecimento e horas, histórico e etapa V15.1. A aprovação de um item planejado precisa de escopo próprio. Emissão futura dependerá de identidade profissional, revisão jurídica, regras e auditoria.

## 8. Autenticação e MFA

- O Supabase Auth local valida senha. Login recusa perfil inativo e usuário sem vínculo usando resposta genérica. O limite vem do Auth, com 429 sanitizado. A saturação opcional não foi repetida. Destinos são fixos no servidor e a tentativa de parâmetro externo não alterou o fluxo.
- AAL1 dá acesso apenas ao contexto de MFA. Matrícula TOTP não verificada pode ser reiniciada. A verificação exige fator da conta e seis dígitos. AAL2 foi exigido tanto por páginas e APIs como pelas RPCs no PostgREST. A autenticação de senha sozinha não liberou a Agenda ou a auditoria. O reteste cobriu código vencido, código válido e novo login com fator existente.
- Os cookies são HttpOnly, SameSite=Lax, sem domínio explícito, Secure em HTTPS, Path=/ e janela máxima de 15 min em AAL1 e 60 min em AAL2, limitada pelo token. Loopback usa HTTP. A navegação administrativa não renova AAL2 automaticamente. O SDK usa setSession durante o fluxo de TOTP.
- Logout normal revogou a sessão no Supabase e a remoção dos cookies foi confirmada. A rota não verifica o campo error retornado pelo SDK; uma falha de revogação pode ser representada como sucesso. A falha do Auth não foi simulada. A checagem da sessão em auth.sessions aplica o encerramento em novas requisições após revogação bem-sucedida.
- Retirar agenda.read de uma conta fictícia já autenticada mudou a API de 200 para 403 e negou a rota direta sem novo login. A desativação também resultou em recusa na próxima requisição. Uma tela já renderizada pode continuar visível até uma nova requisição. Metadata alterável não elevou o acesso nos testes. [Teste de escopo em sessão ativa](tests/v13-3-audit/AUTH-ESCOPO.txt)
- Substituição de conta fictícia é o procedimento local disponível para perda de fator. Recuperação de conta real, códigos de backup e revogação global assistida ainda precisam de política e implementação.

Referências revisadas para o SDK 2.120.0. [Sessões](https://supabase.com/docs/guides/auth/sessions) · [TOTP](https://supabase.com/docs/guides/auth/auth-mfa/totp) · [Limites](https://supabase.com/docs/guides/auth/rate-limits) · [Senha](https://supabase.com/docs/guides/auth/passwords)

## 9. Permissões

**V** significa item visível e acesso direto autorizado nos perfis configurados para teste. **—** indica item oculto e rota existente negada, ou módulo ausente quando indicado. A concessão efetiva é a interseção entre o teto do papel e a concessão persistida.

| Módulo | Adm. | Recepção | Dentista | Financeiro | API, leitura, escrita, escopo e situação |
| --- | --- | --- | --- | --- | --- |
| Visão geral | V | V | V | V | Sem API própria. Leitura fictícia segmentada; Dentista com escopo vinculado. Sem escrita. |
| Agenda | V | V | V | — | GET administrativo nos três perfis habilitados. Dados fictícios. Dentista limitado ao profissional ativo vinculado. Sem escrita. |
| Recepção | V | V | — | — | Planejada. Sem API, leitura de registros ou escrita. |
| Solicitações | V | V | — | — | Planejada. Sem consulta administrativa a pedidos V12. |
| Lista de espera | V | V | — | — | Planejada. Sem API, leitura de registros ou escrita. |
| Pacientes | V | V | — | — | Planejada. Sem leitura ou escrita de cadastro. |
| Prontuários | — | — | V | — | Planejada. Sem API ou leitura/escrita de prontuário. Vínculo ativo exigido para Dentista. |
| Orçamentos | — | — | V | — | Planejada. Sem API, leitura ou escrita de orçamento. |
| Documentos Clínicos | — | — | — | — | Ausente, sem API, planejamento ou acesso a dados. |
| Laboratório | V | — | V | — | Planejada. Sem registros ou escrita. |
| Estoque | V | — | V | — | Planejada. Sem registros ou escrita. |
| Contas a pagar | V | — | — | V | Planejada. Sem API ou lançamentos. |
| Contas a receber | V | — | — | V | Planejada. Sem API ou lançamentos. |
| Baixa de cartão | V | — | — | V | Planejada. Sem API ou movimentação. |
| Fluxo de caixa | V | — | — | V | Planejada. Sem API ou dados financeiros reais. |
| DRE gerencial | V | — | — | V | Planejada. Sem API ou dados contábeis. |
| CRM | V | — | — | V | Planejada. Sem API ou dados de clientes. |
| Indicadores | V | — | — | V | Planejada. Dashboard tem série fictícia separada. |
| ICON Intelligence | V | — | — | V | Planejada. Sem API ou dados analíticos. |
| Configurações | V | V | V | V | Contexto de sessão própria e preferências locais. Escrita limitada a cookies de tema e menu. |
| Auditoria | V | — | — | — | RPC de leitura de 40 eventos. Exige AAL2 e admin.audit. Registro de acesso no fluxo próprio. |
| Login e MFA | Rota | Rota | Rota | Rota | POSTs de login, matrícula, verificação e logout. Fronteiras específicas por nível de sessão. |

O Financeiro não recebe dados de agenda e a constraint da fundação impede combinar admin.finance com agenda.read no papel operador. O filtro de profissional valida UUID e rejeita acesso externo ao vínculo do Dentista. Os gates são replicados em páginas, APIs e nas RPCs administrativas. O único escopo de clínica testado é o singleton fictício local. [Matriz original](ADMIN-PERMISSIONS.md) · [Reteste de perfis](tests/v13-3-audit/ADMIN-RETEST.txt)

## 10. Banco de dados

| Migration | Verificação |
| --- | --- |
| 20261202000100_booking_schema.sql | Esquema privado, RLS sem política permissiva, índices, FKs e exclusão GiST de sobreposição ativa. admin_users e audit_logs privados. |
| 20261202000200_booking_operations.sql | RPCs da API pública usadas pelo backend, EXECUTE para service_role no PostgREST. Disponibilidade e criação validadas por triggers, restrição, bloqueio transacional e idempotência. |
| 20261202000300_booking_administration.sql | Operações internas de estado, bloqueio, remarcação, anonimização e purga. Sem EXECUTE para perfis do gateway. require_admin valida AAL2, vínculo e escopo. Uma futura exposição deve integrar a checagem atual de sessão ativa. |
| 20261203000100_admin_foundation.sql | Amplia a lista de permissões e acrescenta resultado, correlação e digest de sessão em auditoria. admin_context, admin_register_access e admin_audit_recent usam SECURITY DEFINER, search_path vazio e grants exclusivos de authenticated. Identidade vem de auth.uid(), AAL e sessão ativa. Registro de entrada é idempotente por ator e digest. |

O CLI confirmou as quatro migrations locais. O catálogo reportou 12 chaves estrangeiras, zero pares ativos sobrepostos e nenhum SELECT ou DML direto nos cinco objetos privados testados para anon, authenticated ou service_role. RLS está ativo sem FORCE para proprietário. Apenas booking_api está configurado para exposição pela API do projeto. Retenção de contatos está nula na clínica fictícia e a purga de chaves e contadores é uma função privada, sem execução programada comprovada. [Catálogo](tests/v13-3-audit/DB-CATALOGO.txt) · [Hashes das migrations](tests/v13-3-audit/HASHES-V12.txt)

## 11. Segurança

- A build local de produção, mesmo com flags de teste presentes no processo, devolveu 404 em /admin e na API administrativa. Submissões de agendamento devolveram 503. Cache privado, anti-indexação, bloqueio de enquadramento e referrer restrito foram verificados. O sitemap e as rotas públicas inspecionadas ficaram sem links administrativos.
- POSTs validam origem exata, Fetch Metadata quando presente, conteúdo JSON, corpo incremental de até 4 KiB e formato Zod. Cookies SameSite complementam a defesa. Mensagens são sanitizadas. Auditoria persiste entradas AAL2 e mutações internas previstas na V12. Tentativas recusadas e logout não geram eventos no log atual.
- Sessenta e nove artefatos cliente passaram pela busca de chaves privadas locais em memória. As sete rotas públicas inspecionadas não carregaram código administrativo.
- O npm audit reportou duas entradas altas, Zod 3.25.76 e PostCSS transitivo do Next, e uma moderada atribuída ao Next por PostCSS. O alerta não demonstra impacto explorável na aplicação. A auditagem é de dependências e requer revisão de versão antes de uso real. [Avisos](tests/v13-3-audit/NPM-AUDIT.txt)
- O ambiente Cloud listava apenas SSH como portal. O Docker publica gateway e banco em todas as interfaces do daemon; as requisições desta auditoria usaram loopback. O alcance fora da máquina não foi medido. Para dados reais, priorizar restrição de rede, TLS, backup e restauração, retenção, recuperação de MFA, incidentes e revisão jurídica. [Pendências LGPD](LGPD-PENDENCIAS.md)

## 12. Testes executados

| Comando ou inspeção automatizada | Duração | Resultado |
| --- | ---: | --- |
| npm run lint | 11 s | Passou |
| npx tsc --noEmit | 8 s | Passou |
| npm run build, em cópia atual | 47 s | Passou |
| npm run build, em cópia do snapshot V12 | 47 s | Passou |
| npm run test:admin:config | 3 s | Passou |
| npm run test:admin | 135 s | Timeout no estado vazio de notificações do Financeiro; etapa anterior da suíte passou |
| npm run test:admin, reteste sem alterar fonte | 89 s | Passou, quatro perfis, MFA, expiração, revogação, axe-core e console |
| npm run test:booking:config | 3 s | Passou |
| npm run test:booking:db | 17 s | Passou nas verificações até concorrência e parou em BK003 no horário contíguo |
| npm run test:booking:http | 5 s | Passou |
| npm run test:booking:browser | 99 s | Passou, seis etapas, conflito, idempotência e produção segura |
| Consulta SQL read-only de catálogo e integridade | <1 s | Passou |
| Capturas e verificações suplementares | 31 s | Passou após corrigir a expectativa do coletor para a página ausente em resposta streaming |
| Retirada de concessão e desativação em sessão | 8 s | Passou com fixture própria; API e rota direta recusadas na requisição seguinte |
| npm audit --json | 6 s | Código 1 por três entradas de vulnerabilidade |

Suítes administrativas criaram e excluíram contas fictícias e fatores, e registraram auditoria local. As suítes V12 escrevem agendamentos, idempotência, eventos e contadores fictícios. A base local existente tem indicador de teste e foi preservada, sem reset. Os casos opcionais de interrupção do PostgREST e saturação HTTP ficaram de fora. Leitor de tela e dispositivos físicos aguardam validação. [Logs e status](tests/v13-3-audit/RESULTADOS.txt)

## 13. Preservação da V12

O índice temporário confirmou igualdade do código e dos ativos públicos comparados. Isso inclui Home, hero, molar experimental, catálogo, simulador, blog, Sobre, Contato, formulário e APIs. As três migrations originais têm o mesmo SHA-256 do snapshot. O navegador confirmou o fluxo de seis etapas, idempotência e disputa de horário. O ensaio SQL confirmou uma gravação, 19 conflitos e zero órfãos na barreira de 20 conexões, antes de falhar no cenário posterior de horário contíguo. A evidência completa de uma execução anterior da V12 está separada das medições atuais.

Home passou de 161,32 a 161,41 KiB comprimidos e agendamento de 132,89 a 132,96 KiB. A maior diferença nas sete páginas verificadas foi 0,09 KiB. [Git](tests/v13-3-audit/GIT-COMPARACAO.txt) · [Bundles](tests/v13-3-audit/BUNDLES.txt) · [Home](screenshots/v13-3-audit/30-home-preservada.png)

## 14. Problemas encontrados

| ID / severidade | Evidência e localização | Causa e efeito | Correção proposta e aceitação |
| --- | --- | --- | --- |
| A01 · P1 | Módulo e roadmap sem Documentos Clínicos. navigation.ts:28, ROADMAP-ICON-MANAGEMENT.md:11–14. | Adendo, rota, matriz e V15.1 ausentes. | Aprovar uma página planejada e escopo próprio. Validar os quatro subitens e negar acesso a dados ou emissão. |
| A02 · P2 | Administrador sem Prontuários e Orçamentos. navigation.ts:30–33, migration V13.3:49–66. | Teto de permissões confirmado. O planejamento e os dados clínicos são recursos distintos. | Deliberar sobre visibilidade de planejamento. Testar menu e rota direta nos quatro perfis, mantendo operações clínicas isoladas. |
| A03 · P2 | Arraste ausente. Agenda.tsx:22–56,153–172. | A interação do protótipo está fora da demonstração atual. | Na integração aprovada, testar prévia por ponteiro, formulário alternativo, confirmação, concorrência, toque e retorno de foco. |
| A04 · P2 | Mês anunciou nove e células somaram dez. Agenda.tsx:62–77,102,147–155. | Total do mês focal e conjunto renderizado usam filtros diferentes. | Alinhar o anúncio ao total visível ou rotular dias externos. Testar cruzamento de mês, filtro de profissional e busca. |
| A05 · P2 | KPIs iguais com 0 ou 1 evento filtrado. Agenda.tsx:95–120. | Hoje e solicitações usam escopos diferentes, sem distinção explícita de data e filtros. | Definir escopo, situações contáveis e rótulos. Comparar os quatro cartões com a regra publicada. |
| A06 · P2 | Mobile coloca a grade a 785 px em 360. Eventos compactos. Agenda.tsx:42–45,84, admin.css:102–104,195–229,247–269. | Semana é padrão e quatro KPIs ocupam a dobra. Slots vazios ficam fora da tabulação. | Avaliar Dia como padrão móvel, KPIs compactos e escolha de hora por teclado quando houver ação. Testar 360/390/430/768 px, foco, toque e rolagem localizada. |
| A07 · P3 | Ocupação e gráfico sem fórmula, unidade ou valores. Dashboard:11–15,34–50,63–66. | Constantes ilustrativas. | Definir fontes, fórmulas e período antes de uso real. Validar dados numéricos e alternativa textual acessível. |
| A08 · P1 | Resultado de revogação ignorado. Rota session/[action]:47–57. | Quando o SDK resolve erro sem lançar, a rota ainda pode comunicar sucesso. Análise estática; falha do Auth não induzida. | Tratar o retorno, expirar os cookies e registrar falha sanitizada. Testar logout normal, falha e recusa explícita. |
| A09 · P1 | Recuperação de MFA para conta real ausente. ADMIN-MFA.md. | Limite confirmado do escopo local. | Aprovar recuperação assistida, verificação de identidade e revogação. Testar perda de fator e encerramento da sessão anterior. |
| A10 · P1 | Entradas altas de Zod e PostCSS. package-lock.json. | Avisos confirmados; impacto no fluxo atual não demonstrado. | Revisar versões corrigidas compatíveis, repetir auditoria, build, validações de entrada e regressão. |
| A11 · P2 | BK003 no caso de 09h+30 min após disputa. scripts/test-booking-db.mjs:85–95,205–218. | A suíte escolhe uma vaga sem verificar conjuntamente a seguinte. Histórico reutilizado é hipótese; o motivo específico do slot não ficou estabelecido. | Isolar janela e dados de fixture, preservar as asserções e repetir duas rodadas em base descartável. |
| A12 · P2 | 1ª execução expirou no diálogo de notificações vazio do Financeiro. test-admin.mjs:329–336, Shell.tsx:56–69,120–133. | Não reproduzido no reteste inalterado. Hidratação ou carga são hipóteses. | Investigar em instância aquecida com evidência do estado do diálogo e teste repetido. |
| A13 · P2 | Retenção nula, log de acesso incompleto para operação e bind Docker amplo. Migration V13.3:82–113, V12:123–129 e estado local. | Limites confirmados no código e no catálogo. Alcance externo não medido. | Aprovar prazos, auditoria, purga e rede restrita. Testar backup, restauração e isolamento antes de dados reais. |

Nenhum P0 foi confirmado no escopo auditado.

## 15. Correções recomendadas

1. Deliberar sobre visibilidade de páginas de planejamento e aprovar o adendo V15.1 com escopos separados.
2. Priorizar a revisão das dependências, revogação e a confiabilidade das suítes SQL e de navegação.
3. Refinar os comportamentos de mobile e as definições de contagem. Tratar remarcação na integração da V13.4 com as regras transacionais V12.
4. Definir recuperação, retenção, fórmulas e fontes antes da utilização com dados reais.

## 16. Arquivos afetados pelas futuras correções

| Tema | Arquivos candidatos |
| --- | --- |
| Planejamento e permissões | src/lib/admin/navigation.ts e permissions.ts, página dos módulos planejados, ADMIN-PERMISSIONS.md, ADMIN-ROUTES.md e roadmap. Se necessário, migration incremental aprovada. |
| Agenda e mobile | src/components/admin/Agenda.tsx, src/app/admin/admin.css, src/lib/admin/agenda.ts e suítes de calendário. |
| Dashboard | src/app/admin/(protected)/page.tsx, CSS e futura camada autorizada de métricas. |
| Segurança e sessão | Rota administrativa de sessão, src/lib/admin/session.ts, package-lock.json em atualização validada, ADMIN-AUTH.md e ADMIN-MFA.md. |
| Confiabilidade | scripts/test-admin.mjs, scripts/test-booking-db.mjs e configuração descartável de testes. |

## 17. Riscos de regressão

Usar o mesmo acesso para planejamento e registros clínicos pode abrir dados por herança de cargo. Uma agenda com movimento otimista pode divergir do banco ou perder o horário de origem em conflito. Mudar breakpoint e grade exige preservar cabeçalhos, rolagem e acesso ao Sistema. Atualizar dependências exige revalidar APIs, sessão, HTML e o site público. Recuperação e renovação alteram os requisitos de AAL2 e revogação. Repetir as suítes de papéis, concorrência e regressão pública a cada alteração aprovada.

## 18. Pendências para aprovação

- Confirmar expectativas de acesso ao planejamento, composição mobile e KPIs; decidir o escopo V15.1.
- Revisar achados, resultados de execução e testes ainda necessários em base descartável, leitores de tela e dispositivos físicos.
- Conferir o [índice de capturas](screenshots/v13-3-audit/INDICE.md) e a [verificação do ZIP](tests/v13-3-audit/VERIFICACAO-PACOTE.txt). A V13.3.1 Etapa A termina com os artefatos de auditoria e aguarda autorização para correções.

Os hashes dos 342 arquivos originais conferem, incluindo arquivos que estavam fora do índice. [Integridade](tests/v13-3-audit/INTEGRIDADE-AUDITORIA.txt)
