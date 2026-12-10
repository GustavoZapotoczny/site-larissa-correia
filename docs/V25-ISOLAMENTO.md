# V25.2 — Isolamento entre clínicas

## Arquitetura proposta

Adotar uma base de código, um artefato versionado e uma instalação por clínica, com domínio, processo, autenticação, banco, credenciais, armazenamento futuro e backups segregados. A aplicação atual assume uma única linha de configuração clínica por banco. Instâncias independentes aproveitam as RPCs e os escopos de papéis existentes. A migração para um banco multi-tenant exigiria revisar cada entidade, chave, histórico, RPC privilegiada, arquivo e tarefa, além de provar o escopo de ponta a ponta.

| Dimensão | Instâncias independentes | Banco multi-tenant |
| --- | --- | --- |
| Segurança | Chaves e sessões com autoridades distintas. Incidente de uma instância tem alcance menor se rede, operadores, backups e monitoramento também forem segregados. | Menos instâncias, com a segurança dependente de escopo obrigatório em todas as leituras, mutações, arquivos e funções privilegiadas. |
| Compatibilidade e provisionamento | Compatível com o modelo atual. Automatizar migrations, contas iniciais, domínio, marca e verificações por cliente. | Reestruturação de schema, FKs, chaves compostas, Auth, filas e permissões. Testar isolamento antes de migrar qualquer dado. |
| Escala e atualização | Recursos e janelas de mudança por cliente. O custo operacional cresce com a frota e demanda automação de versões e rollback. | Recursos compartilhados reduzem o custo marginal de infraestrutura, com risco de contenção entre clientes e impacto de atualização global. |
| Backup, restauração e portabilidade | Backup por clínica e restauração isolável. Histórico, chaves e anexos precisam de gestão própria. Facilita exportação e revogação no encerramento. | Exportação e restauração seletiva exigem recompor um tenant e seus vínculos sem impactar outros clientes. Encerramento exige purga seletiva com prova de escopo. |
| Marca, domínio e encerramento | Associar domínio, artefato de marca e regras de retenção à instalação. Planejar exportação autorizada, revogar sessões e domínios, conservar ou purgar conforme contrato. | Requer resolução segura de tenant por domínio e marca, escopo de caches e sessões, e verificação de desligamento sem afetar a plataforma comum. |

### Custos preliminares

Modelo de orçamento, com valores hipotéticos em reais por mês. Para uma instalação independente, usar como exemplo app R$ 60 + banco/Auth R$ 120 + backup R$ 25 + monitoramento R$ 25 + uma hora de suporte R$ 120 = R$ 350 por clínica. Para dez clínicas em um ambiente multi-tenant hipotético, R$ 360 de infraestrutura comum / 10 + R$ 120 de suporte individual = R$ 156 por clínica, sem amortizar o custo da reestruturação, da revisão de segurança e da recuperação seletiva. Arquivos, comunicações, IA externa, volume, trânsito, impostos e licenças seguem sem cotação. Nenhum preço foi confirmado ou contratado. O teste local usou apenas recursos existentes.

## Demonstração local

A e B usam dois Postgres, dois Supabase Auth, dois gateways, duas redes Docker, duas origens de navegador, chaves de API e de assinatura ES256 próprias, contas distintas e senha PostgreSQL de operador exclusiva. Os processos Next rodam em diretórios separados com o mesmo código. Os registros alvos têm chaves coincidentes e marcadores diferentes. Cada lado também tem um paciente exclusivo. As fixtures e comandos são reproduzíveis localmente. [Provisionamento](V25-PROVISIONAMENTO.md) · [Massa sintética](../scripts/clinic-security-fixture.sql) · [Teste de isolamento](../scripts/test-clinic-isolation.mjs)

### Matriz e critérios

| Superfície | Controle e observação procurada |
| --- | --- |
| Administração, Agenda e Recepção | Credenciais e cookies cruzados negados. Leituras da agenda e da recepção localizadas pelo dia e pelo marcador. |
| Pacientes e prontuários | UUID igual devolve apenas o registro do banco selecionado. Referência exclusiva ausente e Financeiro ou dentista fora do escopo recusados. |
| Documentos e orçamentos | Mesmo UUID retorna documento local, PDF com cache privado e orçamento pelo marcador local. |
| Financeiro e Controladoria | Título e classificação identificáveis por origem. Bloqueio para papel sem concessão financeira. |
| Estoque e Laboratório | Mesmo UUID retorna apenas o material e ordem da clínica autorizada. |
| CRM e BI | CRM localizado por marcador. Indicadores financeiros e valores distintos. CSV local neutraliza texto com prefixo de fórmula. |
| Portal do Paciente | AAL2 separado, sessão cruzada e origem incorreta recusadas, PDF do vínculo local e mensagem escrita só na base autorizada. |
| ICON Intelligence | Leitura e histórico seguem concessões e fontes locais. Concessão de planejamento legada recusada. |
| Logs, cache, arquivos e rede | Logs Next sem marcadores ou credenciais de fixture, cache privado, processamento local no simulador e publicação Docker da demonstração em loopback. |
| Configuração equivocada | A aplicação recusa as credenciais trocadas ou o conjunto completo de configuração da clínica vizinha antes de abrir o servidor. |

Todas as linhas da matriz passaram no escopo local. O Chromium confirmou a separação dos cookies por hostname no mesmo contexto e não enviou a fotografia sintética à rede. O perímetro comercial, operação de serviços, migração de clientes, backup restaurado, ciclo de chaves e resposta a incidentes exigem avaliação no ambiente de destino. A disponibilidade de infraestrutura de arquivos privados permanece pendente. [Segurança e privacidade](V25-SECURITY.md) · [Resultados](V25-2-RELATORIO.md)
