'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect,useRef,useState,useTransition,type FormEvent } from 'react';
import { documentDateTime,documentWarning } from '@/lib/admin/documents';
import {
  budgetOperations,budgetSections,budgetsPath,budgetStates,localToday,money,plainMoney,readMoney,simpleDate,
  type BudgetDetail,type BudgetFilters,type BudgetList,type BudgetOptions,type BudgetTermsInput,
  type TreatmentCommand,type TreatmentPlanList,
} from '@/lib/admin/treatment';
import { AdminButton,AdminEmpty,AdminField,AdminNotice,AdminTable,AdminTitle } from './Primitives';
import { fieldText,useTreatment } from './useTreatment';
import { AdminDrawer } from './Drawer';
import { PatientForm } from './Patients';
import { foldSearch } from '@/lib/admin/search';

const emptyFilters:BudgetFilters={patient:'',professional:'',status:'',from:'',to:'',page:0};

export function BudgetsDirectory({initial,canWrite,initialOptions,subject,openCreate=false,canRegister=false}:{
  initial:BudgetList|null;canWrite:boolean;initialOptions?:BudgetOptions;subject?:string;openCreate?:boolean;canRegister?:boolean;
}) {
  const network=useTreatment(),router=useRouter();
  const [rows,setRows]=useState(initial);
  const [filters,setFilters]=useState(emptyFilters);
  const [creating,setCreating]=useState(canWrite&&(openCreate||Boolean(initialOptions)));
  const [register,setRegister]=useState(false);
  const [name,setName]=useState('');
  const [plans,setPlans]=useState<TreatmentPlanList>([]);
  const [options,setOptions]=useState(initialOptions);
  async function search(next:BudgetFilters) {
    const result=await network.read<BudgetList>({op:'budgets',...next,subject});
    if (result) { setRows(result);setFilters(next); }
  }
  function submitSearch(event:FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields=new FormData(event.currentTarget);
    void search({patient:fieldText(fields,'patient'),professional:fieldText(fields,'professional'),
      status:fieldText(fields,'status') as BudgetFilters['status'],from:fieldText(fields,'from'),to:fieldText(fields,'to'),page:0});
  }
  return <div className="adm-ops adm-clinical">
    <AdminTitle title="Orçamentos" category="ICON · Gestão comercial"
      description="Prepare propostas a partir dos planos de tratamento e acompanhe decisões comerciais de teste."
      action={canWrite && <AdminButton tone="primary" aria-expanded={creating}
        onClick={()=>setCreating(!creating)}>{creating ? 'Fechar formulário' : 'Novo orçamento'}</AdminButton>}/>
    <AdminNotice>{documentWarning}</AdminNotice>
    <AdminDrawer title="Novo orçamento" open={creating} close={()=>{if(!network.busy)setCreating(false);}}>
    {creating&&<section className="adm-clinical-form">
      {register&&<PatientForm compact close={()=>setRegister(false)} onSaved={({name})=>{setName(name);setRegister(false);}}/>}
      <div hidden={register}>
      {!initialOptions && <>
        <form className="adm-ops-filters" autoComplete="off" onSubmit={async (event)=>{
          event.preventDefault();
          const found=await network.read<TreatmentPlanList>({op:'commercial-plans',patient:fieldText(new FormData(event.currentTarget),'patient'),subject});
          if (found) { setPlans(found);setOptions(undefined); }
        }}>
          <AdminField label="Paciente do plano"><input name="patient" maxLength={100} value={name} onChange={(event)=>setName(event.target.value)}/></AdminField>
          <AdminButton type="submit" disabled={network.busy}>Buscar planos para orçamento</AdminButton>
        </form>
        {plans.length>0 && <AdminField label="Plano vinculado"><select defaultValue="" onChange={async (event)=>{
          const id=event.target.value;
          if (!id) { setOptions(undefined);return; }
          setOptions(await network.read<BudgetOptions>({op:'budget-options',id}) ?? undefined);
        }}><option value="">Selecione</option>{plans.map((plan)=><option value={plan.id} key={plan.id}>
          {plan.patient} · {plan.title} · {plan.professional}
        </option>)}</select></AdminField>}
        {canRegister&&!subject&&!options&&<AdminButton onClick={()=>setRegister(true)}>Cadastrar paciente</AdminButton>}
      </>}
      {options && <>
        <p>{options.title} · {options.patient} · {options.professional}</p>
        {options.items.some((item)=>item.active) ? <TermsForm key={options.id} options={options} busy={network.busy} label="Salvar orçamento"
          submit={async (terms)=>{
            const result=await network.write({op:'budget-create',id:options.id,terms});
            if (result) router.push(budgetsPath+'/'+result.id);
          }}/>
          : <AdminNotice>O plano ainda não contém procedimentos ativos para orçar.</AdminNotice>}
      </>}
      {network.error&&<AdminNotice kind="error">{network.error}</AdminNotice>}
      </div>
    </section>}
    </AdminDrawer>
    <form className="adm-card adm-ops-filters" autoComplete="off" onSubmit={submitSearch}>
      <AdminField label="Paciente"><input name="patient" maxLength={100}/></AdminField>
      <AdminField label="Profissional"><input name="professional" maxLength={100}/></AdminField>
      <AdminField label="De"><input type="date" name="from"/></AdminField>
      <AdminField label="Até"><input type="date" name="to"/></AdminField>
      <AdminField label="Situação"><select name="status"><option value="">Todas</option>
        {Object.entries(budgetStates).map(([key,label])=><option value={key} key={key}>{label}</option>)}
      </select></AdminField>
      <AdminButton type="submit" disabled={network.busy}>Buscar orçamentos</AdminButton>
    </form>
    {network.error && <AdminNotice kind="error">{network.error}</AdminNotice>}
    {rows?.rows.length ? <AdminTable caption="Histórico de orçamentos" columns={['Plano','Paciente','Profissional','Data','Total','Aprovado','Situação','Ação']}
      rows={rows.rows.map((row)=>({id:row.id,cells:[row.title,row.patient,row.professional,documentDateTime(row.date),
        money(row.total),row.approved===null ? '—' : money(row.approved),row.superseded_by ? 'Substituído' : budgetStates[row.status],
        <Link key={row.id} className="adm-button" prefetch={false} href={budgetsPath+'/'+row.id}>Abrir orçamento</Link>]}))}/>
      : <AdminEmpty title={rows ? 'Nenhum orçamento encontrado' : 'Orçamentos indisponíveis'} description="Busque propostas pelos campos acima."/>}
    {(rows?.more || filters.page>0) && <div className="adm-auth-actions">
      <AdminButton disabled={network.busy || filters.page===0} onClick={()=>void search({...filters,page:filters.page-1})}>Anterior</AdminButton>
      <span aria-live="polite">Página {filters.page+1}</span>
      <AdminButton disabled={network.busy || !rows?.more || filters.page>=100} onClick={()=>void search({...filters,page:filters.page+1})}>Próxima</AdminButton>
    </div>}
  </div>;
}

