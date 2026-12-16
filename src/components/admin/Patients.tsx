'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { dataPorExtenso, hojePaulista } from '@/lib/agendamento/calendar';
import { digitosNacionais } from '@/lib/agendamento/validation';
import { contactPreferences, patientList, patientProfile, patientRegistration, patientSaved,
  type PatientChoice, type PatientProfile, type PatientRequest, type PatientSummary } from '@/lib/admin/patients';
import { AdminButton, AdminEmpty, AdminField, AdminNotice, AdminTable, AdminTitle } from './Primitives';
import { adminPost } from '@/lib/admin/client-session';
import { Pager } from './OperationsUI';
import { AdminDrawer } from './Drawer';

export const patientPath = '/admin/pacientes';

async function request(input: PatientRequest, signal?: AbortSignal) {
  const response = await adminPost('/api/admin/pacientes', input, input.kind === 'save' ? 'write' : 'read', signal);
  const data = await response.json();
  if (!response.ok) throw new Error(data.mensagem || 'Não foi possível consultar o cadastro.');
  return data;
}

type PatientState = Extract<PatientRequest,{kind:'list'}>['state'];
const failureMessage = (error: unknown) => error instanceof Error && !(error instanceof DOMException)
  ? error.message : 'A conexão com o cadastro foi interrompida. Tente novamente.';

