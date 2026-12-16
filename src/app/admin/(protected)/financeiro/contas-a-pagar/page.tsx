import { FinancePage } from '../workspace';
import { clinicalId } from '@/lib/admin/clinical';

export const metadata = { title: 'Contas a pagar' };

export default async function Page({searchParams}:{searchParams:Promise<{nova?:string;fornecedor?:string}>}) {
  const {nova,fornecedor}=await searchParams;
  return <FinancePage section="payable" newPayable={nova==='1'} supplier={clinicalId.safeParse(fornecedor).data}/>;
}
