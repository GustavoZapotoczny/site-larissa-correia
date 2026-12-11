# V25.9 · Infraestrutura da Private Edition

## Destino e orçamento

Reserve uma instalação exclusiva para a clínica e uma instalação separada para homologação fictícia. A implantação começa pela homologação em infraestrutura própria aprovada. O cliente de produção continua sujeito ao bloqueio de administração e agendamento explicado abaixo. A máquina temporária do Codex serve ao ensaio local.

| Opção | Planejamento mensal | Condição para escolher |
| --- | ---: | --- |
| VPS dedicada com Next.js e Supabase autogerido | R$ 421 em custos diretos | Referência V25, com R$ 290 para computação, R$ 30 para disco, R$ 45 para backup, R$ 25 para monitoramento, R$ 25 para tráfego e R$ 6 para domínio. Operador assume atualizações do banco, Auth e sistema. |
| Aplicação isolada e projeto Supabase gerenciado exclusivo | R$ 378,50 com Micro ou R$ 406 com Small | Estimativa substitui os R$ 180 de banco e Auth por US$ 25 ou US$ 30 a R$ 5,50/US$. Confirmar região, limites, restauração, PITR, contrato e latência. |

Os valores são referências de planejamento em 11/12/2026. A V25 inclui provisão adicional de R$ 210/mês para suporte, manutenção e incidentes. Confirme capacidades, câmbio, impostos e preço regional antes de contratar. Para autogestão, 4 vCPU e 8 GiB são hipótese inicial de ensaio. [Premissas e fontes](V25-CUSTOS-OPERACIONAIS.md) · [Dimensionamento](V25-IMPLANTACAO-COMERCIAL.md)

## Instruções para implantação

1. Fixe o commit publicado e inventarie artefato, versão do Node, versão do PostgreSQL, migrations e configurações. Gere a build com `npm ci` e `npm run build` no executor limpo e guarde o artefato anterior. Use segredos separados por instalação no cofre do destino.
2. Provisione banco, Auth, chaves de assinatura, chaves de gateway e segredo de agendamento exclusivos. Preserve as 29 migrations na ordem e aplique as restrições da instalação privada sobre a base exclusiva. Comece com a base fictícia provisionada pelo checkpoint B. Confirme o identificador da clínica e a separação entre staging e destino real. Mantenha Storage e Portal fechados.
3. Configure firewall de entrada com HTTPS no proxy previsto e administração da infraestrutura em rede privada. Mantenha PostgreSQL, Auth interno, serviços Docker, métricas e backup inacessíveis pela Internet. Para homologação, aplique autenticação de acesso antes de servir página ou API. Valide de dois pontos de rede as portas e a visibilidade esperadas.
4. No proxy, use TLS 1.2 ou superior, certificados válidos e renovação monitorada. Verifique redirecionamento para HTTPS, origem exata, cabeçalhos, cookies Secure/HttpOnly no destino e ausência de cache de sessão. Se o Website for público futuramente, delimite por rotas e valide separadamente o agendamento e o painel. O servidor integrado de teste exige loopback. Qualquer adaptador de origem HTTPS para uso real exige autorização e homologação próprias.
5. Emita contas individuais sem reaproveitar as credenciais fictícias. Verifique AAL1 recusado, MFA AAL2 e a matriz de concessões no banco, API e painel. Preserve autoria no histórico. Registre a identidade de quem recebe cada papel e revogue sessões ao trocar credenciais ou encerrar acesso.
6. Configure logs e alertas de disponibilidade de Next, gateway, Auth e banco, validade do TLS, saturação e IOPS, 5xx, p95 do Caixa, falha de login, auditoria e idade do backup. Retenha identificadores técnicos e horário sem conteúdo clínico, senha, tokens ou MFA. Valide a entrega dos alertas ao responsável e seu procedimento de resposta.
7. Faça backup consistente diário com cifragem, verificação de integridade e cópia imutável em outro domínio de falha. Guarde a chave em custódia separada. Defina RPO, RTO, retenção e necessidade de PITR com a clínica. Faça restore em destino isolado e compare dados, migrations, ACL, RLS, restrições e trilha financeira. Meça o tempo desde o alerta até a validação. Exercite rotação, revogação das sessões anteriores e novo AAL2 antes da reabertura.
8. Preserve artefato e configuração anteriores. Antes de atualização, valide migrations e compatibilidade de rollback com o esquema atual em homologação. Se o esquema permitir, restaure o artefato anterior. Se exigir recuperação do banco, pause escritas, preserve o estado posterior ao backup, estime dados a reconciliar e autorize a troca. Reabra após validação funcional, segurança, integridade e conferência com o registro de contingência.

## Recuperação de acesso

O responsável pela infraestrutura verifica a identidade da operadora por canal previamente combinado e registra o incidente. Revoga sessões e refresh tokens, gira credenciais afetadas e emite uma nova credencial individual por canal privado. A operadora cadastra um novo fator e comprova AAL2 com o papel original. O segundo responsável confere o evento na auditoria. A troca de acesso administrativo ao host segue o cofre e o procedimento de recuperação do provedor.

## Comprovação e gates

- O dump AES-256 da edição privada gerou 1.249.771 bytes e foi restaurado em uma segunda instância fictícia, no banco `icon_v259_restore`. As 105 linhas de impressão coincidiram, assim como as duas restrições privadas e o índice de contas ativas por papel. Cada etapa levou aproximadamente 1 s localmente. O banco restaurado ficou em quarentena.
- Para reproduzir, use a origem fictícia `private`, provisione o destino com `ICON_CLINIC_ROUND=v259 node scripts/provision-clinic-local.mjs c` e aplique os comandos `backup` e `restore` do roteiro V25, usando os respectivos diretórios privados. Compare `recovery-fingerprint.sql` na origem e no banco restaurado e confira as restrições `private_edition_grants`, `private_edition_portal_disabled` e o índice `private_edition_active_roles`. [Procedimento de recuperação](V25-BACKUP-RESTORE.md)
- A aprovação da restauração local cobre o mecanismo de backup e comparação. A custódia externa, o PITR, a perda de host, o RPO/RTO do destino e o exercício de recuperação de conta humana dependem da infraestrutura escolhida. [Procedimento de recuperação](V25-BACKUP-RESTORE.md) · [Cenários](V25-DISASTER-RECOVERY.md)
- `adminConfig` e `bookingMode` mantêm o painel e o envio fechados na configuração de produção. Uma proposta de configuração definitiva para habilitá-los requer autorização específica após a comprovação dos requisitos críticos e validação própria. Também permanecem em aberto domínio aprovado, identidade pública, contrato e controles de privacidade, monitoração e evidência de destino. [Configuração administrativa](../src/lib/admin/config.ts) · [Configuração de agendamento](../src/lib/agendamento/server/config.ts)
