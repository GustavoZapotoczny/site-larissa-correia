'use client';

import Link from 'next/link';
import { createContext,useContext,useEffect,useRef,useState,type FormEvent,type ReactNode } from 'react';
import { appointmentNames,brl,channelNames,formatDate,formatMoment,patientResults,paymentNames,proposalNames,requestNames,requestStates,stageNames,
  views,type PatientCommand,type PatientQuery,type PatientResult } from '@/lib/portal/contracts';
import { sessionAction } from './Auth';

type View=keyof typeof views;
type Show=(message:string,error?:boolean)=>void;
type Write=(command:PatientCommand)=>Promise<boolean>;
const endpoint='/portal/api/data';
const localDay=()=>new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Sao_Paulo',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
const field=(form:FormData,name:string)=>String(form.get(name)??'').trim();

async function send(payload:unknown,signal?:AbortSignal){
  const response=await fetch(endpoint,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload),signal});
  if(response.ok)return response;
  const body=await response.json();
  throw Object.assign(new Error(body.mensagem??'Operação indisponível.'),{status:response.status});
}
const PortalTransport = createContext(send);

function usePortal<K extends PatientQuery['op']>(query:PatientQuery&{op:K},revision:number,enabled=true){
  const request = useContext(PortalTransport);
  const serialized=JSON.stringify(query);
  const key=serialized+':'+revision;
  const [result,setResult]=useState<{key:string;data?:PatientResult<K>;error?:string}|null>(null);
  useEffect(()=>{
    if(!enabled)return;
    const controller=new AbortController();
    const value:PatientQuery=JSON.parse(serialized);
    void request({action:'read',query:value},controller.signal).then((r)=>r.json()).then((body)=>{
      if(!controller.signal.aborted)setResult({key,data:patientResults[value.op].parse(body) as PatientResult<K>});
    }).catch((error:unknown)=>{if(!controller.signal.aborted)setResult({key,error:error instanceof Error?error.message:'Consulta indisponível.'});});
    return ()=>controller.abort();
  },[enabled,key,serialized,request]);
  return enabled&&result?.key===key?result:null;
}

function Form({label,disabled,children,submit}:{label:string;disabled?:boolean;children:ReactNode;submit:(form:FormData)=>void}){
  function onSubmit(event:FormEvent<HTMLFormElement>){event.preventDefault();submit(new FormData(event.currentTarget));}
  return <form method="post" onSubmit={onSubmit}><fieldset disabled={disabled}>{children}<button className="pt-primary" type="submit">{label}</button></fieldset></form>;
}
function Empty({children}:{children:ReactNode}){return <p className="pt-empty">{children}</p>;}
function Panel({title,children}:{title:string;children:ReactNode}){return <section className="pt-card"><h2>{title}</h2>{children}</section>;}
function Pager({page,total,change}:{page:number;total:number;change:(page:number)=>void}){
  if(page===0&&total<16)return null;
  return <div className="pt-actions"><button disabled={page===0} onClick={()=>change(page-1)}>Anterior</button>
    <span>Página {page+1}</span><button disabled={total<16||page>=100} onClick={()=>change(page+1)}>Próxima</button></div>;
}
function Data({result,children}:{result:{error?:string}|null;children:ReactNode}){
  return result?.error?<p className="pt-notice" role="alert">{result.error}</p>:result?children:<p role="status">Consultando…</p>;
}

