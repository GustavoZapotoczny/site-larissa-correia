'use client';

import { adminAction } from '@/lib/admin/client-session';

import Link from 'next/link';
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { useRouter } from 'next/navigation';
import { AdminButton, AdminEmpty, AdminField, AdminInput, AdminNotice, AdminTable, AdminTitle, MetricGrid } from './Primitives';
import { FinanceDate, field } from './FinanceForms';
import { eventGrant, labEventNames, labResults, labStates, labTransitions, type LabCommand, type LabQuery, type LabResult } from '@/lib/admin/lab';
import { permits, type AdminProfile, type Permission } from '@/lib/admin/permissions';
import { localToday, money, plainMoney, readMoney, simpleDate } from '@/lib/admin/treatment';
import { inventoryResults, readStockQuantity, formatStockQuantity } from '@/lib/admin/inventory';
import { AdminDrawer } from './Drawer';

const api='/api/admin/laboratorio';
const storage='icon-lab-operation';
const root='/admin/laboratorio';
const empty:LabResult<'options'>={suppliers:[],partners:[],catalog:[],categories:[],centers:[],agendaServices:[],plans:[]};
type Options=LabResult<'options'>;
type Order=LabResult<'order'>;
type Filters=Extract<LabQuery,{op:'orders'|'options'|'metrics'}>;
type Write=(command:LabCommand)=>Promise<string|null>;
type Show=(message:string,error?:boolean)=>void;
type Can=(permission:Permission)=>boolean;
const errorText=(error:unknown)=>error instanceof Error?error.message:'Registro indisponível.';
const option=(id:string,name:string)=>({id,name});
const orderNumber=(number:number)=>'OS-'+String(number).padStart(5,'0');
const currency=(value:number|null)=>value===null?'—':money(value);
const displayDate=(value:string|null)=>value?simpleDate(value.slice(0,10)):'—';
const archNames={upper:'Superior',lower:'Inferior',both:'Ambas'};
const referenceNames={impression:'Moldagem','digital-model':'Modelo digital',photo:'Fotografia',stl:'STL'};

async function send(payload:unknown,path=api){
  const r=await adminAction(path,payload);
  return {status:r.status,body:await r.json()};
}
async function read<K extends LabQuery['op']>(query:LabQuery&{op:K}):Promise<LabResult<K>>{
  const {status,body}=await send({action:'read',query});
  if(status!==200)throw new Error(body.mensagem??'Consulta indisponível.');
  return labResults[query.op].parse(body) as LabResult<K>;
}
function Form({children,label,disabled,action}:{children:ReactNode;label:string;disabled?:boolean;action:(data:FormData)=>void}){
  function submit(e:FormEvent<HTMLFormElement>){e.preventDefault();action(new FormData(e.currentTarget));}
  return <form className="adm-finance-form" onSubmit={submit}><fieldset disabled={disabled}>{children}
    <AdminButton type="submit" tone="primary">{label}</AdminButton></fieldset></form>;
}
function Pick({name,label,items,initial,optional,onChange}:{name:string;label:string;items:{id:string;name:string}[];
  initial?:string;optional?:boolean;onChange?:(value:string)=>void}){
  return <AdminField label={label}><select name={name} aria-label={label} defaultValue={initial??''} required={!optional}
    onChange={(e)=>onChange?.(e.target.value)}><option value="">{optional?'Todas as opções':'Selecione'}</option>
    {items.map((item)=><option key={item.id} value={item.id}>{item.name}</option>)}</select></AdminField>;
}
function TextField({name,label,value,limit=120,optional=false}:{name:string;label:string;value?:string|null;limit?:number;optional?:boolean}){
  return <AdminField label={label}><AdminInput name={name} defaultValue={value??''} maxLength={limit} required={!optional}/></AdminField>;
}
function Reason({optional=false}:{optional?:boolean}){
  return <AdminField label={optional?'Observação da ordem':'Justificativa'}><AdminInput name="reason" minLength={optional?undefined:2} maxLength={500} required={!optional}/></AdminField>;
}
function NumberField({name,label,value,min=1,max=100}:{name:string;label:string;value?:number;min?:number;max?:number}){
  return <AdminField label={label}><input name={name} type="number" min={min} max={max} step={1} defaultValue={value} required/></AdminField>;
}
function MoneyField({name,label,value}:{name:string;label:string;value?:number|null}){
  return <AdminField label={label}><AdminInput name={name} format="money" defaultValue={value==null?undefined:plainMoney(value)} required/></AdminField>;
}
function Pager({page,rows,change,disabled}:{page:number;rows:number;change:(value:number)=>void;disabled?:boolean}){
  return page>0||rows>=25?<div className="adm-tools"><AdminButton disabled={disabled||page===0} onClick={()=>change(page-1)}>Anterior</AdminButton>
    <span>Página {page+1}</span><AdminButton disabled={disabled||rows<25} onClick={()=>change(page+1)}>Próxima</AdminButton></div>:null;
}

