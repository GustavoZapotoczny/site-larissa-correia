# V25.9 F · Homologação remota

**Status.** Candidato para Preview privado com dados fictícios. O uso real continua bloqueado. A entrega usa `feature/v25-total-assurance` e o snapshot `snapshot/v25-9-f-private`, a partir de `744a50d5b0b7be31324b046faee8452b4dc2397f`. Confira o hash do snapshot com `git ls-remote origin refs/tags/snapshot/v25-9-f-private`.

## Resultados e pendências

- O código exige Preview Git da branch e do repositório autorizados, HTTPS no alias de branch informado pela Vercel e o endpoint exato do Supabase de homologação. O ambiente de produção continua com painel e envio fechados.
- O servidor aceita dois UUIDs de Auth e confere papel, escopo profissional e concessões devolvidas pelo banco. Reutiliza sessões, MFA, auditoria, RPCs e RLS. O Portal permanece desligado. Documentos Clínicos, Estoque, Laboratório, CRM, Controladoria, Indicadores, Copilot e Portal continuam restritos, assim como a Lista de Espera.
- O login remoto exige que a resposta do Auth confirme cadastro público e anônimo desativados. O agendamento remoto exige AAL2, confere a identidade da clínica e aceita somente o padrão de contato fictício mostrado na página. Campos livres do painel exigem disciplina dos dois avaliadores.
- O SQL de auditoria foi executado na bancada local. Confirmou 29 versões históricas, clínica de teste, dois papéis e concessões, restrições privadas, RLS e ACL das RPCs. O resultado local também distinguiu a ausência da migration adicional remota e dos dois TOTP confirmados.
- Build Next.js, lint, TypeScript e 12 testes automatizados passaram com Node 24. O build serviu 16 verificações HTTP locais com Preview e Production simulados. As verificações incluíram sessão ausente, origem incorreta, cadastro inexistente, Portal fechado e envio de agendamento recusado sem sessão autorizada.
- No Chromium local, os dois perfis passaram pelo MFA e pelas verificações do menu e Financeiro. Oito módulos foram recusados em HTTP e RPC para cada perfil. Os três caminhos de entrada no agendamento integrado passaram.
- O proxy desta sessão recusou o túnel HTTPS ao projeto remoto com 403. A sessão não tinha credenciais ou integração do Supabase e da Vercel. As 30 migrations, a massa fictícia e os dois usuários remotos são informações fornecidas pelo proprietário. O conteúdo da migration adicional, a configuração remota de Auth, o login remoto e a proteção de Preview permanecem pendentes de comprovação.

## Antes de habilitar o Preview

