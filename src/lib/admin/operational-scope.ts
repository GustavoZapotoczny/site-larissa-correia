import 'server-only';
import { createHash } from 'node:crypto';

export function operationalScope(userId: string) {
  return createHash('sha256').update('icon-agenda:' + userId).digest('hex').slice(0, 24);
}
