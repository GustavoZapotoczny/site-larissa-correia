# V25.10 — ICON Management | Preparação para lançamento

**Parecer.** Homologação técnica local concluída no escopo ensaiado. **NO-GO para uso real** enquanto persistirem os bloqueadores de destino, operação e aceite. A V25.10 preservou o código de produção, a identidade Quiet Luxury e as 29 migrations do GitHub. Nenhuma gestão de configuração, dados ou schema foi executada no Supabase ou na Vercel remotos.

## Checkpoints e evidências

| Checkpoint | Resultado |
| --- | --- |
| A · V25.9-F | Auditoria em uma transação somente leitura. Em base descartável, 29 SQLs com IDs diferentes foram reconhecidos por MD5, a evidência por nome foi separada da conferência do conteúdo, e falta de registro, registro em duplicidade, ACL divergente e TOTP ausente foram distinguidos. A auditoria verifica concessões, restrição privada, profissional, RLS, RPCs e Portal fechado. [Consulta](../scripts/v25/remote-audit.sql) |
| A · Destino | O GitHub registrou o status Vercel como concluído para `991d7eb`. O proxy retornou 403 ao tentar abrir o túnel HTTPS do Supabase. As 30 migrations, os MD5 originais, a proteção externa e os dez testes manuais foram relatados pelo proprietário. A execução do SQL remoto, o acesso individual e MFA no Preview continuam a comprovar. [Checklist](V25-10-ACESSO.md) |
| B · Agenda e Recepção | Aprovado em Chromium e HTTP. Cadastro e criação, remarcação com gesto real, sobreposição recusada com 409 e versão persistida após recarga. Chegada, início, conclusão e saída verificados na mesma linhagem. |
| B · Clínico e orçamento | Prontuário e odontograma abertos após recarga. Anamnese, dente 16 e superfície oclusal, importação no plano, aprovação segregada e evolução finalizada verificadas. |
| B · Financeiro | Título fictício de R$ 500,00, PIX de R$ 200,00, cartão de R$ 300,00, taxa de R$ 10,00 e despesa de R$ 80,00 verificados. O Caixa registrou R$ 490,00 de entradas e R$ 80,00 de saídas. Estornos preservaram R$ 200,00 recebidos e reabriram R$ 300,00 no título. Autoria conferida. |
| B · Permissões e responsividade | Dois perfis com concessões da edição privada e TOTP individual na bancada. AAL1, origem diferente, leitura clínica pelo proprietário e Financeiro pela dentista recusados nos respectivos pontos de controle. Site, agendamento e Agenda executados no Chromium emulado a 390 e 768 px conforme a tela. |
| C · Site público | A build local em modo de produção respondeu 200 na Home, Tratamentos, Sobre e Contato, 404 no painel, contexto, Financeiro e Portal, e 503 no envio de agendamento. A arquitetura mantém um repositório, dois projetos de frontend e bases de teste e produção separadas. [Plano](V25-10-PUBLICACAO.md) |
| D · Operação real | As 29 migrations instalaram sem seed em Postgres descartável. Dez relações de identidade, configuração, clínica e finanças permaneceram vazias. Backup, restauração, rollback e monitoramento estão planejados para o destino final. Reutilizado o ensaio cifrado da V25.9, com 105 verificações no ambiente fictício. [Infraestrutura](V25-9-INFRAESTRUTURA.md) |
| E · GO/NO-GO | Matriz entregue por módulo, com documentos formais, Portal e módulos fora da edição privada sob restrições próprias. [Matriz e manual](V25-10-OPERACAO.md) |

## Testes e limites

- Node 24.x, `npm run lint`, `npx tsc --noEmit --incremental false` e `npm run build` aprovados. Passaram 12 testes de configuração, a regressão SQL de finanças com histórico e dez sondas HTTP da build de produção.
- A jornada combina interface, API HTTP, RPC autenticada e inspeções de banco. Usou a clínica fictícia A com 28 migrations, sem a RPC posterior do Copilot, que está fora da edição privada. A auditoria e a instalação sem seed exercitaram as 29 migrations em Postgres separado. Para simular o atendimento na data do teste, a fixture avançou o calendário após o arraste já testado pela interface. [Jornada reproduzível](../scripts/v25/launch-journey.mjs)
- A primeira comparação de cartão estava limitada ao dia anterior ao vencimento da previsão. O teste foi corrigido para incluir o vencimento e retestado. As alterações desta etapa ficaram na auditoria, na jornada automatizada e nos documentos. Nenhuma falha de aplicação foi confirmada nesse recorte.
- Verificação em aparelhos físicos, aceite dos operadores e aceites clínico, contábil e jurídico permanecem em aberto. Nenhuma evidência de produção com dados reais foi declarada.

## Bloqueadores restantes

1. Executar a auditoria no Supabase de homologação, abrir o Preview fictício protegido sob as condições combinadas e confirmar MFA, escopo, guardas e jornada pelos dois operadores. As verificações e ações externas estão reunidas. [Checklist](V25-10-ACESSO.md)
2. Aprovar domínio e conteúdo institucional e licenciar a infraestrutura. Preparar o Supabase exclusivo de produção e comprovar restauração, rollback, alertas, privacidade e aceites. O modo de produção privada ainda depende de implementação e reteste dedicados antes da autorização final. [Plano](V25-10-PUBLICACAO.md)
3. Obter GO formal antes de usar dados reais. Agendamento público real requer autorização separada. A meta de 18/12/2026 segue condicionada aos requisitos críticos. [Matriz](V25-10-OPERACAO.md)

Base de recuperação `snapshot/v25-9-f-pre-v25-10` em `991d7eb`. Checkpoints A `4ccd737` e B `0834312`. A referência de entrega é `snapshot/v25-10-final-preparacao` na branch `feature/v25-total-assurance`.
