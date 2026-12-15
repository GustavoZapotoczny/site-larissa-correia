'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState,useTransition,type FormEvent } from 'react';
import { conditions,surfaceNames } from '@/lib/admin/clinical';
import { documentDateTime } from '@/lib/admin/documents';
import {
  budgetsPath,money,plainMoney,readMoney,treatmentPriorities,
  type Procedure,type SourceList,type TreatmentPlan,type TreatmentPlanList,
} from '@/lib/admin/treatment';
import { AdminButton,AdminEmpty,AdminField,AdminNotice,AdminTable,AdminTitle } from './Primitives';
import { fieldText,useTreatment } from './useTreatment';

const plansPath='/admin/planos-de-tratamento';

export function CatalogWorkspace({initial}:{initial:Procedure[]|null}) {
  const router=useRouter();
  const network=useTreatment();
  const [refreshing,refresh]=useTransition();
  const [edit,setEdit]=useState<Procedure|'new'>();
  const current=edit==='new' ? undefined : edit;
  async function save(event:FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const f=new FormData(event.currentTarget), minutes=fieldText(f,'minutes');
    const result=await network.write({op:'procedure',id:current?.id,version:current?.version,
      code:fieldText(f,'code'),name:fieldText(f,'name'),category:fieldText(f,'category'),description:fieldText(f,'description'),
      price:readMoney(fieldText(f,'price')),minutes:minutes ? Number(minutes) : null,active:f.has('active')});
    if (result) { setEdit(undefined);refresh(()=>router.refresh()); }
  }
  return <div className="adm-ops adm-clinical">
    <AdminTitle title="Catálogo de procedimentos" category="ICON · Cadastro"
      description="Procedimentos clínicos de referência, com códigos internos e valores em reais."
      action={<AdminButton tone="primary" disabled={refreshing} onClick={()=>{network.clear();setEdit('new');}}>Novo procedimento</AdminButton>}/>
    {edit && <form key={current?.id ?? 'new'} className="adm-card adm-patient-section adm-clinical-form" onSubmit={save} autoComplete="off">
      <h2>{current ? 'Editar procedimento' : 'Cadastrar procedimento'}</h2>
      <div className="adm-clinical-grid">
        <AdminField label="Código interno"><input name="code" minLength={2} maxLength={24} defaultValue={current?.code} required/></AdminField>
        <AdminField label="Nome"><input name="name" minLength={2} maxLength={120} defaultValue={current?.name} required/></AdminField>
        <AdminField label="Categoria"><input name="category" minLength={2} maxLength={65} defaultValue={current?.category} required/></AdminField>
        <AdminField label="Valor de referência em reais"><input name="price" inputMode="decimal" defaultValue={current ? plainMoney(current.price) : ''} required/></AdminField>
        <AdminField label="Duração estimada em minutos"><input name="minutes" type="number" min={1} max={1440} defaultValue={current?.minutes ?? ''}/></AdminField>
        <AdminField label="Descrição"><textarea name="description" maxLength={1500} defaultValue={current?.description}/></AdminField>
      </div>
      <label className="adm-treatment-check"><input type="checkbox" name="active" defaultChecked={current?.active ?? true}/> Procedimento ativo</label>
      <div className="adm-auth-actions">
        <AdminButton type="submit" tone="primary" disabled={network.busy || refreshing}>Salvar procedimento</AdminButton>
        <AdminButton onClick={()=>setEdit(undefined)}>Fechar edição</AdminButton>
      </div>
    </form>}
    {network.error && <AdminNotice kind="error">{network.error}</AdminNotice>}
    {initial?.length ? <AdminTable caption="Catálogo clínico" columns={['Código','Procedimento','Categoria','Valor','Duração','Situação','Ação']}
      rows={initial.map((entry)=>({id:entry.id,cells:[entry.code,entry.name,entry.category,money(entry.price),
        entry.minutes ? entry.minutes+' min' : '—',entry.active ? 'Ativo' : 'Inativo',
        <AdminButton key={entry.id} disabled={refreshing} onClick={()=>{network.clear();setEdit(entry);}}>Editar</AdminButton>]}))}/>
      : initial ? <AdminEmpty title="Catálogo vazio" description="Cadastre um procedimento para iniciar o planejamento."/>
      : <AdminNotice kind="error">Catálogo indisponível.</AdminNotice>}
  </div>;
}

