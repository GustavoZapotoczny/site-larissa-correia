# V25.2 — Segurança, rede e privacidade

## Controles revistos

| Superfície | Controle efetivo e cobertura local |
| --- | --- |
| RLS, views e funções | Tabelas da aplicação com RLS, sem acesso direto pelos três papéis da API. Views internas ficam fora do schema exposto. `SECURITY DEFINER` usa `search_path` explícito. O catálogo e o ensaio transacional de objetos futuros verificaram a revogação global por papel proprietário e ACL explícita. |
| RPCs e negações | PostgREST expõe `booking_api`. `EXECUTE` dos auxiliares e das RPCs legadas deixou de depender de `PUBLIC`. Os usos legítimos sob `authenticated` e as entradas de serviço preservam os respectivos grants. A identidade da clínica é acessível somente à chave de serviço e somente para dados de teste. |
| Sessão e MFA | Autenticação local, AAL2, revisão de sessão existente, validade e revogação no banco. Portal usa vínculo e cookies próprios. A V25.2 verifica papéis, contas sem concessão e sessões cruzadas. A regressão V23 exercita convites, sessões, revogação, consentimento e concorrência com dados fictícios. |
| Isolamento de objetos | O acesso valida papel, identidade, escopo profissional e vínculo do recurso. Foram exercitados UUIDs iguais e exclusivos, dois perfis do Portal e negações de Financeiro e Dentista. |
| Requisições e abuso | Origem compatível com o host e rejeição de origem distinta no servidor; Zod e limites de corpo; erros genéricos com `no-store`; limites persistentes nas rotas de agendamento, Portal e Copilot. Os resultados anteriores de abuso e janela de consumo foram reaproveitados por módulo quando a implementação permaneceu válida. |
| SQL, parâmetros e navegador | RPCs recebem parâmetros tipados, com validação de ações, enumerações, datas e IDs. A revisão não identificou interpolação direta de parâmetros HTTP em SQL. React renderiza textos como dados e os JSON-LD do site escapam `<`. A política atual restringe framing, formulários e base URI. Hardening de conteúdo e testes de navegador abrangentes continuam no plano. |
| Logs, cache e downloads | Removido log de URL das superfícies privadas no Next em desenvolvimento. Respostas privadas definem `no-store`. CSV neutraliza células de fórmula e PDF verifica autorização antes de gerar. Storage e ferramentas internas ficam desativados na demonstração. |
| Copilot | Menu usa `intelligence.read` derivada da sessão AAL2 e concedida explicitamente. RPC e página preservam autorização e interseção das fontes. O histórico da V24 continua no escopo original. O adaptador local é determinístico e o provedor externo segue indisponível. |

## Matriz de papéis

| Identidade | Acesso exercitado | Limite exercitado |
| --- | --- | --- |
| Proprietário com concessões explícitas | Agenda, pacientes, orçamentos, financeiro, BI e Copilot local, com sessão AAL2. | Cookies e JWT recusados na clínica vizinha. O prontuário e os documentos clínicos exigem vínculo e perfil assistencial. |
| Recepção | Concessões de agenda, recepção e consulta de pacientes. | Detalhe financeiro recusado. |
| Financeiro de teste | Títulos financeiros conforme `finance.read`. | Prontuário recusado. A concessão antiga de planejamento não abre o Copilot nem aparece como link. |
| Dentistas de teste | Prontuário e documento clínico lidos pelo profissional vinculado com concessão. | Perfil do paciente sem vínculo assistencial recusado ao segundo profissional. |
| Paciente com vínculo | Portal próprio, publicação, PDF e solicitação local em AAL2. | Sessões da outra clínica e do painel recusadas. Origem cruzada não grava. |
| Conta sem concessões e AAL1 | Fluxo de login sem privilégios de operação. | Conta sem autorização ou sessão pendente de MFA não acessa dados privados. |
| `anon`, `authenticated`, `service_role` | Chaves de serviço restritas ao canal previsto. `authenticated` usa RPCs autorizadas. | Nenhum grant direto em tabelas e views da aplicação. Funções novas sem `EXECUTE` implícito, confirmado em transação com rollback. |

