import { readFileSync, unlinkSync } from 'node:fs';
import { assertFixturesOnly, localSupabase, removeAccount } from './admin-local-fixtures.mjs';

if (!process.argv[2]) throw new Error('Informe o arquivo privado da conta local.');
const file = process.argv[2];
const { id } = JSON.parse(readFileSync(file, 'utf8'));
const supabase = localSupabase();
assertFixturesOnly(id);
await removeAccount(supabase, { id });
unlinkSync(file);
console.log('Conta de teste removida. O histórico de auditoria foi preservado.');
