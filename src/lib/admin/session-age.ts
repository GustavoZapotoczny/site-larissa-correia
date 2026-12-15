export const adminMfaSessionSeconds = 3600;

/** Use only after the Auth service has validated or returned this token. */
export function remainingMfaSession(token: string, now = Math.floor(Date.now() / 1000)): number | null {
  try {
    const claims: { aal?: string; amr?: { method?: string; timestamp?: number }[] } =
      JSON.parse(Buffer.from(token.split('.')[1], 'base64url').toString('utf8'));
    if (claims.aal !== 'aal2' || !Array.isArray(claims.amr)) return null;
    const timestamps = claims.amr.flatMap((entry) => {
      const time = entry?.timestamp;
      return entry && ['totp', 'mfa/totp'].includes(entry.method ?? '') && typeof time === 'number'
        && Number.isSafeInteger(time) && time <= now + 5 && time > 0 ? [time] : [];
    });
    return timestamps.length ? Math.max(0, Math.min(adminMfaSessionSeconds,
      Math.max(...timestamps) + adminMfaSessionSeconds - now)) : null;
  } catch {
    return null;
  }
}
