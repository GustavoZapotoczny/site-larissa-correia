# V25.10 · Plano de publicação privada

**Decisão atual.** Site e painel continuam com as guardas de produção do código. O modo remoto da V25.9-F existe somente para a homologação fictícia protegida. A publicação pública do conteúdo e a operação interna têm aceites independentes. [Checklist externo](V25-10-ACESSO.md)

## C · Arquitetura

| Destino | Configuração proposta | Dados e acesso |
| --- | --- | --- |
| Site institucional público | Segundo projeto Vercel, com o mesmo repositório, lockfile, marca e commit aprovado. Domínio institucional por HTTPS. Somente o destino público de produção fica acessível sem login Vercel. | Sem banco, chaves do Supabase ou segredos do painel. Rotas de administração e Portal devolvem 404. O envio de agendamento permanece fechado. |
| Painel privado | Projeto `icon-private` sob conta e plano licenciados para o uso previsto. Proteção de todos os deployments, inclusive aliases, com acesso individual. | Auth do aplicativo, MFA AAL2, concessões explícitas e RLS continuam obrigatórios após a barreira externa. Produção usa somente o Supabase de produção dedicado, quando a ativação for autorizada. |
| Homologação | Preview protegido do projeto privado, fixado à branch e ao commit verificados. | Somente o Supabase de homologação fictícia. Chaves, hosts, usuários, dados, backups e cookies separados do uso real. |

Há um código, um banco operacional e um banco fictício. O segundo projeto de frontend é a separação mínima para manter políticas de acesso e variáveis distintas. A Home, os textos e o Quiet Luxury vêm do mesmo código. Outros módulos permanecem preservados sob suas permissões. A Vercel protege a borda do painel e o Supabase autoriza cada operação. [Proteção de deployments](https://vercel.com/docs/deployment-protection) · [Vercel Authentication](https://vercel.com/docs/deployment-protection/methods-to-protect-deployments/vercel-authentication)

## D · Preparação do destino definitivo

- Criar um Supabase exclusivo para produção, sem dados, usuários, chaves ou seeds da homologação. Fixar região, responsáveis, contrato e plano. Aplicar apenas migrations incrementais revisadas no destino correto. Registrar hash do commit e trilha de aplicação. Revisar a versão da restrição Private Edition antes de aplicá-la a identidades novas.
- Preparar duas identidades individuais, cadastradas por canal privado e validadas pelos responsáveis. Vincular a dentista ao seu registro profissional. Conceder só o conjunto aprovado e testar outro profissional fora do escopo. Exigir MFA, procedimento de recuperação e revogação de sessões. Evitar contas partilhadas e chaves no navegador.
- Antes do uso real, implementar e testar um modo explícito de produção privada, condicionado à autorização. O código atual fecha o painel em produção e as RPCs operacionais dependem da clínica de teste. Validar o destino real, os limites do banco e a política de autorização com dados sintéticos em ensaio separado. Usar o procedimento de passagem de ambiente com avaliação e mudança controlada, sem reclassificar a base fictícia como real.
- Configurar backup automatizado e cópia cifrada externa com acesso restrito. Acordar RPO, RTO e retenção. Restaurar em destino isolado e verificar integridade, acesso e reconciliação. Preparar rollback do deployment e recuperação do banco separadamente. Preservar gravações posteriores e usar reconciliação operacional antes de qualquer reversão de dados. [Procedimento e restauração fictícia](V25-9-INFRAESTRUTURA.md)
- Monitorar disponibilidade, volume, latência, erros, esgotamento de recursos, tarefas de backup e tentativas de acesso. Testar alertas e destinatários. Registrar metadados mínimos por incidente. Remover informações clínicas, identificadores e segredos de logs e suporte.
- Revisar controlador e operadores, base legal por finalidade, aviso de privacidade, retenção e descarte, direitos dos titulares, resposta a incidentes e políticas de acesso a dados de saúde. Conferir condições de transferência, fornecedores e disposições clínicas, jurídicas e contábeis. [Pendências LGPD](LGPD-PENDENCIAS.md)
- Confirmar que a Vercel e o Supabase permitem uso comercial na configuração escolhida, o licenciamento de ativos e o custo de backups, monitoramento e capacidade. Esta etapa preparou a arquitetura. Contratação, provisionamento real e implantação aguardam autorização. [Planos Vercel](https://vercel.com/docs/plans) · [Backups Supabase](https://supabase.com/docs/guides/platform/backups)

## Sequência de publicação

1. Homologar o Preview fictício pelos dois operadores e fechar as falhas impeditivas.
2. Validar domínio, HTTPS, conteúdo institucional, CRO e contatos. Com autorização própria, publicar o site sem credenciais e repetir as sondas negativas do painel, Portal e agendamento.
3. Com autorização para preparar o destino real, ensaiar infraestrutura licenciada, restauração e rollback, acesso, privacidade e aceites no ambiente reservado. Aprovar o modo real antes de qualquer cadastro de paciente.
4. Registrar GO/NO-GO, responsáveis, janela, snapshot, backup e critérios de interrupção. Só então ativar a operação privada. O envio público de agendamento mantém uma decisão separada. [Matriz e manual](V25-10-OPERACAO.md)
