'use client';

import { useCallback,useEffect,useRef,useState,type FormEvent,type ReactNode } from 'react';
import { AdminButton,AdminEmpty,AdminField,AdminInput,AdminNotice,AdminTitle } from './Primitives';
import { field } from './FinanceForms';
import { permits,type AdminProfile } from '@/lib/admin/permissions';
import { formatMoment,releaseNames,requestNames,requestStates,stageNames,staffResults,uuid,type StaffCommand,type StaffQuery,type StaffResult } from '@/lib/portal/contracts';

const endpoint='/api/admin/portal-paciente';
type Show=(text:string,error?:boolean)=>void;
type Write=(command:StaffCommand)=>Promise<boolean>;
type Work={revision:number;write:Write;show:Show;busy:boolean};

async function send(payload:unknown){
  const response=await fetch(endpoint,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)});
  const data=await response.json();
  if(!response.ok)throw new Error(data.mensagem??'Operação indisponível.');
  return data;
}
function useStaff<K extends StaffQuery['op']>(query:StaffQuery&{op:K},revision:number,show:Show,enabled=true){
  const serialized=JSON.stringify(query);
  const [value,setValue]=useState<{key:string;data:StaffResult<K>}|null>(null);
  useEffect(()=>{
    if(!enabled)return;
    let live=true;
    void send({action:'read',query:JSON.parse(serialized)}).then((data)=>{
      if(live)setValue({key:serialized,data:staffResults[query.op].parse(data) as StaffResult<K>});
    }).catch((error:unknown)=>{if(live)show(error instanceof Error?error.message:'Consulta indisponível.',true);});
    return ()=>{live=false;};
  },[serialized,revision,show,enabled,query.op]);
  return enabled&&value?.key===serialized?value.data:null;
}
function Form({label,busy,children,submit}:{label:string;busy?:boolean;children:ReactNode;submit:(data:FormData)=>void}){
  function onSubmit(event:FormEvent<HTMLFormElement>){event.preventDefault();submit(new FormData(event.currentTarget));}
  return <form method="post" className="adm-finance-form" onSubmit={onSubmit}><fieldset disabled={busy}>
    {children}<AdminButton type="submit" tone="primary">{label}</AdminButton>
  </fieldset></form>;
}
function Pager({page,length,turn}:{page:number;length:number;turn:(page:number)=>void}){
  if(!page&&length<16)return null;
  return <div className="adm-tools"><AdminButton disabled={!page} onClick={()=>turn(page-1)}>Anterior</AdminButton>
    <span>Página {page+1}</span><AdminButton disabled={length<16||page>=100} onClick={()=>turn(page+1)}>Próxima</AdminButton></div>;
}
function Text({label,name,length=100,required=true}:{label:string;name:string;length?:number;required?:boolean}){
  return <AdminField label={label}><AdminInput name={name} maxLength={length} required={required}/></AdminField>;
}

export function PortalStaff({profile}:{profile:AdminProfile}){
  const [screen,setScreen]=useState(permits(profile,'portal.identity')?'identity':permits(profile,'portal.requests')?'requests':'releases');
  const [revision,setRevision]=useState(0);
  const [notice,setNotice]=useState<{text:string;error?:boolean}|null>(null);
  const show=useCallback<Show>((text,error)=>setNotice({text,error}),[]);
  const [busy,setBusy]=useState(false);
  const [invitation,setInvitation]=useState<string|null>(null);
  const lock=useRef(false);
  const write:Write=async(command)=>{
    if(lock.current)return false;
    lock.current=true;setBusy(true);setInvitation(null);
    try{
      const response=await send({action:'write',key:crypto.randomUUID(),command});
      if(command.op==='issue'&&typeof response.invitation==='string')setInvitation(response.invitation);
      setRevision((value)=>value+1);show('Operação registrada.');
      return true;
    }catch(error){show(error instanceof Error?error.message:'Operação indisponível.',true);return false;}
    finally{lock.current=false;setBusy(false);}
  };
  const work={revision,write,show,busy};
  const modules=[{id:'identity',name:'Identidade e convites',available:permits(profile,'portal.identity')},
    {id:'requests',name:'Solicitações',available:permits(profile,'portal.requests')},
    {id:'releases',name:'Publicações',available:permits(profile,'portal.publish')}];
  return <div className="adm-finance">
    <AdminTitle title="Portal do Paciente" description="Valide vínculos, acompanhe solicitações e publique somente informações autorizadas."/>
    <nav className="adm-tools" aria-label="Operações do Portal do Paciente">
      {modules.filter((module)=>module.available).map((module)=><AdminButton key={module.id} aria-pressed={screen===module.id}
        onClick={()=>{setScreen(module.id);setInvitation(null);setNotice(null);}}>{module.name}</AdminButton>)}
    </nav>
    {notice&&<AdminNotice kind={notice.error?'error':'success'}>{notice.text}</AdminNotice>}
    {invitation&&screen==='identity'&&<section className="adm-card adm-finance-panel">
      <h2>Convite individual</h2><p>Código de uso único válido por 30 minutos. Entregue pelo canal local validado.</p>
      <AdminField label="Código do convite"><AdminInput readOnly spellCheck={false} autoComplete="off" value={invitation}/></AdminField>
      <AdminButton onClick={()=>setInvitation(null)}>Ocultar código</AdminButton>
    </section>}
    {screen==='identity'&&<Identity {...work}/>}
    {screen==='requests'&&<Inbox {...work}/>}
    {screen==='releases'&&<Publications {...work} canSearch={permits(profile,'patients.read')}/>}
  </div>;
}

