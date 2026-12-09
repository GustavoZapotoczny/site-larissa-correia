\pset footer off
\set ON_ERROR_STOP on
begin read only;
\echo Banco local de teste, janela da execução e preservação das consultas anteriores
select current_database() as banco, test_environment, :'inicio'::timestamptz at time zone 'America/Sao_Paulo' as inicio_brt
from booking.clinic_settings;
select count(*) filter (where created_at < :'inicio'::timestamptz) as anteriores,
       count(*) filter (where created_at >= :'inicio'::timestamptz) as adicionadas_localmente, count(*) as total
from booking.appointments;

\echo Agendamento público: versões persistidas e protocolo preservado em cada linhagem fictícia
with c as (
  select a.*, case when p.full_name like 'Pessoa Fictícia Jornada %' then 'Reception Pro'
    when p.full_name like 'Pessoa Fictícia Solicitação %' then 'Central de Solicitações'
    when p.full_name ~ '^Pessoa Fictícia (Primeira|Segunda|Contato) ' then 'Integração pública'
    else 'Demais suítes' end as suite
  from booking.appointments a join booking.patients p on p.id=a.patient_id
  join booking.appointments root on root.id=a.lineage_id
  where root.source='web-teste' and root.created_at>=:'inicio'::timestamptz
)
select suite, count(distinct lineage_id) as linhagens, count(*) as registros,
       count(*) filter (where status::text='remarcado') as versoes_anteriores,
       count(*) filter (where status::text='cancelado') as cancelamentos,
       count(*) filter (where status::text='confirmado') as confirmados,
       count(*) filter (where nullif(protocol,'') is null) as sem_protocolo
from c group by suite order by suite;

\echo Jornada: marcos persistidos e auditoria de operações da janela
select count(*) as chegadas, count(started_at) as inicios,
       count(finished_at) as conclusoes, count(left_at) as saidas,
       count(*) filter (where started_at<arrived_at or finished_at<started_at or left_at<arrived_at) as marcos_fora_de_ordem
from booking.reception_journeys where arrived_at>=:'inicio'::timestamptz;
select action, agenda_details->>'operacao' as operacao, count(*)
from booking.audit_logs
where created_at>=:'inicio'::timestamptz and action in ('reception.journey','waiting.change') and outcome='permitido'
group by 1,2 order by 1,2;

\echo Lista de espera: preferências, estado do encaixe e consulta vinculada
select w.status, count(*) as entradas, count(*) filter(where w.priority=1) as prioridade_revista,
       count(a.id) as consultas_vinculadas,
       count(*) filter(where a.id is not null and a.status::text='confirmado') as consultas_confirmadas,
       count(*) filter(where w.close_reason is not null) as com_motivo
from booking.waiting_list w left join booking.appointments a on a.id=w.appointment_id
where w.created_at>=:'inicio'::timestamptz group by 1 order by 1;
select count(*) as encaixes, count(*) filter (where
  exists(select 1 from booking.audit_logs al where al.subject_id=w.id and al.action='waiting.change'
    and al.agenda_details->>'operacao'='wait-match' and al.outcome='permitido')) as com_auditoria_de_encaixe
from booking.waiting_list w where w.created_at>=:'inicio'::timestamptz and w.status='encaixado';

\echo Agenda Pro: referências estáveis, durações e remarcações reais via arraste
with a as (
  select a.lineage_id, min(a.created_at) as criacao, count(*) as versoes,
    count(*) filter (where extract(epoch from (a.ends_at-a.starts_at))=5400) as duracao_90
  from booking.appointments a join booking.patients p on a.patient_id=p.id
  join booking.appointments root on a.lineage_id=root.id
  where root.created_at>=:'inicio'::timestamptz and p.full_name like 'Pessoa Fictícia %'
  group by a.lineage_id
)
select count(*) filter (where duracao_90>=1) as consultas_com_duracao_90,
       count(*) filter (where versoes>=11 and duracao_90=versoes) as linhagens_90_min_11_ou_mais_versoes
from a;
select count(*), count(*) filter(where agenda_details->>'via'='arraste') as gravados_via_arraste
from booking.audit_logs where created_at>=:'inicio'::timestamptz and action='agenda.reschedule' and outcome='permitido';
select count(*) as criados, count(*) filter(where not active) as liberados
from booking.schedule_blocks where created_at>=:'inicio'::timestamptz;

\echo RLS, grants de leitura direta e onze migrations aplicadas
select tablename,rowsecurity,has_table_privilege('anon','booking.'||tablename,'select') as anon_le,
  has_table_privilege('authenticated','booking.'||tablename,'select') as autenticado_le
from pg_tables where schemaname='booking'
  and tablename in ('appointments','reception_journeys','waiting_list','audit_logs','admin_users','admin_agenda_commands')
order by tablename;
select version from supabase_migrations.schema_migrations order by version;
rollback;