export function PortalWorkspace({ view, demo }: {
  view: View; demo?: { request: typeof send; change: (view: View) => void; leave: () => void };
}){
  const request = demo?.request ?? send;
  const [notice,setNotice]=useState<{message:string;error?:boolean}|null>(null);
  const show:Show=(message,error)=>setNotice({message,error});
  const [revision,setRevision]=useState(0);
  const [busy,setBusy]=useState(false);
  const [pending,setPending]=useState<{key:string;command:PatientCommand}|null>(null);
  const lock=useRef(false);
  async function run(entry:{key:string;command:PatientCommand}){
    if(lock.current)return false;
    lock.current=true;setBusy(true);
    try{
      await request({action:'write',...entry});setPending(null);setRevision((value)=>value+1);
      show('Operação registrada.');return true;
    }catch(error){
      const status=typeof error==='object'&&error&&'status' in error?Number(error.status):0;
      setPending(status>=500||status===0?entry:null);
      show(error instanceof Error?error.message:'Operação indisponível.',true);
      return false;
    }finally{lock.current=false;setBusy(false);}
  }
  const write:Write=async(command)=>!pending&&run({key:crypto.randomUUID(),command});
  async function logout(all=false){
    if (demo) { demo.leave(); return; }
    try{await sessionAction(all?'logout-all':'logout');window.location.replace('/portal/entrar');}
    catch(error){show(error instanceof Error?error.message:'Sessão indisponível.',true);}
  }
  async function file(id:string){
    try{
      const response=await request({action:'file',id});
      const href=URL.createObjectURL(await response.blob());
      const a=document.createElement('a');a.href=href;a.download='icon-portal.pdf';a.click();
      window.setTimeout(()=>URL.revokeObjectURL(href),1000);
    }catch(error){show(error instanceof Error?error.message:'Documento indisponível.',true);}
  }
  const properties={revision,write,disabled:busy||!!pending};
  return <PortalTransport.Provider value={request}>
    <nav className="pt-nav" aria-label="Áreas do paciente">
      {Object.entries(views).map(([id,name])=>demo
        ? <button key={id} className="pt-plain" type="button" aria-current={view===id?'page':undefined}
            onClick={()=>demo.change(id as View)}>{name}</button>
        : <Link key={id} href={id==='inicio'?'/portal':'/portal/'+id} prefetch={false} aria-current={view===id?'page':undefined}>{name}</Link>)}
      <button className="pt-plain" onClick={()=>void logout()}>{demo ? 'Sair do ensaio' : 'Sair'}</button>
    </nav>
    <div className="pt-title"><p className="pt-kicker">SEU ESPAÇO NA ICON</p><h1>{views[view]}</h1></div>
    {notice&&<p className="pt-notice" role={notice.error?'alert':'status'}>{notice.message}</p>}
    {pending&&<Panel title="Operação aguardando confirmação"><div className="pt-actions">
      <button disabled={busy} onClick={()=>void run(pending)}>Repetir com a mesma referência</button>
      <button disabled={busy} onClick={()=>setPending(null)}>Voltar ao formulário</button>
    </div></Panel>}
    {view==='inicio'&&<Home revision={revision}/>}
    {view==='agenda'&&<Agenda {...properties}/>}
    {view==='tratamento'&&<Releases op="treatment" revision={revision} file={file}/>}
    {view==='documentos'&&<Releases op="documents" revision={revision} file={file}/>}
    {view==='financeiro'&&<Financial revision={revision} file={file}/>}
    {view==='comunicacao'&&<><RequestForm {...properties} kinds={['message']}/><RequestHistory revision={revision}/></>}
    {view==='perfil'&&<Profile {...properties} logout={()=>void logout(true)}/>}
  </PortalTransport.Provider>;
}
type Props={revision:number;write:Write;disabled:boolean};

function Home({revision}:{revision:number}){
  const result=usePortal({op:'home'},revision);
  const data=result?.data;
  return <Data result={result}>{data&&<>
    <section className="pt-card pt-welcome"><h2>Olá, {data.name}</h2><p>Consulte sua próxima visita e as informações liberadas pela clínica.</p></section>
    <Panel title="Próxima consulta">{data.next?<dl className="pt-facts">
      <div><dt>Data e hora</dt><dd>{formatMoment(data.next.start)}</dd></div>
      <div><dt>Serviço</dt><dd>{data.next.service}</dd></div><div><dt>Profissional</dt><dd>{data.next.professional}</dd></div>
    </dl>:<Empty>Sem consulta futura confirmada.</Empty>}
    <Link href="/portal/agenda">Abrir agenda</Link></Panel>
  </>}</Data>;
}