1. No Supabase, selecione somente `icon-private-homologacao`, ID `iqthqceiwjhxgdhbbroi`. Em **Authentication**, confirme e-mail e TOTP habilitados, cadastro de novos usuários e login anônimo desabilitados, e provedores desnecessários desligados. Restrinja as URLs de redirecionamento ao endereço permitido e confirme que a API de dados expõe `booking_api` com as ACLs esperadas. Mantenha Storage privado e sem uso no ensaio.
2. No **SQL Editor** desse projeto, execute o [SQL de auditoria somente leitura](../scripts/v25/remote-audit.sql). Antes da primeira abertura, todas as linhas devem retornar verdadeiro, exceto TOTP enquanto os dois fatores ainda estiverem pendentes. Compare a definição da restrição com o [provisionamento privado](../scripts/provision-clinic-local.mjs) e confira a migration adicional no histórico. Falha em qualquer controle mantém o Preview fechado até revisão. Confira também a procedência de toda a massa fictícia.
3. No painel do Supabase, guarde privadamente os UUIDs da clínica fictícia, do proprietário, do dentista e do profissional vinculado. As tabelas de referência são `booking.clinic_settings` e `booking.admin_users`. Os dois UUIDs de usuário correspondem a Auth. O UUID do profissional vem de `professional_id` do dentista. Registre em cofre as chaves do projeto e gere um novo segredo HMAC de 32 bytes em hexadecimal. Mantenha chaves e IDs fora de commits, mensagens e evidências.
4. Na Vercel, abra apenas `icon-private`. Confirme que o uso é pessoal e não comercial conforme o Hobby. Em **Settings → Deployment Protection**, habilite **Standard Protection** com **Vercel Authentication** no Preview e confirme acesso individual dos dois participantes. Mantenha a proteção também nas URLs únicas de deployment. Se o Hobby não permitir acesso autenticado dos dois participantes, mantenha a entrega fechada até existir um destino autorizado. Links compartilháveis e tokens de bypass ficam fora do fluxo. [Hobby](https://vercel.com/docs/plans/hobby) · [Vercel Authentication](https://vercel.com/docs/deployment-protection/methods-to-protect-deployments/vercel-authentication)

## Variáveis na Vercel

Cadastre em **Settings → Environment Variables**, destino **Preview**, limitadas à branch `feature/v25-total-assurance`. Habilite a exposição das variáveis de sistema da Vercel. Preserve os destinos Production e Development.

| Variável | Valor |
| --- | --- |
| `APP_ENV` / `ICON_REMOTE_PREVIEW_ENABLED` | `homologation` / `true` após aprovação do pré-voo |
| `ICON_REMOTE_PREVIEW_ORIGIN` | `https://` seguido do alias exato de `VERCEL_BRANCH_URL`, sem barra final |
| `SUPABASE_URL` | `https://iqthqceiwjhxgdhbbroi.supabase.co` |
| `SUPABASE_PUBLISHABLE_KEY` | Chave publicável do projeto, usada pelo servidor para Auth |
| `ICON_HOMOLOGATION_OWNER_ID` / `ICON_HOMOLOGATION_DENTIST_ID` | UUIDs Auth das duas contas individuais |
| `ICON_HOMOLOGATION_PROFESSIONAL_ID` / `ICON_HOMOLOGATION_CLINIC_ID` | UUIDs do profissional vinculado e da clínica fictícia |
| `BOOKING_TEST_ENABLED` / `BOOKING_DEMO_ENABLED` / `PATIENT_TEST_ENABLED` | `true` / `false` / `false` para o ensaio com agendamento |
| `SUPABASE_SECRET_KEY` / `BOOKING_HMAC_SECRET` | Segredos de servidor, exigidos somente para habilitar agendamento. Marque-os como Sensitive |

Use nomes acima sem prefixo `NEXT_PUBLIC_`. Deixe `SUPABASE_SERVICE_ROLE_KEY` vazio. A Vercel fornece `VERCEL`, `VERCEL_ENV`, `VERCEL_BRANCH_URL` e os metadados Git. [Variáveis de sistema](https://vercel.com/docs/environment-variables/system-environment-variables)

## Publicação segura e aceite

1. Em **Settings → Git**, confirme o repositório `GustavoZapotoczny/site-larissa-correia` conectado. Preserve a branch de produção. Use o preset **Next.js**, raiz do repositório, Node.js 24.x e o lockfile npm. Mantenha o destino do deploy e do redeploy em Preview.
2. Em **Deployments**, crie um deployment a partir da referência Git `feature/v25-total-assurance` com destino **Preview** e confirme que o commit bate com o snapshot F. Se precisar descobrir o alias de branch, faça esse primeiro Preview protegido com `ICON_REMOTE_PREVIEW_ENABLED=false`. Confirme em janela anônima a barreira da Vercel na Home, no login e nas APIs, tanto no alias quanto na URL única.
3. Com o alias confirmado e os controles aprovados, salve as variáveis de Preview e faça **Redeploy** no deployment da mesma branch e do mesmo commit. Convide cada avaliador pelo mecanismo autenticado disponível e mantenha as credenciais individuais privadas.
4. Em dois perfis de navegador, cada avaliador entra, registra o próprio TOTP e comprova que a API administrativa recusa AAL1 e permite as operações previstas após AAL2. Confirme `Secure`, `HttpOnly` e `SameSite=Lax` nos cookies, recusa de origem diferente, bloqueio dos módulos restritos por perfil, cadastro público fechado e Portal 404. Revise a confirmação TOTP no SQL e faça o roteiro apenas com dados fictícios. [Roteiro de homologação](V25-9-HOMOLOGACAO.md)
5. Se houver falha, feche o acesso no nível da Vercel imediatamente, desative `ICON_REMOTE_PREVIEW_ENABLED` e faça redeploy. Remova ou mantenha desativados os deployments anteriores com o modo habilitado e revogue sessões se houver suspeita de exposição. Preserve a proteção de aliases e URLs únicas durante a contenção.

A homologação privada exige prova de acesso independente dos dois participantes, aceite humano e conferência nos aparelhos previstos. O Preview Hobby fica reservado a testes não comerciais.
