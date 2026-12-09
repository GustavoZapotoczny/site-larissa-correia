import { FalhaAgenda } from '@/lib/agendamento/protocolo-api';
import { registrarSolicitacao } from '@/lib/agendamento/server/database';
import { bookingResponse, lerSolicitacao } from '@/lib/agendamento/server/http';

export const dynamic = 'force-dynamic';

export function POST(request: Request) {
  return bookingResponse(request, 'requests', async (config) => {
    if (new URL(request.url).search) throw new FalhaAgenda('requisicao_invalida');
    const { key, payload } = await lerSolicitacao(request);
    return registrarSolicitacao(config, payload, key);
  });
}