function People({op,revision,show,onChoose}:{op:'people'|'identity';revision:number;show:Show;onChoose:(person:StaffResult<'people'>[number])=>void}){
  const [search,setSearch]=useState('');
  const [page,setPage]=useState(0);
  const rows=useStaff({op,search,page},revision,show,search.length>=2)??[];
  return <>
    <Form label="Buscar pacientes" submit={(data)=>{setSearch(field(data,'search'));setPage(0);}}>
      <Text label="Nome do paciente" name="search"/>
    </Form>
    {search&&rows.length===0&&<p>Nenhum paciente neste recorte.</p>}
    <div className="adm-tools">{rows.slice(0,15).map((row)=><AdminButton key={row.id} onClick={()=>onChoose(row)}>{row.name}</AdminButton>)}</div>
    <Pager page={page} length={rows.length} turn={setPage}/>
  </>;
}
function Identity(work:Work){
  const [person,setPerson]=useState<StaffResult<'people'>[number]|null>(null);
  const [operation,setOperation]=useState<'issue'|'block'|'revoke-invite'>('issue');
  return <section className="adm-card adm-finance-panel">
    <h2>Vincular conta fictícia</h2>
    <p>Confirme a identidade presencialmente antes de vincular uma conta individual previamente criada para o portal.</p>
    <People op="identity" revision={work.revision} show={work.show} onChoose={setPerson}/>
    {person&&<Form label="Registrar decisão de acesso" busy={work.busy} submit={(data)=>{
      if(field(data,'validated')!=='on')return;
      const base={patient:person.id,validated:true as const,reason:field(data,'reason')};
      void work.write(operation==='issue'?{op:operation,...base,account:field(data,'account')}:{op:operation,...base});
    }}>
      <p>{person.name}</p>
      <AdminField label="Operação de acesso"><select aria-label="Operação de acesso" value={operation} onChange={(event)=>setOperation(event.target.value as typeof operation)}>
        <option value="issue">Emitir convite</option><option value="revoke-invite">Revogar convite pendente</option><option value="block">Bloquear acesso</option>
      </select></AdminField>
      {operation==='issue'&&<Text label="Identificador da conta de autenticação" name="account" length={36}/>}
      <Text label="Justificativa da validação" name="reason" length={200}/>
      <label><input type="checkbox" name="validated" required/> Identidade e vínculo com o cadastro validados pela clínica.</label>
    </Form>}
  </section>;
}
function Inbox(work:Work){
  const [page,setPage]=useState(0);
  const [state,setState]=useState<'pending'|'accepted'|'declined'>('pending');
  const rows=useStaff({op:'requests',page,state},work.revision,work.show)??[];
  return <section className="adm-card adm-finance-panel">
    <h2>Solicitações do portal</h2>
    <AdminField label="Situação das solicitações"><select aria-label="Situação das solicitações" value={state}
      onChange={(event)=>{setState(event.target.value as typeof state);setPage(0);}}>
      {Object.entries(requestStates).map(([key,name])=><option key={key} value={key}>{name}</option>)}
    </select></AdminField>
    {!rows.length&&<AdminEmpty title="Sem solicitações neste recorte" description="Os pedidos dos pacientes aparecem aqui para análise."/>}
    {rows.slice(0,15).map((row)=><details key={row.id}><summary>{row.patient} · {requestNames[row.kind]} · {formatMoment(row.created_at)}</summary>
      {row.message&&<p style={{whiteSpace:'pre-wrap'}}>{row.message}</p>}
      {row.desired_day&&<p>{row.desired_day} às {row.desired_start?.slice(0,5)} · {row.service} · {row.professional}</p>}
      {state==='pending'&&<Form label="Registrar análise" busy={work.busy} submit={(data)=>void work.write({
        op:'decide',id:row.id,decision:field(data,'decision') as 'accepted'|'declined',reason:field(data,'reason'),
      })}>
        <AdminField label="Decisão da clínica"><select name="decision" aria-label="Decisão da clínica"><option value="accepted">Aceitar</option><option value="declined">Recusar</option></select></AdminField>
        <Text label="Resposta visível ao paciente" name="reason" length={500}/>
      </Form>}
    </details>)}
    <Pager page={page} length={rows.length} turn={setPage}/>
  </section>;
}

