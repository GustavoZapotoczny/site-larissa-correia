import { execFileSync } from 'node:child_process';
import { renameSync, rmSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const cli = fileURLToPath(new URL('../node_modules/supabase/dist/supabase.js', import.meta.url));
const target = fileURLToPath(new URL('../src/lib/agendamento/server/database.types.ts', import.meta.url));
const raw = execFileSync(process.execPath, [cli, 'gen', 'types', '--lang', 'typescript', '--schema', 'booking,booking_api'], {
  encoding: 'utf8',
});
if (!raw.includes('export type Database') || !raw.includes('booking_api')) {
  throw new Error('O CLI não retornou os tipos do banco local.');
}
const clean = raw.trim() + '\n';
const check = target + '.' + process.pid + '.tmp';
try {
  writeFileSync(check, '// Gerado pelo Supabase CLI com npm run booking:types.\n' + clean.replace(/[ \t]+$/gm, ''), { flag: 'wx' });
  renameSync(check, target);
} finally {
  rmSync(check, { force: true });
}
