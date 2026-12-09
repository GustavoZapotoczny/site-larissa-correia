import 'server-only';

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
  if (process.env.NODE_ENV !== 'development' || process.env.APP_ENV !== 'test' || process.env.ADMIN_TEST_ENABLED !== 'true') return null;
  const origin = localOrigin(process.env.NEXT_PUBLIC_SITE_URL);
  const url = localOrigin(process.env.SUPABASE_URL);
  const publishable = process.env.SUPABASE_PUBLISHABLE_KEY;
  if (!origin || !url || !publishable || !/^sb_publishable_[\w-]{16,150}$/.test(publishable)) return null;
  return { origin, host: new URL(origin).host, url, publishable, secure: origin.startsWith('https:') };
}

export type AdminConfig = NonNullable<ReturnType<typeof adminConfig>>;