export function LabWorkspace({profile,screen,initialOptions,initialOrders,initialMetrics,initialOrder,patient,plan}:{
  profile:AdminProfile;screen:'central'|'partners'|'order';initialOptions:Options|null;initialOrders:LabResult<'orders'>;
  initialMetrics:LabResult<'metrics'>|null;initialOrder:Order|null;patient?:string;plan?:string;
}){
  const router=useRouter();
  const [options,setOptions]=useState(initialOptions??empty);
  const [order,setOrder]=useState(initialOrder);
  const [notice,setNotice]=useState<{message:string;error?:boolean}|null>(null);
  const [pending,setPending]=useState<{key:string;command?:LabCommand}|null>(null);
  const [busy,setBusy]=useState(false);
  const [revision,setRevision]=useState(0);
  const lock=useRef(false);
  const can:Can=(permission)=>permits(profile,permission);
  const show:Show=(message,error)=>setNotice({message,error});
  useEffect(()=>{const key=sessionStorage.getItem(storage);if(key)setPending({key});},[]);
  function clear(){sessionStorage.removeItem(storage);setPending(null);}
  async function complete(){
    clear();setRevision((n)=>n+1);show('Operação confirmada.');
    try{
      setOptions(await read({op:'options',patient,plan}));
      if(order)setOrder(await read({op:'order',id:order.id}));
    }catch{show('Operação confirmada. Atualize a página para rever os registros.');}
  }
  async function write(command:LabCommand,key=crypto.randomUUID()){
    if(lock.current)return null;
    lock.current=true;setBusy(true);setPending({key,command});
    try{
      sessionStorage.setItem(storage,key);
      const {status,body}=await send({action:'write',key,command});
      if(status!==200){if(status<500)clear();throw new Error(body.mensagem??'Operação indisponível.');}
      const {id}=labResults.write.parse(body);
      await complete();
      if(command.op==='create')router.push(root+'/'+id);
      return id;
    }catch(error){show(errorText(error),true);return null;}
    finally{setBusy(false);lock.current=false;}
  }
  async function recover(){
    if(!pending||lock.current)return;
    lock.current=true;setBusy(true);
    try{if(await read({op:'recover',id:pending.key}))await complete();
      else show('A referência ainda não está registrada. Confira a ordem antes de repetir.');}
    catch(error){show(errorText(error),true);}
    finally{setBusy(false);lock.current=false;}
  }
  const shared={options,can,show,write,disabled:busy||Boolean(pending)};
  return <div className="adm-finance adm-lab">
    <AdminTitle title={screen==='order'&&order?orderNumber(order.number):screen==='partners'?'Laboratórios parceiros':'Central laboratorial'}
      category="ICON · Laboratório" description={screen==='order'?'Ordem de serviço e acompanhamento interno.':
        screen==='partners'?'Catálogo comercial vinculado aos fornecedores do financeiro.':'Acompanhe prazos, etapas e entregas de trabalhos.'}/>
    <nav className="adm-tools" aria-label="Áreas do laboratório">
      <Link className="adm-button adm-secondary" href={root}>Central laboratorial</Link>
      {can('lab.manage')&&<Link className="adm-button adm-secondary" href={root+'/parceiros'}>Laboratórios parceiros</Link>}
    </nav>
    {notice&&<AdminNotice kind={notice.error?'error':'success'}>{notice.message}</AdminNotice>}
    {pending&&<section className="adm-card adm-finance-panel"><h2>Confirmação pendente</h2><p>Referência {pending.key}</p>
      <div className="adm-tools"><AdminButton disabled={busy} onClick={()=>void recover()}>Consultar confirmação</AdminButton>
        {pending.command&&<AdminButton disabled={busy} onClick={()=>pending.command&&void write(pending.command,pending.key)}>Repetir mesma referência</AdminButton>}
        <AdminButton disabled={busy} onClick={()=>{if(window.confirm('Confira o histórico antes de iniciar outra operação.')){clear();setRevision((n)=>n+1);}}}>Voltar à consulta</AdminButton>
      </div></section>}
    {screen==='central'&&<Central {...shared} revision={revision} initialOrders={initialOrders} initialMetrics={initialMetrics} patient={patient} plan={plan}/>}
    {screen==='partners'&&<Partners {...shared} revision={revision}/>}
    {screen==='order'&&(order?<OrderWorkspace {...shared} order={order}/>:<AdminEmpty title="Ordem indisponível" description="Consulte a central laboratorial."/>)}
  </div>;
}
type Shared={options:Options;can:Can;show:Show;write:Write;disabled:boolean};

