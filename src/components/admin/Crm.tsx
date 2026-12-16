'use client';

import { adminAction } from '@/lib/admin/client-session';

import Link from 'next/link';
import { Fragment, useCallback, useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { useRouter } from 'next/navigation';
import { AdminButton, AdminEmpty, AdminField, AdminInput, AdminNotice, AdminTable, AdminTitle, MetricGrid } from './Primitives';
import { FinanceDate, field } from './FinanceForms';
import { campaignLabels, channelLabels, crmCommand, crmResults, outcomeLabels, preferenceLabels, priorityLabels, sourceLabels,
  stageLabels, taskLabels, taskStateLabels, transitions, type CrmCommand, type CrmQuery, type CrmResult, type CrmStage } from '@/lib/admin/crm';
import { permits, type AdminProfile, type Permission } from '@/lib/admin/permissions';
import { money, plainMoney, readMoney, simpleDate } from '@/lib/admin/treatment';

const root='/admin/crm';
const operationKey='icon-crm-operation';
const promotionChannels={whatsapp:'WhatsApp',email:'E-mail',sms:'SMS'} as const;
const agendaStates:Record<string,string>={solicitado:'Solicitado',confirmado:'Confirmado',concluido:'Concluído',
  'nao-compareceu':'Falta',cancelado:'Cancelado',remarcado:'Remarcado'};
const quoteStates:Record<string,string>={draft:'Rascunho',presented:'Apresentado',partial:'Aprovado em parte',
  approved:'Aprovado',declined:'Recusado',expired:'Vencido',cancelled:'Cancelado'};
const purposes={relationship:'Relacionamento',care:'Assistencial',promotion:'Promocional'} as const;
const historyActions:Record<string,string>={create:'Cadastro',edit:'Edição',identity:'Vínculo com paciente',move:'Mudança de etapa',link:'Vínculo com Agenda ou orçamento'};
const formatDate=(value:string|null)=>value?simpleDate(value.slice(0,10)):'—';
const formatMoment=(value:string)=>new Intl.DateTimeFormat('pt-BR',{dateStyle:'short',timeStyle:'short',timeZone:'America/Sao_Paulo'}).format(new Date(value));
const amount=(value:number|null)=>value==null?'—':money(value);
const shortId=(id:string)=>id.slice(0,8);
const labelPairs=(source:Record<string,string>)=>Object.entries(source).map(([id,label])=>({id,label}));
const stages=Object.keys(stageLabels) as CrmStage[];
type Show=(message:string,error?:boolean)=>void;
type Write=(command:CrmCommand)=>Promise<string|null>;
type Can=(grant:Permission)=>boolean;
type Opportunity=CrmResult<'opportunity'>;
type CrmRow=CrmResult<'board'>['rows'][number];
type OwnerList=CrmResult<'owners'>;
type Choice={id:string;label:string};
type PipelineFilters=Pick<Extract<CrmQuery,{op:'board'}>,'stage'|'origin'|'owner'|'search'>;
type Screen='pipeline'|'opportunity'|'tasks'|'campaigns';

async function send(payload:unknown){
  const response=await adminAction('/api/admin/crm',payload);
  return {status:response.status,body:await response.json()};
}

async function read<K extends CrmQuery['op']>(query:CrmQuery&{op:K}):Promise<CrmResult<K>>{
  const {status,body}=await send({action:'read',query});
  if(status!==200)throw new Error(body.mensagem??'Consulta indisponível.');
  return crmResults[query.op].parse(body) as CrmResult<K>;
}

function useRead<K extends CrmQuery['op']>(query:CrmQuery&{op:K},revision:number,show:Show,enabled=true){
  const serialized=JSON.stringify(query);
  const [state,setState]=useState<{key:string;value:CrmResult<K>}|null>(null);
  useEffect(()=>{
    if(!enabled)return;
    let active=true;
    void read<K>(JSON.parse(serialized)).then((value)=>{if(active)setState({key:serialized,value});})
      .catch((error:unknown)=>{if(active)show(error instanceof Error?error.message:'Consulta indisponível.',true);});
    return ()=>{active=false;};
  },[serialized,revision,show,enabled]);
  return enabled&&state?.key===serialized?state.value:null;
}

function Form({children,label,disabled,onSubmit}:{children:ReactNode;label:string;disabled?:boolean;onSubmit:(data:FormData)=>void}){
  function submit(event:FormEvent<HTMLFormElement>){event.preventDefault();onSubmit(new FormData(event.currentTarget));}
  return <form className={label==="Criar oportunidade"?"adm-finance-form adm-new-deal":"adm-finance-form"} onSubmit={submit}><fieldset disabled={disabled}>
    {children}<AdminButton tone="primary" type="submit">{label}</AdminButton>
  </fieldset></form>;
}

function Select({name,label,choices,initial='',empty,change}:{name:string;label:string;choices:Choice[];initial?:string;empty?:string;change?:(value:string)=>void}){
  return <AdminField label={label}><select name={name} aria-label={label} defaultValue={initial} required={!empty} onChange={(e)=>change?.(e.target.value)}>
    <option value="" disabled={!empty}>{empty??'Selecione'}</option>{choices.map((item)=><option key={item.id} value={item.id}>{item.label}</option>)}
  </select></AdminField>;
}

function Text({name,label,value,required=false,max=120,min}:{name:string;label:string;value?:string|null;required?:boolean;max?:number;min?:number}){
  return <AdminField label={label}><AdminInput name={name} defaultValue={value??''} maxLength={max} minLength={min} required={required}/></AdminField>;
}

function Pager({page,more,setPage}:{page:number;more:boolean;setPage:(page:number)=>void}){
  if(page===0&&!more)return null;
  return <div className="adm-tools"><AdminButton disabled={page===0} onClick={()=>setPage(page-1)}>Anterior</AdminButton>
    <span>Página {page+1}</span><AdminButton disabled={!more} onClick={()=>setPage(page+1)}>Próxima</AdminButton></div>;
}

export function CrmWorkspace({profile,screen,initial,opportunityId}:{profile:AdminProfile;screen:Screen;initial?:Opportunity;opportunityId?:string}){
  const router=useRouter();
  const can:Can=(grant)=>permits(profile,grant);
  const [notice,setNotice]=useState<{message:string;error?:boolean}|null>(null);
  const show=useCallback<Show>((message,error)=>setNotice({message,error}),[]);
  const [revision,setRevision]=useState(0);
  const [busy,setBusy]=useState(false);
  const [pending,setPending]=useState<{key:string;command?:CrmCommand}|null>(null);
  const locked=useRef(false);
  useEffect(()=>{const key=sessionStorage.getItem(operationKey);if(key)setPending({key});},[]);

  function finish(){sessionStorage.removeItem(operationKey);setPending(null);setRevision((n)=>n+1);show('Operação confirmada.');}
  async function execute(command:CrmCommand,key:string){
    locked.current=true;
    setBusy(true);
    try{
      sessionStorage.setItem(operationKey,key);
      setPending({key,command});
      const {status,body}=await send({action:'write',key,command});
      if(status!==200){
        if(status<500){sessionStorage.removeItem(operationKey);setPending(null);}
        if(status===409)setRevision((n)=>n+1);
        throw new Error(body.mensagem??'Operação indisponível.');
      }
      const result=crmResults.write.parse(body);
      finish();
      if(command.op==='create')router.push(root+'/'+result.id);
      return result.id;
    }catch(error){
      show(error instanceof Error?error.message:'Consulte a referência da operação.',true);
      return null;
    }finally{setBusy(false);locked.current=false;}
  }
  const write:Write=async (command)=>{
    if(locked.current||pending)return null;
    const result=crmCommand.safeParse(command);
    if(!result.success){show('Confira os campos informados.',true);return null;}
    return execute(result.data,crypto.randomUUID());
  };
  async function recover(){
    if(!pending||locked.current)return;
    locked.current=true;setBusy(true);
    try{
      const saved=await read({op:'recover',id:pending.key});
      if(saved){finish();if(pending.command?.op==='create')router.push(root+'/'+saved.id);}
      else if(!pending.command){sessionStorage.removeItem(operationKey);setPending(null);setRevision((n)=>n+1);show('A operação anterior não foi registrada. Você pode preencher o formulário novamente.');}
      else show('A operação ainda não foi registrada. Use a mesma referência para tentar de novo.');
    }catch(error){show(error instanceof Error?error.message:'Consulta indisponível.',true);}
    finally{setBusy(false);locked.current=false;}
  }

  const owners=useRead({op:'owners'},revision,show)??[];
  const available=busy||pending!==null;
  const tabs=[{id:'pipeline',href:root,name:'Funil'},{id:'tasks',href:root+'/follow-up',name:'Follow-up'},
    ...(can('crm.campaign')?[{id:'campaigns',href:root+'/campanhas',name:'Campanhas'}]:[])];
  return <div className="adm-crm">
    <nav className="adm-breadcrumb" aria-label="Navegação CRM">
      {tabs.map((tab)=><Link key={tab.id} href={tab.href} aria-current={screen===tab.id?'page':undefined}>{tab.name}</Link>)}
    </nav>
    {notice&&<AdminNotice kind={notice.error?'error':'success'}>{notice.message}</AdminNotice>}
    {pending&&<section className="adm-card adm-crm-panel" aria-label="Recuperação">
      <p>Referência pendente: <code>{pending.key}</code></p><div className="adm-tools">
        <AdminButton disabled={busy} onClick={()=>void recover()}>Consultar operação</AdminButton>
        {pending.command&&<AdminButton disabled={busy} onClick={()=>{if(pending.command&&!locked.current)void execute(pending.command,pending.key);}}>Repetir com a mesma referência</AdminButton>}
      </div>
    </section>}
    {screen==='pipeline'&&<Pipeline profile={profile} can={can} write={write} show={show} revision={revision} owners={owners} disabled={available}/>}
    {screen==='opportunity'&&opportunityId&&<OpportunityView key={opportunityId} id={opportunityId} initial={initial} can={can}
      write={write} show={show} revision={revision} owners={owners} disabled={available}/>}
    {screen==='tasks'&&<Tasks can={can} write={write} show={show} revision={revision} disabled={available}/>}
    {screen==='campaigns'&&<Campaigns write={write} show={show} revision={revision} disabled={available}/>}
  </div>;
}

function DealFields({can,owners,value}:{can:Can;owners:OwnerList;value?:Opportunity}){
  return <>
    <Text name="interest" label="Interesse declarado" max={160} min={2} required value={value?.interest}/>
    <Select name="priority" label="Prioridade" choices={labelPairs(priorityLabels)} initial={value?.priority??'normal'}/>
    <Text name="nextAction" label="Próxima ação" max={160} value={value?.nextAction}/>
    {can('crm.values')&&<AdminField label="Valor estimado (R$)"><AdminInput name="estimate" format="money"
      defaultValue={value?.estimate==null?'':plainMoney(value.estimate)}/></AdminField>}
    {can('crm.assign')&&<Select name="owner" label="Responsável" choices={owners} initial={value?.owner}
      empty={value?'Manter responsável':'Minha conta'}/>}
  </>;
}

function dealFields(data:FormData,can:Can){
  const raw=field(data,'estimate');
  return {interest:field(data,'interest'),priority:field(data,'priority') as CrmRow['priority'],
    nextAction:field(data,'nextAction'),owner:field(data,'owner')||undefined,
    ...(can('crm.values')?{estimate:raw?readMoney(raw):null}:{})};
}

function PatientPicker({select,show,selected}:{select:(id:string)=>void;show:Show;selected?:string}){
  const [term,setTerm]=useState('');
  const people=useRead({op:'people',search:term},0,show,term.length>=2)??[];
  return <>
    <Text label="Buscar paciente por nome" name="patientSearch"/>
    <AdminButton onClick={(e)=>setTerm(field(new FormData(e.currentTarget.form!),'patientSearch'))}>Buscar pacientes</AdminButton>
    <Select name="patient" label="Paciente existente" choices={people.map((p)=>({id:p.id,label:p.name}))}
      empty="Sem vínculo" initial={selected} change={select}/>
  </>;
}

function NewDeal({can,owners,write,show,disabled,website}:{can:Can;owners:OwnerList;write:Write;show:Show;disabled:boolean;website?:{id:string;name:string}}){
  const [patient,setPatient]=useState('');
  const [duplicates,setDuplicates]=useState<CrmResult<'duplicates'>|null>(null);
  function contact(data:FormData){return {name:field(data,'name')||undefined,phone:field(data,'phone')||undefined,email:field(data,'email')||undefined};}
  async function verify(e:React.MouseEvent<HTMLButtonElement>){
    const data=new FormData(e.currentTarget.form!);
    try{setDuplicates(await read({op:'duplicates',...contact(data)}));}
    catch(error){show(error instanceof Error?error.message:'Consulta indisponível.',true);}
  }
  return <Form label={website?'Registrar solicitação como lead':'Criar oportunidade'} disabled={disabled} onSubmit={(data)=>void write({
    op:'create',patient:website?undefined:patient||undefined,appointment:website?.id,
    origin:website?'website':field(data,'origin') as CrmRow['origin'],
    channel:website?'website':field(data,'channel') as Opportunity['channel'],
    ...(!patient&&!website?contact(data):{}),reviewed:field(data,'reviewed')==='on',...dealFields(data,can),
  })}>
    {website?<p>Solicitação de {website.name}.</p>:<>
      <Select name="origin" label="Origem" choices={labelPairs(sourceLabels).filter((c)=>c.id!=='website')} initial="instagram"/>
      <Select name="channel" label="Canal" choices={labelPairs(channelLabels).filter((c)=>c.id!=='website')} initial="instagram"/>
      {can('patients.link')&&<PatientPicker select={setPatient} show={show}/>}
      {!patient&&<>
        <Text name="name" label="Nome do contato" required min={3} max={100}/>
        <Text name="phone" label="Telefone com +55" max={14}/>
        <AdminField label="E-mail do contato"><AdminInput name="email" format="email" maxLength={180}/></AdminField>
        {can('patients.link')&&<AdminButton onClick={(e)=>void verify(e)}>Verificar duplicidades</AdminButton>}
        {duplicates&&<div className="adm-crm-span" role="status">
          {duplicates.patients.length||duplicates.existingLead?<>
            <p>Possíveis duplicidades. Compare antes de cadastrar.</p>
            {duplicates.existingLead&&<p>Há um contato comercial com dados semelhantes. Confira o funil.</p>}
            {duplicates.patients.map((p)=><AdminButton key={p.id} onClick={()=>setPatient(p.id)}>Vincular {p.name}</AdminButton>)}
            <label><input type="checkbox" name="reviewed"/> Revisei a coincidência de nome</label>
          </>:<p>Nenhuma correspondência encontrada.</p>}
        </div>}
      </>}
      {patient&&<p>Paciente existente selecionado.</p>}
    </>}
    <DealFields can={can} owners={owners}/>
  </Form>;
}

type ModuleProps={can:Can;write:Write;show:Show;revision:number;disabled:boolean};
type StaffProps=ModuleProps&{owners:OwnerList};

function Pipeline({profile,can,write,show,revision,owners,disabled}:StaffProps&{profile:AdminProfile}){
  const [mode,setMode]=useState<'board'|'list'>('board');
  const [filters,setFilters]=useState<PipelineFilters>({});
  const [page,setPage]=useState(0);
  const [selected,setSelected]=useState<{row:CrmRow;stage:CrmStage}|null>(null);
  const [dragOver,setDragOver]=useState<CrmStage|null>(null);
  const dragged=useRef<CrmRow|null>(null);
  const result=useRead({...filters,op:mode,page},revision,show);
  const rows=result?.rows??[];
  const mayWrite=can('crm.write');
  function move(row:CrmRow,stage:CrmStage){
    if(!mayWrite||disabled||!transitions[row.stage].includes(stage))return;
    if(stage==='lost'||row.stage==='lost')setSelected({row,stage});
    else void write({op:'move',id:row.id,version:row.version,stage});
  }
  return <>
    <AdminTitle category="ICON CRM" title="Funil comercial" description="Acompanhe oportunidades, próximas ações e os eventos que sustentam cada etapa."/>
    {mayWrite&&<section className="adm-card adm-crm-panel">
      <details><summary>Nova oportunidade</summary><NewDeal can={can} owners={owners} write={write} show={show} disabled={disabled}/></details>
      {can('requests.read')&&<WebsiteInbox can={can} owners={owners} write={write} show={show} disabled={disabled} revision={revision}/>}
    </section>}
    <section className="adm-card adm-crm-panel">
      <div className="adm-tools" role="group" aria-label="Visualização">
        <AdminButton aria-pressed={mode==='board'} onClick={()=>{setMode('board');setPage(0);}}>Kanban</AdminButton>
        <AdminButton aria-pressed={mode==='list'} onClick={()=>{setMode('list');setPage(0);}}>Lista</AdminButton>
      </div>
      <Form label="Aplicar filtros" onSubmit={(data)=>{setPage(0);setFilters({search:field(data,'search'),
        origin:(field(data,'origin')||undefined) as PipelineFilters['origin'],stage:(field(data,'stage')||undefined) as PipelineFilters['stage'],
        owner:field(data,'owner')||undefined});}}>
        <Text name="search" label="Buscar oportunidade"/>
        <Select name="stage" label="Etapa do funil" choices={labelPairs(stageLabels)} empty="Todas as etapas"/>
        <Select name="origin" label="Origem do lead" choices={labelPairs(sourceLabels)} empty="Todas as origens"/>
        {owners.length>1&&<Select name="owner" label="Filtrar responsável" choices={owners} empty="Todos os responsáveis"/>}
      </Form>
      {!result&&<p role="status">Consultando o funil…</p>}
      {mode==='board'&&result&&<div className="adm-crm-board" role="region" tabIndex={0} aria-label="Quadro de etapas do funil"
        onDragOver={(event)=>{
          if(!dragged.current)return;
          const board=event.currentTarget;
          const {left,right}=board.getBoundingClientRect();
          if(event.clientX-left<36)board.scrollLeft-=20;
          if(right-event.clientX<36)board.scrollLeft+=20;
        }}>
        {stages.filter((stage)=>!filters.stage||filters.stage===stage).map((stage)=><section key={stage} className="adm-crm-column"
          aria-label={stageLabels[stage]} data-over={dragOver===stage}
          onDragOver={(e)=>{if(dragged.current&&transitions[dragged.current.stage].includes(stage)){e.preventDefault();setDragOver(stage);}}}
          onDragLeave={(e)=>{if(!e.currentTarget.contains(e.relatedTarget as Node|null))setDragOver(null);}}
          onDrop={(e)=>{e.preventDefault();if(dragged.current)move(dragged.current,stage);dragged.current=null;setDragOver(null);}}>
          <h2>{stageLabels[stage]} <span>{result.counts[stage]??0}</span></h2>
          {rows.filter((row)=>row.stage===stage).map((row)=><article key={row.id} className="adm-card adm-crm-deal"
            draggable={mayWrite&&!disabled&&transitions[row.stage].length>0}
            onDragStart={(e)=>{dragged.current=row;e.dataTransfer.effectAllowed='move';e.dataTransfer.setData('text/plain','crm-opportunity');}}
            onDragEnd={()=>{dragged.current=null;setDragOver(null);}}>
            <Link href={root+'/'+row.id}>{row.name}</Link>
            {row.interest&&<p>{row.interest}</p>}
            {row.nextAction&&<p>{row.nextAction}</p>}
            <small>{sourceLabels[row.origin]} · {priorityLabels[row.priority]}</small>
            <MovePicker row={row} enabled={mayWrite&&!disabled} move={move}/>
          </article>)}
        </section>)}
      </div>}
      {mode==='list'&&result&&(rows.length?<AdminTable caption="Lista de oportunidades" columns={['Oportunidade','Etapa','Origem','Responsável','Próxima ação','Ações']}
        rows={rows.map((row)=>({id:row.id,cells:[<Link key="name" href={root+'/'+row.id}>{row.name}</Link>,stageLabels[row.stage],sourceLabels[row.origin],
          owners.find((o)=>o.id===row.owner)?.label??shortId(row.owner),row.nextAction??'—',<MovePicker key="move" row={row} enabled={mayWrite&&!disabled} move={move}/>]}))}/>
        :<AdminEmpty title="Nenhuma oportunidade" description="Ajuste os filtros ou cadastre um contato."/>)}
      <Pager page={page} more={result?.more??false} setPage={setPage}/>
    </section>
    {selected&&<section className="adm-card adm-crm-panel" aria-label="Motivo da mudança" tabIndex={-1} ref={(node)=>{node?.focus();}}>
      <h2>{selected.stage==='lost'?'Registrar perda':'Reabrir oportunidade'}</h2>
      <Form label="Confirmar mudança" disabled={disabled} onSubmit={async (data)=>{
        if(await write({op:'move',id:selected.row.id,version:selected.row.version,stage:selected.stage,reason:field(data,'reason')}))setSelected(null);
      }}>
        <Text name="reason" label="Motivo da mudança" required min={3} max={300}/>
        <AdminButton onClick={()=>setSelected(null)}>Cancelar alteração</AdminButton>
      </Form>
    </section>}
    {profile.perfil!=='dentista'&&<Indicators revision={revision} show={show} owners={owners} origin={filters.origin} owner={filters.owner}/>}
  </>;
}

function MovePicker({row,enabled,move}:{row:CrmRow;enabled:boolean;move:(row:CrmRow,stage:CrmStage)=>void}){
  if(!enabled||!transitions[row.stage].length)return null;
  return <Form label="Mover" onSubmit={(data)=>move(row,field(data,'stage') as CrmStage)}>
    <Select name="stage" label={'Mover '+row.name+' para'} choices={labelPairs(stageLabels).filter((c)=>transitions[row.stage].includes(c.id as CrmStage))}/>
  </Form>;
}

function WebsiteInbox({can,owners,write,show,disabled,revision}:StaffProps){
  const [open,setOpen]=useState(false);
  const [page,setPage]=useState(0);
  const [term,setTerm]=useState('');
  const [active,setActive]=useState<{id:string;name:string}|undefined>();
  const requests=useRead({op:'inbox',search:term,page},revision,show,open)??[];
  return <details onToggle={(e)=>setOpen(e.currentTarget.open)}><summary>Solicitações do site</summary>
    <Form label="Buscar solicitações" onSubmit={(data)=>{setTerm(field(data,'search'));setPage(0);}}>
      <Text name="search" label="Nome ou protocolo do site"/>
    </Form>
    {requests.length?<AdminTable caption="Solicitações do site aguardando vínculo" columns={['Contato','Protocolo','Recebida','Agenda','Ação']}
      rows={requests.slice(0,25).map((r)=>({id:r.id,cells:[r.name,r.protocol,formatMoment(r.received),agendaStates[r.status]??r.status,
        <AdminButton key="select" onClick={()=>setActive(r)}>Selecionar solicitação</AdminButton>]}))}/>:<p>Nenhuma solicitação para estes filtros.</p>}
    <Pager page={page} more={requests.length>25} setPage={setPage}/>
    {active&&<NewDeal key={active.id} can={can} owners={owners} write={write} show={show} disabled={disabled} website={active}/>}
  </details>;
}

function Indicators({revision,show,owners,origin,owner}:{revision:number;show:Show;owners:OwnerList;origin?:PipelineFilters['origin'];owner?:string}){
  const [range,setRange]=useState<{from?:string;to?:string}>({});
  const [page,setPage]=useState(0);
  const result=useRead({op:'metrics',...range,page,origin,owner},revision,show);
  return <section className="adm-card adm-crm-panel">
    <h2>Indicadores comerciais</h2>
    <Form label="Atualizar período" onSubmit={(data)=>{setRange({from:field(data,'from')||undefined,to:field(data,'to')||undefined});setPage(0);}}>
      <FinanceDate name="from" label="Início do período" initial="" optional/>
      <FinanceDate name="to" label="Fim do período" initial="" optional/>
    </Form>
    <p>Período padrão de 30 dias, incluindo hoje. As taxas usam como base os leads cadastrados no período. Valores comerciais ficam separados da receita.</p>
    {result&&<>
      <MetricGrid values={[
        {label:'Oportunidades abertas',value:result.open},{label:'Perdas no período',value:result.lost},{label:'Follow-ups vencidos',value:result.overdue},
        {label:'Tempo médio de conversão',value:result.meanDays===null?'—':result.meanDays.toLocaleString('pt-BR')+' dias'},
        {label:'Orçamentos apresentados',value:result.presented??'—'},{label:'Orçamentos aprovados',value:result.approved??'—'},
        {label:'Valor estimado em aberto',value:amount(result.estimatedValue)},{label:'Valor aprovado no período',value:amount(result.approvedValue)},
        {label:'Pacientes em reativação no período',value:result.reactivation.patients},{label:'Pacientes com tarefa de reativação concluída',value:result.reactivation.done},
      ]}/>
      <div className="adm-crm-charts">
        <section><h3>Leads por origem</h3><dl>{Object.entries(sourceLabels).map(([key,label])=><div key={key}><dt>{label}</dt>
          <dd>{result.origins[key as keyof typeof sourceLabels]??0}</dd></div>)}</dl></section>
        <section><h3>Conversão por etapa</h3><dl>{stages.map((stage)=>{
          const count=result.stages[stage]??0;
          return <div key={stage}><dt>{stageLabels[stage]}</dt><dd>{count}/{result.cohort}
            {result.cohort>0?' · '+(100*count/result.cohort).toLocaleString('pt-BR',{maximumFractionDigits:1})+'%':''}</dd></div>;
        })}</dl></section>
        <section><h3>Motivos de perda</h3>{result.lossReasons.length?<dl>{result.lossReasons.map((r)=><div key={r.reason}><dt>{r.reason}</dt>
          <dd>{r.total}</dd></div>)}</dl>:<p>Sem perdas no período.</p>}</section>
      </div>
      {result.owners.length>0&&<AdminTable caption="Desempenho por responsável" columns={['Responsável','Leads no período','Convertidos','Perdidos','Abertos']}
        rows={result.owners.map((o)=>({id:o.owner,cells:[owners.find((x)=>x.id===o.owner)?.label??shortId(o.owner),o.acquired,o.converted,o.lost,o.open]}))}/>}
      <Pager page={page} more={result.owners.length===25} setPage={setPage}/>
    </>}
  </section>;
}

function OpportunityView({id,initial,can,write,show,revision,owners,disabled}:StaffProps&{id:string;initial?:Opportunity}){
  const [page,setPage]=useState(0);
  const current=useRead({op:'opportunity',id,page},revision,show)??(page===0?initial:null);
  const evidence=useRead({op:'evidence',id},revision,show);
  const [patient,setPatient]=useState('');
  if(!current)return <AdminNotice>Consultando oportunidade…</AdminNotice>;
  return <>
    <AdminTitle category="ICON CRM" title={current.name} description={stageLabels[current.stage]+' · '+sourceLabels[current.origin]+' · Versão '+current.version}/>
    <section className="adm-card adm-crm-panel">
      <h2>Oportunidade</h2>
      <dl className="adm-crm-details">
        <div><dt>Canal</dt><dd>{channelLabels[current.channel]}</dd></div>
        <div><dt>Responsável</dt><dd>{owners.find((o)=>o.id===current.owner)?.label??shortId(current.owner)}</dd></div>
        <div><dt>Prioridade</dt><dd>{priorityLabels[current.priority]}</dd></div>
        {current.interest&&<div><dt>Interesse declarado</dt><dd>{current.interest}</dd></div>}
        {current.nextAction&&<div><dt>Próxima ação</dt><dd>{current.nextAction}</dd></div>}
        {(current.phone||current.email)&&<div><dt>Contato registrado</dt><dd>{[current.phone,current.email].filter(Boolean).join(' · ')}</dd></div>}
        {can('crm.values')&&<div><dt>Valor estimado</dt><dd>{amount(current.estimate)}</dd></div>}
        {current.patient&&can('patients.read')&&<div><dt>Cadastro</dt><dd><Link href={'/admin/pacientes/'+current.patient}>Abrir perfil do paciente</Link></dd></div>}
      </dl>
      {can('crm.write')&&<>
        <details><summary>Editar oportunidade</summary><Form key={current.version} label="Salvar oportunidade" disabled={disabled}
          onSubmit={(data)=>void write({op:'edit',id,version:current.version,...dealFields(data,can)})}>
          <DealFields can={can} owners={owners} value={current}/>
        </Form></details>
        {!current.patient&&can('patients.link')&&<details><summary>Vincular paciente existente</summary>
          <Form label="Confirmar vínculo do paciente" disabled={disabled} onSubmit={(data)=>void write({
            op:'identity',id,version:current.version,patient,reason:field(data,'reason')})}>
            <PatientPicker select={setPatient} show={show}/><Text name="reason" label="Justificativa do vínculo" required min={3} max={300}/>
          </Form>
        </details>}
        {transitions[current.stage].length>0&&<details><summary>Alterar etapa</summary>
          <Form label="Confirmar etapa" disabled={disabled} onSubmit={(data)=>void write({op:'move',id,version:current.version,
            stage:field(data,'stage') as CrmStage,reason:field(data,'reason')||undefined})}>
            <Select name="stage" label="Próxima etapa" choices={labelPairs(stageLabels).filter((c)=>transitions[current.stage].includes(c.id as CrmStage))}/>
            <Text name="reason" label="Motivo para perda ou reabertura" max={300}/>
          </Form>
        </details>}
      </>}
    </section>
    <section className="adm-card adm-crm-panel">
      <h2>Agenda e orçamentos</h2>
      <p>Agenda: {current.appointment?`${agendaStates[current.appointment.status]??current.appointment.status} · ${formatMoment(current.appointment.starts)}`:'Sem atendimento vinculado visível.'}</p>
      <p>Orçamento: {current.budget?<><Link href={'/admin/orcamentos/'+current.budget.id}>{quoteStates[current.budget.status]??current.budget.status}</Link>
        {current.budget.approved!=null&&' · '+money(current.budget.approved)+' aprovados'}</>:'Sem orçamento vinculado visível.'}</p>
      {can('crm.write')&&current.patient&&evidence&&current.stage!=='lost'&&current.stage!=='converted'&&
        (evidence.appointments.length>0||evidence.budgets.length>0)&&<details><summary>Vincular eventos existentes</summary>
          <Form label="Salvar vínculos" disabled={disabled} onSubmit={(data)=>void write({op:'link',id,version:current.version,
            appointment:field(data,'appointment')||undefined,budget:field(data,'budget')||undefined})}>
            {evidence.appointments.length>0&&<Select name="appointment" label="Atendimento da Agenda"
              choices={evidence.appointments.map((a)=>({id:a.id,label:`${formatMoment(a.starts)} · ${agendaStates[a.status]??a.status}`}))} empty="Manter atendimento"/>}
            {evidence.budgets.length>0&&<Select name="budget" label="Orçamento da V16"
              choices={evidence.budgets.map((b)=>({id:b.id,label:`${formatMoment(b.created)} · ${quoteStates[b.status]??b.status}`}))} empty="Manter orçamento"/>}
          </Form>
        </details>}
    </section>
    <section className="adm-card adm-crm-panel">
      <h2>Follow-up e contatos</h2>
      {(can('crm.write')||can('crm.care'))&&<details><summary>Nova tarefa</summary>
        <NewTask opportunity={current} evidence={evidence} can={can} owners={owners} write={write} disabled={disabled}/>
      </details>}
      {can('crm.write')&&<details><summary>Registrar contato ocorrido</summary>
        <ContactForm id={id} write={write} disabled={disabled}/>
      </details>}
      {current.interactions.length>0&&<AdminTable caption="Histórico de contatos" columns={['Data','Finalidade','Canal','Resultado','Autor']}
        rows={current.interactions.map((item)=>({id:item.id,cells:[formatMoment(item.happened_at),purposes[item.purpose],channelLabels[item.channel],
          outcomeLabels[item.outcome],shortId(item.actor)]}))}/>}
      <Tasks id={id} can={can} write={write} show={show} revision={revision} disabled={disabled}/>
    </section>
    {current.patient&&current.preferences&&<Preferences opportunity={current} write={write} disabled={disabled}/>}
    <section className="adm-card adm-crm-panel">
      <h2>Histórico da oportunidade</h2>
      <AdminTable caption="Versões da oportunidade" columns={['Versão','Data','Operação','Etapa','Autor','Motivo']}
        rows={current.history.map((h)=>({id:String(h.version),cells:[h.version,formatMoment(h.date),historyActions[h.operation]??h.operation,
          stageLabels[h.stage],shortId(h.actor),h.reason??'—']}))}/>
      {current.history.some((h)=>h.snapshot)&&<details>
        <summary>Ver dados de cada versão</summary>
        <AdminTable caption="Dados das versões" columns={['Versão','Interesse','Prioridade','Próxima ação','Estimativa']}
          rows={current.history.flatMap((h)=>h.snapshot?[{id:String(h.version),cells:[h.version,h.snapshot.interest,priorityLabels[h.snapshot.priority],
            h.snapshot.next_action??'—',amount(h.snapshot.estimate??null)]}]:[])}/>
      </details>}
      <Pager page={page} more={Math.max(current.history.length,current.interactions.length,current.preferences?.history.length??0)===25} setPage={setPage}/>
    </section>
  </>;
}

function NewTask({opportunity,evidence,can,owners,write,disabled}:{opportunity:Opportunity;evidence:CrmResult<'evidence'>|null;
  can:Can;owners:OwnerList;write:Write;disabled:boolean}){
  const [kind,setKind]=useState<keyof typeof taskLabels>(can('crm.care')?'care':'contact');
  const choices=can('crm.care')?labelPairs({care:taskLabels.care}):labelPairs(taskLabels).filter((x)=>x.id!=='care');
  return <Form label="Criar tarefa" disabled={disabled} onSubmit={(data)=>void write({op:'task',id:opportunity.id,kind,
    purpose:kind==='care'?'care':kind==='reactivation'?'promotion':'relationship',
    appointment:field(data,'appointment')||undefined,owner:field(data,'owner')||undefined,
    channel:(field(data,'channel')||undefined) as keyof typeof promotionChannels|undefined,
    name:kind==='care'?taskLabels.care:field(data,'name'),due:field(data,'due'),remind:field(data,'remind'),priority:field(data,'priority') as CrmRow['priority'],
  })}>
    <Select name="kind" label="Tipo de follow-up" choices={choices} initial={kind} change={(k)=>setKind(k as keyof typeof taskLabels)}/>
    {kind==='care'?<Select name="appointment" label="Atendimento concluído para retorno"
      choices={(evidence?.appointments??[]).filter((a)=>a.status==='concluido').map((a)=>({id:a.id,label:formatMoment(a.starts)}))}/>
      :<Text key={kind} name="name" label="Título da tarefa" required min={2} value={taskLabels[kind]} max={120}/>}
    {kind==='reactivation'&&<Select name="channel" label="Canal promocional autorizado" choices={labelPairs(promotionChannels)}/>}
    {can('crm.assign')&&<Select name="owner" label="Responsável da tarefa" choices={owners} empty="Responsável da oportunidade"/>}
    <FinanceDate name="due" label="Prazo do follow-up"/>
    <FinanceDate name="remind" label="Lembrete interno"/>
    <Select name="priority" label="Prioridade da tarefa" choices={labelPairs(priorityLabels)} initial="normal"/>
  </Form>;
}

function ContactForm({id,task,write,disabled}:{id:string;task?:CrmResult<'tasks'>[number];write:Write;disabled:boolean}){
  const [purpose,setPurpose]=useState<keyof typeof purposes>(task?.purpose??'relationship');
  return <Form label="Salvar contato ocorrido" disabled={disabled} onSubmit={(data)=>void write({op:'contact',id,task:task?.id,
    channel:field(data,'channel') as Opportunity['channel'],purpose,outcome:field(data,'outcome') as keyof typeof outcomeLabels,
    occurred:new Date().toISOString(),
  })}>
    {!task&&<Select name="purpose" label="Finalidade do contato" choices={labelPairs({relationship:purposes.relationship,promotion:purposes.promotion})}
      initial={purpose} change={(value)=>setPurpose(value as keyof typeof purposes)}/>}
    <Select key={purpose} name="channel" label="Canal usado" choices={labelPairs(purpose==='promotion'?promotionChannels:channelLabels)}
      initial={task?.channel??'phone'}/>
    <Select name="outcome" label="Resultado do contato" choices={labelPairs(outcomeLabels)} initial="reached"/>
  </Form>;
}

function Tasks({id,can,write,show,revision,disabled}:ModuleProps&{id?:string}){
  const [page,setPage]=useState(0);
  const [filters,setFilters]=useState<{search?:string;state?:keyof typeof taskStateLabels}>({});
  const [selected,setSelected]=useState<string|null>(null);
  const [historyPage,setHistoryPage]=useState(0);
  const tasks=useRead({op:'tasks',id,page,...filters},revision,show);
  const task=tasks?.find((x)=>x.id===selected);
  const history=useRead({op:'task-history',id:selected??'',page:historyPage},revision,show,Boolean(selected));
  return <div className={id?'adm-crm-tasks':'adm-card adm-crm-panel'}>
    {!id&&<AdminTitle category="ICON CRM" title="Follow-up" description="Acompanhe tarefas, prazos e lembretes internos."/>}
    <Form label="Filtrar tarefas" onSubmit={(data)=>{setPage(0);setFilters({search:field(data,'search'),state:(field(data,'state')||undefined) as keyof typeof taskStateLabels|undefined});}}>
      <Text name="search" label="Buscar tarefa"/>
      <Select name="state" label="Situação da tarefa" choices={labelPairs(taskStateLabels)} empty="Todas as situações"/>
    </Form>
    {tasks&&tasks.length>0?<AdminTable caption="Tarefas de acompanhamento" columns={['Tarefa','Oportunidade','Finalidade','Prazo','Situação','Histórico']}
      rows={tasks.slice(0,25).map((t)=>({id:t.id,cells:[<Fragment key="title">{t.title}<small className="adm-crm-line">{priorityLabels[t.priority]} · {shortId(t.owner)}</small></Fragment>,
        <Link key="opportunity" href={root+'/'+t.opportunity}>{t.name}</Link>,purposes[t.purpose],<Fragment key="due">{formatDate(t.due)}{t.overdue&&<strong className="adm-crm-line">Vencida</strong>}
        {t.reminder&&<small className="adm-crm-line">Lembrete ativo</small>}</Fragment>,
        <Fragment key="state">{taskStateLabels[t.state]}{t.blocked&&<strong className="adm-crm-line">Marketing bloqueado</strong>}</Fragment>,
        <AdminButton key="task" onClick={()=>{setSelected(t.id);setHistoryPage(0);}}>Abrir tarefa</AdminButton>]}))}/>
      :tasks?<AdminEmpty title="Nenhum follow-up" description="As tarefas são registradas na oportunidade correspondente."/>:<p role="status">Consultando tarefas…</p>}
    <Pager page={page} more={(tasks?.length??0)>25} setPage={setPage}/>
    {task&&<section className="adm-crm-subpanel">
      <h2>{task.title}</h2>
      <p>{taskLabels[task.kind]} · Lembrete em {formatDate(task.remind)}</p>
      {task.state==='open'&&can(task.purpose==='care'?'crm.care':'crm.write')&&<>
        <Form key={task.version} label="Atualizar tarefa" disabled={disabled} onSubmit={(data)=>void write({
          op:'task-edit',id:task.id,purpose:task.purpose,version:task.version,state:field(data,'state') as keyof typeof taskStateLabels,
          due:field(data,'due'),remind:field(data,'remind'),priority:field(data,'priority') as CrmRow['priority'],
          reason:field(data,'reason')||undefined,
        })}>
          <Select name="state" label="Nova situação" choices={labelPairs(task.blocked?{cancelled:taskStateLabels.cancelled}:taskStateLabels)}
            initial={task.blocked?'cancelled':'open'}/>
          <FinanceDate name="due" label="Atualizar prazo" initial={task.due}/>
          <FinanceDate name="remind" label="Atualizar lembrete" initial={task.remind}/>
          <Select name="priority" label="Atualizar prioridade" choices={labelPairs(priorityLabels)} initial={task.priority}/>
          {task.purpose!=='care'&&<Text name="reason" label="Motivo da atualização" max={300}/>}
        </Form>
        {!task.blocked&&<details><summary>Registrar contato desta tarefa</summary><ContactForm id={task.opportunity} task={task} write={write} disabled={disabled}/></details>}
      </>}
      {history&&<AdminTable caption="Histórico da tarefa" columns={['Versão','Data','Situação','Prazo','Lembrete','Autor','Motivo']}
        rows={history.slice(0,25).map((h)=>({id:String(h.version),cells:[h.version,formatMoment(h.happened_at),taskStateLabels[h.state],
          formatDate(h.due),formatDate(h.remind),shortId(h.actor),h.detail??'—']}))}/>}
      <Pager page={historyPage} more={(history?.length??0)>25} setPage={setHistoryPage}/>
    </section>}
  </div>;
}

function Preferences({opportunity,write,disabled}:{opportunity:Opportunity;write:Write;disabled:boolean}){
  const [action,setAction]=useState<keyof typeof preferenceLabels>('consent');
  const preferences=opportunity.preferences;
  if(!preferences)return null;
  return <section className="adm-card adm-crm-panel">
    <h2>Preferências de comunicação</h2>
    <p>Marketing {preferences.blocked?'bloqueado':'sem bloqueio global'}. Elegibilidade por canal: {
      Object.entries(preferences.channels).map(([channel,allowed])=>channelLabels[channel as keyof typeof channelLabels]+(allowed?' autorizado':' indisponível')).join(' · ')
    }.</p>
    <Form label="Registrar preferência" disabled={disabled} onSubmit={(data)=>void write({
      op:'preference',id:opportunity.id,preference:action,channel:(field(data,'channel')||undefined) as keyof typeof promotionChannels|undefined,
      evidence:field(data,'evidence'),
    })}>
      <Select name="preference" label="Evento de privacidade" choices={labelPairs(preferenceLabels)} initial={action}
        change={(value)=>setAction(value as keyof typeof preferenceLabels)}/>
      {(action==='consent'||action==='revoke')&&<Select name="channel" label="Canal da preferência" choices={labelPairs(promotionChannels)}/>}
      <Text name="evidence" label="Origem da manifestação" min={3} max={160} required/>
    </Form>
    {preferences.history.length>0&&<AdminTable caption="Histórico de preferências" columns={['Data','Evento','Canal','Base registrada','Origem','Autor']}
      rows={preferences.history.map((p)=>({id:p.id,cells:[formatMoment(p.recorded_at),preferenceLabels[p.action],p.channel?channelLabels[p.channel]:'Global',
        p.legal_basis==='consent'?'Consentimento':'Manifestação do titular',p.source_note,shortId(p.actor)]}))}/>}
  </section>;
}

type Campaign=CrmResult<'campaigns'>[number];
function CampaignForm({current,write,disabled}:{current?:Campaign;write:Write;disabled:boolean}){
  return <Form label={current?'Salvar campanha':'Criar campanha'} disabled={disabled||current?.state==='archived'}
    onSubmit={(data)=>void write({op:'campaign',id:current?.id,version:current?.version,name:field(data,'name'),purpose:field(data,'purpose'),
      basis:'consent',channel:field(data,'channel') as Campaign['channel'],origin:(field(data,'origin')||undefined) as NonNullable<Campaign['origin']>|undefined,
      template:field(data,'template'),state:current?field(data,'state') as Campaign['state']:'draft',
    })}>
    <Text name="name" label="Nome da campanha" value={current?.name} min={3} max={100} required/>
    <Text name="purpose" label="Finalidade promocional" value={current?.purpose} min={3} max={160} required/>
    <Select name="channel" label="Canal planejado" choices={labelPairs(promotionChannels)} initial={current?.channel}/>
    <Select name="origin" label="Segmento por origem comercial" choices={labelPairs(sourceLabels)} empty="Todas as origens" initial={current?.origin??''}/>
    {current&&<Select name="state" label="Estado da campanha" choices={labelPairs(campaignLabels)} initial={current.state}/>}
    <AdminField label="Modelo de mensagem"><textarea name="template" rows={4} minLength={3} maxLength={1600} required
      defaultValue={current?.template}/></AdminField>
    <p className="adm-crm-span">Base legal disponível: consentimento por canal. Use {'{{clinica}}'} para inserir o nome da clínica.</p>
  </Form>;
}
function Campaigns({write,show,revision,disabled}:Omit<ModuleProps,'can'>){
  const [term,setTerm]=useState('');
  const [page,setPage]=useState(0);
  const [selected,setSelected]=useState<Campaign|null>(null);
  const [historyPage,setHistoryPage]=useState(0);
  const campaigns=useRead({op:'campaigns',page,search:term},revision,show);
  const active=campaigns?.find((c)=>c.id===selected?.id)??selected;
  const preview=useRead({op:'preview',id:active?.id??'',page:historyPage},revision,show,Boolean(active));
  return <>
    <AdminTitle category="ICON CRM" title="Campanhas" description="Planeje finalidades, modelos e segmentos com consentimento vigente. As prévias usam apenas dados agregados."/>
    <section className="adm-card adm-crm-panel"><details><summary>Nova campanha</summary><CampaignForm write={write} disabled={disabled}/></details></section>
    <section className="adm-card adm-crm-panel">
      <Form label="Buscar campanhas" onSubmit={(data)=>{setTerm(field(data,'search'));setPage(0);}}>
        <Text name="search" label="Buscar pelo nome"/>
      </Form>
      {campaigns&&campaigns.length>0?<AdminTable caption="Planejamento de campanhas" columns={['Campanha','Canal','Etapa','Ação']}
        rows={campaigns.slice(0,25).map((c)=>({id:c.id,cells:[c.name,channelLabels[c.channel],campaignLabels[c.state],
          <AdminButton key="campaign" onClick={()=>{setSelected(c);setHistoryPage(0);}}>Abrir campanha</AdminButton>]}))}/>:<p>Nenhuma campanha para estes filtros.</p>}
      <Pager page={page} more={(campaigns?.length??0)>25} setPage={setPage}/>
    </section>
    {active&&<section className="adm-card adm-crm-panel">
      <h2>{active.name}</h2>
      <CampaignForm key={active.id+':'+active.version} current={active} write={write} disabled={disabled}/>
      {preview&&<>
        <h3>Prévia da mensagem</h3><p className="adm-crm-template">{preview.message}</p>
        <p>{preview.audience} paciente(s) elegível(is) pelo consentimento, canal e segmento atuais.</p>
        <AdminTable caption="Versões da campanha" columns={['Versão','Data','Estado','Autor']}
          rows={preview.history.map((h)=>({id:String(h.version),cells:[h.version,formatMoment(h.happened_at),campaignLabels[h.snapshot.state],shortId(h.actor)]}))}/>
        <Pager page={historyPage} more={preview.history.length===25} setPage={setHistoryPage}/>
      </>}
    </section>}
  </>;
}
