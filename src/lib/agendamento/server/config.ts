import 'server-only';
import { z } from 'zod';
import { adminConfig } from '../../admin/config.ts';

export type TestBookingConfig = {
  supabaseUrl: string;
  supabaseKey: string;
  origin: string;
  hmacSecret: string;
  remoteClinic?: string;
};

type BookingMode =
  | { kind: 'teste'; config: TestBookingConfig }
  | { kind: 'demonstracao' }
  | { kind: 'indisponivel'; reason: 'fechada' | 'configuracao' };

const localAddress = z.string().url().refine((value) => {
  try {
    const url = new URL(value);
    return ['http:', 'https:'].includes(url.protocol) && ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)
      && !!url.port && Number(url.port) >= 1024 && url.pathname === '/' && !url.search && !url.hash && !url.username && !url.password;
  } catch {
    return false;
  }
}).transform((value) => new URL(value).origin);

function localServiceRole(value: string) {
  try {
    const segments = value.split('.');
    if (segments.length !== 3 || segments.some((segment) => !/^[a-zA-Z0-9_-]+$/.test(segment))) return false;
    const claims = JSON.parse(Buffer.from(segments[1], 'base64url').toString('utf8'));
    return claims?.role === 'service_role' && claims?.iss === 'supabase-demo';
  } catch {
    return false;
  }
}

const testConfig = z.object({
  supabaseUrl: localAddress,
  origin: localAddress,
  secretKey: z.string().max(512).regex(/^sb_secret_[a-zA-Z0-9_-]{16,}$/).optional(),
  legacyKey: z.string().max(2048).refine(localServiceRole).optional(),
  publishableKey: z.string().max(512).regex(/^sb_publishable_[a-zA-Z0-9_-]{16,}$/).optional(),
  hmacSecret: z.string().regex(/^[0-9a-f]{64}$/i),
}).refine(({ secretKey, legacyKey }) => !!secretKey !== !!legacyKey);

export function bookingMode(): BookingMode {
  const admin = adminConfig();
  if (admin?.remote && process.env.BOOKING_TEST_ENABLED === 'true' && process.env.BOOKING_DEMO_ENABLED === 'false') {
    const supabaseKey = process.env.SUPABASE_SECRET_KEY;
    const hmacSecret = process.env.BOOKING_HMAC_SECRET;
    if (supabaseKey && /^sb_secret_[\w-]{16,480}$/.test(supabaseKey)
      && !process.env.SUPABASE_SERVICE_ROLE_KEY && hmacSecret && /^[0-9a-f]{64}$/i.test(hmacSecret)) {
      return { kind: 'teste', config: { supabaseUrl: admin.url, origin: admin.origin, supabaseKey, hmacSecret, remoteClinic: admin.remote.clinic } };
    }
    return { kind: 'indisponivel', reason: 'configuracao' };
  }
  if (process.env.NODE_ENV !== 'development' || process.env.APP_ENV === 'production') {
    return { kind: 'indisponivel', reason: 'fechada' };
  }
  const test = process.env.BOOKING_TEST_ENABLED;
  const demo = process.env.BOOKING_DEMO_ENABLED;
  if ([test, demo].some((value) => value !== undefined && value !== 'true' && value !== 'false')) {
    return { kind: 'indisponivel', reason: 'configuracao' };
  }
  if (test === 'true') {
    if (demo === 'true' || process.env.APP_ENV !== 'test') return { kind: 'indisponivel', reason: 'configuracao' };
    const result = testConfig.safeParse({
      supabaseUrl: process.env.SUPABASE_URL,
      origin: process.env.NEXT_PUBLIC_SITE_URL,
      secretKey: process.env.SUPABASE_SECRET_KEY || undefined,
      legacyKey: process.env.SUPABASE_SERVICE_ROLE_KEY || undefined,
      publishableKey: process.env.SUPABASE_PUBLISHABLE_KEY || undefined,
      hmacSecret: process.env.BOOKING_HMAC_SECRET,
    });
    const key = result.success && (result.data.secretKey ?? result.data.legacyKey);
    if (!result.success || !key) return { kind: 'indisponivel', reason: 'configuracao' };
    return { kind: 'teste', config: {
      supabaseUrl: result.data.supabaseUrl, supabaseKey: key, origin: result.data.origin,
      hmacSecret: result.data.hmacSecret,
    } };
  }
  return demo === 'true' && process.env.APP_ENV === 'development'
    ? { kind: 'demonstracao' }
    : { kind: 'indisponivel', reason: 'fechada' };
}

export function isPreviewContact(contact: { nome: string; telefone: string; email: string }) {
  const id = /^paciente-([1-9]\d{2,5})@example\.invalid$/.exec(contact.email)?.[1];
  return contact.nome === 'Paciente Fictício' && !!id && contact.telefone === '10' + id.padStart(8, '0');
}
