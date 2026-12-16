import { InventoryPage } from './workspace';
import { clinicalId } from '@/lib/admin/clinical';

export const metadata={title:'Central de estoque'};
export default async function Page({searchParams}:{searchParams:Promise<{material?:string}>}){
  return <InventoryPage screen="stock" material={clinicalId.safeParse((await searchParams).material).data}/>;
}