export function PatientDirectory({ canWrite, canSchedule=false, canClinical=false, canReceive=false, startCreate=false }: {
  canWrite:boolean; canSchedule?:boolean; canClinical?:boolean; canReceive?:boolean; startCreate?:boolean;
}) {
  const [query,setQuery] = useState({ search:'', state:'' as PatientState, page:0 });
  const [result,setResult] = useState<{ rows:PatientSummary[]; more:boolean }>();
  const [error,setError] = useState('');
  const [loading,setLoading] = useState(true);
  const [create,setCreate] = useState(canWrite&&startCreate);
  const [selected,setSelected] = useState<string>();
  const [preview,setPreview] = useState<PatientProfile>();
  const [previewError,setPreviewError] = useState('');

  useEffect(() => {
    const control = new AbortController();
    request({ kind:'list',...query },control.signal).then((value) => {
      if (!control.signal.aborted) setResult(patientList.parse(value));
    }).catch((cause:unknown) => {
      if (!control.signal.aborted) setError(failureMessage(cause));
    }).finally(() => { if (!control.signal.aborted) setLoading(false); });
    return () => control.abort();
  },[query]);

  useEffect(()=>{
    if(!selected)return;
    const control=new AbortController();
    request({kind:'profile',id:selected},control.signal)
      .then((value)=>{if(!control.signal.aborted)setPreview(patientProfile.parse(value));})
      .catch((cause:unknown)=>{if(!control.signal.aborted)setPreviewError(failureMessage(cause));});
    return ()=>control.abort();
  },[selected]);

  function open(id:string) {
    setPreview(undefined);setPreviewError('');setSelected(id);
  }

  function search(next: typeof query) {
    setLoading(true);
    setError('');
    setResult(undefined);
    setQuery(next);
  }

  return <div className="adm-ops">
    <AdminTitle title="Pacientes" description="Localize cadastros e consulte os próximos atendimentos."
      action={canWrite && <AdminButton tone="primary" onClick={()=>setCreate(true)}>Novo paciente</AdminButton>}/>
    <form className="adm-card adm-ops-filters" aria-label="Filtros de pacientes" onSubmit={(event)=>{
      event.preventDefault();
      const data=new FormData(event.currentTarget);
      search({search:String(data.get('search') ?? '').trim(),state:String(data.get('state')) as PatientState,page:0});
    }}>
      <AdminField label="Buscar paciente"><input name="search" type="search" placeholder="Nome, CPF ou telefone" autoComplete="off" maxLength={80}/></AdminField>
      <AdminField label="Situação"><select name="state"><option value="">Todos</option><option value="active">Ativos</option>
        <option value="inactive">Inativos</option><option value="incomplete">Cadastro pendente</option></select></AdminField>
      <AdminButton type="submit">Buscar</AdminButton>
      <AdminButton type="reset" onClick={()=>search({search:'',state:'',page:0})}>Limpar filtros</AdminButton>
    </form>
    {loading && <p role="status" className="adm-caption">Consultando pacientes…</p>}
    {error && <AdminNotice kind="error">{error}</AdminNotice>}
    {result && (result.rows.length ? <>
      <AdminTable caption="Pacientes cadastrados" columns={['Paciente','Situação','Cadastro','Atualização','Perfil']}
        rows={result.rows.map((row)=>({id:row.id,cells:[
          <div key="patient"><strong>{row.name}</strong>{row.socialName && <div className="adm-caption">{row.socialName}</div>}</div>,
          row.active ? 'Ativo' : 'Inativo', row.complete ? dateOnly(row.createdAt) : 'Pendente',
          dateOnly(row.updatedAt), <AdminButton key="profile" onClick={()=>open(row.id)} aria-label={'Abrir ficha de '+row.name}>Abrir ficha</AdminButton>,
        ]}))}/>
      <Pager page={query.page} more={result.more && query.page<199} select={(page)=>search({...query,page})}/>
    </> : <><AdminEmpty title="Nenhum paciente encontrado" description="Ajuste os filtros para consultar os cadastros."/>
      {!!query.page && <Pager page={query.page} more={false} select={(page)=>search({...query,page})}/>}</>)}
    <AdminDrawer title="Novo paciente" open={create} close={()=>setCreate(false)}>
      {create&&<PatientForm compact close={()=>setCreate(false)} onSaved={({id})=>{
        setCreate(false);search({...query});open(id);
      }}/>}
    </AdminDrawer>
    <AdminDrawer title={preview?.socialName||preview?.name||'Ficha resumida'} open={!!selected} close={()=>setSelected(undefined)}>
      {previewError&&<AdminNotice kind="error">{previewError}</AdminNotice>}
      {selected&&!preview&&!previewError&&<p role="status">Carregando ficha…</p>}
      {preview&&<>
        <p>{preview.active?'Paciente ativo':'Paciente inativo'} · {preview.complete?'Cadastro completo':'Cadastro pendente'}</p>
        {preview.details?.phone&&<p>{preview.details.phone}</p>}
        <section className="adm-card adm-patient-section">
          <h3>Próximo atendimento</h3>
          {preview.appointments?.filter((row)=>row.upcoming).sort((a,b)=>Date.parse(a.startsAt)-Date.parse(b.startsAt)).slice(0,1)
            .map((row)=><p key={row.id}>{dateOnly(row.startsAt)} · {row.service}</p>)}
          {!preview.appointments?.some((row)=>row.upcoming)&&<p>Nenhum atendimento futuro.</p>}
        </section>
        <div className="adm-auth-actions">
          {canSchedule&&preview.active&&<Link className="adm-button adm-primary" href={'/admin/agenda?nova=1&paciente='+preview.id}>Agendar</Link>}
          {canClinical&&<Link className="adm-button" href={'/admin/prontuarios/'+preview.id}>Prontuário</Link>}
          {canReceive&&<Link className="adm-button" href={'/admin/financeiro/contas-a-receber?paciente='+preview.id}>Receber</Link>}
          <Link className="adm-button" href={patientPath+'/'+preview.id}>Abrir perfil completo</Link>
        </div>
      </>}
    </AdminDrawer>
  </div>;
}

