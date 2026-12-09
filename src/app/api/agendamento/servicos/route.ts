import { FalhaAgenda } from '@/lib/agendamento/protocolo-api';
import { consultarCatalogo } from '@/lib/agendamento/server/database';
import { bookingResponse } from '@/lib/agendamento/server/http';

export const dynamic = 'force-dynamic';

export function GET(request: Request) {
  return bookingResponse(request, 'catalog', async (config) => {
    if (new URL(request.url).search) throw new FalhaAgenda('requisicao_invalida');
    return consultarCatalogo(config);
  });
}