function Central({initialOrders,initialMetrics,patient,plan,revision,...props}:Shared&{
  initialOrders:LabResult<'orders'>;initialMetrics:LabResult<'metrics'>|null;patient?:string;plan?:string;revision:number;
}){
  const [query,setQuery]=useState<Filters>({op:'orders',patient,plan,page:0});
  const [rows,setRows]=useState(initialOrders),[metrics,setMetrics]=useState(initialMetrics),[loading,setLoading]=useState(false);
  const [creating,setCreating]=useState(false);
  const request=useRef(0);
  const fetchPage=useRef<()=>void>(()=>{});
  fetchPage.current=()=>{
    const seq=++request.current;setLoading(true);
    void Promise.all([read(query),read({...query,op:'metrics'})]).then(([list,values])=>{
      if(seq===request.current){setRows(list as LabResult<'orders'>);setMetrics(values);}
    }).catch((error)=>{if(seq===request.current)props.show(errorText(error),true);})
      .finally(()=>{if(seq===request.current)setLoading(false);});
  };
  useEffect(()=>fetchPage.current(),[query,revision]);
  const busy=loading||props.disabled;
  return <>
    {props.can('lab.request')&&<>
      <div className="adm-auth-actions"><AdminButton tone="primary" onClick={()=>setCreating(true)}>Nova guia laboratorial</AdminButton></div>
      <AdminDrawer title="Nova guia laboratorial" open={creating} close={()=>{if(!props.disabled)setCreating(false);}}>
        {creating&&<NewOrder {...props} disabled={busy} patient={patient} planFilter={plan}/>}
      </AdminDrawer>
    </>}
    <section className="adm-card adm-finance-panel"><Form label="Filtrar ordens e indicadores" disabled={busy} action={(data)=>setQuery({
      op:'orders',patient,plan,page:0,search:field(data,'search')||undefined,supplier:field(data,'supplier')||undefined,
      state:(field(data,'state')||'all') as Filters['state'],from:field(data,'from')||undefined,to:field(data,'to')||undefined,
    })}>
      <TextField name="search" label="Número, laboratório, trabalho ou paciente" optional/>
      <Pick name="supplier" label="Laboratório" items={props.options.partners} optional/>
      <AdminField label="Etapa"><select name="state" aria-label="Etapa"><option value="all">Todas</option><option value="overdue">Atrasados</option>
        {Object.entries(labStates).map(([key,name])=><option key={key} value={key}>{name}</option>)}</select></AdminField>
      <FinanceDate name="from" label="Indicadores de" optional initial=""/><FinanceDate name="to" label="Indicadores até" optional initial=""/>
    </Form></section>
    {metrics&&<>
      <MetricGrid values={[
        {label:'Entregas previstas na janela',value:metrics.due},{label:'Trabalhos atrasados',value:metrics.late},
        {label:'Produção média em dias',value:metrics.production??'—'},{label:'Retrabalhos na janela',value:metrics.reworks},
        ...(metrics.cost===null?[]:[{label:'Custos reconhecidos na janela',value:money(metrics.cost)}]),
      ]}/>
      <AdminTable caption="Trabalhos por etapa" columns={['Etapa','Ordens']} rows={Object.entries(labStates).map(([key,text])=>({
        id:key,cells:[text,metrics.stages[key]??0],
      }))}/>
    </>}
    <AdminTable caption="Ordens laboratoriais" columns={['Ordem','Trabalho','Laboratório','Paciente','Entrega prevista','Etapa','Custo contratado']}
      rows={rows.map((row)=>({id:row.id,cells:[<Link key={row.id} className="adm-inline-link" href={root+'/'+row.id}>{orderNumber(row.number)}</Link>,
        row.work,row.laboratory,row.patient??'—',simpleDate(row.expected_on),labStates[row.state]+(row.overdue?' · Em atraso':''),currency(row.total)]}))}/>
    <Pager page={query.page??0} rows={rows.length} disabled={busy} change={(page)=>setQuery({...query,page})}/>
    {metrics&&<details className="adm-card adm-finance-panel"><summary>Desempenho dos fornecedores</summary>
      <AdminTable caption="Desempenho por laboratório" columns={['Laboratório','Entregues','No prazo','Atrasos abertos','Retrabalhos','Custos reconhecidos']}
        rows={metrics.suppliers.map((row)=>({id:row.laboratory,cells:[row.laboratory,row.delivered,row.on_time,row.late,row.reworks,currency(row.cost)]}))}/></details>}
  </>;
}