type Visit=PatientResult<'agenda'>['visits'][number];
function Slots({services,visit,write,revision,disabled}:{services:PatientResult<'agenda'>['services'];visit?:Visit}&Props){
  const [service,setService]=useState('');
  const [day,setDay]=useState('');
  const [slot,setSlot]=useState('');
  const result=usePortal({op:'slots',id:visit?.id,service:service||undefined,day},revision,!!day&&(!!visit||!!service));
  async function request(form:FormData){
    const [staff,time]=field(form,'slot').split('|');
    if(!day||!staff||!time)return;
    await write(visit?{op:'move',id:visit.id,staff,time,day}:{op:'schedule',service,staff,time,day});
  }
  return <>
    <Form label="Consultar horários" disabled={disabled} submit={(form)=>{
      setService(field(form,'service'));setDay(field(form,'day'));setSlot('');
    }}>
      {!visit&&<label>Serviço <select name="service" aria-label="Serviço" required defaultValue="">
        <option value="" disabled>Selecione</option>{services.map((s)=><option key={s.id} value={s.id}>{s.name}</option>)}</select></label>}
      <label>Data pretendida <input type="date" name="day" min={localDay()} defaultValue={localDay()} required/></label>
    </Form>
    {day&&<Data result={result}>{result?.data?.length?<Form label={visit?'Solicitar remarcação':'Solicitar agendamento'} disabled={disabled} submit={(f)=>void request(f)}>
      <label>Horário e profissional <select name="slot" aria-label="Horário e profissional" value={slot} required onChange={(event)=>setSlot(event.target.value)}>
        <option value="" disabled>Selecione</option>
        {result.data.map((s)=><option key={s.staff+s.time} value={s.staff+'|'+s.time}>{s.time} · {s.professional}</option>)}
      </select></label>
      <p>A equipe confirma a disponibilidade antes de atualizar a agenda.</p>
    </Form>:<Empty>Sem horários disponíveis para esta data.</Empty>}</Data>}
  </>;
}
function Agenda(props:Props){
  const {revision,disabled,write}=props;
  const [page,setPage]=useState(0);
  const [moving,setMoving]=useState<string|null>(null);
  const result=usePortal({op:'agenda',page},revision);
  const visits=result?.data?.visits??[];
  return <Data result={result}>
    <Panel title="Solicitar nova consulta"><Slots {...props} services={result?.data?.services??[]}/></Panel>
    <Panel title="Minhas consultas">
      {visits.length===0&&<Empty>Sem registros nesta página.</Empty>}
      <ul className="pt-list">{visits.slice(0,15).map((visit)=><li key={visit.id}>
        <div><strong>{visit.service}</strong><p>{formatMoment(visit.starts_at)} · {visit.professional}</p></div>
        <span className="pt-badge">{appointmentNames[visit.status]??visit.status}</span>
        {visit.actionable&&<div className="pt-actions pt-wide">
          {visit.attendance?<span>Comparecimento informado</span>:<button disabled={disabled}
            onClick={()=>void write({op:'attendance',id:visit.id})}>Confirmar comparecimento</button>}
          <button disabled={disabled} aria-expanded={moving===visit.id} onClick={()=>setMoving(moving===visit.id?null:visit.id)}>Remarcar</button>
          <button disabled={disabled} onClick={()=>void write({op:'cancel',id:visit.id})}>Pedir cancelamento</button>
        </div>}
        {moving===visit.id&&<div className="pt-wide"><Slots {...props} visit={visit} services={[]}/></div>}
      </li>)}</ul>
      <Pager page={page} total={visits.length} change={setPage}/>
    </Panel>
    <RequestHistory revision={revision}/>
  </Data>;
}

