import { diaSchema, FalhaAgenda, mesSchema, slugSchema } from '@/lib/agendamento/protocolo-api';
import { consultarDisponibilidade } from '@/lib/agendamento/server/database';
import { bookingResponse } from '@/lib/agendamento/server/http';

export const dynamic = 'force-dynamic';

export function GET(request: Request) {
  return bookingResponse(request, 'availability', async (config) => {
    const query = new URL(request.url).searchParams;
    const service = slugSchema.safeParse(request.headers.get('x-booking-service'));
    if (query.size !== 1 || !service.success) throw new FalhaAgenda('requisicao_invalida');
    if (query.has('mes')) {
      const month = mesSchema.safeParse(query.get('mes'));
      if (!month.success) throw new FalhaAgenda('data_invalida');
      return consultarDisponibilidade(config, service.data, { mes: month.data });
    }
    const date = diaSchema.safeParse(query.get('data'));
    if (!date.success) throw new FalhaAgenda('data_invalida');
    return consultarDisponibilidade(config, service.data, { data: date.data });
  });
}
