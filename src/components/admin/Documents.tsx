'use client';

import { adminAction } from '@/lib/admin/client-session';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useRef, useState, type FormEvent, type ReactNode } from 'react';
import type { documentScope } from '@/lib/admin/document-access';
import {
  documentKinds, documentStates, documentWarning, documentOperations, documentSections, documentDateTime,
  documentsPath, type RxPreferences,
  type DocumentCommand, type DocumentContent, type DocumentDetail, type DocumentEncounters,
  type DocumentFilters, type DocumentKind, type DocumentRows,
} from '@/lib/admin/documents';
import { AdminButton, AdminEmpty, AdminField, AdminNotice, AdminTable, AdminTitle } from './Primitives';

const endpoint='/api/admin/documentos';
const defaults:DocumentFilters={patient:'',professional:'',kind:'',state:'',date:'',page:0};
type Scope=ReturnType<typeof documentScope>;
import {Receipt} from './Pharma';
import { PrescriptionEditor } from './PrescriptionEditor';

async function documentRequest<T>(data:unknown) {
  const response=await adminAction(endpoint,data,['list','encounters']);
  const result=await response.json();
  if (!response.ok) throw new Error(result.mensagem || 'Operação indisponível.');
  return result as T;
}
function useDocumentRequest() {
  const [error,setError]=useState('');
  const [busy,setBusy]=useState(false);
  const pending=useRef(false);
  const attempt=useRef<{fingerprint:string;key:string}|null>(null);

  async function run<T>(data:unknown) {
    if (pending.current) return null;
    pending.current=true;
    setBusy(true);
    setError('');
    try {
      return await documentRequest<T>(data);
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Não foi possível completar a operação.');
      return null;
    } finally {
      pending.current=false;
      setBusy(false);
    }
  }
  async function write(command:DocumentCommand) {
    const fingerprint=JSON.stringify(command);
    if (attempt.current?.fingerprint!==fingerprint) attempt.current={fingerprint,key:crypto.randomUUID()};
    const result=await run<{id:string}>({action:'write',key:attempt.current.key,command});
    if (result) attempt.current=null;
    return result;
  }
  return {busy,error,run,write};
}

export function DocumentsDirectory({initial,scope,lineage,initialKind,initialEncounters}:{
  initial:DocumentRows|null;scope:Scope;lineage?:string;initialKind?:DocumentKind;initialEncounters?:DocumentEncounters;
}) {
  const [results,setResults]=useState(initial);
  const [criteria,setCriteria]=useState(defaults);
  const [library,setLibrary]=useState(false);
  const [creating,setCreating]=useState(Boolean(lineage && scope.write));
  const network=useDocumentRequest();
  const kinds=scope.clinical ? scope.attendance ? ['prescription','certificate','attendance'] as const
    : ['prescription','certificate'] as const : ['attendance'] as const;

  async function filter(filters:DocumentFilters) {
    const response=await network.run<DocumentRows>({action:'list',filters});
    if (response) { setResults(response); setCriteria(filters); }
  }
  function search(event:FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form=new FormData(event.currentTarget);
    void filter({
      patient:String(form.get('patient')),professional:String(form.get('professional')),
      kind:String(form.get('kind')) as DocumentFilters['kind'],state:String(form.get('state')) as DocumentFilters['state'],
      date:String(form.get('date')),page:0,
    });
  }
  return <div className="adm-ops adm-clinical adm-documents">
    <AdminTitle title="Documentos Clínicos" category="ICON · Documentação"
      description="Prepare, visualize e organize documentos vinculados aos atendimentos."
      action={scope.write && <AdminButton tone="primary" aria-expanded={creating}
        onClick={()=>setCreating(!creating)}>{creating ? 'Fechar formulário' : 'Novo documento'}</AdminButton>}/>
    <AdminNotice>{documentWarning}</AdminNotice>
    {!creating&&scope.clinical&&scope.write&&<>
      <AdminButton aria-expanded={library} onClick={()=>setLibrary(!library)}>{library?'Fechar biblioteca':'Medicamentos e modelos'}</AdminButton>
      {library&&<section className="adm-card adm-patient-section"><PrescriptionEditor/></section>}
    </>}
    {creating && <NewDocument kinds={kinds} lineage={lineage} initialKind={initialKind} initialEncounters={initialEncounters}/>}
    <section className="adm-ops" aria-labelledby="document-history">
      <h2 id="document-history">Histórico de documentos</h2>
      <form className="adm-card adm-ops-filters" onSubmit={search} autoComplete="off">
        <AdminField label="Paciente"><input name="patient" maxLength={100}/></AdminField>
        <AdminField label="Profissional"><input name="professional" maxLength={100}/></AdminField>
        <AdminField label="Tipo"><select name="kind"><option value="">Todos</option>
          {kinds.map((kind)=><option key={kind} value={kind}>{documentKinds[kind]}</option>)}</select></AdminField>
        <AdminField label="Situação"><select name="state"><option value="">Todas</option>
          {Object.entries(documentStates).map(([value,label])=><option key={value} value={value}>{label}</option>)}</select></AdminField>
        <AdminField label="Data do documento"><input type="date" name="date"/></AdminField>
        <AdminButton type="submit" disabled={network.busy}>Buscar documentos</AdminButton>
      </form>
      {network.error && <AdminNotice kind="error">{network.error}</AdminNotice>}
      {results ? results.rows.length===0
        ? <AdminEmpty title="Nenhum documento encontrado" description="Confira os filtros ou inicie um rascunho de teste."/>
        : <AdminTable caption="Histórico de documentos" columns={['Documento','Paciente','Profissional','Data','Situação','Ação']}
          rows={results.rows.map((row)=>({id:row.id,cells:[documentKinds[row.kind],row.patient,row.professional,
            documentDateTime(row.date),documentStates[row.state],
            <Link key={row.id} className="adm-button" prefetch={false} href={documentsPath+'/'+row.id}>Visualizar</Link>]}))}/>
        : <AdminNotice kind="error">Histórico indisponível. Tente uma nova busca.</AdminNotice>}
      {(criteria.page>0 || results?.more) && <div className="adm-auth-actions">
        <AdminButton disabled={criteria.page===0 || network.busy} onClick={()=>void filter({...criteria,page:criteria.page-1})}>Anterior</AdminButton>
        <span aria-live="polite">Página {criteria.page+1}</span>
        <AdminButton disabled={!results?.more || criteria.page>=100 || network.busy} onClick={()=>void filter({...criteria,page:criteria.page+1})}>Próxima</AdminButton>
      </div>}
    </section>
  </div>;
}

