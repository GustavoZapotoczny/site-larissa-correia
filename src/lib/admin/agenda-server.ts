import 'server-only';
import { randomUUID } from 'node:crypto';
import type { PostgrestError } from '@supabase/supabase-js';
import { adminError, adminJson } from './http';

const agendaErrors: Record<string, [number, string]> = {
  '42501': [403, 'Você não tem permissão para esta operação da agenda.'],
  BK001: [503, 'A configuração da Agenda Pro está indisponível. Informe a referência ao suporte.'],
  BK002: [409, 'O serviço está indisponível, incompatível com o profissional ou teve sua duração alterada.'],
  BK003: [409, 'Já existe uma consulta no período reservado. Escolha outro horário.'],
  BK004: [409, 'Esta tentativa já foi usada com outros dados. Revise a operação.'],
  BK005: [400, 'Confira a data, o horário e o intervalo informados.'],
  BK006: [422, 'Informe nome completo e telefone fictícios válidos.'],
  BK008: [409, 'O estado atual ou o horário informado não permite esta operação.'],
  BK009: [404, 'O registro não está disponível.'],
  BK010: [409, 'Este atendimento foi atualizado por outro usuário. Confira as informações atuais antes de continuar.'],
  BK011: [409, 'Esta consulta já foi cancelada.'],
  BK012: [409, 'O horário está bloqueado. Escolha outro período.'],
  BK013: [409, 'O período está fora da jornada ou cruza uma pausa.'],
  BK014: [422, 'Há muitos registros neste período. Escolha um profissional ou um intervalo menor.'],
  BK016: [409, 'O profissional está indisponível.'],
  BK017: [409, 'Escolha o horário atual ou um horário futuro na grade da jornada.'],
  BK018: [409, 'A tentativa anterior foi encerrada durante a verificação. Inicie uma nova operação se necessário.'],
  BK019: [409, 'A jornada já começou. Confira a Recepção antes de alterar o agendamento.'],
  BK020: [409, 'O profissional já está em atendimento. Conclua o atendimento em andamento primeiro.'],
  BK021: [409, 'Há mais de um contato com o mesmo nome e telefone. Confira os dados antes de prosseguir.'],
  BK022: [409, 'Já existe uma entrada ativa para este contato com as mesmas preferências.'],
  BK023: [409, 'A nova jornada deixaria consultas existentes sem cobertura. Mantenha esses períodos ou remarque as consultas primeiro.'],
  '23P01': [409, 'Já existe uma ocupação neste período.'],
};

export function agendaResponse(data: unknown, error: PostgrestError | null, context?: { operation: string; remote: boolean }) {
  if (!error) return adminJson(data);
  if (error.code === 'BK010' && error.message === 'stale_hours') {
    return adminJson({ codigo: error.code, mensagem: 'A jornada foi atualizada. Recarregue os horários antes de salvar.' }, 409);
  }
  const mapped = agendaErrors[error.code];
  if (context && (!mapped || mapped[0] >= 500)) {
    const reference = randomUUID();
    const code = /^(?:[A-Z0-9]{5}|PGRST\d{3})$/.test(error.code) ? error.code : undefined;
    const cause = error.code !== 'BK001' ? 'falha_rpc' : error.message === 'booking_closed'
      ? 'trava_de_agendamento' : 'clinica_de_teste_indisponivel';
    console.warn('admin.agenda', { operation: context.operation, environment: context.remote ? 'preview' : 'local', code, cause, reference });
    const message = mapped?.[1] ?? 'Não foi possível concluir a comunicação com a Agenda Pro.';
    return adminJson({ codigo: code, mensagem: `${message} Referência ${reference}.` }, 503);
  }
  return mapped ? adminJson({ codigo: error.code, mensagem: mapped[1] }, mapped[0])
    : adminError(503, 'A agenda está indisponível. Confira a conexão e tente novamente.');
}