export function PlansDirectory({initial,source,canWrite,subject}:{
  initial:TreatmentPlanList|null;source?:SourceList[number];canWrite:boolean;subject?:string;
}) {
  const router=useRouter(),network=useTreatment();
  const [rows,setRows]=useState(initial);
  const [creating,setCreating]=useState(Boolean(source));
  const [records,setRecords]=useState<SourceList>(source ? [source] : []);
  const [record,setRecord]=useState(source?.id ?? '');
  async function search(event:FormEvent<HTMLFormElement>,op:'plans'|'sources') {
    event.preventDefault();
    const patient=fieldText(new FormData(event.currentTarget),'patient');
    if (op==='plans') {
      const found=await network.read<TreatmentPlanList>({op,patient,subject});
      if (found) setRows(found);
    } else {
      const found=await network.read<SourceList>({op,patient,subject});
      if (found) { setRecords(found);setRecord(found.length===1 ? found[0].id : ''); }
    }
  }
  return <div className="adm-ops adm-clinical">
    <AdminTitle title="Planos de tratamento" category="ICON · Planejamento clínico"
      description="Organize etapas e procedimentos vinculados ao prontuário do paciente."
      action={canWrite && <AdminButton tone="primary" aria-expanded={creating}
        onClick={()=>setCreating(!creating)}>{creating ? 'Fechar formulário' : 'Novo plano de tratamento'}</AdminButton>}/>
    {creating && <section className="adm-card adm-patient-section adm-clinical-form">
      <h2>Novo plano de tratamento</h2>
      {!source && <form className="adm-ops-filters" onSubmit={(event)=>void search(event,'sources')} autoComplete="off">
        <AdminField label="Paciente para vincular"><input name="patient" maxLength={100}/></AdminField>
        <AdminButton type="submit" disabled={network.busy}>Buscar evoluções</AdminButton>
      </form>}
      <form className="adm-clinical-form" autoComplete="off" onSubmit={async (event)=>{
        event.preventDefault();
        const result=await network.write({op:'plan-create',record,title:fieldText(new FormData(event.currentTarget),'title')});
        if (result) router.push(plansPath+'/'+result.id);
      }}>
        <AdminField label="Evolução de origem"><select value={record} onChange={(event)=>setRecord(event.target.value)} required>
          <option value="">Selecione</option>
          {records.map((r)=><option value={r.id} key={r.id}>{r.patient} · {documentDateTime(r.date)} · {r.state==='final' ? 'Finalizada' : 'Rascunho'}</option>)}
        </select></AdminField>
        <AdminField label="Título do plano"><input name="title" minLength={2} maxLength={120} required aria-describedby="treatment-title-help"/></AdminField>
        <p className="adm-caption" id="treatment-title-help">O título aparece na proposta comercial. Use uma identificação administrativa do plano.</p>
        <AdminButton type="submit" tone="primary" disabled={network.busy || !record}>Salvar plano de tratamento</AdminButton>
      </form>
    </section>}
    <form className="adm-card adm-ops-filters" onSubmit={(event)=>void search(event,'plans')} autoComplete="off">
      <AdminField label="Buscar planos por paciente"><input name="patient" maxLength={100}/></AdminField>
      <AdminButton type="submit" disabled={network.busy}>Buscar planos</AdminButton>
    </form>
    {network.error && <AdminNotice kind="error">{network.error}</AdminNotice>}
    {rows?.length ? <AdminTable caption="Planos de tratamento" columns={['Plano','Paciente','Profissional','Criação','Ação']}
      rows={rows.map((row)=>({id:row.id,cells:[row.title,row.patient,row.professional,documentDateTime(row.date),
        <Link key={row.id} className="adm-button" prefetch={false} href={plansPath+'/'+row.id}>Abrir plano</Link>]}))}/>
      : <AdminEmpty title={rows ? 'Nenhum plano encontrado' : 'Planos indisponíveis'} description="Busque pelo nome do paciente."/>}
  </div>;
}

