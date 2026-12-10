# V25.2 — ICON Security & Multi-Clinic Assurance

## Escopo e alterações

- Continuidade da V25.1 confirmada em `b6d6014e58391e77ae9870d2112da9fc89d1f1b2`, na branch `feature/v25-total-assurance`. Snapshot `snapshot/v25-1-pre-v25-2` identifica o checkpoint anterior.
- Preservadas as 24 migrations históricas. A nova `20261210000400_icon_security_perimeter.sql` foi aplicada nas bases descartáveis. A base integrada mantém 24 migrations e as impressões das 92 tabelas do recorte da V24 conferiram.
- Corrigido o achado 25.1-04. A migration remove `EXECUTE` herdado de 21 funções auxiliares e 11 RPCs legadas. Operações legítimas têm grants explícitos e a criação de funções novas no mesmo papel proprietário foi verificada em transação com rollback.
- Corrigido o achado 25.1-07. O Copilot aparece conforme `intelligence.read`. A rota, o banco, a interseção das fontes e o histórico continuam sob autorização explícita. O teste SQL verificou a impressão persistida usada pelo histórico V24.
- Quanto ao achado 25.1-08, duas clínicas independentes foram demonstradas com Postgres, Auth, redes, credenciais e origens distintas. A primeira rodada detectou que a configuração padrão do CLI compartilhava uma chave ES256. A consulta de contexto recusou a identidade, mas o PostgREST aceitou a assinatura. Foram provisionadas duas chaves de assinatura próprias. O reteste confirmou rejeição HTTP 401 nos dois sentidos. A validação de perímetro comercial permanece obrigatória.
- O runner SQL recebeu seleção validada de instância descartável. A publicação HTTP dos dois gateways e as portas administrativas locais foram conferidas. O Next deixou de registrar URLs de rotas privadas no modo de desenvolvimento. [Segurança](V25-SECURITY.md) · [Isolamento](V25-ISOLAMENTO.md) · [Provisionamento](V25-PROVISIONAMENTO.md)

## Verificações

| Status | Verificações |
| --- | --- |
| Aprovado | Lint, TypeScript e build. Em modo de produção local, a Home abriu e painel, Copilot e Portal retornaram 404. Envio de agendamento retornou 503. |
| Aprovado | SQL nas duas clínicas. RLS, ausência de privilégio direto em tabelas e views, `SECURITY DEFINER` com `search_path`, revogação atual e falta de `EXECUTE` para funções futuras sem grant. |
| Aprovado | Regressões SQL V15 a V17, V23 e V24 em bancos descartáveis. Incluíram prontuários, documentos, orçamentos, centavos, concorrência, Portal, MFA, consentimentos, revogação e governança. |
| Aprovado | HTTP em A e B. UUIDs coincidentes, papéis, objeto exclusivo, JWT, cookies e chaves cruzados, origens, módulo a módulo, CSV, PDF, leitura do Copilot e escrita do Portal em uma única base. Dois erros de configuração impediram a inicialização. |
| Aprovado | Chromium. Cookies segregados por hostname no mesmo contexto, menu do Copilot conforme concessões de Proprietário e Financeiro, bloqueio de acesso direto sem grant e fotografia sintética processada sem envio nem requisição de outra origem. |
| Aprovado | Perímetro local descartável. Auth retornou 200 em loopback, seis portas recusaram conexão nas interfaces IPv4 não loopback e não havia contêiner Storage nos projetos A e B. |
| Aprovado com observações | Supabase Advisors sem achados, lint SQL sem erros e com quatro rotinas já apontadas na V25.1. `npm audit --omit=dev` sem alertas. Os sete avisos baixos da cadeia de lint da V25.1 continuam como evidência anterior. |
| Reprovado na primeira rodada e corrigido | A assinatura JWT padrão coincidiu entre as primeiras instalações. Elas foram descartadas. A demonstração final usa chaves distintas e prova a recusa no gateway. |
| Parcial | O ensaio cobre processos isolados em uma única VM. O CLI conserva a configuração de bootstrap dos usuários internos dentro das redes de teste. TLS, firewall e chaves internas de um ambiente comercial ainda precisam de implantação e teste. |
| Bloqueado | Comercialização depende de perímetro de destino, provisionamento operacional, recuperação exercitada e homologações restantes. A base integrada antiga conserva os binds históricos e ficou fora da demonstração. |
| Não executado | Revisão humana independente, Security Review e Code Review dedicados por outra parte, ensaio completo de proteção de borda, infraestrutura comercial, backup restaurado, instalações físicas e regressão funcional integral da V25.3. |

## Parecer

A arquitetura de código comum e instalações independentes fica recomendada para homologação. A aprovação se limita à demonstração local das superfícies efetivamente testadas. A produção permanece bloqueada. A V25.3 aguarda autorização. [Estado da V25](../V25-STATE.md)
