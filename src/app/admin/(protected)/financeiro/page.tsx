import Link from 'next/link';
import { AdminEmpty, AdminTitle, AdminTable, MetricGrid } from '@/components/admin/Primitives';
import { financeCash } from '@/lib/admin/finance';
import { permits } from '@/lib/admin/permissions';
import { authClient, requireAdmin } from '@/lib/admin/session';
import { money } from '@/lib/admin/treatment';

export const metadata={title:'Financeiro'};
export default async function FinanceHome(){
  const {profile,config,token}=await requireAdmin('finance.read');
  const response=await authClient(config,token).rpc('admin_finance_query',{p_data:{op:'cash'}});
  const value=financeCash.safeParse(response.data).data;
  return <div className="adm-ops">
    <AdminTitle title="Financeiro" category="ICON · Gestão financeira" description="Recebimentos, pagamentos e saldo de caixa."/>
    <MetricGrid values={[
      {label:'Recebimentos no mês',value:value?money(value.receipts):'—',icon:'arrow'},
      {label:'Pagamentos no mês',value:value?money(value.payments):'—',icon:'plan'},
      {label:'Saldo de caixa',value:value?money(value.balance):'—',icon:'diamond'},
      {label:'Recebíveis vencidos',value:value?money(value.overdue_receipts):'—',icon:'clock'},
    ]}/>
    <div className="adm-dashboard-actions">
      {permits(profile,'finance.receive')&&<Link className="adm-button adm-primary" href="/admin/financeiro/contas-a-receber">Registrar recebimento</Link>}
      {permits(profile,'finance.create')&&<Link className="adm-button adm-secondary" href="/admin/financeiro/contas-a-pagar?nova=1">Registrar despesa</Link>}
      <Link className="adm-button adm-secondary" href="/admin/financeiro/fluxo-de-caixa">Abrir caixa</Link>
    </div>
    {value?.activity.length?<AdminTable caption="Movimentações recentes" columns={['Data','Conta','Categoria','Valor']}
      rows={value.activity.slice(0,8).map((row,index)=>({id:row.id+index,cells:[
        row.effective_on.split('-').reverse().join('/'),row.account,
        row.category==='receivable'?'Recebimento':row.category==='payable'?'Pagamento':row.kind==='opening'?'Abertura':'Transferência',
        money(row.amount),
      ]}))}/>
      :<AdminEmpty title={value?'Nenhuma movimentação no período':'Caixa indisponível'} description="Consulte o fluxo de caixa para ajustar o período."/>}
  </div>;
}
