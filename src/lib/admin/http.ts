import 'server-only';
import { z } from 'zod';

const headers = { 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff' };

export function adminJson(data: unknown, status = 200) {
  return Response.json(data, { status, headers });
}

export function adminError(status: number, mensagem: string) {
  return adminJson({ mensagem }, status);
}

export async function readAdminBody<T extends z.ZodTypeAny>(request: Request, schema: T, limit = 4096): Promise<z.output<T> | null> {
  if (request.headers.get('content-type')?.split(';')[0].trim() !== 'application/json'
    || !request.body || Number(request.headers.get('content-length')) > limit) return null;
  const reader = request.body.getReader();
  const decoder = new TextDecoder('utf-8', { fatal: true });
  let bytes = 0;
  let content = '';
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      bytes += value.byteLength;
      if (bytes > limit) {
        void reader.cancel().catch(() => {});
        return null;
      }
      content += decoder.decode(value, { stream: true });
    }
    const result = schema.safeParse(JSON.parse(content + decoder.decode()));
    return result.success ? result.data : null;
  } catch {
    return null;
  } finally {
    reader.releaseLock();
  }
}
