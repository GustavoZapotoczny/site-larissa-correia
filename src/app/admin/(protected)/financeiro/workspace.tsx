import { FinanceWorkspace } from '@/components/admin/Finance';
import { financeResults, initialFinanceQuery, type FinanceSection } from '@/lib/admin/finance';
import { permits } from '@/lib/admin/permissions';
import { authClient, requireAdmin } from '@/lib/admin/session';

export async function FinancePage({ section, budgetSearch = '', subject }: { section: FinanceSection; budgetSearch?: string; subject?:string }) {
  const access = await requireAdmin(section === 'receivable' ? undefined : 'finance.read');
  if (section === 'receivable' && !permits(access.profile, 'finance.read')) await requireAdmin('finance.receivables');
  if (section === 'catalog') await requireAdmin('finance.manage');
  const db = authClient(access.config, access.token);
  const query = section === 'catalog' ? null : initialFinanceQuery(section);
  const initialQuery = query?.op==='titles'&&subject ? {...query,subject} : query;
  const [initial, options, budgets, overview] = await Promise.all([
    initialQuery && db.rpc('admin_finance_query', { p_data: initialQuery }),
    db.rpc('admin_finance_query', { p_data: { op: 'options' } }),
    section === 'receivable' && budgetSearch && permits(access.profile,'finance.read') && permits(access.profile,'finance.create')
      ? db.rpc('admin_finance_query', { p_data:{ op:'budgets', search:budgetSearch, page:0 } }) : null,
    query?.op==='titles' ? db.rpc('admin_finance_query',{p_data:{op:'overview',kind:query.kind,subject}}) : null,
  ]);
  return <FinanceWorkspace key={subject??budgetSearch} section={section} profile={access.profile} subject={subject}
    initial={query ? financeResults[query.op].safeParse(initial?.data).data ?? null : null}
    initialItems={financeResults.options.safeParse(options.data).data ?? []}
    budgetSearch={budgetSearch} initialBudgets={financeResults.budgets.safeParse(budgets?.data).data ?? null}
    initialOverview={financeResults.overview.safeParse(overview?.data).data??null}/>;
}
