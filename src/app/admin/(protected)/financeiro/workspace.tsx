import { FinanceWorkspace } from '@/components/admin/Finance';
import { financeResults, initialFinanceQuery, type FinanceSection } from '@/lib/admin/finance';
import { permits } from '@/lib/admin/permissions';
import { authClient, requireAdmin } from '@/lib/admin/session';

export async function FinancePage({ section }: { section: FinanceSection }) {
  const access = await requireAdmin(section === 'receivable' ? undefined : 'finance.read');
  if (section === 'receivable' && !permits(access.profile, 'finance.read')) await requireAdmin('finance.receivables');
  const db = authClient(access.config, access.token);
  const query = initialFinanceQuery(section);
  const [initial, options] = await Promise.all([
    db.rpc('admin_finance_query', { p_data: query }),
    db.rpc('admin_finance_query', { p_data: { op: 'options' } }),
  ]);
  return <FinanceWorkspace section={section} profile={access.profile}
    initial={financeResults[query.op].safeParse(initial.data).data ?? null}
    initialItems={financeResults.options.safeParse(options.data).data ?? []}/>;
}