export function ExistingPatientPicker({ selected, select, initiallyOpen=false }: {
  selected?:PatientChoice; select:(patient?:PatientChoice)=>void; initiallyOpen?:boolean;
}) {
  const [expanded,setExpanded] = useState(initiallyOpen);
  const [term,setTerm] = useState('');
  const [result,setResult] = useState<PatientSummary[]>();
  const [error,setError] = useState('');
  const [busy,setBusy] = useState(false);

  async function find() {
    setBusy(true);
    setError('');
    try {
      const list = patientList.parse(await request({kind:'list',search:term.trim(),state:'active',page:0}));
      setResult(list.rows);
    } catch (cause) { setError(failureMessage(cause)); }
    finally { setBusy(false); }
  }

  if (selected) return <div className="adm-auth-actions">
    <strong>{selected.socialName || selected.name}</strong><AdminButton onClick={()=>select()}>Trocar paciente</AdminButton>
  </div>;
  return <div className="adm-ops">
    <AdminButton aria-expanded={expanded} onClick={()=>setExpanded(!expanded)}>Selecionar paciente cadastrado</AdminButton>
    {expanded && <>
      <AdminField label="Buscar no cadastro"><input type="search" value={term} maxLength={80} autoComplete="off"
        onChange={(event)=>setTerm(event.target.value)} onKeyDown={(event)=>{
          if (event.key === 'Enter') { event.preventDefault(); if (!busy) void find(); }
        }}/></AdminField>
      <AdminButton disabled={busy} onClick={()=>void find()}>Buscar no cadastro</AdminButton>
      {error && <AdminNotice kind="error">{error}</AdminNotice>}
      {result && (result.length ? <ul className="adm-patient-choices">{result.map((entry)=><li key={entry.id}>
        <AdminButton onClick={()=>select(entry)}>Selecionar {entry.name}{entry.socialName && ' · '+entry.socialName}</AdminButton>
      </li>)}</ul> : <p role="status">Nenhum paciente ativo encontrado.</p>)}
    </>}
  </div>;
}

function dateOnly(value:string) {
  return dataPorExtenso(hojePaulista(new Date(value)));
}