function NewDocument({kinds,lineage,initialKind,initialEncounters}:{
  kinds:readonly DocumentKind[];lineage?:string;initialKind?:DocumentKind;initialEncounters?:DocumentEncounters;
}) {
  const router=useRouter();
  const network=useDocumentRequest();
  const [kind,setKind]=useState<DocumentKind>(initialKind??kinds[0]);
  const [encounters,setEncounters]=useState<DocumentEncounters|null>(initialEncounters??null);
  const [appointment,setAppointment]=useState(initialEncounters?.length===1?initialEncounters[0].appointment:'');
  const selected=encounters?.find((item)=>item.appointment===appointment);
  async function find(event:FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const query=String(new FormData(event.currentTarget).get('patient') || '');
    const rows=await network.run<DocumentEncounters>({action:'encounters',kind,query,lineage});
    if (rows) { setEncounters(rows); setAppointment(rows.length===1 ? rows[0].appointment : ''); }
  }
  return <section className="adm-card adm-patient-section adm-clinical-form">
    <h2>Novo documento</h2>
    <form className="adm-clinical-form" onSubmit={find} autoComplete="off">
      <div className="adm-clinical-grid">
        <AdminField label="Tipo de documento"><select value={kind} onChange={(event)=>{
          setKind(event.target.value as DocumentKind);setEncounters(null);setAppointment('');
        }}>{kinds.map((value)=><option value={value} key={value}>{documentKinds[value]}</option>)}</select></AdminField>
        <AdminField label="Nome do paciente"><input name="patient" maxLength={100} disabled={Boolean(lineage)}/></AdminField>
      </div>
      {lineage && <p className="adm-caption">Busca restrita ao atendimento selecionado na Agenda ou no prontuário.</p>}
      <AdminButton type="submit" disabled={network.busy}>Buscar atendimentos</AdminButton>
    </form>
    {encounters && !encounters.length && <AdminNotice>Nenhum atendimento elegível. Declarações exigem chegada e saída registradas, e receituários e atestados exigem evolução finalizada no atendimento.</AdminNotice>}
    {Boolean(encounters?.length) && <DocumentForm key={kind+appointment} kind={kind} appointment={appointment} busy={network.busy} submitLabel="Salvar e visualizar rascunho"
      submit={async (fields,content,preferences)=>{
        if (!selected) return;
        const result=await network.write({op:'create',kind,appointment,record:String(fields.get('record') ?? '') || null,content,preferences});
        if (result) router.push(documentsPath+'/'+result.id);
      }}>
      <AdminField label="Atendimento"><select value={appointment} required onChange={(event)=>setAppointment(event.target.value)}>
        <option value="">Selecione</option>
        {encounters?.map((item)=><option value={item.appointment} key={item.appointment}>
          {item.patient} · {item.professional} · {documentDateTime(item.visitAt)}
        </option>)}
      </select></AdminField>
      {kind!=='attendance' && (kind!=='prescription'||selected) && <AdminField label="Evolução finalizada vinculada"><select name="record" required defaultValue={selected?.records[0]?.id ?? ''}>
        <option value="">Selecione</option>
        {selected?.records.map((record)=><option key={record.id} value={record.id}>Evolução de {documentDateTime(record.date)}</option>)}
      </select>{kind==='prescription'&&<small className="rx-required">Selecione a evolução finalizada.</small>}</AdminField>}
    </DocumentForm>}
    {network.error && <AdminNotice kind="error">{network.error}</AdminNotice>}
  </section>;
}

