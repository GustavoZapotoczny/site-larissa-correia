'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { adminHref, adminNavigation } from '@/lib/admin/navigation';
import { canOpenAdminModule } from '@/lib/admin/module-access';
import { permits, type AdminProfile } from '@/lib/admin/permissions';

const order=[
  ['financeiro','Visão geral'],['financeiro/contas-a-pagar','Contas a pagar'],
  ['financeiro/contas-a-receber','Contas a receber'],['financeiro/fluxo-de-caixa','Caixa'],
  ['financeiro/cartoes','Cartões e taxas'],['controladoria/conciliacao','Conciliação'],
  ['financeiro/dre','DRE'],['controladoria','Controladoria'],['financeiro/cadastros','Cadastros financeiros'],
] as const;

export function FinanceNavigation({profile}:{profile:AdminProfile}) {
  const current=usePathname();
  const modules=adminNavigation.flatMap(({items})=>items);
  const tabs=order.filter(([path])=>{
    if(path==='financeiro')return permits(profile,'finance.read');
    const match=modules.find((item)=>item.path===path);
    return match&&canOpenAdminModule(profile,match);
  });
  return <nav className="adm-finance-tabs" aria-label="Áreas do financeiro">
    {tabs.map(([path,label])=><Link className="adm-button adm-secondary" key={path} prefetch={false}
      href={adminHref(path)} aria-current={current===adminHref(path)?'page':undefined}>{label}</Link>)}
  </nav>;
}
