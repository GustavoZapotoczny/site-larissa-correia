import { LabPage } from '../workspace';

export const metadata={title:'Ordem de serviço laboratorial'};
export default async function Page({params}:{params:Promise<{id:string}>}){
  return <LabPage screen="order" id={(await params).id}/>;
}
