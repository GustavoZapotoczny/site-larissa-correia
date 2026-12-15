import { FinanceWorkspace } from '@/components/admin/Finance';
import { financeResults, initialFinanceQuery, type FinanceSection } from '@/lib/admin/finance';
import { permits } from '@/lib/admin/permissions';
import { authClient, requireAdmin } from '@/lib/admin/session';

export async function FinancePage({ section, budgetSearch = '' }: { section: FinanceSection; budgetSearch?: string }) {
  const access = await requireAdmin(section === 'receivable' ? undefined : 'finance.read');
  if (section === 'receivable' && !permits(access.profile, 'finance.read')) await requireAdmin('finance.receivables');
  if (section === 'catalog') await requireAdmin('finance.manage');
  const db = authClient(access.config, access.token);
  const query = section === 'catalog' ? null : initialFinanceQuery(section);
  const [initial, options, budgets] = await Promise.all([
    query && db.rpc('admin_finance_query', { p_data: query }),
    db.rpc('admin_finance_query', { p_data: { op: 'options' } }),
    section === 'receivable' && budgetSearch && permits(access.profile,'finance.read') && permits(access.profile,'finance.create')
      ? db.rpc('admin_finance_query', { p_data:{ op:'budgets', search:budgetSearch, page:0 } }) : null,
  ]);
  return <FinanceWorkspace key={budgetSearch} section={section} profile={access.profile}
    initial={query ? financeResults[query.op].safeParse(initial?.data).data ?? null : null}
    initialItems={financeResults.options.safeParse(options.data).data ?? []}
    budgetSearch={budgetSearch} initialBudgets={financeResults.budgets.safeParse(budgets?.data).data ?? null}/>;
}
