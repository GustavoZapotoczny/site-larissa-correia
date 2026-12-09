type Tokens = { access_token: string; refresh_token: string };
type Revoke = (token: string) => Promise<{ error: { code?: string } | null }>;

export async function revokeAdminSession(tokens: Tokens, revoke: Revoke) {
  if (!tokens.access_token) return tokens.refresh_token ? 'local' : 'encerrada';
  try {
    const { error } = await revoke(tokens.access_token);
    if (!error) return 'revogada';
    if (error.code === 'session_not_found' || error.code === 'session_expired') return 'encerrada';
  } catch {
    return 'local';
  }
  return 'local';
}
