type RequestIntent = 'read' | 'write';

let renewal: Promise<Response> | undefined;

function renewSession() {
  renewal ??= fetch('/api/admin/session/refresh', {
    method: 'POST', cache: 'no-store', signal: AbortSignal.timeout(8000),
  }).finally(() => { renewal = undefined; });
  return renewal;
}

export const adminSessionExpired = 'icon-admin-session-expired';

export async function adminFetch(path: string, options: RequestInit, intent: RequestIntent, timeout = 10000) {
  const send = () => {
    const deadline = AbortSignal.timeout(timeout);
    const signal = options.signal ? AbortSignal.any([options.signal,deadline]) : deadline;
    return fetch(path, { ...options, signal, cache: 'no-store' });
  };
  const response = await send();
  if (response.status !== 401 || options.signal?.aborted) return response;

  const renewed = await renewSession().catch(() => null);
  if (options.signal?.aborted) return response;
  if (renewed?.ok) {
    if (intent === 'write') {
      return Response.json({ mensagem: 'Sessão renovada. Revise os dados e confirme a operação novamente.' }, { status: 401 });
    }
    const retried = await send();
    if (retried.status === 401) window.dispatchEvent(new Event(adminSessionExpired));
    return retried;
  }
  if (renewed?.status === 401) {
    window.dispatchEvent(new Event(adminSessionExpired));
    return response;
  }
  return Response.json({ mensagem: 'Não foi possível renovar a sessão agora. Tente novamente.' },
    { status: intent === 'write' ? 401 : 503 });
}

export function adminPost(path: string, body: unknown, intent: RequestIntent, signal?: AbortSignal) {
  return adminFetch(path, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal,
  }, intent);
}

export function adminAction(path: string, body: unknown, reads = ['read'], signal?: AbortSignal) {
  const action = body && typeof body === 'object' && 'action' in body ? body.action : null;
  return adminPost(path, body, typeof action === 'string' && reads.includes(action) ? 'read' : 'write', signal);
}
