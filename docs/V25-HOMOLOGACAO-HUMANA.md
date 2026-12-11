# V25 · Homologação humana

Todos os aceites seguem **não executados** até serem preenchidos pelo avaliador. Use dados fictícios. Para cada execução registre versão do sistema, commit, aparelho, navegador, tema, data, nome do avaliador, resultado e referência da evidência. Guarde somente evidência sanitizada. Use aprovado, parcial, reprovado, bloqueado ou não executado.

## Aparelhos e tecnologias assistivas

| Conjunto | Passos | Resultado esperado | Evidência | Aprovação |
| --- | --- | --- | --- | --- |
| Windows · Chrome e Edge · NVDA | No Site e Management, use Tab, Shift+Tab, Enter e Escape. Passe por menus, formulários, Agenda e Financeiro em zoom nativo de 200% e 400%. | Atalhos movem o foco, diálogos devolvem o foco, avisos são lidos e tabelas extensas têm rolagem própria. | Anotação da ordem e do anúncio de foco e largura usada. | ___ |
| Windows · Firefox · NVDA | Repita agendamento, painel de agenda, filtros do BI e tabela com teclado. | Campos, status e tabelas mantêm rótulos. O calendário aceita setas e Enter. | Versão do Firefox e sequência de navegação. | ___ |
| macOS · Safari e Chrome · VoiceOver | Percorra Site e Portal. Execute formulário inválido, visualização de documentos e movimento reduzido. | O erro identifica o campo, a sessão conserva o escopo e o Molar oferece alternativa estática. | Transcrição curta dos anúncios e resultado do fallback. | ___ |
| iPhone · Safari · VoiceOver | Use Portal, câmera com foto fictícia, upload HEIC, recuperação e documentos. Alterne orientação e zoom. | Navegação e textos legíveis, foco bem posicionado, erro e fallback explícitos, foto processada localmente. | Modelo, versão iOS, gesto, formato e resultado. | ___ |
| iPad · Safari | Use Agenda com toque e teclado externo. Compare Odontograma e PDF em retrato e paisagem. | Toque e teclado acessam o mesmo conteúdo, a remarcação tem alternativa ao arraste e a arcada rola em sua região. | Posicionamento dos controles, referência do dente e impressão fictícia. | ___ |
| Android · Chrome · TalkBack | Percorra agendamento, MFA, pedidos, perfil e privacidade do Portal com teclado virtual. | Teclado não esconde a ação, os estados são anunciados e os dados exibidos respeitam o paciente ativo. | Modelo, Android, versão TalkBack e sequência de eventos. | ___ |

Safari físico, WebKit automatizado, emulação móvel, teclado automatizado e leitor de tela real exigem evidências distintas. [Auditoria visual da V25.6](V25-6-RELATORIO.md)

## Percursos por papel

| Papel | Passos | Resultado esperado | Evidência | Aprovação |
| --- | --- | --- | --- | --- |
| Proprietário | Confirme escopo, MFA, painel, auditoria, acessos delegados, backup e recuperação. Revogue acesso de conta fictícia e valide tentativa após encerramento. | A administração só responde após AAL2 e concessão. Revogação e recuperação deixam trilha. | Registro de autorização e horários da revogação e recuperação. | ___ |
| Administrador | Cadastre colaborador fictício, configure papéis, procedimento e permissões do Portal. Teste claro/escuro e retorno do menu após recarga. | Cada papel vê suas ações autorizadas e preferências visuais persistem. | Páginas de origem e destino e eventos de auditoria. | ___ |
| Recepção | Da solicitação fictícia, confirme, registre chegada, encaixe e remarcação sem arraste. Tente registro fora da concessão. | Agenda e jornada refletem os eventos uma vez, com retorno de foco e recusa da operação sem permissão. | Protocolos fictícios e tempos registrados. | ___ |
| Dentista | Abra consulta própria, registre evolução, anamnese, odontograma permanente, decíduo e misto. Abra documento e tente aceitar consulta fora do escopo. | Dentes FDI e superfícies corretos, histórico versionado e acesso cruzado recusado. | Versões, dente e superfície, atestado fictício e trilha de recusa. | ___ |
| Financeiro | Confira orçamento aprovado, parcelas, cartão, estorno, regime, DRE, Caixa, centro de custo e conciliação. Verifique tentativa de consultar prontuário. | Centavos concordam com cálculo independente, economia reconhecida uma vez e acesso clínico recusado. | Cálculo, saldo, competência, autorização e status. | ___ |
| Paciente | Aceite convite, conclua MFA, consulte agenda, tratamento publicado, documentos e financeiro. Registre solicitação e revise preferências de comunicação e privacidade. | Dados e documentos pertencem ao paciente. Pedido permanece pendente até tratamento pela clínica. | Conta fictícia anonimizada, estado e evidência de privacidade. | ___ |

## Fichas de aceite especializado

| Avaliador | Passos e pontos históricos | Resultado esperado | Evidência | Aprovação |
| --- | --- | --- | --- | --- |
| Dentista habilitado | Compare silhuetas, superfícies e FDI nas três dentições. Revise prontuário, versão, autoria, assinatura, receituário, declarações, atestado e CRO/UF. | Parecer anatômico e clínico assinado com divergências, documentos habilitados e requisitos para controle especial. | Ficha anatômica, documentos fictícios e parecer do profissional. | ___ |
| Contabilidade | Reconcile DRE, competência e caixa, condições de reconhecimento, cartão, múltiplos repasses, taxas, chargebacks, estoque médio e garantias de laboratório. | Centavos rastreáveis e política documentada, inclusive para operações ainda restritas. | Planilha independente, casos que exigem política e parecer assinado. | ___ |
| Jurídico | Revise Registro Profissional, assinatura e provas documentais, escopo comercial, suporte, portabilidade, contratos, encargos e encerramento. | Minuta revisada por profissional e acordo sobre responsabilidades e critérios de operação. | Parecer, versão do contrato e situações reservadas. | ___ |
| Privacidade | Revise controlador e operadores, base legal, consentimento e revogação, retenção da clínica e backups, direitos do titular, exportação, eliminação, incidentes e armazenamento. | Finalidade e prazos com evidência, minimização, rastreabilidade e acesso restrito por clínica e paciente. | Parecer, matriz de dados e simulação de atendimento ao titular. | ___ |

Aprovação humana é condição distinta da verificação técnica. Registre o aceite ou a pendência por requisito. [Aceite clínico detalhado](V25-ACEITE-CLINICO.md) · [Aceite contábil detalhado](V25-ACEITE-CONTABIL.md) · [Pendências históricas](v25/PENDENCIAS-HISTORICAS.md)