function TermsForm({options,initial,busy,label,replace,submit}:{
  options:BudgetOptions;initial?:BudgetDetail['terms'];busy:boolean;label:string;replace?:boolean;
  submit:(terms:BudgetTermsInput,reason:string)=>Promise<void>;
}) {
  const defaults=new Map(initial?.items.map((entry)=>[entry.item,entry]));
  const items=options.items.filter((item)=>item.active || defaults.has(item.id));
  const [checked,select]=useState(new Set(initial?.items.map(({item})=>item) ?? items.slice(0,32).map(({id})=>id)));
  const [term,setTerm]=useState('');
  const [total,setTotal]=useState<number>();
  const formRef=useRef<HTMLFormElement>(null);
  function updateTotal(form:HTMLFormElement) {
    const fields=new FormData(form);
    const general=readMoney(fieldText(fields,'discount'));
    let value=BigInt(0);
    for(const id of checked){
      const quantity=Number(fieldText(fields,id+'-quantity'));
      const unit=readMoney(fieldText(fields,id+'-unit'));
      const discount=readMoney(fieldText(fields,id+'-discount'));
      if(!Number.isSafeInteger(quantity)||quantity<1||!Number.isSafeInteger(unit)||!Number.isSafeInteger(discount)
        ||discount>quantity*unit){setTotal(undefined);return;}
      value+=BigInt(quantity)*BigInt(unit)-BigInt(discount);
    }
    if(!Number.isSafeInteger(general)||BigInt(general)>value) {setTotal(undefined);return;}
    const result=Number(value-BigInt(general));
    setTotal(Number.isSafeInteger(result)?result:undefined);
  }
  const calculator=useRef(updateTotal);
  calculator.current=updateTotal;
  useEffect(()=>{if(formRef.current)calculator.current(formRef.current);},[checked]);
  async function process(event:FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form=new FormData(event.currentTarget);
    const amount=(key:string)=>readMoney(fieldText(form,key));
    await submit({
      items:items.filter(({id})=>checked.has(id)).map(({id})=>({item:id,quantity:Number(fieldText(form,id+'-quantity')),
        unit:amount(id+'-unit'),discount:amount(id+'-discount')})),
      discount:amount('discount'),entry:amount('entry'),installments:Number(fieldText(form,'installments')),
      validUntil:fieldText(form,'validUntil'),paymentNotes:fieldText(form,'paymentNotes'),
    },fieldText(form,'reason'));
  }
  return <form ref={formRef} className="adm-clinical-form" onSubmit={process} autoComplete="off"
    onChange={(event)=>updateTotal(event.currentTarget)}>
    <AdminField label="Procurar procedimento no plano"><input type="search" value={term} onChange={(event)=>setTerm(event.target.value)}/></AdminField>
    <div className="adm-treatment-lines">{items.map((item)=>{
      const line=defaults.get(item.id), selected=checked.has(item.id);
      return <div key={item.id} hidden={!foldSearch(item.name+' '+item.code).includes(foldSearch(term.trim()))}><fieldset className="adm-clinical-question">
        <legend>{line?.name ?? item.name}</legend>
        <label className="adm-treatment-check"><input type="checkbox" checked={selected} onChange={(event)=>{
          const value=new Set(checked);
          if (event.target.checked) value.add(item.id);else value.delete(item.id);
          select(value);
        }}/> Incluir {line?.name ?? item.name}</label>
        <fieldset className="adm-clinical-grid" disabled={!selected}>
          <AdminField label="Quantidade"><input name={item.id+'-quantity'} type="number" min={1} max={item.quantity} required
            defaultValue={line?.quantity ?? item.quantity}/></AdminField>
          <AdminField label="Valor unitário em reais"><input name={item.id+'-unit'} inputMode="decimal" defaultValue={plainMoney(line?.unit ?? item.price)} required/></AdminField>
          <AdminField label="Desconto do item em reais"><input name={item.id+'-discount'} inputMode="decimal"
            defaultValue={plainMoney(line?.discount ?? 0)} required/></AdminField>
        </fieldset>
      </fieldset></div>;
    })}</div>
    <div className="adm-clinical-grid">
      <AdminField label="Desconto geral em reais"><input name="discount" inputMode="decimal" defaultValue={plainMoney(initial?.discount ?? 0)} required/></AdminField>
      <AdminField label="Entrada em reais"><input name="entry" inputMode="decimal" defaultValue={plainMoney(initial?.entry ?? 0)} required/></AdminField>
      <AdminField label="Quantidade de parcelas do saldo"><input name="installments" type="number" min={0} max={48} required
        defaultValue={initial?.installments.length ?? 1}/></AdminField>
      <AdminField label="Validade da proposta"><input name="validUntil" type="date" min={localToday()} required
        defaultValue={initial && initial.validUntil>=localToday() ? initial.validUntil : undefined}/></AdminField>
    </div>
    <p className="adm-caption">Valores em reais, com vírgula decimal. Use zero parcelas quando a entrada cobrir todo o total.</p>
    <output className="adm-order-totals" aria-live="polite"><span>Total estimado<strong>{total===undefined?'—':money(total)}</strong></span></output>
    <AdminField label="Condições complementares"><textarea name="paymentNotes" maxLength={500} defaultValue={initial?.paymentNotes}/></AdminField>
    {replace && <AdminField label="Motivo da substituição"><textarea name="reason" maxLength={500} required/></AdminField>}
    <AdminButton tone="primary" type="submit" disabled={busy || checked.size===0 || checked.size>32}>{label}</AdminButton>
  </form>;
}