function Releases({op,revision,file}:{op:'treatment'|'documents';revision:number;file:(id:string)=>void}){
  const [page,setPage]=useState(0);
  const result=usePortal({op,page},revision);
  const items=result?.data??[];
  const statuses={available:'Disponível',cancelled:'Cancelado',replaced:'Substituído',revoked:'Retirado'};
  return <Data result={result}><Panel title={op==='treatment'?'Etapas e orientações liberadas':'Documentos liberados'}>
    {items.length===0&&<Empty>Nenhuma publicação neste momento.</Empty>}
    <ul className="pt-list">{items.slice(0,15).map((item)=><li key={item.id}>
      <div><strong>{item.title}</strong>
        <p>{item.stage?stageNames[item.stage]:'Versão '+item.version} · {formatMoment(item.released_at)}
          {item.professional?' · '+item.professional:''}</p>
      </div>
      {op==='documents'&&<span className="pt-badge">{statuses[item.state]}</span>}
      {item.guidance&&<p className="pt-wide pt-pre">{item.guidance}</p>}
      {op==='documents'&&item.state==='available'&&<button className="pt-wide" onClick={()=>void file(item.id)}>Baixar PDF fictício</button>}
    </li>)}</ul>
    <Pager page={page} total={items.length} change={setPage}/>
  </Panel></Data>;
}

function Financial({revision,file}:{revision:number;file:(id:string)=>void}){
  const [page,setPage]=useState(0);
  const result=usePortal({op:'financial',page},revision);
  const data=result?.data;
  return <Data result={result}>{data&&<>
    <Panel title="Minhas parcelas e pagamentos">
      {!data.titles.length&&<Empty>Sem obrigações nesta página.</Empty>}
      {data.titles.slice(0,15).map((title)=><details key={title.id}>
        <summary>Título de {formatMoment(title.created_at)} · {brl(title.amount)}</summary>
        <ul className="pt-list">{title.parts.map((part)=><li key={part.number}>
          <div><strong>Parcela {part.number} · {brl(part.amount)}</strong><p>Vence em {formatDate(part.due)} · Pago {brl(part.paid)} · Saldo {brl(part.balance)}</p></div>
          <span className="pt-badge">{paymentNames[part.status]??part.status}</span>
        </li>)}</ul>
        {title.payments.length>0&&<ul className="pt-list">{title.payments.map((payment)=><li key={payment.id}>
          <strong>{payment.kind==='reverse'?'Estorno':'Pagamento'} · {brl(payment.amount)}</strong><p>{formatDate(payment.day)}</p>
        </li>)}</ul>}
      </details>)}
    </Panel>
    <Panel title="Orçamentos e comprovantes">
      {!data.releases.length&&<Empty>Sem publicações nesta página.</Empty>}
      <ul className="pt-list">{data.releases.slice(0,15).map((item)=><li key={item.id}>
        <div><strong>{item.title}</strong><p>{formatMoment(item.released_at)}
          {item.amount?' · '+brl(item.amount):''}{item.state?' · '+(proposalNames[item.state]??item.state):''}</p></div>
        {item.kind==='receipt'&&<button onClick={()=>void file(item.id)}>Baixar comprovante</button>}
      </li>)}</ul>
      <Pager page={page} total={Math.max(data.releases.length,data.titles.length)} change={setPage}/>
    </Panel>
  </>}</Data>;
}

