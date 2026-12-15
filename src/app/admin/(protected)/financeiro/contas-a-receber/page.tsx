import { FinancePage } from '../workspace';
import { clinicalId } from '@/lib/admin/clinical';

export const metadata = { title: 'Contas a receber' };

export default async function Page({ searchParams }: {searchParams:Promise<{orcamento?:string}>}) {
  const budget = clinicalId.safeParse((await searchParams).orcamento);
  return <FinancePage section="receivable" budgetSearch={budget.data}/>;
}