export function PlanWorkspace({plan,canWrite,budgetWrite,procedures}:{
  plan:TreatmentPlan;canWrite:boolean;budgetWrite:boolean;procedures:Procedure[];
}) {
  const router=useRouter(),network=useTreatment();
  const [refreshing,refresh]=useTransition();
  const [edit,setEdit]=useState<'new'|'import'|TreatmentPlan['items'][number]>();
  const [perform,setPerform]=useState<string>();
  const [importId,setImport]=useState('');
  const current=typeof edit==='object' ? edit : undefined;
  const event=plan.events.find(({id})=>id===importId);
  const stageLabel=(item:TreatmentPlan['items'][number])=>item.performedAt ? 'Realizado'
    : item.approvedQuantity>=item.quantity ? 'Aprovado' : item.approvedQuantity>0 ? 'Aprovado parcialmente' : 'Planejado';
  function finish() { setEdit(undefined);setPerform(undefined);refresh(()=>router.refresh()); }

  async function save(event:FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form=new FormData(event.currentTarget),tooth=fieldText(form,'tooth');
    const result=await network.write({op:'plan-item',id:plan.id,version:plan.version,item:current?.id,
      procedure:fieldText(form,'procedure'),event:edit==='import' ? importId : undefined,confirmImport:form.has('confirmation'),
      tooth:tooth ? Number(tooth) : null,surfaces:form.getAll('surfaces') as TreatmentPlan['items'][number]['surfaces'],
      stage:Number(fieldText(form,'stage')),priority:fieldText(form,'priority') as keyof typeof treatmentPriorities,
      quantity:Number(fieldText(form,'quantity')),notes:fieldText(form,'notes')});
    if (result) finish();
  }
  return <div className="adm-ops adm-clinical">
    <Link className="adm-inline-link" href={plansPath} prefetch={false}>Voltar para Planos de tratamento</Link>
    <AdminTitle title={plan.title} category="ICON · Plano de tratamento" description={plan.patient+' · '+plan.professional+' · Revisão '+plan.version}
      action={budgetWrite && <Link className="adm-button adm-primary" href={budgetsPath+'?plano='+plan.id} prefetch={false}>Criar orçamento deste plano</Link>}/>
    <AdminNotice>A aceitação comercial é registrada separadamente. O consentimento clínico e o registro de realização seguem o fluxo assistencial.</AdminNotice>
    {canWrite && <div className="adm-auth-actions">
      <AdminButton tone="primary" disabled={refreshing} onClick={()=>{setEdit('new');setPerform(undefined);}}>Adicionar procedimento</AdminButton>
      <AdminButton disabled={refreshing || !plan.events.length} onClick={()=>{setImport('');setEdit('import');setPerform(undefined);}}>Importar do odontograma</AdminButton>
    </div>}
    {edit && <form className="adm-card adm-patient-section adm-clinical-form" key={current?.id ?? String(edit)} onSubmit={save} autoComplete="off">
      <h2>{edit==='import' ? 'Importar planejamento do odontograma' : current ? 'Editar item' : 'Adicionar procedimento'}</h2>
      {edit==='import' && <>
        <AdminField label="Registro planejado no odontograma"><select value={importId} onChange={(e)=>setImport(e.target.value)} required>
          <option value="">Selecione</option>
          {plan.events.map((entry)=><option value={entry.id} key={entry.id}>
            Dente {entry.tooth} · {conditions[entry.condition as keyof typeof conditions] ?? entry.condition}
            {entry.surfaces.length ? ' · '+entry.surfaces.join(', ') : ''}
          </option>)}
        </select></AdminField>
        {event && <p className="adm-caption">O dente e as superfícies serão copiados. Selecione o procedimento clínico correspondente.</p>}
        <label className="adm-treatment-check"><input type="checkbox" name="confirmation" required/> Confirmo a importação deste planejamento</label>
      </>}
      <div className="adm-clinical-grid">
        <AdminField label="Procedimento do catálogo"><select name="procedure" required defaultValue={current?.procedure ?? ''}>
          <option value="">Selecione</option>
          {procedures.filter((p)=>p.active || p.id===current?.procedure).map((entry)=><option value={entry.id} key={entry.id}>{entry.code} · {entry.name}</option>)}
        </select></AdminField>
        <AdminField label="Etapa"><input name="stage" type="number" min={1} max={99} required defaultValue={current?.stage ?? 1}/></AdminField>
        <AdminField label="Prioridade"><select name="priority" defaultValue={current?.priority ?? 'routine'}>
          {Object.entries(treatmentPriorities).map(([value,label])=><option value={value} key={value}>{label}</option>)}
        </select></AdminField>
        <AdminField label="Quantidade"><input name="quantity" type="number" min={1} max={99} required defaultValue={current?.quantity ?? 1}/></AdminField>
        {edit!=='import' && <>
          <AdminField label="Dente (FDI, quando aplicável)"><input name="tooth" type="number" min={11} max={85} defaultValue={current?.tooth ?? ''}/></AdminField>
          <fieldset className="adm-clinical-question"><legend>Superfícies anatômicas</legend><div className="adm-tooth-surfaces">
            {Object.entries(surfaceNames).map(([key,label])=><label key={key}><input name="surfaces" type="checkbox" value={key}
              defaultChecked={current?.surfaces.includes(key as TreatmentPlan['items'][number]['surfaces'][number])}/>{label}</label>)}
          </div></fieldset>
        </>}
        <AdminField label="Observações clínicas do item"><textarea name="notes" maxLength={1200} defaultValue={current?.notes}/></AdminField>
      </div>
      <div className="adm-auth-actions">
        <AdminButton tone="primary" type="submit" disabled={network.busy || refreshing}>Salvar item do plano</AdminButton>
        <AdminButton onClick={()=>setEdit(undefined)}>Cancelar edição</AdminButton>
      </div>
    </form>}
    {perform && <form className="adm-card adm-patient-section adm-clinical-form" autoComplete="off" onSubmit={async (event)=>{
      event.preventDefault();
      const result=await network.write({op:'plan-perform',id:plan.id,version:plan.version,item:perform,
        record:fieldText(new FormData(event.currentTarget),'record')});
      if (result) finish();
    }}>
      <h2>Vincular realização clínica</h2>
      <AdminField label="Evolução finalizada que comprova o registro"><select name="record" required defaultValue="">
        <option value="">Selecione</option>
        {plan.evolutions.map((entry)=><option value={entry.id} key={entry.id}>Evolução de {documentDateTime(entry.date)}</option>)}
      </select></AdminField>
      <div className="adm-auth-actions">
        <AdminButton type="submit" tone="primary" disabled={network.busy || !plan.evolutions.length}>Confirmar realização clínica</AdminButton>
        <AdminButton onClick={()=>setPerform(undefined)}>Voltar</AdminButton>
      </div>
    </form>}
    {network.error && <AdminNotice kind="error">{network.error}</AdminNotice>}
    {plan.items.length ? <div className="adm-ops">
      {plan.items.map((item)=><article key={item.id} className="adm-card adm-patient-section adm-clinical-entry">
        <div className="adm-clinical-row"><h3>{item.name}</h3><strong className="adm-clinical-badge">{stageLabel(item)}</strong></div>
        <p>Etapa {item.stage} · {treatmentPriorities[item.priority]} · Quantidade {item.quantity}
          {item.approvedQuantity>0 && ' · Quantidade aceita '+item.approvedQuantity}</p>
        {item.tooth && <p>Dente {item.tooth}{item.surfaces.length ? ' · '+item.surfaces.map((surface)=>surfaceNames[surface]).join(', ') : ''}</p>}
        {item.notes && <p className="adm-clinical-text">{item.notes}</p>}
        {item.performedAt && <p className="adm-caption">Realização registrada em {documentDateTime(item.performedAt)}</p>}
        {canWrite && !item.performedAt && <div className="adm-auth-actions">
          {!item.quoted && <AdminButton disabled={refreshing} onClick={()=>{setEdit(item);setPerform(undefined);}}>Editar item</AdminButton>}
          <AdminButton disabled={refreshing || !plan.evolutions.length} onClick={()=>{setPerform(item.id);setEdit(undefined);}}>Registrar realizado</AdminButton>
        </div>}
      </article>)}
    </div> : <AdminEmpty title="Plano sem procedimentos" description="Adicione itens do catálogo ou importe um planejamento do odontograma."/>}
  </div>;
}
