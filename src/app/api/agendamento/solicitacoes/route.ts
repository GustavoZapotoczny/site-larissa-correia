import { FalhaAgenda } from '@/lib/agendamento/protocolo-api';
import { registrarSolicitacao } from '@/lib/agendamento/server/database';
import { bookingResponse, lerSolicitacao } from '@/lib/agendamento/server/http';
import { isPreviewContact } from '@/lib/agendamento/server/config';

export const dynamic = 'force-dynamic';

export function POST(request: Request) {
  return bookingResponse(request, 'requests', async (config) => {
    if (new URL(request.url).search) throw new FalhaAgenda('requisicao_invalida');
    const { key, payload } = await lerSolicitacao(request);
    if (config.remoteClinic && !isPreviewContact(payload.contato)) throw new FalhaAgenda('contato_invalido');
    return registrarSolicitacao(config, payload, key);
  });
}