function DocumentForm({appointment,docId,kind,initial,busy,submit,submitLabel,children}:{
  appointment?:string;docId?:string;kind:DocumentKind;initial?:DocumentContent|Extract<DocumentDetail['document'],{kind:'prescription'}>['content'];busy:boolean;submitLabel:string;
  submit:(form:FormData,content:DocumentContent,preferences?:RxPreferences)=>void|Promise<void>;children?:ReactNode;
}) {
  if(kind==='prescription'&&(appointment||docId))return <PrescriptionEditor id={appointment||docId} editing={!!docId}
    initial={initial&&'medications' in initial?initial as Extract<DocumentDetail['document'],{kind:'prescription'}>['content']:undefined}
    busy={busy} submit={submit} submitLabel={submitLabel}>{children}</PrescriptionEditor>;
  const notes=initial && 'notes' in initial ? initial.notes : '';
  const leave=initial && 'leave' in initial ? initial.leave : '';
  return <form className="adm-clinical-form" autoComplete="off" onSubmit={(event)=>{
    event.preventDefault();
    const form=new FormData(event.currentTarget);
    const text=(name:string)=>String(form.get(name) ?? '').trim();
    switch (kind) {
      case 'attendance': void submit(form,{}); break;
      case 'certificate': void submit(form,{leave:text('leave'),notes:text('notes')}); break;
    }
  }}>
    {children}
    {kind==='prescription'&&<p>Selecione o atendimento para preencher a prescrição.</p>}
    {kind==='certificate' && <AdminField label="Período de afastamento determinado pelo profissional">
      <textarea name="leave" required maxLength={300} defaultValue={leave}/>
    </AdminField>}
    {kind!=='attendance'
      ? <AdminField label={kind==='certificate' ? 'Observações autorizadas' : 'Orientações complementares'}>
        <textarea name="notes" maxLength={2000} defaultValue={notes}/>
      </AdminField>
      : <p className="adm-caption">A declaração usa os horários de chegada e saída registrados na Reception Pro.</p>}
    {kind!=='prescription'&&<AdminButton type="submit" tone="primary" disabled={busy}>{submitLabel}</AdminButton>}
  </form>;
}

