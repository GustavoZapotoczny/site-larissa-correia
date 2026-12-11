# V25.9 · Decisão de implantação privada

**Parecer de 11/12/2026. Liberar a preparação da homologação fictícia. Manter o uso real bloqueado.** A meta de 18/12/2026 depende do cumprimento dos requisitos críticos e da autorização expressa do proprietário. Continue com o método atual da clínica como registro oficial e contingência. O parecer comercial geral permanece não apto.

## Matriz de liberação

| Módulo | Classificação | Evidência e condição de uso |
| --- | --- | --- |
| Website institucional | Apto com restrições verificadas | Home e navegação passaram no Chromium. A operação institucional depende de conteúdo, identidade profissional e canais confirmados, além do domínio e do TLS aprovados. |
| Agendamento | Somente demonstração | Catálogo fictício e três caminhos de entrada verificados. Uso real exige origem segura, aviso de privacidade aprovado, catálogo e disponibilidade conferidos e autorizações de destino. |
| Agenda Pro, Reception Pro, Solicitações e Pacientes | Somente demonstração | Papéis e menus verificados. Jornada com Larissa, revogação auditada, dispositivo, origem e operação diária ainda precisam de aceite. |
| Prontuário, Odontograma e Planos | Somente demonstração | Papel clínico e vínculo previsto. Exigem conferência da jornada privada, aceite clínico e tratamento de dados de saúde validado no destino. |
| Catálogo e Orçamentos | Somente demonstração | Preparação clínica e decisão administrativa com papéis separados. Conferir versões, valores, limites da proposta e aceite com Larissa antes de usar. |
| Contas a pagar e receber, baixas e Caixa | Somente demonstração | Consultas do perfil administrativo aprovadas e recusadas no clínico. Exigem conferência de centavos, saldos e estornos com o responsável, capacidade no destino e contingência reconciliada. |
| Documentos Clínicos com validade formal e Portal do Paciente | Bloqueado | Sem concessões na edição. Documentos exigem aceite clínico e jurídico, inclusive assinatura e guarda aplicáveis. Portal exige avaliação própria de privacidade e segurança antes de qualquer reabertura. |
| Lista de Espera, Controladoria, Estoque, Laboratório, CRM, Indicadores e Copilot | Bloqueado | Sem concessões na edição privada. Permanecem disponíveis apenas no escopo de homologação anterior quando configurado para isso. |
| Auditoria | Somente demonstração | Visível ao proprietário fictício. Validar autoria, acesso, exportação operacional e retenção aprovada na infraestrutura de destino. |

A categoria **Apto para uso privado** está vazia nesta decisão porque faltam os controles de destino e a homologação humana. As restrições da matriz se aplicam por módulo. O resultado de 538 respostas HTTP 200 em 538, com p95 máximo de 2,104 s, é evidência do recorte fictício. A disponibilidade continuada de 99,9% e a capacidade comercial de grande escala seguem sem comprovação. [Caixa e limites](V25-9-PERFORMANCE-CAIXA.md)

## Checklist para decidir até 18/12/2026

| Requisito crítico | Evidência para marcar aprovado | Estado |
| --- | --- | --- |
| Destino definitivo e acesso privado | Infraestrutura exclusiva, domínio e TLS validados, firewall, gestão de segredos, alerta testado e inventário do commit implantado | Pendente no destino |
| Controle de acesso e segurança | AAL1 recusado e MFA AAL2 por identidade, escopo e restrições em banco, API e painel, revogação e recuperação documentadas | Validado no escopo fictício local. Aceite do destino pendente |
| Proteção e privacidade de dados | Responsáveis e base legal definidos, aviso, retenção, suporte e incidente revistos, controles e contrato do operador verificados | Pendente de política, revisão e validação no destino |
| Backup, restauração e rollback | Cópia cifrada externa recuperada em destino isolado, metas RPO/RTO acordadas, recuperação de acesso e rollback ensaiados | Restore local aprovado. Exercício no destino pendente |
| Jornada e dispositivos | Roteiro fictício concluído pelo proprietário e Larissa com evidência nos dispositivos efetivamente usados | Pendente de acesso compartilhado e aceite humano |
| Clínico e financeiro | Aceite clínico do prontuário e odontograma, independência do cálculo de Caixa, testes de baixas, estornos e conciliação de contingência por responsáveis | Pendente de revisão profissional |
| Capacidade e operação | Carga representativa no destino, política de alerta e disponibilidade, acompanhamento pós-liberação e guardas no pico | Recorte local medido. Capacidade de destino pendente |
| Autorização e ativação | Registro do go/no-go, autorização específica, caminho de implantação validado com origem HTTPS e guardas do painel e agendamento mantidos até a janela autorizada | Pendente. Modo real ainda fechado pelo código |

## Manual rápido e contingência

1. Em homologação, abra o Website e o login pelo endereço privado aprovado. Entre no perfil individual com MFA. Use o perfil administrativo para recepção e finanças e o clínico para atendimento e prontuário. [Acesso e roteiro de um dia](V25-9-HOMOLOGACAO.md)
2. No fim do dia, confira protocolos, autoria, parcelas, baixas e saldo por conta. Registre falhas com horário e referência sanitizada. Quando uma gravação der resposta incerta, verifique sua confirmação antes de tentar novamente.
3. Para falha durante eventual operação autorizada, suspenda novas gravações no ICON e registre a janela e as operações no método atual da clínica. Preserve ambos os históricos. Após recuperação, confira protocolos, horários, versões e centavos, concilie duplicidades com o responsável e reabra somente com decisão registrada.
4. Antes de qualquer mudança de operação, siga o roteiro de implantação e reúna os registros do checklist. Se houver bloqueador crítico na data-alvo, mantenha o atendimento no método atual e conclua o ensaio fictício quando o destino de homologação estiver disponível. [Implantação, restauração e rollback](V25-9-INFRAESTRUTURA.md)

[Ficha clínica](V25-ACEITE-CLINICO.md) · [Ficha contábil](V25-ACEITE-CONTABIL.md) · [Matriz comercial da V25.8](V25-MATRIZ-FINAL.md)
