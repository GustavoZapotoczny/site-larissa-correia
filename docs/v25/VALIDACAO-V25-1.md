# Evidências técnicas da V25.1

## Base e ambiente

- Código de aplicação `a0fd0eb115665db32753ea1d2c02a0841bf3ee36`, versão congelada pela tag `snapshot/v24-pre-v25`. Os ajustes do checkpoint atingem o runner SQL, o exemplo de configuração e a documentação. A build da aplicação foi verificada em uma cópia da V24 com o lockfile da versão.
- PostgreSQL 17.12 e Supabase CLI 3.5.0 em Docker local. O catálogo e as migrations coincidiram entre a instância integrada e uma instalação limpa. A base histórica teve somente leituras, além da criação e limpeza de bancos descartáveis no mesmo servidor para as suítes SQL.

| Checagem | Resultado | Escopo e reprodução |
| --- | --- | --- |
| `npm run lint` | Aprovado | Inclui a alteração no runner. |
| `npm run build` e `tsc --noEmit` | Aprovado | Cópia da V24 e 48 páginas estáticas geradas. |
| Testes unitários | 11 aprovados | `npm run test:booking:config`, `npm run test:admin:config`, `npm run test:admin:time` e `npm run test:admin:refinement`. O último cobre o helper legado. |
| Bloqueio de produção | Aprovado | Build local com flags de teste. Home, Catálogo e Simulador 200. Login administrativo, rota financeira, API financeira, Copilot e Portal 404. Envio de agendamento 503. |
| Opções do runner SQL | Aprovado | Opção desconhecida, seleção de duas suítes e opção repetida recusadas antes da criação do banco. |
| Agendamento público e integridade | Aprovado | `npm run test:booking:db -- --with-history`. Fixture existente, capacidade, 20 concorrentes, 20 reenvios, idempotência, limites e integridade final. |
| Clínico, documentos, orçamento e financeiro | Aprovado | `npm run test:booking:db -- --finance --with-history`. V15 a V17, com RLS, AAL2, centavos, concorrência, versões, recuperação e imutabilidade. |
| ICON Intelligence | Aprovado | `npm run test:booking:db -- --intelligence --with-history`. Escopo, fontes, centavos, concorrência, orçamento, governança, retenção e histórico. |
| Consistência das migrations e catálogo | Aprovado | `sha256sum -c docs/v25/migrations.sha256`; executar [consulta](catalogo-banco.sql) em cópias locais e comparar JSON ordenado. Contagens e impressões dos registros das 92 tabelas do recorte V24 coincidiram com o checkpoint anterior. |
| Lint SQL e Supabase Advisors | Aprovado com observações | `supabase db lint --schema booking,booking_api --level warning` e `supabase db advisors --type all` na cópia limpa. Zero erros, quatro rotinas sinalizadas pelo lint e zero achados dos Advisors. |
| Dependências e segredos | Aprovado com observações | `npm audit --omit=dev` sem alertas. `npm audit` com sete entradas de baixa severidade na cadeia de lint. Gitleaks varreu 12 commits da base e encontrou zero ocorrências. |
| Revisão independente | Pendente | Foi feita revisão manual e automatizada no ambiente. A revisão dedicada por outra parte segue sem evidência. |
| Homologação técnica integral, humana e comercial | Programada | Módulos, casos e critérios serão executados nos checkpoints correspondentes. [Estado da V25](../../V25-STATE.md) |

Use as evidências anteriores por módulo para planejar a regressão. Alterações posteriores de código, flags, dependências, schema ou ambiente determinam o reteste do trecho afetado. A entrega da V25.1 não inclui os artefatos privados de diagnóstico.