export function PatientForm({ patient, close, compact=false, onSaved }: {
  patient?:PatientProfile; close?:()=>void; compact?:boolean; onSaved?:(patient:PatientChoice)=>void;
}) {
  const [busy,setBusy] = useState(false);
  const [error,setError] = useState('');
  const [warning,setWarning] = useState<Extract<ReturnType<typeof patientSaved.parse>,{state:'duplicates'}> & { fingerprint:string }>();
  const attempt=useRef<{ fingerprint:string; key:string } | undefined>(undefined);
  const pending=useRef(false);
  const router=useRouter();
  const details=patient?.details;
  const today=hojePaulista();
  const version=patient?.updatedAt;

  async function submit(event:FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending.current) return;
    const fields=new FormData(event.currentTarget);
    const text=(key:string)=>String(fields.get(key) ?? '').trim();
    const cpf=text('cpf'), postal=text('postalCode');
    const guardianPhone=text('guardianPhone');
    const registration=patientRegistration.safeParse({
      name:text('name'),socialName:text('socialName'),birthDate:text('birthDate'),
      cpf:/^[\d.\-]*$/.test(cpf) ? cpf.replace(/\D/g,'') : cpf,
      phone:'+55'+digitosNacionais(text('phone')),email:text('email'),address:text('address'),
      postalCode:/^[\d-]*$/.test(postal) ? postal.replace(/\D/g,'') : postal,
      guardianName:text('guardianName'),guardianPhone:guardianPhone ? '+55'+digitosNacionais(guardianPhone) : '',
      contactPreference:text('contactPreference'),administrativeNotes:text('administrativeNotes'),active:text('active')==='true',
    });
    if (!registration.success) {
      setError(registration.error.issues[0]?.path[0]==='cpf' ? 'Confira os dígitos do CPF.'
        : 'Confira os campos do cadastro, incluindo a data de nascimento e o contato.');
      return;
    }
    const fingerprint=JSON.stringify(registration.data);
    const allowDuplicate=!!warning && warning.fingerprint===fingerprint
      && !warning.rows.some(({sameCpf})=>sameCpf);
    const requestFingerprint=JSON.stringify([fingerprint,allowDuplicate]);
    if (attempt.current?.fingerprint!==requestFingerprint) attempt.current={ fingerprint:requestFingerprint,key:crypto.randomUUID() };
    pending.current=true;
    setBusy(true);
    setError('');
    try {
      const saved=patientSaved.parse(await request({kind:'save',key:attempt.current.key,
        registration:registration.data,target:patient && version ? {id:patient.id,version} : undefined,allowDuplicate}));
      if (saved.state==='duplicates') { setWarning({...saved,fingerprint}); return; }
      attempt.current=undefined;
      setWarning(undefined);
      if(onSaved) {
        onSaved({id:saved.id,name:registration.data.name,socialName:registration.data.socialName||null});
        return;
      }
      close?.();
      router.replace(patientPath+'/'+saved.id);
      router.refresh();
    } catch (cause) { setError(failureMessage(cause)); }
    finally { pending.current=false;setBusy(false); }
  }

  return <form className="adm-card adm-patient-form adm-auth-form" onSubmit={submit} aria-busy={busy} onChange={()=>setWarning(undefined)}>
    <AdminNotice>Use somente dados fictícios. Reserve as observações a assuntos administrativos.</AdminNotice>
    <div className="adm-agenda-fields">
      <AdminField label="Nome completo"><input name="name" required minLength={5} maxLength={100} defaultValue={patient?.name}/></AdminField>
      <AdminField label="Data de nascimento"><input type="date" name="birthDate" required min="1900-01-01" max={today} defaultValue={details?.birthDate ?? ''}/></AdminField>
      <AdminField label="Telefone com DDD"><input type="tel" name="phone" required maxLength={24} defaultValue={details?.phone ?? ''}/></AdminField>
      <AdminField label="Responsável legal (obrigatório para menores)"><input name="guardianName" maxLength={100} defaultValue={details?.guardianName ?? ''}/></AdminField>
    </div>
    <details open={compact?undefined:true} className="adm-easy-details">
      <summary>Dados complementares</summary>
      <div className="adm-agenda-fields">
      <AdminField label="Nome social"><input name="socialName" maxLength={100} defaultValue={patient?.socialName ?? ''}/></AdminField>
      <AdminField label="CPF (opcional)"><input name="cpf" inputMode="numeric" maxLength={14} defaultValue={details?.cpf ?? ''}/></AdminField>
      <AdminField label="E-mail"><input type="email" name="email" maxLength={180} defaultValue={details?.email ?? ''}/></AdminField>
      <AdminField label="Endereço"><input name="address" maxLength={220} defaultValue={details?.address ?? ''}/></AdminField>
      <AdminField label="CEP"><input name="postalCode" inputMode="numeric" maxLength={9} defaultValue={details?.postalCode ?? ''}/></AdminField>
      <AdminField label="Telefone do responsável"><input type="tel" name="guardianPhone" maxLength={24} defaultValue={details?.guardianPhone ?? ''}/></AdminField>
      <AdminField label="Preferência de contato"><select name="contactPreference" defaultValue={details?.contactPreference ?? 'none'}>
        {Object.entries(contactPreferences).map(([key,label])=><option key={key} value={key}>{label}</option>)}
      </select></AdminField>
      <AdminField label="Situação"><select name="active" defaultValue={patient?.active === false ? 'false' : 'true'}>
        <option value="true">Ativo</option><option value="false">Inativo</option>
      </select></AdminField>
      </div>
      <AdminField label="Observações administrativas"><textarea name="administrativeNotes" maxLength={500} rows={3} defaultValue={details?.administrativeNotes ?? ''}/></AdminField>
    </details>
    {warning && <div className="adm-notice" role="alert">
      <strong>Possíveis cadastros duplicados</strong>
      <ul>{warning.rows.map((entry)=><li key={entry.id}><Link href={patientPath+'/'+entry.id}>{entry.name}</Link>
        {entry.sameCpf && ' · Mesmo CPF'}</li>)}</ul>
      <p>{warning.rows.some(({sameCpf})=>sameCpf) ? 'Revise o cadastro existente ou corrija o CPF informado.'
        : 'Abra um perfil para revisar os dados ou confirme que o cadastro pertence a outra pessoa.'}</p>
    </div>}
    {error && <AdminNotice kind="error">{error}</AdminNotice>}
    <div className="adm-auth-actions">
      <AdminButton tone="primary" type="submit" disabled={busy}>{busy ? 'Salvando…'
        : warning && !warning.rows.some(({sameCpf})=>sameCpf) ? 'Salvar como cadastro distinto' : 'Salvar paciente'}</AdminButton>
      {close ? <AdminButton disabled={busy} onClick={close}>{patient?'Cancelar edição':'Voltar'}</AdminButton>
        : <Link className="adm-button adm-secondary" href={patientPath}>Voltar para pacientes</Link>}
    </div>
  </form>;
}