export function DocumentWorkspace({detail,scope,historical}:{detail:DocumentDetail;scope:Scope;historical:boolean}) {
  const router=useRouter();
  const {document}=detail;
  const state=detail.current;
  const legacy=document.kind==='prescription'&&!('category' in document.content);
  const [editing,edit]=useState<'revise'|'replace'|'cancel'|'finalize'>();
  const network=useDocumentRequest();
  const pdf=endpoint+'/'+document.id+'/pdf';
  const version=historical ? 'versao='+document.version : '';
  const print=pdf+'?modo=imprimir'+(version ? '&'+version : '');
  async function act(command:DocumentCommand) {
    const result=await network.write(command);
    if (result) {
      edit(undefined);
      if (result.id===document.id) router.refresh();
      else router.push(documentsPath+'/'+result.id);
    }
  }
  return <div className="adm-ops adm-clinical adm-documents">
    <Link className="adm-inline-link" prefetch={false} href={documentsPath}>Voltar para Documentos Clínicos</Link>
    <AdminTitle title={documentKinds[document.kind]} category="ICON · Prévia do documento"
      description={documentStates[document.state]+' · Versão '+document.version}/>
    {(state==='cancelled' || detail.substituted) && <AdminNotice>{state==='cancelled' ? 'Documento cancelado.' : 'Documento substituído.'} O histórico continua disponível.</AdminNotice>}
    {legacy&&state==='draft'&&<AdminNotice>Revise os campos da prescrição anterior antes da finalização.</AdminNotice>}
    {historical && <Link className="adm-inline-link" prefetch={false} href={documentsPath+'/'+document.id}>Ver versão atual</Link>}
    <div className="adm-auth-actions">
      <a className="adm-button" href={print} target="_blank" rel="noopener noreferrer">Abrir PDF para imprimir</a>
      <a className="adm-button" href={pdf+(version ? '?'+version : '')}>Baixar PDF</a>
      {!historical && !editing && state==='draft' && scope.write && <AdminButton onClick={()=>edit('revise')}>Revisar rascunho</AdminButton>}
      {!historical && !editing && state==='draft' && !legacy && scope.finalize && <AdminButton tone="primary" onClick={()=>edit('finalize')}>Finalizar para teste</AdminButton>}
      {!historical && !editing && state==='final' && scope.cancel && <AdminButton onClick={()=>edit('cancel')}>Cancelar documento</AdminButton>}
      {!historical && !editing && state!=='draft' && scope.write && !detail.successor && <AdminButton onClick={()=>edit('replace')}>Criar substituto</AdminButton>}
    </div>
    {!historical&&!editing&&scope.clinical&&scope.write&&!legacy&&document.kind==='prescription'&&state==='final'&&!detail.substituted&&
      <Receipt id={document.id} version={document.version} url={pdf}/>}
    {editing && <section className="adm-card adm-patient-section adm-clinical-form">
      <h2>{editing==='finalize' ? 'Confirmar finalização interna' : documentOperations[editing]}</h2>
      {editing==='finalize' && <>
        <AdminNotice>A finalização preserva esta versão. O documento permanece fictício e sem assinatura eletrônica.</AdminNotice>
        <AdminButton tone="primary" disabled={network.busy} onClick={()=>void act({op:editing,id:document.id,version:document.version})}>
          Confirmar finalização
        </AdminButton>
      </>}
      {editing==='cancel' && <form className="adm-clinical-form" autoComplete="off" onSubmit={(event)=>{
        event.preventDefault();
        void act({op:editing,id:document.id,version:document.version,reason:String(new FormData(event.currentTarget).get('reason'))});
      }}>
        <AdminField label="Motivo do cancelamento"><textarea required name="reason" maxLength={500}/></AdminField>
        <AdminButton type="submit" tone="primary" disabled={network.busy}>Confirmar cancelamento</AdminButton>
      </form>}
      {(editing==='revise' || editing==='replace') && <DocumentForm docId={document.id} kind={document.kind} initial={document.content}
        busy={network.busy} submitLabel={editing==='revise' ? 'Salvar revisão' : 'Salvar rascunho substituto'}
        submit={(form,content,preferences)=>act(editing==='revise'
          ? {op:editing,id:document.id,version:document.version,content,preferences}
          : {op:editing,id:document.id,version:document.version,reason:String(form.get('reason')),content,preferences})}>
        {editing==='replace' && <AdminField label="Motivo da substituição"><textarea required name="reason" maxLength={500}
          onChange={e=>e.target.setCustomValidity(e.target.value.trim()?'':'Informe o motivo da substituição.')}/>
          {document.kind==='prescription'&&<small className="rx-required">Informe o motivo da substituição.</small>}</AdminField>}
      </DocumentForm>}
      <AdminButton disabled={network.busy} onClick={()=>edit(undefined)}>Voltar à prévia</AdminButton>
    </section>}
    {network.error && <AdminNotice kind="error">{network.error}</AdminNotice>}
    <article className="adm-document-sheet" aria-label="Prévia de impressão">
      <div className="adm-document-letterhead">
        {/* The approved vector mark resolves locally and remains sharp in the HTML preview. */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/images/icon-smile-clinic.svg" alt="ICON Smile Clinic" width={148} height={48}/>
        <strong>{documentWarning}</strong>
      </div>
      <h2>{documentKinds[document.kind]}</h2>
      {documentSections(document).map((section)=><section key={section.title}>
        <h3>{section.title}</h3>
        <dl>{section.fields.map(([label,value])=><div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
      </section>)}
    </article>
    <section className="adm-card adm-patient-section adm-clinical-form">
      <h2>Histórico de versões</h2>
      <div className="adm-auth-actions">
        {document.replaces && <Link className="adm-button" prefetch={false} href={documentsPath+'/'+document.replaces}>Abrir documento anterior</Link>}
        {detail.successor && <Link className="adm-button" prefetch={false} href={documentsPath+'/'+detail.successor}>Abrir documento substituto</Link>}
      </div>
      <ol className="adm-clinical-tooth-history">
        {detail.history.map((event)=><li key={event.version}>
          <Link prefetch={false} className="adm-inline-link" href={documentsPath+'/'+document.id+'?versao='+event.version}>
            Versão {event.version} · {documentOperations[event.operation]}
          </Link>
          <p className="adm-caption">{documentDateTime(event.date)} · Autor {event.actor.slice(0,8)}</p>
          {event.reason && <p className="adm-clinical-text">{event.reason}</p>}
        </li>)}
      </ol>
    </section>
  </div>;
}