type Spec=NonNullable<Order['versions'][number]['specification']>;
function Specification({initial}:{initial?:Spec|null}){
  return <>
    <TextField name="material" label="Material" value={initial?.material}/>
    <TextField name="shade" label="Cor" value={initial?.shade} limit={80} optional/>
    <Pick name="arch" label="Arcada" items={Object.entries(archNames).map(([id,name])=>option(id,name))} initial={initial?.arch??undefined} optional/>
    <TextField name="teeth" label="Dentes FDI separados por espaço" value={initial?.teeth?.join(' ')} optional/>
    <AdminField label="Especificações e observações técnicas"><textarea name="technical" maxLength={1000} rows={3} defaultValue={initial?.technical??''}/></AdminField>
    <AdminField label="Referências internas, uma por linha"><textarea name="refs" rows={3} maxLength={960}
      placeholder="stl:MODELO-FICTICIO-001" defaultValue={initial?.references?.map((v)=>v.kind+':'+v.code).join('\n')??''}/></AdminField>
    <p className="adm-caption">Tipos de referência: impression, digital-model, photo e stl. Use identificadores internos, sem URLs. O armazenamento de arquivos está indisponível nesta instância.</p>
  </>;
}
function contract(data:FormData){
  return {
    material:field(data,'material'),shade:field(data,'shade'),technical:field(data,'technical'),
    teeth:field(data,'teeth').split(/[\s,]+/).filter(Boolean).map(Number),arch:(field(data,'arch')||undefined) as NonNullable<Spec['arch']>|undefined,
    references:field(data,'refs').split('\n').map((line)=>line.trim()).filter(Boolean).map((line)=>{
      const [kind,...code]=line.split(':');
      return {kind:kind as keyof typeof referenceNames,code:code.join(':').trim()};
    }),due:field(data,'due')||undefined,quantity:Number(field(data,'quantity')),price:readMoney(field(data,'price')),reason:field(data,'reason'),
  };
}

function NewOrder({options,patient,planFilter,write,disabled,show}:Shared&{patient?:string;planFilter?:string}){
  const [plans,setPlans]=useState(options.plans),[plan,setPlan]=useState(planFilter??'');
  const [service,setService]=useState('');
  const [page,setPage]=useState(0);
  const current=plans.find((item)=>item.id===plan),selected=options.catalog.find((item)=>item.id===service);
  async function browse(next:number){
    try{const result=await read({op:'options',patient,plan:planFilter,page:next});setPlans(result.plans);setPlan('');setPage(next);}
    catch(error){show(errorText(error),true);}
  }
  return <>
    <Pager page={page} rows={plans.length} change={(next)=>void browse(next)} disabled={disabled}/>
    <Form label="Criar rascunho" disabled={disabled} action={(data)=>{if(!current){show('Selecione o plano de tratamento.',true);return;}void write({
      op:'create',plan,item:field(data,'item'),service:field(data,'service'),appointment:field(data,'appointment'),...contract(data),
    });}}>
      <Pick name="plan" label="Plano de tratamento" initial={plan} items={plans.map((p)=>option(p.id,p.patient+' · '+p.title))} onChange={setPlan}/>
      {current&&<>
        <Pick key={current.id+'-item'} name="item" label="Procedimento no plano" items={current.items}/>
        <Pick key={current.id+'-appt'} name="appointment" label="Atendimento de origem" items={current.appointments.map((a)=>option(a.id,displayDate(a.starts_at)+' · '+a.protocol.slice(-8)))}/>
        <Pick name="service" label="Trabalho do catálogo" items={options.catalog.filter((s)=>s.active).map((s)=>option(s.id,
          (options.partners.find((p)=>p.id===s.supplier)?.name??'Laboratório')+' · '+s.name))} onChange={setService}/>
        <Specification/><NumberField name="quantity" label="Quantidade" value={1}/>
        <MoneyField key={service} name="price" label="Custo unitário contratado (R$)" value={selected?.price}/>
        <FinanceDate name="due" label="Previsão de entrega" optional initial=""/><Reason optional/>
      </>}
    </Form>
    {!current&&<p>Selecione um plano de tratamento no qual haja um atendimento e um procedimento elegível.</p>}
  </>;
}

