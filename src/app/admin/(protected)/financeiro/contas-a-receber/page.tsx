import { FinancePage } from '../workspace';
import { clinicalId } from '@/lib/admin/clinical';

export const metadata = { title: 'Contas a receber' };

export default async function Page({ searchParams }: {searchParams:Promise<{orcamento?:string;paciente?:string}>}) {
  const {orcamento,paciente}=await searchParams;
  const budget = clinicalId.safeParse(orcamento);
  const patient = clinicalId.safeParse(paciente);
  return <FinancePage section="receivable" budgetSearch={budget.data} subject={patient.data}/>;
}
