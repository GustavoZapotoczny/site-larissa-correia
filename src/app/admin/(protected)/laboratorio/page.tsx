import { LabPage } from './workspace';

export const metadata={title:'Central laboratorial'};
export default async function Page({searchParams}:{searchParams:Promise<{paciente?:string;plano?:string}>}){
  const scope=await searchParams;
  return <LabPage screen="central" patient={scope.paciente} plan={scope.plano}/>;
}
