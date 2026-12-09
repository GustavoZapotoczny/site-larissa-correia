# Arquitetura da Reception Pro

O site e o painel usam a origem integrada e o PostgreSQL local. A reserva continua em `booking.appointments`. A remarcação mantém a identidade lógica `lineage_id` da Agenda Pro e o protocolo público da V12. A Central de Solicitações lê as versões atuais da mesma entidade e envia confirmação, remarcação e cancelamento pelo contrato existente.

`booking.reception_journeys` guarda até uma jornada por versão concreta de atendimento. A chave estrangeira preserva a ligação com o contato, o profissional, a data e a reserva. Uma vez registrada a chegada, a guarda de transição impede mudar silenciosamente a reserva pela agenda. `booking.waiting_list` registra preferências administrativas vinculadas ao contato V12, serviço e eventual reserva.

As três páginas novas compartilham o diálogo nativo, o controlador de gravação recuperável e a estratégia de leitura da Agenda Pro. A consulta usa oito segundos em abas visíveis e prazo de cinco segundos. Foco e visibilidade revalidam quando necessário e cancelam uma leitura antiga. Um relógio visual usa amostra do banco e tempo monotônico do navegador enquanto a pessoa aguarda. O banco grava os horários oficiais.

Um índice parcial restringe atendimentos efetivos simultâneos por recurso, que tem capacidade unitária no banco atual. Profissionais diferentes podem atender em paralelo. O esquema permite estender a jornada no futuro sem modificar a reserva publicada.

[Contratos](ADMIN-RECEPTION-API.md) · [Estados](ADMIN-RECEPTION-STATES.md)
