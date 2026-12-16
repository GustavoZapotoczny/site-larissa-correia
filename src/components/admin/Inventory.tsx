'use client';

import { adminAction } from '@/lib/admin/client-session';

import Link from 'next/link';
import { useCallback, useEffect, useId, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { AdminButton, AdminEmpty, AdminField, AdminIdentity, AdminInput, AdminNotice, AdminTable, AdminTabs, AdminTitle, MetricGrid, PanelHeading } from './Primitives';
import { FinanceDate, field } from './FinanceForms';
import { formatStockQuantity as qty, inventoryKinds, inventoryResults, readStockQuantity, type InventoryCommand,
  type InventoryQuery, type InventoryResult } from '@/lib/admin/inventory';
import { permits, type AdminProfile, type Permission } from '@/lib/admin/permissions';
import { localToday, money, plainMoney, readMoney, simpleDate } from '@/lib/admin/treatment';

const api='/api/admin/estoque';
const pendingKey='icon-inventory-operation';
const sections={
  stock:{title:'Central de estoque',href:'/admin/estoque',description:'Cadastre materiais e acompanhe saldo, localização e validade por lote.'},
  orders:{title:'Compras',href:'/admin/estoque/compras',description:'Acompanhe pedidos, entradas físicas e títulos a pagar.'},
  movements:{title:'Movimentações',href:'/admin/estoque/movimentacoes',description:'Consulte consumos, entradas, perdas, contagens e ajustes.'},
};
export type InventoryScreen=keyof typeof sections;
type Options=InventoryResult<'options'>;
type Material=InventoryResult<'materials'>[number];
type Lot=InventoryResult<'lots'>[number];
type Write=(command:InventoryCommand)=>Promise<string|false>;
type Show=(message:string,error?:boolean)=>void;
type Can=(permission:Permission)=>boolean;
const emptyOptions:Options={suppliers:[],categories:[],centers:[],procedures:[],appointments:[]};
const amount=(data:FormData,name:string)=>readMoney(field(data,name));
const quantity=(data:FormData,name='quantity')=>readStockQuantity(field(data,name));
const dateText=(stamp:string)=>simpleDate(stamp.slice(0,10));
const currency=(value:number|null)=>value===null?'—':money(value);
const messageOf=(error:unknown)=>error instanceof Error?error.message:'Operação indisponível.';
const expiration=(lot:Lot)=>Boolean(lot.expires&&lot.expires<localToday());

async function call(body:unknown){
  const response=await adminAction(api,body);
  return {status:response.status,body:await response.json()};
}
async function read<K extends InventoryQuery['op']>(query:InventoryQuery & {op:K}):Promise<InventoryResult<K>> {
  const {status,body}=await call({action:'read',query});
  if (status!==200) throw new Error(body.mensagem??'Consulta indisponível.');
  return inventoryResults[query.op].parse(body) as InventoryResult<K>;
}

function Form({children,label,disabled,action,className}:{children:ReactNode;label:string;disabled?:boolean;className?:string;action:(values:FormData)=>void}) {
  function submit(event:FormEvent<HTMLFormElement>){
    event.preventDefault();
    action(new FormData(event.currentTarget));
  }
  return <form className={['adm-finance-form',className].filter(Boolean).join(' ')} onSubmit={submit}><fieldset disabled={disabled}>{children}
    <AdminButton type="submit" tone="primary">{label}</AdminButton></fieldset></form>;
}
function Pick({name,label,options,initial,value,optional=false,onChange}:{name:string;label:string;
  options:{id:string;name:string}[];initial?:string;value?:string;optional?:boolean;onChange?:(value:string)=>void}) {
  return <AdminField label={label}><select aria-label={label} name={name} required={!optional} value={value} defaultValue={value===undefined?initial??'':undefined}
    onChange={(event)=>onChange?.(event.target.value)}><option value="">{optional?'Selecione se aplicável':'Selecione'}</option>
    {options.map((option)=><option key={option.id} value={option.id}>{option.name}</option>)}</select></AdminField>;
}
function Reason(){return <AdminField label="Justificativa"><AdminInput name="reason" minLength={2} maxLength={500} required/></AdminField>;}
function Quantity({name='quantity',label='Quantidade',value,hint,placeholder,onChange}:{
  name?:string;label?:string;value?:number;hint?:string;placeholder?:string;onChange?:(value:string)=>void;
}){
  const hintId=useId();
  const field=<AdminField label={label}><input name={name} inputMode="decimal" pattern="[0-9]+([.,][0-9]{1,3})?" required
    aria-describedby={hint ? hintId : undefined} placeholder={placeholder} onChange={(event)=>onChange?.(event.target.value)}
    defaultValue={value===undefined?undefined:String(value/1000).replace('.',',')}/></AdminField>;
  return hint ? <div className="adm-field">{field}<small id={hintId} className="adm-caption">{hint}</small></div> : field;
}
function MoneyField({name,label,value,optional=false,onChange}:{name:string;label:string;value?:number;optional?:boolean;onChange?:(value:string)=>void}){
  return <AdminField label={label}><AdminInput name={name} format="money" required={!optional}
    onChange={(event)=>onChange?.(event.target.value)} defaultValue={value===undefined?undefined:plainMoney(value)}/></AdminField>;
}
function TextField({name,label,value,limit,optional=false,placeholder}:{name:string;label:string;value?:string|null;limit:number;optional?:boolean;placeholder?:string}){
  return <AdminField label={label}><AdminInput name={name} defaultValue={value??''} placeholder={placeholder} maxLength={limit} required={!optional}/></AdminField>;
}
function Pager({page,length,size=25,change,disabled}:{page:number;length:number;size?:number;change:(page:number)=>void;disabled?:boolean}){
  return page>0||length>=size?<div className="adm-tools"><AdminButton disabled={disabled||page===0} onClick={()=>change(page-1)}>Anterior</AdminButton>
    <span>Página {page+1}</span><AdminButton disabled={disabled||length<size} onClick={()=>change(page+1)}>Próxima</AdminButton></div>:null;
}

export function InventoryWorkspace({screen,profile,initialOptions,initialSummary,initialMaterials,material}:{
  screen:InventoryScreen;profile:AdminProfile;initialOptions:Options|null;
  initialSummary:InventoryResult<'summary'>|null;initialMaterials:Material[];material?:string;
}){
  const [options,setOptions]=useState(initialOptions??emptyOptions);
  const [notice,setNotice]=useState<{text:string;error?:boolean}|null>(null);
  const [pending,setPending]=useState<{key:string;command?:InventoryCommand}|null>(null);
  const [busy,setBusy]=useState(false);
  const [revision,setRevision]=useState(0);
  const locked=useRef(false);
  const can=useCallback<Can>((permission)=>permits(profile,permission),[profile]);
  const show=useCallback<Show>((text,error)=>setNotice({text,error}),[]);
  useEffect(()=>{
    const key=sessionStorage.getItem(pendingKey);
    if (key) setPending({key});
  },[]);
  function clear(){sessionStorage.removeItem(pendingKey);setPending(null);}
  async function done(){
    clear();setRevision((old)=>old+1);show('Operação confirmada.');
    try{setOptions(await read({op:'options'}));}catch{show('Operação confirmada. Atualize a página para rever os cadastros.');}
  }
  async function write(command:InventoryCommand,key=crypto.randomUUID()){
    if(locked.current)return false;
    locked.current=true;setBusy(true);setPending({key,command});
    try{
      sessionStorage.setItem(pendingKey,key);
      const {status,body}=await call({action:'write',key,command});
      if(status!==200){
        if(status<500 && status!==408)clear();
        throw new Error(body.mensagem??'Registro indisponível.');
      }
      await done();return String(body.id);
    }catch(error){show(messageOf(error),true);return false;}
    finally{locked.current=false;setBusy(false);}
  }
  async function recover(){
    if(!pending||locked.current)return;
    locked.current=true;setBusy(true);
    try{
      if(await read({op:'recover',id:pending.key}))await done();
      else show('A referência ainda não está registrada. Confira o histórico antes de repetir.');
    }catch(error){show(messageOf(error),true);}
    finally{locked.current=false;setBusy(false);}
  }
  const canOrders=can('inventory.purchase')||can('inventory.receive')||can('inventory.payable');
  const props={disabled:busy||Boolean(pending),revision,show,options,write,can,clinical:profile.perfil==='dentista'};
  return <div className="adm-finance adm-inventory">
    {screen!=='stock'&&<AdminTitle title={sections[screen].title} category="ICON · Estoque" description={sections[screen].description}/>}
    <nav className="adm-tools" aria-label="Áreas do estoque">
      {Object.entries(sections).filter(([key])=>key!=='orders'||canOrders).map(([key,section])=>
        <Link key={key} href={section.href} className={'adm-button '+(key===screen?'adm-primary':'adm-secondary')} aria-current={key===screen?'page':undefined}>{section.title}</Link>)}
    </nav>
    {notice&&<AdminNotice kind={notice.error?'error':'success'}>{notice.text}</AdminNotice>}
    {pending&&<section className="adm-card adm-finance-panel">
      <h2>Confirmação pendente</h2><p>Referência {pending.key}</p>
      <div className="adm-tools"><AdminButton disabled={busy} onClick={()=>void recover()}>Consultar confirmação</AdminButton>
        {pending.command&&<AdminButton disabled={busy} onClick={()=>pending.command&&void write(pending.command,pending.key)}>Repetir com a mesma referência</AdminButton>}
        <AdminButton disabled={busy} onClick={()=>{if(window.confirm('Confira o histórico antes de iniciar outra operação.')){clear();setRevision((old)=>old+1);}}}>Voltar ao histórico</AdminButton></div>
    </section>}
    {screen==='stock'&&<Stock {...props} initialSummary={initialSummary} initialMaterials={initialMaterials} initialMaterial={material}/>}
    {screen==='orders'&&<Orders {...props}/>}
    {screen==='movements'&&<Movements {...props}/>}
  </div>;
}

type Shared={disabled:boolean;revision:number;show:Show;options:Options;write:Write;can:Can;clinical:boolean};

function MaterialForm({material,options,write,disabled,onSaved}:{material?:Material;options:Options;write:Write;disabled:boolean;onSaved?:(id:string)=>void}){
  const [tracks,setTracks]=useState(false);
  const lotHint=useId();
  return <Form className="adm-form-grid" label={material?'Salvar cadastro':'Cadastrar material'} disabled={disabled} action={(data)=>void write({
    op:'material',id:material?.id,code:material?undefined:field(data,'code'),barcode:field(data,'barcode')||undefined,
    name:field(data,'name'),description:field(data,'description'),category:field(data,'category'),manufacturer:field(data,'manufacturer'),
    purchaseUnit:material?undefined:field(data,'purchaseUnit'),consumptionUnit:material?undefined:field(data,'consumptionUnit'),
    conversion:material?undefined:quantity(data,'conversion'),supplier:field(data,'supplier')||undefined,
    referencePrice:options.integrated?(field(data,'referencePrice')?amount(data,'referencePrice'):null):undefined,
    minimum:quantity(data,'minimum'),maximum:quantity(data,'maximum'),location:field(data,'location'),
    tracksLot:!material&&tracks,tracksExpiry:!material&&tracks&&data.has('expiry'),reason:field(data,'reason'),
  }).then((id)=>{if(id)onSaved?.(id);})}>
    {!material&&<TextField name="code" label="Código interno" limit={40}/>}
    <TextField name="barcode" label="Código de barras" value={material?.barcode} limit={32} optional/>
    <TextField name="name" label="Nome" value={material?.name} limit={120} placeholder="Ex.: Luvas"/>
    <div className="adm-span-full"><TextField name="description" label="Descrição" value={material?.description} limit={500} optional/></div>
    <TextField name="category" label="Categoria" value={material?.category} limit={100}/>
    <TextField name="manufacturer" label="Fabricante" value={material?.manufacturer} limit={100}/>
    {!material&&<><TextField name="purchaseUnit" label="Unidade de compra" limit={30} placeholder="Ex.: Caixa"/>
      <TextField name="consumptionUnit" label="Unidade de consumo" limit={30} placeholder="Ex.: Unidade"/>
      <Quantity name="conversion" label="Quantidade por unidade de compra" value={1000}
        hint="Uma caixa com 200 luvas corresponde a 200 unidades de consumo. Informe 200 nesse caso."/>
      <fieldset className="adm-clinical-question adm-span-full"><legend>Rastreabilidade</legend>
        <label><input type="checkbox" checked={tracks} aria-describedby={lotHint} onChange={(event)=>setTracks(event.target.checked)}/> Controlar lotes</label>
        <p id={lotHint} className="adm-caption">Ative para identificar o lote em cada entrada. Habilite também a validade se precisar registrar o vencimento.</p>
        {tracks&&<label><input name="expiry" type="checkbox"/> Controlar validade</label>}
      </fieldset></>}
    <Pick name="supplier" label="Fornecedor preferencial" options={options.suppliers} initial={material?.supplier_id??undefined} optional/>
    <Quantity name="minimum" label="Estoque mínimo" value={material?.minimum??0} hint="Saldo para alerta, informado em unidades de consumo."/>
    <Quantity name="maximum" label="Estoque máximo" value={material?.maximum} hint="Limite desejado, em unidades de consumo. O máximo deve ser igual ou superior ao mínimo."/>
    {options.integrated&&<MoneyField name="referencePrice" label="Preço de referência por unidade de consumo (R$)" value={material?.reference_price??undefined} optional/>}
    <TextField name="location" label="Localização" value={material?.location} limit={120}/><Reason/>
  </Form>;
}

function Stock({initialSummary,initialMaterials,initialMaterial,...props}: Shared & {
  initialSummary:InventoryResult<'summary'>|null;initialMaterials:Material[];initialMaterial?:string;
}){
  const {can,options,write,disabled,revision,show}=props;
  const [summary,setSummary]=useState(initialSummary);
  const [rows,setRows]=useState(initialMaterials);
  const [filter,setFilter]=useState({search:'',status:'all',page:0});
  const [selected,setSelected]=useState<string|null>(initialMaterial??null);
  const [current,setCurrent]=useState<Material|null>(null);
  const [loading,setLoading]=useState(false);
  useEffect(()=>{
    let live=true;
    async function load() {
      setLoading(true);
      try {
        if(selected) {
          const [material]=await read({op:'materials',id:selected});
          if(live)setCurrent(material??null);
        } else {
          const [materials,totals]=await Promise.all([read({op:'materials',...filter}),read({op:'summary'})]);
          if(live){setRows(materials);setSummary(totals);}
        }
      } catch(error) { if(live)show(messageOf(error),true); }
      finally { if(live)setLoading(false); }
    }
    void load();
    return ()=>{live=false;};
  },[filter,revision,selected,show]);
  const busy=disabled||loading;
  if(selected)return current?.id===selected
    ? <MaterialSheet key={selected} material={current} {...props} close={()=>{setCurrent(null);setSelected(null);}}/>
    : <section className="adm-card adm-finance-panel" aria-busy={loading}>
      <AdminButton onClick={()=>setSelected(null)}>Voltar aos materiais</AdminButton>
      <p role="status">{loading?'Carregando ficha…':'Ficha de material indisponível.'}</p>
    </section>;
  return <>
    <AdminTitle title={sections.stock.title} category="ICON · Estoque" description={sections.stock.description}/>
    {summary&&<MetricGrid values={[
      {label:'Materiais ativos',value:summary.materials},{label:'Alertas de estoque mínimo',value:summary.low},
      {label:'Lotes vencidos ou a vencer em 30 dias',value:summary.expiry},{label:'Lotes com saldo bloqueado',value:summary.blocked},
      ...(summary.value===null?[]:[{label:'Valor em estoque',value:money(summary.value)}]),
    ]}/>}
    {can('inventory.manage')&&<details className="adm-card adm-finance-panel"><summary>Novo material</summary>
      <MaterialForm options={options} write={write} disabled={busy} onSaved={setSelected}/></details>}
    <section className="adm-card adm-finance-panel"><Form label="Buscar materiais" disabled={busy} action={(data)=>{
      setSelected(null);setFilter({search:field(data,'search'),status:field(data,'status'),page:0});
    }}>
      <TextField name="search" label="Código, nome, categoria ou fabricante" limit={120} optional/>
      <AdminField label="Situação"><select name="status" aria-label="Situação">
        <option value="all">Todos</option><option value="active">Ativos</option><option value="inactive">Inativos</option>
        <option value="low">Estoque mínimo</option><option value="above">Acima do máximo</option><option value="expiry">Vencimento</option>
        <option value="blocked">Lotes bloqueados</option></select></AdminField>
    </Form></section>
    {rows.length>0?<AdminTable caption="Materiais em estoque" columns={['Código e material','Categoria','Saldo','Alertas','Localização','Ações']}
      rows={rows.map((row)=>({id:row.id,cells:[row.code+' · '+row.name,row.category,qty(row.balance)+' '+row.consumption_unit,
        !row.active?'Inativo':[row.balance<=row.minimum?'Estoque mínimo':row.balance>row.maximum?'Acima do máximo':'',
          row.expiring?row.expiring+' lote(s) em alerta':'',row.blocked?row.blocked+' bloqueado(s)':''].filter(Boolean).join(' · ')||'—',
        row.location,<AdminButton key={row.id} disabled={busy} onClick={()=>{setCurrent(row);setSelected(row.id);}}>Abrir ficha</AdminButton>]}))}/>
      :<AdminEmpty title="Nenhum material encontrado" description="Consulte outro filtro ou cadastre um material."/>}
    <Pager page={filter.page} length={rows.length} change={(page)=>{setSelected(null);setFilter({...filter,page});}} disabled={busy}/>

  </>;
}

function MaterialSheet({material,close,...props}:Shared&{material:Material;close:()=>void}){
  const {can,write,disabled,options,revision,show}=props;
  const [lots,setLots]=useState<Lot[]>([]);
  const [movements,setMovements]=useState<InventoryResult<'movements'>>([]);
  const [counts,setCounts]=useState<InventoryResult<'counts'>>([]);
  const [lotPage,setLotPage]=useState(0);
  const [historyPage,setHistoryPage]=useState(0);
  const [countPage,setCountPage]=useState(0);
  useEffect(()=>{
    let live=true;
    void Promise.all([
      read({op:'lots',id:material.id,page:lotPage}),
      read({op:'movements',material:material.id,from:'2000-01-01',page:historyPage}),
      can('inventory.adjust')?read({op:'counts',id:material.id,page:countPage}):[],
    ]).then(([stock,history,audit])=>{
      if(live){setLots(stock);setMovements(history);setCounts(audit);}
    }).catch((error)=>{if(live)show(messageOf(error),true);});
    return ()=>{live=false;};
  },[material.id,lotPage,historyPage,countPage,revision,can,show]);
  const unit=material.consumption_unit;
  const average=material.balance>0 && material.inventory_value!==null
    ? Math.round(material.inventory_value*1000/material.balance):null;
  const recent=material.last_purchase_value!=null&&material.last_purchase_quantity
    ? Math.round(material.last_purchase_value*1000/material.last_purchase_quantity):null;
  return <section className="adm-ops" aria-label="Ficha do material">
    <AdminTitle title="Ficha do material" category="Estoque · Materiais" description="Cadastro, movimentação e histórico no mesmo lugar."
      action={<AdminButton onClick={close}>Voltar aos materiais</AdminButton>}/>
    <AdminIdentity title={material.name} icon="photo">
      <span>Código {material.code}</span><span className="adm-badge" data-tone={material.active?'success':undefined}>{material.active?'Ativo':'Inativo'}</span>
      <span>{material.category}</span><span>{material.location}</span>
    </AdminIdentity>
    <div className="adm-sheet-grid">
      <section className="adm-card adm-finance-panel adm-panel-stack">
        <PanelHeading title="Dados do material" icon="photo"/>
        <p className="adm-caption">1 {material.purchase_unit} = {qty(material.conversion)} {unit} · {material.supplier??'Sem fornecedor preferencial'}</p>
        {can('inventory.manage')?<><MaterialForm key={material.id+':'+revision} material={material} options={options} disabled={disabled} write={write}/>
          <details><summary>{material.active?'Inativar material':'Reativar material'}</summary>
            <Form label="Confirmar situação" disabled={disabled} action={(data)=>void write({op:'material-active',id:material.id,
              active:!material.active,reason:field(data,'reason')})}><Reason/></Form></details></>
          :<dl className="adm-facts"><div><dt>Fabricante</dt><dd>{material.manufacturer}</dd></div>
            <div><dt>Descrição</dt><dd>{material.description||'—'}</dd></div>
            <div><dt>Limites</dt><dd>{qty(material.minimum)} a {qty(material.maximum)} {unit}</dd></div></dl>}
      </section>
      <div className="adm-panel-stack">
        <MoveForm {...props} fixedMaterial={material}/>
        {material.inventory_value!==null&&<section className="adm-card adm-finance-panel adm-panel-stack">
          <PanelHeading title="Preços e custos" icon="plan"/>
          <dl className="adm-facts">
            <div><dt>Custo médio / {unit}</dt><dd>{currency(average)}</dd></div>
            <div><dt>Último custo / {unit}</dt><dd>{currency(recent)}</dd></div>
            <div><dt>Referência / {unit}</dt><dd>{currency(material.reference_price??null)}</dd></div>
          </dl>
          <p className="adm-caption">O preço de referência do cadastro mantém a avaliação dos movimentos anteriores.</p>
        </section>}
      </div>
    </div>
    <section className="adm-card adm-finance-panel adm-panel-stack">
      <PanelHeading title="Resumo do estoque" icon="photo"/>
      <MetricGrid values={[
        {label:'Saldo atual',value:qty(material.balance)+' '+unit,icon:'photo'},
        {label:'Estoque mínimo',value:qty(material.minimum)+' '+unit,icon:'info'},
        ...(material.inventory_value===null?[]:[{label:'Valor em estoque',value:money(material.inventory_value),icon:'plan' as const}]),
        {label:'Última compra',value:material.last_purchase_on?simpleDate(material.last_purchase_on):'—',icon:'calendar'},
      ]}/>
    </section>
    <section className="adm-card adm-finance-panel adm-panel-stack">
      <PanelHeading title="Histórico de movimentações" icon="clock"/>
      {movements.length?<AdminTable caption="Histórico do material" columns={['Data','Tipo','Lote','Quantidade','Custo histórico','Responsável','Motivo']}
        numeric={[3,4]} rows={movements.map((row)=>({id:row.id,cells:[simpleDate(row.effective_on),
          inventoryKinds[row.kind]+(row.reversed?' · Compensado':''),row.lot,qty(row.quantity)+' '+unit,currency(row.value),row.operator??'—',row.reason??'—']}))}/>
        :<AdminEmpty title="Sem movimentações" description="Entradas, saídas, ajustes e compensações constam aqui."/>}
      <Pager page={historyPage} length={movements.length} change={setHistoryPage} disabled={disabled}/>
      <Link className="adm-inline-link" href="/admin/estoque/movimentacoes">Abrir central de movimentações e compensações</Link>
    </section>
    <section className="adm-card adm-finance-panel">
      <PanelHeading title="Lotes e conferências" icon="sliders"/>
      <AdminTable caption="Lotes do material" columns={['Lote','Validade','Saldo','Situação','Ações']} numeric={[2]} rows={lots.map((lot)=>({
        id:lot.id,cells:[lot.code,lot.expires?simpleDate(lot.expires):'—',qty(lot.balance),lot.blocked?'Bloqueado':expiration(lot)?'Vencido':'Apto',
          can('inventory.adjust')?<details key={lot.id}><summary>{lot.blocked?'Desbloquear':'Bloquear'}</summary>
            <Form label="Confirmar lote" disabled={disabled} action={(data)=>void write({op:'block',id:lot.id,blocked:!lot.blocked,reason:field(data,'reason')})}><Reason/></Form></details>:'—'],
      }))}/>
      <Pager page={lotPage} length={lots.length} change={setLotPage} disabled={disabled}/>
      {counts.length>0&&<AdminTable caption="Conferências deste material" columns={['Lote','Saldo esperado','Contagem','Ações']} numeric={[1,2]}
        rows={counts.map((row)=>({id:row.id,cells:[row.lot,qty(row.expected),qty(row.actual),row.approved_at?'Aprovada':
          <details key={row.id}><summary>Aprovar ajuste</summary>
            <Form label="Confirmar ajuste" disabled={disabled} action={(data)=>void write({op:'approve',id:row.id,date:field(data,'date'),
              center:field(data,'center')||undefined,reason:field(data,'reason')})}>
              <FinanceDate/><Pick name="center" label="Centro da divergência" options={options.centers} optional={row.expected===row.actual}/><Reason/>
            </Form></details>]}))}/>}
      <Pager page={countPage} length={counts.length} change={setCountPage} disabled={disabled}/>
    </section>
  </section>;
}

type Order=InventoryResult<'orders'>[number];
type OrderLine=Order['items'][number];
type Draft={id:string;material:string;unit:string;quantity:number;price:number;discount:number};
function lineSubtotal(quantity:number,price:number) {
  if(!Number.isSafeInteger(quantity)||!Number.isSafeInteger(price)||quantity<0||price<0)return 0;
  return Number((BigInt(quantity)*BigInt(price)+BigInt(500))/BigInt(1000));
}
function MaterialSearch({setResults,show,disabled}:{setResults:(results:Material[])=>void;show:Show;disabled?:boolean}){
  return <Form label="Localizar material" disabled={disabled} action={(data)=>void read({op:'materials',search:field(data,'q'),status:'active'})
    .then(setResults).catch((error)=>show(messageOf(error),true))}>
    <TextField name="q" label="Código ou nome do material" limit={120} optional/>
  </Form>;
}
function OrderForm({options,write,disabled,show,can}:Shared){
  const [materials,setMaterials]=useState<Material[]>([]);
  const [drafts,setDrafts]=useState<Draft[]>([]);
  const [chosen,setChosen]=useState('');
  const [supplier,setSupplier]=useState('');
  const [newMaterial,setNewMaterial]=useState(false);
  const [lineQuantity,setLineQuantity]=useState('');
  const [linePrice,setLinePrice]=useState('');
  const [freight,setFreight]=useState('');
  const subtotal=drafts.reduce((sum,item)=>sum+lineSubtotal(item.quantity,item.price),0);
  const discounts=drafts.reduce((sum,item)=>sum+item.discount,0);
  const freightCents=readMoney(freight)||0;
  const selected=materials.find(({id})=>id===chosen);
  const preferred=selected?.supplier_id===supplier;
  const list=useId();
  const [term,setTerm]=useState('');
  const [expanded,setExpanded]=useState(false);
  const [index,setIndex]=useState(0);
  const [status,setStatus]=useState('');
  const [suggestion,setSuggestion]=useState<number>();
  useEffect(()=>{
    if(!expanded)return;
    let live=true;
    setStatus('Buscando materiais…');
    setIndex(0);
    const timer=setTimeout(()=>{
      void read({op:'materials',search:term.trim(),status:'active'}).then(rows=>{
        if(live){setMaterials(rows);setStatus(rows.length?'':'Nenhum material encontrado.');}
      }).catch(()=>{if(live)setStatus('Busca indisponível. Tente novamente.');});
    },220);
    return ()=>{live=false;clearTimeout(timer);};
  },[expanded,term]);
  function choose(id:string,rows=materials) {
    const m=rows.find(x=>x.id===id);
    if(!m)return;
    setChosen(id);
    setExpanded(false);
    setTerm(m.code+' · '+m.name);
    // Movimento em milésimos da unidade de consumo. Conversão na mesma escala.
    const price=m.last_purchase_value!=null&&m.last_purchase_quantity
      ?Number((BigInt(m.last_purchase_value)*BigInt(m.conversion)+BigInt(m.last_purchase_quantity)/BigInt(2))/BigInt(m.last_purchase_quantity)):undefined;
    setSuggestion(price);
    setLinePrice(price===undefined?'':plainMoney(price));
    const preferredSupplier=rows.find((item)=>item.id===id)?.supplier_id;
    if(preferredSupplier)setSupplier((current)=>current||preferredSupplier);
  }
  const add=(data:FormData)=>{
    const material=materials.find((item)=>item.id===chosen);
    const count=quantity(data), price=amount(data,'price'), discount=amount(data,'discount');
    const gross=lineSubtotal(count,price);
    if(!material||drafts.some((item)=>item.id===material.id)||drafts.length>=30||!Number.isSafeInteger(count)||count<=0
      ||!Number.isSafeInteger(price)||!Number.isSafeInteger(discount)||gross>1e12||discount>gross){
      show('Confira material, quantidade, preço e desconto. Use até 30 itens distintos.',true);return;
    }
    setDrafts([...drafts,{id:material.id,material:material.name,unit:material.purchase_unit,quantity:count,price,discount}]);
  };
  return <section className="adm-card adm-finance-panel adm-panel-stack">
    <PanelHeading title="Novo pedido de compra" icon="plan" action={can('inventory.manage')&&
      <AdminButton aria-expanded={newMaterial} onClick={()=>setNewMaterial(!newMaterial)}>{newMaterial?'Fechar cadastro':'Novo material'}</AdminButton>}/>
    {newMaterial&&<section className="adm-card adm-finance-panel">
      <PanelHeading title="Cadastrar material no pedido" icon="photo"/>
      <MaterialForm disabled={disabled} options={options} write={write} onSaved={(id)=>void read({op:'materials',id}).then((rows)=>{
        const merged=[...rows,...materials.filter((item)=>item.id!==id)];
        setMaterials(merged);choose(id,merged);setNewMaterial(false);
      }).catch((error)=>show(messageOf(error),true))}/>
    </section>}
    <div onBlur={e=>{if(!e.currentTarget.contains(e.relatedTarget))setExpanded(false);}}>
      <AdminField label="Material da compra"><input role="combobox" autoComplete="off" aria-autocomplete="list" disabled={disabled}
        aria-expanded={expanded} aria-controls={list} aria-activedescendant={expanded&&!status&&materials[index]?list+'-'+index:undefined}
        placeholder="Buscar por código ou nome" value={term} maxLength={120} onFocus={e=>{e.target.select();if(!chosen)setExpanded(true);}}
        onChange={e=>{setChosen('');setTerm(e.target.value);setStatus('Buscando materiais…');setExpanded(true);setSuggestion(undefined);setLinePrice('');}}
        onKeyDown={e=>{
          if(e.key==='Escape'){setExpanded(false);return;}
          if(e.key==='Enter'&&expanded){e.preventDefault();if(!status&&materials[index])choose(materials[index].id);}
          if(e.key==='ArrowDown'||e.key==='ArrowUp'){
            e.preventDefault();setExpanded(true);
            const next=Math.max(0,Math.min(materials.length-1,index+(e.key==='ArrowDown'?1:-1)));
            setIndex(next);document.getElementById(list+'-'+next)?.scrollIntoView({block:'nearest'});
          }
        }}/></AdminField>
      {expanded&&status&&<p role="status">{status}</p>}
      <ul className="adm-material-options" role="listbox" aria-label="Materiais encontrados" id={list} hidden={!expanded||!!status}>
        {materials.map((m,i)=><li key={m.id} role="option" id={list+'-'+i} aria-selected={index===i}
          onMouseDown={e=>e.preventDefault()} onClick={()=>choose(m.id)}>{m.code} · {m.name} · {m.purchase_unit}</li>)}
      </ul>
    </div>
    {selected&&<p>1 {selected.purchase_unit} = {qty(selected.conversion)} {selected.consumption_unit}
      {suggestion!==undefined&&' · Última entrada por unidade de compra: '+money(suggestion)+' (editável)'}</p>}
    <Form label="Adicionar material" disabled={disabled} action={add}>
      <Quantity label={'Quantidade em '+(selected?.purchase_unit??'unidades de compra')} onChange={setLineQuantity}/>
      <AdminField label="Valor unitário de compra (R$)"><AdminInput name="price" format="money" required value={linePrice} onChange={e=>setLinePrice(e.target.value)}/></AdminField>
      <details><summary>Desconto opcional</summary><MoneyField name="discount" label="Desconto da linha (R$)" value={0}/></details>
      <output className="adm-live-total">Subtotal bruto <strong>{money(lineSubtotal(readStockQuantity(lineQuantity),readMoney(linePrice)))}</strong></output>
    </Form>
    {drafts.length>0&&<AdminTable caption="Itens do novo pedido" columns={['Material','Quantidade','Preço unitário','Desconto','Subtotal','Ações']} numeric={[1,2,3,4]}
      rows={drafts.map((item)=>({id:item.id,cells:[item.material,qty(item.quantity)+' '+item.unit,money(item.price),money(item.discount),
        money(lineSubtotal(item.quantity,item.price)-item.discount),
        <AdminButton key={item.id} disabled={disabled} onClick={()=>setDrafts(drafts.filter((row)=>row.id!==item.id))}>Remover</AdminButton>]}))}/>}
    <Form label="Registrar pedido" disabled={disabled||drafts.length===0} action={(data)=>void write({
      op:'order',supplier:field(data,'supplier'),expected:field(data,'date'),freight:amount(data,'freight'),reason:field(data,'reason'),
      items:drafts.map(({id,quantity,price,discount})=>({material:id,quantity,price,discount})),
    }).then((ok)=>{if(ok)setDrafts([]);})}>
      <div className="adm-field"><Pick name="supplier" label="Fornecedor do pedido" options={options.suppliers} value={supplier} onChange={setSupplier}/>
        {preferred&&<span className="adm-caption">Fornecedor preferencial</span>}</div>
      <FinanceDate label="Previsão de entrega"/><MoneyField name="freight" label="Frete (R$)" value={0} onChange={setFreight}/><Reason/>
      <div className="adm-order-totals adm-span-full" aria-live="polite">
        <span>Itens <strong>{money(subtotal)}</strong></span><span>Desconto <strong>{money(discounts)}</strong></span>
        <span>Frete <strong>{money(freightCents)}</strong></span><span>Total do pedido <strong>{money(subtotal-discounts+freightCents)}</strong></span>
      </div>
    </Form>
  </section>;
}

function ReceiptForm({line,disabled,write}:{line:OrderLine;disabled:boolean;write:Write}){
  return <Form label="Registrar recebimento" disabled={disabled} action={(data)=>void write({
    op:'receive',id:line.id,quantity:quantity(data),date:field(data,'date'),lotCode:field(data,'lotCode')||undefined,
    expiry:field(data,'expiry')||undefined,reason:field(data,'reason'),
  })}>
    <Quantity label={'Quantidade recebida em '+line.consumption_unit}/><FinanceDate label="Data do recebimento"/>
    {line.tracks_lot&&<TextField name="lotCode" label="Lote recebido" limit={80}/>}
    {line.tracks_expiry&&<FinanceDate name="expiry" label="Validade do lote"/>}<Reason/>
  </Form>;
}

function Orders(props:Shared){
  const {can,write,options,disabled,show,revision}=props;
  const [rows,setRows]=useState<Order[]>([]);
  const [query,setQuery]=useState({search:'',status:'all',page:0});
  const [selected,setSelected]=useState<string|null>(null);
  const [loading,setLoading]=useState(false);
  const requested=useRef(0), active=rows.find((row)=>row.id===selected), busy=disabled||loading;
  const handle=useRef<()=>void>(()=>{});
  handle.current=()=>{
    const sequence=++requested.current;
    setLoading(true);
    void read({op:'orders',...query}).then((orders)=>{if(requested.current===sequence)setRows(orders);})
      .catch((error)=>{if(requested.current===sequence)show(messageOf(error),true);})
      .finally(()=>{if(requested.current===sequence)setLoading(false);});
  };
  useEffect(()=>handle.current(),[query,revision]);
  const status={ordered:'Pedido',partial:'Recebido parcialmente',received:'Recebido integralmente',cancelled:'Cancelado'};
  return <>
    {can('inventory.purchase')&&<OrderForm {...props} disabled={busy}/>}
    <section className="adm-card adm-finance-panel"><Form label="Consultar pedidos" disabled={busy} action={(data)=>{
      setSelected(null);setQuery({search:field(data,'search'),status:field(data,'status'),page:0});
    }}>
      <TextField name="search" label="Fornecedor ou referência do pedido" limit={120} optional/>
      <AdminField label="Situação do pedido"><select aria-label="Situação do pedido" name="status">
        <option value="all">Todas</option>{Object.entries(status).map(([key,text])=><option key={key} value={key}>{text}</option>)}</select></AdminField>
    </Form></section>
    <AdminTable caption="Pedidos de compra" columns={['Fornecedor','Previsão','Frete','Total','Situação','Ações']}
      rows={rows.map((row)=>({id:row.id,cells:[row.supplier,simpleDate(row.expected_on),currency(row.freight),currency(row.total),status[row.status],
        <AdminButton key={row.id} disabled={busy} onClick={()=>setSelected(row.id)}>Abrir pedido</AdminButton>]}))}/>
    <Pager page={query.page} length={rows.length} size={20} change={(page)=>{setSelected(null);setQuery({...query,page});}} disabled={busy}/>
    {active&&<section key={active.id} className="adm-card adm-finance-panel">
      <h2>Pedido · {active.supplier}</h2><p>{active.id} · Registrado em {dateText(active.created_at)} · {status[active.status]}</p>
      {active.cancel_reason&&<p>Cancelado em {dateText(active.cancelled_at!)} · {active.cancel_reason}</p>}
      <AdminTable caption="Itens do pedido" columns={['Material','Compra','Preço unitário','Desconto','Frete','Total','Recebido']}
        rows={active.items.map((line)=>({id:line.id,cells:[line.material,qty(line.purchase_quantity)+' '+line.purchase_unit,currency(line.unit_price),
          currency(line.discount),currency(line.freight),currency(line.total),qty(line.received)+' / '+qty(line.quantity)+' '+line.consumption_unit]}))}/>
      {active.status!=='cancelled'&&active.status!=='received'&&can('inventory.purchase')&&<details><summary>Cancelar saldo aberto do pedido</summary>
        <Form label="Confirmar cancelamento" disabled={busy} action={(data)=>void write({op:'cancel',id:active.id,reason:field(data,'reason')})}><Reason/></Form></details>}
      {active.items.map((line)=><div key={line.id}>
        <h3>{line.material}</h3>
        {active.status!=='cancelled'&&line.quantity>line.received&&can('inventory.receive')&&<ReceiptForm line={line} disabled={busy} write={write}/>}
        {line.receipts.length>0&&<AdminTable caption={'Recebimentos de '+line.material} columns={['Data','Quantidade','Custo','Obrigação financeira']}
          rows={line.receipts.map((receipt)=>({id:receipt.id,cells:[dateText(receipt.created_at),qty(receipt.quantity),currency(receipt.value),
            receipt.reversed?'Recebimento compensado':receipt.payable?<Link key={receipt.id} href="/admin/financeiro/contas-a-pagar">{receipt.payable}</Link>:
              can('inventory.payable')&&can('finance.read')&&can('finance.create')&&receipt.value!==null&&receipt.value>0
              ? <details key={receipt.id}><summary>Gerar conta a pagar</summary><Form label="Autorizar conta a pagar" disabled={busy}
                action={(data)=>void write({op:'payable',id:receipt.id,categoryId:field(data,'category'),due:field(data,'date'),
                  parts:Number(field(data,'parts')),reason:field(data,'reason')})}>
                <Pick name="category" label="Categoria financeira" options={options.categories}/><FinanceDate label="Vencimento inicial"/>
                <AdminField label="Parcelas"><input name="parts" type="number" min={1} max={48} defaultValue={1} required/></AdminField><Reason/>
              </Form></details>:'Aguardando autorização']}))}/>}
      </div>)}
    </section>}
  </>;
}

const moveKinds=['purchase','consume','loss','discard','supplier-return'] as const;
type MoveKind=typeof moveKinds[number];
function MoveForm({options,write,disabled,show,can,clinical,revision,fixedMaterial}:Shared&{fixedMaterial?:Material}){
  const permitted=moveKinds.filter((kind)=>kind==='purchase'?can('inventory.receive')&&can('inventory.purchase')
    :can(kind==='consume'?'inventory.consume':'inventory.adjust'));
  const [kind,setKind]=useState<MoveKind>(permitted[0]??'consume');
  const [materials,setMaterials]=useState<Material[]>([]);
  const [selectedMaterial,setMaterial]=useState('');
  const materialId=fixedMaterial?.id??selectedMaterial;
  const [lots,setLots]=useState<Lot[]>([]);
  const [lotPage,setLotPage]=useState(0);
  const [chosen,setChosen]=useState('');
  const [link,setLink]=useState(clinical);
  const [recipe,setRecipe]=useState<InventoryResult<'templates'>>([]);
  const material=fixedMaterial??materials.find((item)=>item.id===materialId);
  const [adjusting,setAdjusting]=useState(false);
  const [bill,setBill]=useState(false);
  const [purchaseQuantity,setPurchaseQuantity]=useState('');
  const [purchaseCost,setPurchaseCost]=useState('');
  const purchaseUnitPrice=kind==='purchase'&&bill;
  const changeBilling=(checked:boolean)=>{
    setBill(checked);
    setPurchaseQuantity('');
    setPurchaseCost('');
  };
  const canBill=!!options.integrated&&can('inventory.payable')&&can('finance.read')&&can('finance.create');
  const pickable=lots.filter((lot)=>lot.balance>0&&(kind!=='consume'||(!lot.blocked&&!expiration(lot))));
  const fetchLots=useRef<()=>void>(()=>{});
  const lotRequest=useRef(0);
  fetchLots.current=()=>{
    const sequence=++lotRequest.current;
    if(materialId)void read({op:'lots',id:materialId,page:lotPage})
      .then((value)=>{if(sequence===lotRequest.current)setLots(value);})
      .catch((error)=>{if(sequence===lotRequest.current)show(messageOf(error),true);});
  };
  useEffect(()=>{fetchLots.current();},[materialId,lotPage,revision]);
  if(!permitted.length&&!can('inventory.adjust')&&!can('inventory.manage'))return null;
  const fields=<>{!fixedMaterial&&<>
    <MaterialSearch disabled={disabled} show={show} setResults={(results)=>{setMaterials(results);setMaterial('');setLots([]);setChosen('');setLotPage(0);}}/>
    {materials.length>0&&<Pick name="selectedMaterial" label="Material selecionado" options={materials}
      onChange={(id)=>{setMaterial(id);setLots([]);setChosen('');setLotPage(0);}}/>}</>}
    {material&&<>
      {permitted.length>0&&!adjusting&&<Form className={fixedMaterial?'adm-form-grid':undefined}
        label={bill&&kind==='purchase'?'Registrar entrada e conta':'Registrar movimentação'}
        disabled={disabled||!material.active&&['purchase','consume'].includes(kind)} action={(data)=>{
        const common={quantity:quantity(data),date:field(data,'date'),lotCode:field(data,'lotCode')||undefined,
          expiry:field(data,'expiry')||undefined,reason:field(data,'reason')};
        if(kind==='purchase'&&bill) {
          void write({op:'quick-purchase',id:material.id,...common,supplier:field(data,'supplier'),categoryId:field(data,'category'),
            price:amount(data,'cost'),due:field(data,'due')});
          return;
        }
        void write({op:'move',id:kind==='purchase'?material.id:field(data,'lot'),kind,...common,
          amount:kind==='purchase'?amount(data,'cost'):undefined,
          appointment:kind==='consume'&&link?field(data,'appointment'):undefined,
          procedure:kind==='consume'&&link?field(data,'procedure'):undefined,
          center:field(data,'center')||undefined,confirm:data.has('confirm')});
      }}>
        {(!fixedMaterial||kind!=='purchase')&&<AdminField label="Tipo de movimento"><select aria-label="Tipo de movimento" value={kind} onChange={(event)=>{setKind(event.target.value as MoveKind);setRecipe([]);}}>
          {permitted.filter((key)=>!fixedMaterial||key!=='purchase').map((key)=><option key={key} value={key}>{inventoryKinds[key]}</option>)}</select></AdminField>}
        <Quantity key={purchaseUnitPrice?'purchase-unit':'consumption-unit'} label={'Quantidade em '+(purchaseUnitPrice?material.purchase_unit:material.consumption_unit)}
          onChange={setPurchaseQuantity}/><FinanceDate label="Data do movimento"/>
        {kind==='purchase'?<>
          <MoneyField key={bill?'unit-cost':'total-cost'} name="cost"
            label={bill?'Custo por unidade de compra (R$)':'Custo total da entrada (R$)'} onChange={setPurchaseCost}/>
          {fixedMaterial&&canBill&&<label className="adm-span-full adm-check-line"><input type="checkbox" checked={bill}
            onChange={(event)=>changeBilling(event.target.checked)}/> Gerar conta a pagar nesta entrada</label>}
          {bill&&<>
            <Pick name="supplier" label="Fornecedor da compra" options={options.suppliers} initial={material.supplier_id??undefined}/>
            <Pick name="category" label="Categoria financeira" options={options.categories}/>
            <FinanceDate name="due" label="Vencimento da conta"/>
            <output className="adm-live-total">Total da conta
              <strong>{money(lineSubtotal(readStockQuantity(purchaseQuantity),readMoney(purchaseCost)))}</strong>
            </output>
          </>}
          {material.tracks_lot&&<TextField name="lotCode" label="Código do lote" limit={80}/>}
          {material.tracks_expiry&&<FinanceDate name="expiry" label="Validade do lote"/>}
        </>:<Pick key={kind+material.id} name="lot" label="Lote da movimentação" options={pickable.map((lot,index)=>({
          id:lot.id,name:lot.code+' · '+qty(lot.balance)+(lot.expires?' · '+simpleDate(lot.expires):'')+(kind==='consume'&&index===0&&lotPage===0?' · Sugerido':''),
        }))}/>}
        {kind==='consume'&&<>{!clinical&&<label><input type="checkbox" checked={link} onChange={(event)=>setLink(event.target.checked)}/> Vincular atendimento</label>}
          {link&&<>
            <Pick name="appointment" label="Atendimento autorizado" options={options.appointments.map((item)=>({id:item.id,name:dateText(item.starts_at)+' · '+item.protocol.slice(-8)}))}/>
            <Pick name="procedure" label="Procedimento realizado" options={options.procedures}
              onChange={(id)=>{setRecipe([]);if(id)void read({op:'templates',id}).then(setRecipe).catch((error)=>show(messageOf(error),true));}}/>
            {recipe.length>0&&<p>Ficha de referência: {recipe.filter((item)=>item.active).map((item)=>item.material+' '+qty(item.quantity)+' '+item.consumption_unit).join(' · ')}</p>}
          </>}
          <label><input name="confirm" type="checkbox" required/> Confirmo o consumo e a seleção do lote apto prioritário</label>
        </>}
        {['consume','loss','discard'].includes(kind)&&<Pick name="center" label="Centro de custo" options={options.centers}/>}
        <Reason/>
      </Form>}
      {can('inventory.adjust')&&lots.length>0&&(!fixedMaterial||adjusting)&&<Form label="Registrar contagem física" disabled={disabled} action={(data)=>void write({
        op:'count',id:field(data,'lot'),quantity:quantity(data),reason:field(data,'reason'),
      })}>
        <Pick name="lot" label="Lote para contagem" options={lots.map((lot)=>({id:lot.id,name:lot.code+' · Saldo '+qty(lot.balance)}))}
          initial={chosen||undefined} onChange={setChosen}/>
        <Quantity label={'Quantidade contada em '+material.consumption_unit}/><Reason/>
      </Form>}
      {adjusting&&!lots.length&&<AdminNotice>Registre a primeira entrada com custo para abrir um lote e iniciar o saldo.</AdminNotice>}
      <Pager page={lotPage} length={lots.length} change={setLotPage} disabled={disabled}/>
      {!fixedMaterial&&can('inventory.manage')&&<Form label="Salvar ficha de referência" disabled={disabled} action={(data)=>void write({
        op:'template',id:material.id,procedure:field(data,'procedure'),quantity:quantity(data),active:!data.has('inactive'),reason:field(data,'reason'),
      })}>
        <Pick name="procedure" label="Procedimento da ficha" options={options.procedures}/>
        <Quantity label={'Consumo de referência em '+material.consumption_unit}/>
        <label><input type="checkbox" name="inactive"/> Inativar referência</label><Reason/>
      </Form>}
    </>}
  </>;
  if(!fixedMaterial)return <details className="adm-card adm-finance-panel"><summary>Registrar movimentação ou contagem</summary>{fields}</details>;
  const out=permitted.find((entry)=>entry!=='purchase');
  const modes=[
    ...(permitted.includes('purchase')?[{value:'input' as const,label:'Entrada'}]:[]),
    ...(out?[{value:'output' as const,label:'Saída'}]:[]),
    ...(can('inventory.adjust')?[{value:'adjustment' as const,label:'Ajuste'}]:[]),
  ];
  return <section className="adm-card adm-finance-panel adm-panel-stack">
    <PanelHeading title="Movimentação rápida" icon="sliders"/>
    <AdminTabs label="Tipo de movimentação" items={modes} value={adjusting?'adjustment':kind==='purchase'?'input':'output'}
      onChange={(mode)=>{setAdjusting(mode==='adjustment');changeBilling(false);setRecipe([]);
        if(mode==='input')setKind('purchase');
        if(mode==='output'&&out)setKind(out);
      }}/>
    {fixedMaterial.balance===0&&kind==='purchase'&&!adjusting&&<p className="adm-caption">Use a primeira entrada com custo documentado para cadastrar o saldo inicial.</p>}
    {fields}
  </section>;
}

function Movements(props:Shared&{clinical:boolean}){
  const {can,disabled,options,write,show,revision}=props;
  const [rows,setRows]=useState<InventoryResult<'movements'>>([]);
  const [summary,setSummary]=useState<InventoryResult<'summary'>|null>(null);
  const [counts,setCounts]=useState<InventoryResult<'counts'>>([]);
  const [filter,setFilter]=useState<{page:number;from?:string;to?:string;search?:string;kind?:keyof typeof inventoryKinds;lot?:string}>({page:0});
  const [countPage,setCountPage]=useState(0);
  const [loading,setLoading]=useState(false);
  const busy=loading||disabled;
  const refresh=useRef<()=>Promise<void>>(async()=>{});
  refresh.current=async()=>{
    setLoading(true);
    try{
      const [history,totals,inventories]=await Promise.all([read({op:'movements',...filter}),
        read({op:'summary',from:filter.from,to:filter.to,page:filter.page}),
        can('inventory.adjust')?read({op:'counts',page:countPage}):[]]);
      setRows(history);setSummary(totals);setCounts(inventories);
    }catch(error){show(messageOf(error),true);}
    finally{setLoading(false);}
  };
  useEffect(()=>{void refresh.current();},[filter,countPage,revision]);
  return <>
    <MoveForm {...props} disabled={busy}/>
    <section className="adm-card adm-finance-panel"><Form label="Filtrar histórico" disabled={busy} action={(data)=>setFilter({
      page:0,search:field(data,'search')||undefined,from:field(data,'from')||undefined,to:field(data,'to')||undefined,
      kind:field(data,'kind') as keyof typeof inventoryKinds||undefined,
    })}>
      <TextField name="search" label="Material, código ou lote" limit={120} optional/>
      <AdminField label="Operação"><select name="kind" aria-label="Operação"><option value="">Todas</option>
        {Object.entries(inventoryKinds).map(([key,text])=><option key={key} value={key}>{text}</option>)}</select></AdminField>
      <FinanceDate name="from" label="De" optional initial=""/><FinanceDate name="to" label="Até" optional initial=""/>
    </Form></section>
    {summary&&<AdminTable caption="Consumo, perdas e descartes por período" columns={['Material','Unidade','Consumo líquido','Perdas líquidas','Descartes líquidos']}
      rows={summary.period.map((item)=>({id:item.id,cells:[item.material,item.consumption_unit,qty(item.consumed),qty(item.lost),qty(item.discarded)]}))}/>}
    <AdminTable caption="Histórico de movimentações" columns={['Data','Material e lote','Operação','Quantidade','Custo histórico','Ações']}
      rows={rows.map((row)=>{
        const canReturn=row.kind==='consume'&&can('inventory.consume')&&(row.appointment!==null||!props.clinical);
        const reversible=!row.reverses&&!row.reversed&&(canReturn||can('inventory.adjust'));
        return {id:row.id,cells:[simpleDate(row.effective_on),row.material+' · '+row.lot,
          inventoryKinds[row.kind]+(row.reversed?' · Compensado':'')+(row.reason?' · '+row.reason:''),
          qty(row.quantity)+' '+row.consumption_unit,currency(row.value),
          reversible?<details key={row.id}><summary>{canReturn?'Devolver consumo':'Compensar movimento'}</summary>
            <Form label="Confirmar compensação" disabled={busy} action={(data)=>void write({op:canReturn?'return':'reverse',id:row.id,
              date:field(data,'date'),reason:field(data,'reason')})}><FinanceDate/><Reason/></Form></details>:'—']};
      })}/>
    <Pager page={filter.page} length={Math.max(rows.length,summary?.period.length??0)} change={(page)=>setFilter({...filter,page})} disabled={busy}/>
    {can('inventory.adjust')&&<section className="adm-card adm-finance-panel"><h2>Conferência de inventário</h2>
      <AdminTable caption="Contagens físicas" columns={['Material e lote','Esperado','Contado','Divergência','Justificativa','Ações']}
        rows={counts.map((row)=>({id:row.id,cells:[row.material+' · '+row.lot,qty(row.expected),qty(row.actual),
          qty(row.actual-row.expected)+' '+row.consumption_unit,row.approval_reason??row.reason,
          row.approved_at?'Aprovado em '+dateText(row.approved_at):<details key={row.id}><summary>Conferir contagem</summary>
            <Form label="Aprovar conferência" disabled={busy} action={(data)=>void write({op:'approve',id:row.id,date:field(data,'date'),
              center:field(data,'center')||undefined,reason:field(data,'reason')})}>
              <FinanceDate/><Pick name="center" label="Centro da divergência" options={options.centers} optional/><Reason/>
            </Form></details>]}))}/>
      <Pager page={countPage} length={counts.length} change={setCountPage} disabled={busy}/>
    </section>}
  </>;
}