function Partners({options,write,disabled,show,revision}:Shared&{revision:number}){
  const [selected,setSelected]=useState<string|null>(null);
  const [serviceId,setServiceId]=useState<string|null>(null);
  const [history,setHistory]=useState<LabResult<'partner-history'>|null>(null);
  const partner=options.partners.find((p)=>p.id===selected), service=options.catalog.find((s)=>s.id===serviceId);
  const request=useRef(0);
  const reload=useRef<()=>void>(()=>{});
  reload.current=()=>{
    const seq=++request.current;
    if(selected)void read({op:'partner-history',id:selected}).then((value)=>{if(seq===request.current)setHistory(value);})
      .catch((error)=>{if(seq===request.current)show(errorText(error),true);});
  };
  useEffect(()=>{reload.current();},[selected,revision]);
  const candidates=options.suppliers.filter((s)=>!options.partners.some((p)=>p.id===s.id));
  return <>
    <section className="adm-card adm-finance-panel"><h2>Vínculo comercial</h2>
      <p>Selecione um fornecedor já cadastrado no Financeiro.</p>
      <Form key={partner?.id??'new'} label={partner?'Salvar laboratório parceiro':'Vincular laboratório parceiro'} disabled={disabled} action={(data)=>void write({
        op:'partner',supplier:partner?.id??field(data,'supplier'),version:partner?.version??0,specialties:field(data,'specialties'),
        contact:field(data,'contact'),email:field(data,'email'),phone:field(data,'phone'),days:Number(field(data,'days')),
        terms:field(data,'terms'),active:data.has('active'),
      })}>
        {partner?<p>{partner.name}</p>:<Pick name="supplier" label="Fornecedor existente" items={candidates}/>}
        <TextField name="specialties" label="Especialidades" limit={200} value={partner?.specialties}/>
        <TextField name="contact" label="Contato comercial" limit={160} value={partner?.contact} optional/>
        <AdminField label="E-mail comercial"><AdminInput name="email" format="email" maxLength={160} defaultValue={partner?.email??''}/></AdminField>
        <TextField name="phone" label="Telefone comercial" limit={40} value={partner?.phone} optional/>
        <NumberField name="days" label="Prazo de referência em dias" max={365} value={partner?.days??7}/>
        <TextField name="terms" label="Condições comerciais" limit={400} value={partner?.terms} optional/>
        <label><input type="checkbox" name="active" defaultChecked={partner?.active??true}/> Ativo</label>
      </Form>
      {partner&&<AdminButton disabled={disabled} onClick={()=>{setSelected(null);setHistory(null);setServiceId(null);}}>Novo vínculo</AdminButton>}
    </section>
    <AdminTable caption="Laboratórios parceiros" columns={['Laboratório','Especialidades','Prazo','Situação','Ações']}
      rows={options.partners.map((p)=>({id:p.id,cells:[p.name,p.specialties,p.days,p.active?'Ativo':'Inativo',
        <AdminButton key={p.id} disabled={disabled} onClick={()=>{setSelected(p.id);setServiceId(null);setHistory(null);}}>Editar e ver catálogo</AdminButton>]}))}/>
    {partner&&<section className="adm-card adm-finance-panel"><h2>Catálogo · {partner.name}</h2>
      <Form key={service?.id??partner.id} label={service?'Salvar serviço':'Cadastrar serviço'} disabled={disabled} action={(data)=>void write({
        op:'service',id:service?.id,supplier:partner.id,version:service?.version??0,code:service?undefined:field(data,'code'),
        name:field(data,'name'),price:readMoney(field(data,'price')),days:Number(field(data,'days')),active:data.has('active'),
      })}>
        {!service&&<TextField name="code" label="Código do serviço" limit={40}/>}
        <TextField name="name" label="Nome do serviço" value={service?.name}/>
        <MoneyField name="price" label="Preço de referência (R$)" value={service?.price}/>
        <NumberField name="days" label="Prazo do serviço em dias" max={365} value={service?.days??partner.days}/>
        <label><input type="checkbox" name="active" defaultChecked={service?.active??true}/> Serviço ativo</label>
      </Form>
      {service&&<AdminButton disabled={disabled} onClick={()=>setServiceId(null)}>Novo serviço</AdminButton>}
      <AdminTable caption="Serviços por parceiro" columns={['Código','Serviço','Preço','Prazo','Situação','Ações']}
        rows={options.catalog.filter((s)=>s.supplier===partner.id).map((s)=>({id:s.id,cells:[
          s.code,s.name,currency(s.price),s.days,s.active?'Ativo':'Inativo',
          <AdminButton key={s.id} disabled={disabled} onClick={()=>setServiceId(s.id)}>Editar serviço</AdminButton>,
        ]}))}/>
      {history&&<details><summary>Histórico comercial</summary>
        <AdminTable caption="Versões do parceiro" columns={['Versão','Especialidades','Prazo','Condições','Autor','Data']}
          rows={history.partner.map((row)=>({id:String(row.version),cells:[
            row.version,row.specialties,row.lead_days,row.terms,row.actor,displayDate(row.created_at),
          ]}))}/>
        <AdminTable caption="Versões do catálogo" columns={['Código','Versão','Serviço','Preço','Prazo','Autor']}
          rows={history.catalog.map((row)=>({id:row.code+row.version,cells:[
            row.code,row.version,row.name,money(row.reference_price),row.lead_days,row.actor,
          ]}))}/>
      </details>}
    </section>}
  </>;
}