export function BudgetWorkspace({detail,historical,write,decide,cancel,finance}:{
  detail:BudgetDetail;historical:boolean;write:boolean;decide:boolean;cancel:boolean;finance:boolean;
}) {
  const router=useRouter(),network=useTreatment();
  const [refreshing,refresh]=useTransition();
  const [action,setAction]=useState<'revise'|'replace'|'accept'|'decline'|'cancel'>();
  const [options,setOptions]=useState<BudgetOptions>();
  const {terms,acceptance}=detail;
  const states=detail.current;
  const mayChange=!historical && !detail.supersededBy;
  const isBusy=network.busy || refreshing;
  const ref={id:detail.id,version:detail.version};
  const pdf='/api/admin/orcamentos/'+detail.id+'/pdf';
  const old=historical ? '?versao='+detail.version : '';
  const label=detail.supersededBy ? 'Substituído' : budgetStates[detail.status];
  async function act(command:TreatmentCommand) {
    const saved=await network.write(command);
    if (!saved) return;
    setAction(undefined);
    if (saved.id!==detail.id) router.push(budgetsPath+'/'+saved.id);
    else refresh(()=>router.refresh());
  }
  async function edit(next:'revise'|'replace') {
    const data=await network.read<BudgetOptions>({op:'budget-options',id:detail.plan});
    if (data) { setOptions(data);setAction(next); }
  }
  return <div className="adm-ops adm-clinical adm-documents">
    <Link prefetch={false} className="adm-inline-link" href={budgetsPath}>Voltar para Orçamentos</Link>
    <AdminTitle title="Proposta comercial" category="ICON · Orçamento" description={terms.patient+' · '+terms.professional+' · '+label+' · Versão '+detail.version}/>
    <AdminNotice>{documentWarning}</AdminNotice>
    {historical && <Link className="adm-inline-link" prefetch={false} href={budgetsPath+'/'+detail.id}>Ver versão atual</Link>}
    {detail.supersededBy && <AdminNotice>Este orçamento tem uma proposta substituta aceita.</AdminNotice>}
    <dl className="adm-treatment-meta adm-card adm-patient-section">
      <div><dt>Subtotal</dt><dd>{money(terms.subtotal)}</dd></div>
      <div><dt>Descontos</dt><dd>{money(terms.itemDiscounts+terms.discount)}</dd></div>
      <div><dt>Total da proposta</dt><dd>{money(terms.total)}</dd></div>
      <div><dt>Validade</dt><dd>{simpleDate(terms.validUntil)}</dd></div>
      {acceptance && <div><dt>Total aceito</dt><dd>{money(acceptance.total)}</dd></div>}
    </dl>
    <div className="adm-auth-actions">
      <a href={pdf+old} className="adm-button">Baixar PDF da proposta</a>
      <a href={pdf+(old ? old+'&' : '?')+'modo=imprimir'} target="_blank" rel="noopener noreferrer" className="adm-button">Visualizar proposta em PDF</a>
      {finance && mayChange && (states==='approved' || states==='partial') && (acceptance?.total ?? 0)>0 &&
        <Link href={'/admin/financeiro/contas-a-receber?orcamento='+detail.id} prefetch={false} className="adm-button">
          Localizar proposta em Contas a receber
        </Link>}
      {mayChange && !action && <>
        {write && states==='draft' && <>
          <AdminButton disabled={isBusy} onClick={()=>void edit('revise')}>Revisar orçamento</AdminButton>
          <AdminButton disabled={isBusy} tone="primary" onClick={()=>void act({op:'present',...ref})}>Apresentar proposta</AdminButton>
        </>}
        {decide && states==='presented' && <>
          <AdminButton tone="primary" disabled={isBusy} onClick={()=>setAction('accept')}>Registrar aceitação</AdminButton>
          <AdminButton disabled={isBusy} onClick={()=>setAction('decline')}>Registrar recusa</AdminButton>
        </>}
        {cancel && ['draft','presented','partial','approved'].includes(states) &&
          <AdminButton disabled={isBusy} onClick={()=>setAction('cancel')}>Cancelar orçamento</AdminButton>}
        {write && states!=='draft' && !detail.successor &&
          <AdminButton disabled={isBusy} onClick={()=>void edit('replace')}>Criar proposta substituta</AdminButton>}
        {write && states==='expired' && detail.storedStatus==='presented' &&
          <AdminButton disabled={isBusy} onClick={()=>void act({op:'expire',...ref})}>Registrar expiração</AdminButton>}
      </>}
    </div>
    {action && <section className="adm-card adm-patient-section adm-clinical-form">
      <h2>{action==='accept' ? 'Aceitação fictícia' : action==='replace' ? 'Proposta substituta'
        : action==='revise' ? 'Revisão da proposta' : action==='decline' ? 'Recusa da proposta' : 'Cancelamento da proposta'}</h2>
      {(action==='revise' || action==='replace') && options && <TermsForm options={options} initial={terms}
        busy={isBusy} replace={action==='replace'} label="Salvar versão de orçamento"
        submit={(values,reason)=>act(action==='revise' ? {op:'revise',...ref,terms:values} : {op:'replace',...ref,terms:values,reason})}/>}
      {(action==='accept' || action==='decline' || action==='cancel') && <form className="adm-clinical-form" autoComplete="off" onSubmit={async (event)=>{
        event.preventDefault();
        const form=new FormData(event.currentTarget), reason=fieldText(form,'reason');
        await act(action==='accept' ? {op:'accept',...ref,reason,items:form.getAll('accepted').map(String)} : {op:action,...ref,reason});
      }}>
        {action==='accept' && <>
          <AdminNotice>Indique os itens aceitos. O desconto geral é proporcional e a entrada e as parcelas serão recalculadas. Esta decisão é comercial. Consentimento informado e realização pertencem ao fluxo clínico.</AdminNotice>
          {detail.replaces && <p>A aceitação desta proposta substitui a aceitação comercial anterior.</p>}
          <fieldset className="adm-clinical-question"><legend>Itens aceitos</legend>
            {terms.items.map((item)=><label key={item.item} className="adm-treatment-check">
              <input name="accepted" type="checkbox" value={item.item} defaultChecked/> {item.name} · {item.quantity} un. · {money(item.amount)}
            </label>)}
          </fieldset>
        </>}
        <AdminField label={action==='accept' ? 'Manifestação de aceitação fictícia' : 'Motivo'}>
          <textarea name="reason" maxLength={500} required/>
        </AdminField>
        <AdminButton type="submit" tone="primary" disabled={isBusy}>
          {action==='accept' ? 'Confirmar aceitação fictícia' : action==='decline' ? 'Confirmar recusa' : 'Confirmar cancelamento'}
        </AdminButton>
      </form>}
      <AdminButton disabled={isBusy} onClick={()=>setAction(undefined)}>Voltar à proposta</AdminButton>
    </section>}
    {network.error && <AdminNotice kind="error">{network.error}</AdminNotice>}
    <article className="adm-document-sheet" aria-label="Prévia da proposta">
      <div className="adm-document-letterhead"><h2>Proposta comercial</h2><strong>{documentWarning}</strong></div>
      {budgetSections(detail).map((section)=><section key={section.title}><h3>{section.title}</h3>
        <dl>{section.fields.map(([key,value])=><div key={key}><dt>{key}</dt><dd>{value}</dd></div>)}</dl>
      </section>)}
      {acceptance && <section><h3>Manifestação registrada</h3><p className="adm-clinical-text">{acceptance.manifestation}</p>
        <p>{documentDateTime(acceptance.date)} · Autor {acceptance.actor.slice(0,8)}</p></section>}
    </article>
    <section className="adm-card adm-patient-section adm-clinical-form">
      <h2>Histórico de versões</h2>
      <div className="adm-auth-actions">
        {detail.replaces && <Link className="adm-button" href={budgetsPath+'/'+detail.replaces} prefetch={false}>Proposta anterior</Link>}
        {detail.successor && <Link className="adm-button" href={budgetsPath+'/'+(detail.supersededBy ?? detail.successor)} prefetch={false}>Proposta substituta</Link>}
      </div>
      <ol className="adm-clinical-tooth-history">
        {detail.history.map((entry)=><li key={entry.version}>
          <Link prefetch={false} className="adm-inline-link" href={budgetsPath+'/'+detail.id+'?versao='+entry.version}>
            Versão {entry.version} · {budgetOperations[entry.operation as keyof typeof budgetOperations] ?? entry.operation}
          </Link>
          <p className="adm-caption">{documentDateTime(entry.date)} · Autor {entry.actor.slice(0,8)}</p>
          {entry.reason && <p className="adm-clinical-text">{entry.reason}</p>}
        </li>)}
      </ol>
    </section>
  </div>;
}