function Publications(work:Work&{canSearch:boolean}){
  const [patient,setPatient]=useState('');
  const [name,setName]=useState('');
  const [page,setPage]=useState(0);
  const [historyPage,setHistoryPage]=useState(0);
  const [selected,setSelected]=useState('');
  const valid=uuid.safeParse(patient).success;
  const candidates=useStaff({op:'candidates',patient,page},work.revision,work.show,valid)??[];
  const releases=useStaff({op:'releases',patient,page:historyPage},work.revision,work.show,valid)??[];
  const source=candidates.find((item)=>item.id===selected);
  function choose(id:string,label=''){setPatient(id);setName(label);setSelected('');setPage(0);setHistoryPage(0);}
  return <section className="adm-card adm-finance-panel">
    <h2>Autorizar publicação</h2>
    {work.canSearch?<People op="people" revision={work.revision} show={work.show} onChoose={(p)=>choose(p.id,p.name)}/>
      :<Form label="Consultar fontes autorizadas" submit={(data)=>choose(field(data,'patient'))}>
        <Text label="Referência interna do cadastro autorizado" name="patient" length={36}/>
      </Form>}
    {name&&<p>{name}</p>}
    {valid&&<>
      <Form label="Publicar no portal" busy={work.busy} submit={(data)=>{
        if(!source)return;
        void work.write({op:'publish',patient,id:source.id,kind:source.kind,title:field(data,'title'),
          ...(source.kind==='treatment'?{stage:field(data,'stage') as keyof typeof stageNames,guidance:field(data,'guidance')}:{})});
      }}>
        <AdminField label="Registro de origem"><select aria-label="Registro de origem" value={selected}
          onChange={(event)=>setSelected(event.target.value)} required>
          <option value="" disabled>Selecione</option>
          {candidates.slice(0,15).map((item)=><option key={item.id} value={item.id}>{releaseNames[item.kind]} · {item.name}</option>)}
        </select></AdminField>
        <Text label="Título visível ao paciente" name="title" length={120}/>
        {source?.kind==='treatment'&&<>
          <AdminField label="Etapa publicada"><select name="stage" aria-label="Etapa publicada">{Object.entries(stageNames).map(([key,value])=>
            <option key={key} value={key}>{value}</option>)}</select></AdminField>
          <AdminField label="Orientação autorizada"><textarea name="guidance" rows={4} maxLength={1200}/></AdminField>
        </>}
      </Form><Pager page={page} length={candidates.length} turn={(value)=>{setSelected('');setPage(value);}}/>
      <h3>Publicações anteriores</h3>
      {releases.slice(0,15).map((row)=><div className="adm-tools" key={row.id}>
        <p>{row.title} · Versão {row.version} · {formatMoment(row.released_at)}</p>
        {row.revoked_at?<span>Retirada</span>:<AdminButton disabled={work.busy} onClick={()=>void work.write({op:'retract',id:row.id})}>Retirar publicação</AdminButton>}
      </div>)}
      <Pager page={historyPage} length={releases.length} turn={setHistoryPage}/>
    </>}
  </section>;
}