function Encounters({order,purpose}:{order:Order;purpose:'proof'|'installation'}){
  const original=order.origin_appointment;
  const items=order.appointments.filter((a)=>a.purpose===purpose&&a.id!==original&&['confirmado','concluido'].includes(a.status))
    .map((a)=>option(a.id,displayDate(a.starts_at)+' · '+(a.status==='concluido'?'Concluído':'Confirmado')));
  if(original)items.unshift(option(original,'Atendimento de origem'));
  return <Pick name="appointment" label="Atendimento da confirmação" items={items}/>;
}

function OrderWorkspace({order,options,write,can,disabled,show}:Shared&{order:Order}){
  const [next,setNext]=useState('');
  const [event,setEvent]=useState('');
  const [links,setLinks]=useState<ReturnType<typeof inventoryResults.lots.parse>>([]);
  const [results,setResults]=useState<ReturnType<typeof inventoryResults.materials.parse>>([]);
  const [material,setMaterial]=useState('');
  const latest=order.versions[0], details=latest?.specification;
  const rev={id:order.id,version:order.version};
  const states=Object.entries(labTransitions[order.state]).filter(([,grant])=>can(grant as Permission));
  const eventChoices=Object.entries(eventGrant).filter(([key,grant])=>can(grant)
    && (order.state!=='installed'||['warranty','resolved'].includes(key))
    && (key!=='proof'||['proof','adjustment'].includes(order.state)));
  const pending=order.events.filter((e)=>['divergence','rework','return','warranty'].includes(e.kind)&&!e.resolved);
  async function findMaterial(search:string){
    try{const {status,body}=await send({action:'read',query:{op:'materials',search,status:'active'}},'/api/admin/estoque');
      if(status!==200)throw new Error(body.mensagem);
      setResults(inventoryResults.materials.parse(body));setMaterial('');setLinks([]);}
    catch(error){show(errorText(error),true);}
  }
  const request=useRef(0);
  async function materialLots(id:string){
    const seq=++request.current;
    setMaterial(id);setLinks([]);
    if(!id)return;
    try{const {status,body}=await send({action:'read',query:{op:'lots',id}},'/api/admin/estoque');
      if(status!==200)throw new Error(body.mensagem);
      if(seq===request.current)setLinks(inventoryResults.lots.parse(body));}
    catch(error){if(seq===request.current)show(errorText(error),true);}
  }
  return <>
    <section className="adm-card adm-finance-panel">
      <h2>{order.work} · {order.laboratory}</h2>
      <p>{labStates[order.state]} · {order.quantity} peça(s) · Previsão {simpleDate(order.expected_on)} · Solicitado {displayDate(order.requested_on)}</p>
      {order.total!==null&&<p>Custo contratado {money(order.total)}</p>}
      {order.patient&&<p>{order.patient}{order.professional?' · '+order.professional:''}</p>}
      <div className="adm-tools">
        {order.patient_id&&can('patients.read')&&<Link className="adm-button adm-secondary" href={'/admin/pacientes/'+order.patient_id}>Perfil do paciente</Link>}
        {order.patient_id&&order.record&&<Link className="adm-button adm-secondary" href={'/admin/prontuarios/'+order.patient_id}>Prontuário</Link>}
        {order.plan&&can('plans.read')&&<Link className="adm-button adm-secondary" href={'/admin/planos-de-tratamento/'+order.plan}>Plano de tratamento</Link>}
      </div>
      {details&&<>
        <h3>Especificações técnicas</h3>
        <p>{details.material} · {details.shade||'Cor em aberto'} · {details.arch?archNames[details.arch]:(details.teeth??[]).join(', ')}</p>
        {details.technical&&<p>{details.technical}</p>}
        {!!details.references?.length&&<ul>{details.references.map((v,index)=><li key={index}>{referenceNames[v.kind]} · {v.code}</li>)}</ul>}
      </>}
      {order.state==='draft'&&can('lab.request')&&<details><summary>Editar rascunho</summary>
        <Form label="Salvar versão do rascunho" disabled={disabled} action={(data)=>void write({op:'edit',...rev,...contract(data)})}>
          <Specification initial={details}/><NumberField name="quantity" label="Quantidade" value={order.quantity}/>
          <MoneyField name="price" label="Custo unitário contratado (R$)" value={order.price}/>
          <FinanceDate name="due" label="Previsão de entrega" initial={order.expected_on}/><Reason/>
        </Form></details>}
    </section>

    <section className="adm-card adm-finance-panel"><h2>Acompanhamento</h2>
      {states.length>0&&<Form label="Confirmar etapa" disabled={disabled} action={(data)=>void write({op:'transition',...rev,
        state:field(data,'state') as keyof typeof labStates,date:field(data,'date'),
        appointment:field(data,'appointment')||undefined,confirm:data.has('confirm'),reason:field(data,'reason'),
      }).then((ok)=>{if(ok)setNext('');})}>
        <Pick key={order.state} name="state" label="Próxima etapa" items={states.map(([key])=>option(key,labStates[key as keyof typeof labStates]))} onChange={setNext}/>
        <FinanceDate label="Data da etapa"/><Reason/>
        {next==='installed'&&<><Encounters order={order} purpose="installation"/>
          <label><input name="confirm" type="checkbox" required/> Confirmo a instalação ou entrega clínica realizada</label></>}
      </Form>}
      {eventChoices.length>0&&!['draft','cancelled'].includes(order.state)&&<details><summary>Registrar ocorrência</summary>
        <Form label="Registrar ocorrência" disabled={disabled} action={(data)=>void write({op:'event',...rev,
          kind:field(data,'kind') as keyof typeof labEventNames,date:field(data,'date'),reason:field(data,'reason'),
          related:field(data,'related')||undefined,appointment:field(data,'appointment')||undefined,
        })}>
          <Pick name="kind" label="Tipo de ocorrência" items={eventChoices.map(([key])=>option(key,labEventNames[key as keyof typeof labEventNames]))} onChange={setEvent}/>
          <FinanceDate label="Data da ocorrência"/><Reason/>
          {event==='resolved'&&<Pick name="related" label="Ocorrência a resolver" items={pending.map((e)=>option(e.id,labEventNames[e.kind]+' · '+simpleDate(e.date)))}/>}
          {event==='proof'&&<Encounters order={order} purpose="proof"/>}
        </Form></details>}
      {order.events.length>0&&<AdminTable caption="Ocorrências da ordem" columns={['Data','Ocorrência','Justificativa','Autor','Situação']}
        rows={order.events.map((e)=>({id:e.id,cells:[simpleDate(e.date),labEventNames[e.kind],e.reason??'—',e.actor,e.resolved?'Resolvida':'Registrada']}))}/>}
      <AdminTable caption="Histórico de versões" columns={['Versão','Data','Etapa','Previsão','Quantidade','Custo unitário','Observação e autor']}
        rows={order.versions.map((v)=>({id:String(v.version),cells:[v.version,simpleDate(v.date),labStates[v.state],simpleDate(v.expected_on),
          v.quantity,currency(v.price),<details key={v.version}><summary>{v.note||'Ver versão'}</summary><p>{v.actor}</p>
            {v.specification&&<p>{v.specification.material} · {v.specification.shade} · {v.specification.arch?archNames[v.specification.arch]:v.specification.teeth?.join(', ')}
              {' · '}{v.specification.technical} · {v.specification.references?.map((r)=>r.kind+':'+r.code).join(', ')}</p>}</details>]}))}/>
    </section>

    {(order.appointments.length>0||can('lab.schedule'))&&<section className="adm-card adm-finance-panel"><h2>Provas e instalações na Agenda</h2>
      {can('lab.schedule')&&can('agenda.create')&&!['draft','installed','cancelled'].includes(order.state)&&
        <Form label="Agendar atendimento" disabled={disabled} action={(data)=>void write({op:'schedule',...rev,
          kind:field(data,'kind') as 'proof'|'installation',service:field(data,'service'),date:field(data,'date'),time:field(data,'time'),
        })}>
          <Pick name="kind" label="Finalidade" items={[option('proof','Prova'),...(['received','checked'].includes(order.state)?[option('installation','Instalação')]:[])]}/>
          <Pick name="service" label="Serviço da Agenda" items={options.agendaServices}/><FinanceDate label="Data do agendamento"/>
          <AdminField label="Horário local"><AdminInput name="time" format="time" required/></AdminField>
        </Form>}
      <AdminTable caption="Vínculos com a Agenda" columns={['Finalidade','Data','Situação','Agenda Pro']}
        rows={order.appointments.map((a)=>({id:a.id,cells:[a.purpose==='proof'?'Prova':'Instalação',displayDate(a.starts_at),a.status,
          can('agenda.read')?<Link key={a.id} href={'/admin/agenda?data='+a.starts_at.slice(0,10)}>Ver na Agenda</Link>:'—']}))}/>
    </section>}

    {can('lab.finance')&&<section className="adm-card adm-finance-panel"><h2>Financeiro e custo</h2>
      <p>{order.payable?'Conta a pagar vinculada':'Conta a pagar pendente'} · {order.cost?'Custo reconhecido em '+simpleDate(order.cost.date):'Custo sem reconhecimento'}</p>
      {order.payable&&<Link className="adm-inline-link" href="/admin/financeiro/contas-a-pagar">Contas a pagar · {order.payable}</Link>}
      {['checked','installed'].includes(order.state)&&(order.total??0)>0&&<>
        {!order.payable&&can('finance.read')&&can('finance.create')&&<details><summary>Autorizar conta a pagar</summary>
          <Form label="Gerar obrigação financeira" disabled={disabled} action={(data)=>void write({op:'payable',...rev,
            category:field(data,'category'),center:field(data,'center'),date:field(data,'date'),due:field(data,'due'),parts:Number(field(data,'parts')),reason:field(data,'reason'),
          })}>
            <Pick name="category" label="Categoria financeira" items={options.categories}/><Pick name="center" label="Centro de custo" items={options.centers}/>
            <FinanceDate label="Data da obrigação"/><FinanceDate name="due" label="Vencimento"/><NumberField name="parts" label="Parcelas" max={48} value={1}/><Reason/>
          </Form></details>}
        {!order.cost&&can('controller.read')&&can('controller.classify')&&<details><summary>Reconhecer custo na DRE</summary>
          <Form label="Reconhecer custo laboratorial" disabled={disabled} action={(data)=>void write({op:'cost',...rev,
            center:field(data,'center'),date:field(data,'date'),reason:field(data,'reason'),
          })}>
            <Pick name="center" label="Centro de custo" items={options.centers}/><FinanceDate label="Data do reconhecimento"/><Reason/>
          </Form></details>}
      </>}
    </section>}

    {(order.stock.length>0||(can('lab.install')&&can('inventory.consume')&&can('inventory.read')&&['proof','adjustment','checked','installed'].includes(order.state)))&&
      <section className="adm-card adm-finance-panel"><h2>Materiais consumidos</h2>
        {can('lab.install')&&can('inventory.consume')&&can('inventory.read')&&['proof','adjustment','checked','installed'].includes(order.state)&&
          <details><summary>Baixar material efetivamente utilizado</summary>
            <Form label="Buscar materiais" disabled={disabled} action={(data)=>void findMaterial(field(data,'search'))}>
              <TextField name="search" label="Código ou nome do material" optional/>
            </Form>
            <Form label="Confirmar baixa de material" disabled={disabled} action={(data)=>void write({op:'consume',...rev,
              lot:field(data,'lot'),center:field(data,'center'),appointment:field(data,'appointment'),date:field(data,'date'),
              quantity:readStockQuantity(field(data,'quantity')),confirm:true,reason:field(data,'reason'),
            })}>
              <Pick key={results.map((m)=>m.id).join()} name="material" label="Material" items={results}
                onChange={(id)=>void materialLots(id)}/>
              <Pick key={material} name="lot" label="Lote apto de validade mais próxima" items={links
                .filter((l)=>l.balance>0&&!l.blocked&&(!l.expires||l.expires>=localToday()))
                .map((l)=>option(l.id,l.code+' · '+formatStockQuantity(l.balance)+' · '+displayDate(l.expires)))}/>
              <Encounters order={order} purpose={['proof','adjustment'].includes(order.state)?'proof':'installation'}/>
              <Pick name="center" label="Centro de custo" items={options.centers}/>
              <AdminField label="Quantidade consumida"><input name="quantity" inputMode="decimal" pattern="[0-9]+([.,][0-9]{1,3})?" required/></AdminField>
              <FinanceDate/><Reason/><label><input type="checkbox" required/> Confirmo o consumo e o lote</label>
            </Form>
          </details>}
        <AdminTable caption="Movimentos de estoque vinculados" columns={['Data','Material','Quantidade','Movimento']}
          rows={order.stock.map((r)=>({id:r.id,cells:[simpleDate(r.date),r.name,formatStockQuantity(r.quantity)+' '+r.unit,r.id]}))}/>
      </section>}
  </>;
}
