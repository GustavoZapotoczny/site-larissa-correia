# ICON Management — diretrizes permanentes

Estas regras valem para o site ICON Smile Clinic e para o ICON Management. Leia este arquivo e [PROJECT-STATE.md](PROJECT-STATE.md) no início de cada tarefa. Consulte o [roadmap](ROADMAP-ICON-MANAGEMENT.md) quando o escopo depender do planejamento.

## Arquitetura e implementação

- Preserve a aplicação Next.js 15 com App Router, TypeScript e Tailwind CSS v4. Site, agendamento público e administração são servidos pela mesma aplicação. Supabase Auth e PostgreSQL sustentam o ambiente integrado de testes.
- Preserve a separação entre componentes de interface, APIs no servidor e RPCs transacionais. Mantenha segredos e operações privilegiadas no servidor. Reutilize componentes, contratos, funções e fontes de dados existentes.
- Preserve Agenda Pro, drag and drop, Reception Pro, Central de Solicitações, Smart Waiting List, agendamento público, auditoria, recuperação de operações e demais funcionalidades homologadas. Mantenha a disponibilidade compartilhada entre o site e a administração.
- Mantenha a identidade Quiet Luxury da ICON Smile Clinic e do painel. Preserve logotipo, composição, tokens de porcelana, areia, champagne, dourado, taupe e marrom, Cormorant Garamond nos títulos e Figtree nos textos. Preserve contraste, teclado, foco visível, responsividade e preferência por movimento reduzido.
- Use o [Design System aprovado do ICON Management](docs/design-system/ICON-DESIGN-SYSTEM.md) e as [sete referências](docs/design-system/referencias/) nos trabalhos do painel.
- Easy Experience é permanente. Prefira seleção à digitação, listas para valores padronizados, busca automática de cadastros, quantidades numéricas, moeda formatada, máscaras de CPF e telefone e seletores de data e hora. Recolha opções secundárias, reduza etapas e botões redundantes e explique cada erro no campo correspondente, preservando o preenchimento e levando o foco ao primeiro erro.
- Faça alterações incrementais no escopo solicitado. Preserve contratos dos chamadores, registros existentes e comportamentos homologados. Use exclusivamente dados fictícios no desenvolvimento e nos testes. Use bases descartáveis para operações destrutivas de teste.

## Segurança e integridade

- Preserve autenticação, MFA, AAL2, RLS e concessões explícitas por perfil e escopo profissional. Mantenha menu, rotas, APIs e RPCs coerentes com a matriz existente. Autorize no servidor e no banco conforme a operação. Aplique o menor privilégio.
- Preserve a integridade transacional de reservas, remarcações, bloqueios, cancelamentos, jornadas e encaixes. Mantenha as verificações de conflito e de estado desatualizado, a idempotência por operação e autor e a recuperação segura diante de resposta perdida.
- Preserve a trilha de auditoria e a atribuição ao autor das operações. Documentação, logs e artefatos compartilhados devem omitir credenciais, tokens, segredos de MFA e dados sensíveis.
- Preserve as migrations históricas e seus conteúdos. Mudanças necessárias no esquema ou nas RPCs devem usar migrations incrementais. Preserve registros e volumes existentes.
- Mantenha a administração e o envio de agendamento bloqueados em produção. Qualquer ativação de produção exige autorização expressa.
- A economia de créditos nunca justifica reduzir segurança, integridade ou a cobertura crítica pertinente. Corrija falhas críticas assim que forem identificadas.

## Planejamento e homologação

- A V17.1 é um checkpoint técnico direcionado de segurança, integridade financeira e integração. A autorização para iniciar a V18 permanece explícita.
- A V23 inclui auditoria específica de segurança e privacidade do Portal do Paciente.
- A V25 concentra a Total Assurance, com auditoria completa, regressão integral, homologação e revisão independente no escopo descrito no [roadmap](ROADMAP-ICON-MANAGEMENT.md).
- Na V25, registre escopo, evidências, achados, decisões e pendências em [V25-STATE.md](V25-STATE.md). Vincule cada execução à versão e ao ambiente. Preserve as evidências e trate o uso comercial como decisão expressa após os bloqueadores e os aceites da matriz final. Separe verificação técnica, revisão independente e aceite humano conforme as evidências disponíveis.

## Protocolo econômico permanente

- Leia apenas os arquivos relevantes. Reaproveite diagnósticos, decisões, componentes e resultados de testes válidos para o código e o ambiente atuais. Justifique a repetição quando a evidência tiver perdido validade.
- Prefira mudanças pequenas e snapshots leves em pontos de recuperação úteis. Evite refatorações, leituras integrais do repositório e documentação redundante.
- Execute testes proporcionais à alteração e ao risco. Preserve e execute, quando pertinentes, as verificações críticas de segurança, concorrência, idempotência e integridade. Repita rodadas completas apenas quando houver necessidade comprovada ou solicitação.
- Quando uma abordagem falhar repetidamente, investigue a causa e registre a distinção entre produto, fixture e infraestrutura antes de tentar novamente.
- Gere até três capturas essenciais por etapa, salvo solicitação. Vídeos e ZIPs dependem de pedido. Mantenha relatórios objetivos com até 100 linhas, salvo formato ou detalhamento solicitado.

## Fluxo por tarefa

1. Consulte a memória técnica, delimite o escopo e identifique os arquivos necessários.
2. Implemente somente o solicitado, execute a validação pertinente e corrija as falhas no escopo.
3. Atualize [PROJECT-STATE.md](PROJECT-STATE.md) com o estado, as evidências e as pendências. Atualize o roadmap quando o planejamento mudar.
4. Ao concluir cada versão ou checkpoint, revise os commits quanto a credenciais e segredos, faça commit da entrega e envie a branch de trabalho e o snapshot correspondente ao GitHub. Preserve a história remota e use push sem força.
5. Consulte as referências no GitHub e confirme que os hashes remotos da branch e do snapshot correspondem aos locais. Registre a branch, o commit final e o resultado da verificação na entrega. Cada avanço de versão depende de autorização expressa. Publique e verifique checkpoints intermediários quando o escopo os definir, antes de avançar para o próximo checkpoint.