type MessageKind='message'|'profile'|'access'|'correction'|'privacy';
function RequestForm({write,disabled,kinds}:Props&{kinds:MessageKind[]}){
  return <Panel title={kinds.length===1?'Mensagem à clínica':'Solicitações de cadastro e privacidade'}>
    {kinds.length===1&&<p>Use este espaço para solicitações internas. Para urgências, procure atendimento presencial.</p>}
    <Form label="Registrar solicitação" disabled={disabled} submit={(form)=>void write({op:(field(form,'kind')||kinds[0]) as MessageKind,message:field(form,'message')})}>
      {kinds.length>1&&<label>Tipo de solicitação <select name="kind" aria-label="Tipo de solicitação">
        {kinds.map((kind)=><option key={kind} value={kind}>{requestNames[kind]}</option>)}</select></label>}
      <label>Descreva o pedido <textarea name="message" minLength={3} maxLength={1000} required rows={4}/></label>
    </Form>
  </Panel>;
}
function RequestHistory({revision}:{revision:number}){
  const [page,setPage]=useState(0);
  const result=usePortal({op:'requests',page},revision);
  const rows=result?.data??[];
  return <Data result={result}><Panel title="Histórico de solicitações">
    {!rows.length&&<Empty>Nenhuma solicitação nesta página.</Empty>}
    <ul className="pt-list">{rows.slice(0,15).map((row)=><li key={row.id}>
      <div><strong>{requestNames[row.kind]}</strong><p>{formatMoment(row.created_at)}
        {row.desired_day?' · '+formatDate(row.desired_day)+' às '+row.desired_start?.slice(0,5):''}</p></div>
      <span className="pt-badge">{requestStates[row.state]}</span>
      {row.response&&<p className="pt-wide pt-pre">{row.response}</p>}
    </li>)}</ul><Pager page={page} total={rows.length} change={setPage}/>
  </Panel></Data>;
}
function Profile({revision,write,disabled,logout}:Props&{logout:()=>void}){
  const [op,setOp]=useState<'consent'|'revoke'|'block'>('revoke');
  const [page,setPage]=useState(0);
  const result=usePortal({op:'profile',page},revision);
  const data=result?.data;
  const preferences=data?.preferences;
  return <Data result={result}>{data&&<>
    <Panel title="Meus dados"><dl className="pt-facts">
      <div><dt>Nome</dt><dd>{data.name}</dd></div><div><dt>Telefone</dt><dd>{data.phone??'Não cadastrado'}</dd></div>
      <div><dt>E-mail</dt><dd>{data.email??'Não cadastrado'}</dd></div>
    </dl></Panel>
    <RequestForm revision={revision} write={write} disabled={disabled} kinds={['profile','access','correction','privacy']}/>
    {preferences&&<Panel title="Preferências de comunicação">
      <p>{preferences.blocked?'Marketing bloqueado.':'Sem bloqueio global de marketing.'}</p>
      <dl className="pt-facts">{Object.entries(channelNames).map(([key,name])=><div key={key}><dt>{name}</dt>
        <dd>{preferences.channels[key as keyof typeof channelNames]==='consent'?'Consentimento registrado'
          :preferences.channels[key as keyof typeof channelNames]==='revoke'?'Consentimento revogado':'Sem consentimento'}</dd></div>)}</dl>
      <Form label="Salvar preferência" disabled={disabled} submit={(form)=>{
        const channel=field(form,'channel') as keyof typeof channelNames;
        if(op==='consent'&&field(form,'accepted')==='on')void write({op,channel,accepted:true});
        if(op==='revoke')void write({op,channel});
        if(op==='block')void write({op});
      }}>
        <label>Preferência <select value={op} aria-label="Preferência" onChange={(e)=>setOp(e.target.value as typeof op)}>
          <option value="revoke">Revogar consentimento</option><option value="consent">Consentir por canal</option><option value="block">Bloquear marketing</option>
        </select></label>
        {op!=='block'&&<label>Canal <select name="channel" aria-label="Canal">{Object.entries(channelNames).map(([key,name])=><option key={key} value={key}>{name}</option>)}</select></label>}
        {op==='consent'&&<label className="pt-check"><input type="checkbox" name="accepted" required/>Aceito comunicações promocionais da clínica nesse canal e posso revogar quando quiser.</label>}
      </Form>
      <ul className="pt-list">{preferences.history.slice(0,15).map((event,index)=><li key={event.recorded_at+index}>
        <strong>{event.action==='consent'?'Consentimento':event.action==='revoke'?'Revogação':event.action==='block'?'Bloqueio de marketing':'Desbloqueio'}</strong>
        <p>{event.channel?channelNames[event.channel]:'Todos os canais'} · {formatMoment(event.recorded_at)}</p>
      </li>)}</ul>
      <Pager page={page} total={preferences.history.length} change={setPage}/>
    </Panel>}
    <Panel title="Segurança da conta">
      <p>O acesso usa um autenticador. A recuperação da conta é feita com a clínica, após conferência da identidade.</p>
      <button onClick={logout}>Encerrar todas as minhas sessões</button>
    </Panel>
    <RequestHistory revision={revision}/>
  </>}</Data>;
}
