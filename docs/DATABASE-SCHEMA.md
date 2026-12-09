# Esquema relacional do agendamento

`booking` contém a agenda privada. `booking_api` contém quatro RPCs restritas ao backend. A API Next.js valida a sessão de teste, a origem e os parâmetros. Somente o servidor chama as RPCs. O navegador recebe horários agregados e seu próprio recibo.

```mermaid
erDiagram
  PROFESSIONALS ||--o{ PROFESSIONAL_SERVICES : agenda
  SERVICES ||--o{ PROFESSIONAL_SERVICES : habilita
  PROFESSIONALS ||--o{ WORKING_HOURS : atende
  PROFESSIONALS o|--o{ SCHEDULE_BLOCKS : bloqueia
  PROFESSIONALS ||--o{ APPOINTMENTS : ocupa
  SERVICES ||--o{ APPOINTMENTS : define
  PATIENTS ||--o{ APPOINTMENTS : solicita
  APPOINTMENTS ||--o{ APPOINTMENT_EVENTS : registra
  APPOINTMENTS o|--o| APPOINTMENTS : substitui
  APPOINTMENTS ||--o| IDEMPOTENCY_KEYS : recupera
  AUTH_USERS ||--o| ADMIN_USERS : autoriza
  PROFESSIONALS o|--o{ ADMIN_USERS : delimita
```

`clinic_settings` é singleton. `rate_limits` e `audit_logs` usam chaves ou referências dissociadas de contatos.

| Tabela | Dados e decisões |
| --- | --- |
| `clinic_settings` | Nome institucional de teste, fuso, habilitação, marcador de base fictícia, antecedência, horizonte, grade de minutos, ocupação de pendentes, versão do aviso e parâmetros de retenção. |
| `professionals`, `services`, `professional_services` | Profissionais e recursos identificados por UUID. Cada serviço tem slug, nome, duração, intervalos, habilitação e associação editorial opcional. A relação é muitos-para-muitos. |
| `working_hours` | Dia da semana, faixa de horários local e vigência por `daterange`. Várias janelas permitem pausas. |
| `schedule_blocks` | Feriado, folga, férias e indisponibilidade. Profissional nulo indica bloqueio geral. Faixa `tstzrange` calculada. |
| `patients` | Nome, telefone brasileiro em E.164, e-mail opcional e marca de anonimização. Telefone não identifica unicamente um contato. Sem prontuário ou CPF. |
| `appointments` | Referências ao paciente, profissional e serviço, instantes `timestamptz`, ocupação `tstzrange`, estado, protocolo de teste, origem, aviso e vínculo de remarcação. |
| `appointment_events` | Evento inicial e transições, estado anterior/novo, responsável quando autenticado e data. |
| `admin_users` | Vínculo a `auth.users`, status ativo, papel, permissões e escopo opcional do profissional. |
| `audit_logs` | Ação, autor, referência do objeto e instante. Identificadores de auditoria continuam restritos e podem permitir correlação. |
| `idempotency_keys` | HMAC da chave aleatória e do conteúdo normalizado, referência ao pedido e expiração. |
| `rate_limits` | Contador por finalidade, identificador HMAC da origem de testes e minuto. |

A agenda usa `America/Sao_Paulo`. Instantes são interpretados como UTC no transporte. `[início, fim)` permite contiguidade. A exclusão GiST impede sobreposição por profissional nos estados ativos. Índices adicionais acompanham a busca por jornada, bloqueios, data, estado, contato, serviço, eventos e expiração.

As chaves estrangeiras usam `ON DELETE RESTRICT`. O caminho preparado para pedidos de titulares remove os identificadores diretos do contato e as chaves de idempotência associadas após o encerramento dos pedidos. O histórico referencial permanece e ainda é restrito. A futura política jurídica deve determinar se dados residuais exigem anonimização adicional ou eliminação.

## Migrations

1. `20261202000100_booking_schema.sql` cria schemas, tabelas, tipos, constraints, índices e RLS.
2. `20261202000200_booking_operations.sql` cria as funções de catálogo, disponibilidade, registro e rate limiting, além dos bloqueios e gatilhos de integridade.
3. `20261202000300_booking_administration.sql` prepara autorização, transições, remarcação, bloqueios, auditoria, anonimização e purga interna.

Os tipos TypeScript são gerados pelo CLI a partir dos schemas `booking` e `booking_api`. A configuração padrão da clínica permanece fechada. Os valores para teste vêm de `supabase/seed.sql`.

## Integração administrativa V13.4

As migrations 20261204172202 e 20261204173215 adicionam ID lógico à cadeia de agendamento, idempotência privada, detalhes de auditoria e funções autorizadas. As cinco migrations anteriores mantêm seus hashes. A segunda migration ajusta o vínculo da operação com a auditoria. Veja [arquitetura](ADMIN-AGENDA-ARCHITECTURE.md).


## Atualização V13.5

A V13.5 acrescenta `booking.reception_journeys` e `booking.waiting_list`, além de categorias na auditoria e operações no recibo administrativo. Consulte [arquitetura](ADMIN-RECEPTION-ARCHITECTURE.md).