## Perímetro e segredos

- Docker de demonstração. `127.0.0.1:54821` e `127.0.0.1:54921` são os gateways; `54822` e `54922` são portas de banco vinculadas ao loopback. Auth e PostgREST não têm portas publicadas diretamente. Os bridges são distintos. Os processos Next também escutam somente em loopback e aceitam hostnames distintos. O Cloud só informou acesso SSH e não publicou um portal HTTP.
- A instância integrada histórica já publica `54321` e `54322` nas interfaces da VM. A inspeção foi somente leitura. O perímetro da demonstração usa instâncias diferentes. Antes de uso compartilhado, reduza o bind e verifique firewall e rotas preservando os volumes históricos.
- O CLI local permite chaves opacas, segredo simétrico e arquivo privado JWK. Chaves opacas e `jwt_secret` próprios sozinhos não substituíram a chave ES256 padrão usada por Auth e PostgREST. O provisionamento passou a gerar assinatura exclusiva por clínica. O PostgREST recusou os JWTs cruzados com HTTP 401 antes de executar `admin_context`.
- Em produção, provisionar segredos internos de serviços e roteamento por instalação, conservar chave privada em gerenciador, limitar acesso de operador, revogar em incidente, monitorar expiração e testar rotação. O stack descartável do CLI mantém suas credenciais internas de bootstrap em redes separadas. As credenciais de acesso e administração criadas pela demonstração são exclusivas.
- Para comercialização, aplicar TLS com certificados válidos por domínio, HSTS conforme homologação, proxy com origens explícitas, firewall e política de deny-by-default para banco, administração interna, Storage e serviços de manutenção. Separar acesso de operação e aplicação, filtrar egress, aplicar retenção de logs e monitorar anomalias sem payload sensível. Ensaiar alerta, contenção, revogação, restauração e comunicação de incidente no ambiente de destino.

## Privacidade, arquivos e aceite

- A demonstração usa dados fictícios. A fotografia do simulador é decodificada e analisada no navegador, com assets do modelo vindos da própria origem. Fotos clínicas, STL, moldagens e documentos futuros exigem storage privado, autorização por recurso, validação de tipo/tamanho, análise em quarentena, rastreabilidade, exportação revogável, expiração e descarte controlado. O Storage continua desativado.
- Requisitos históricos recuperados. Confirmar finalidade, base legal, aviso versionado, identidade e direitos de acesso, correção, oposição, exclusão e portabilidade. Definir prazos, purga, eliminação em backups, logs de leitura e consentimento de canal, suboperadores, residência, contratos e responsabilidade por incidentes. Revisar representação de dependentes, recuperação de conta e MFA e validação de contatos antes do uso real. [Pendências históricas](v25/PENDENCIAS-HISTORICAS.md) · [LGPD](LGPD-PENDENCIAS.md)
- Code Review e Security Review independentes permanecem pendentes. A revisão desta rodada é técnica local, com Advisors, lint, dependências e testes reproduzíveis. Homologação jurídica, infraestrutura comercial e operação dos controles seguem critérios obrigatórios de pré-lançamento.
- Referências oficiais consultadas. [Supabase CLI 3.5.0](https://github.com/supabase/cli/releases/tag/v3.5.0) · [Supabase JS 2.120.0](https://github.com/supabase/supabase-js/releases/tag/v2.120.0) · [RLS](https://supabase.com/docs/guides/database/postgres/row-level-security) · [Funções](https://supabase.com/docs/guides/database/functions) · [JWTs](https://supabase.com/docs/guides/auth/jwts) · [MFA](https://supabase.com/docs/guides/auth/auth-mfa)
