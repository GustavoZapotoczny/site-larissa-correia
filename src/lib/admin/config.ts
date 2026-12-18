import 'server-only';
import { privateOperationsConfig } from './private-operations.ts';
import { homologationDatabase, remotePreview } from './remote-preview.ts';

export function localOrigin(value: string | undefined) {
  if (!value) return null;
  try {
    const url = new URL(value);
    if (['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname) && ['http:', 'https:'].includes(url.protocol)
      && Number(url.port) >= 1024 && url.pathname === '/' && !url.search && !url.hash && !url.username && !url.password) {
      return url.origin;
    }
  } catch {
    return null;
  }
  return null;
}

export function adminConfig() {
  const publishable = process.env.SUPABASE_PUBLISHABLE_KEY;
  if (!publishable || !/^sb_publishable_[\w-]{16,150}$/.test(publishable)) return null;
  const privateOperations = privateOperationsConfig();
  if (privateOperations) return { origin: privateOperations.origin, host: privateOperations.host,
    url: privateOperations.url, publishable, secure: true, remote: null, privateOperations };
  const remote = remotePreview();
  if (remote) return { origin: remote.origin, host: remote.host, url: homologationDatabase, publishable, secure: true, remote, privateOperations: null };
  if (process.env.NODE_ENV !== 'development' || process.env.APP_ENV !== 'test' || process.env.ADMIN_TEST_ENABLED !== 'true') return null;
  const origin = localOrigin(process.env.NEXT_PUBLIC_SITE_URL);
  const url = localOrigin(process.env.SUPABASE_URL);
  if (!origin || !url) return null;
  return { origin, host: new URL(origin).host, url, publishable, secure: origin.startsWith('https:'), remote: null, privateOperations: null };
}

export type AdminConfig = NonNullable<ReturnType<typeof adminConfig>>;
