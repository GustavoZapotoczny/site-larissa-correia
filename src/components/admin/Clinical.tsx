'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useRef, useState, useTransition, type FormEvent } from 'react';
import {
  answers, clinicalDate, clinicalPath, questionKeys, questions, recordFields, recordKeys,
  type ClinicalAnamnesis, type ClinicalOperation, type ClinicalPatient, type ClinicalWorkspace,
} from '@/lib/admin/clinical';
import type { Permission } from '@/lib/admin/permissions';
import { adminPost } from '@/lib/admin/client-session';
import { AdminButton, AdminField, AdminIdentity, AdminNotice, AdminTabs, AdminTitle } from './Primitives';
import { ClinicalOdontogram } from './ClinicalOdontogram';

const endpoint = '/api/admin/clinico';

export function ClinicalDirectory({ patients, teeth }: { teeth?:boolean; patients: ClinicalPatient[] | null }) {
  const [rows, setRows] = useState(patients ?? []);
  const [error, setError] = useState(patients === null);
  const [busy, setBusy] = useState(false);
  async function search(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const query = String(new FormData(event.currentTarget).get('query') ?? '');
    setBusy(true);
    try {
      const response = await adminPost(endpoint, { query }, 'read');
      if (!response.ok) throw new Error();
      setRows((await response.json()).patients);
      setError(false);
    } catch {
      setRows([]);
      setError(true);
    } finally {
      setBusy(false);
    }
  }

  return <div className="adm-ops adm-clinical">
    <AdminTitle title={teeth?'Odontograma · Selecione o paciente':'Prontuários'} category="ICON · Área clínica"
      description="Acesse os pacientes vinculados aos seus atendimentos confirmados ou concluídos."/>
    <form className="adm-card adm-ops-filters" onSubmit={search}>
      <AdminField label="Buscar pelo nome"><input name="query" type="search" maxLength={100} autoComplete="off"/></AdminField>
      <AdminButton tone="primary" type="submit" disabled={busy}>Buscar</AdminButton>
    </form>
    {error ? <AdminNotice kind="error">Busca indisponível. Tente novamente.</AdminNotice>
      : <p className="adm-caption" role="status">{rows.length === 50 ? '50 registros exibidos. Refine a busca pelo nome.' : rows.length + ' pacientes no seu escopo'}</p>}
    <ul className="adm-clinical-directory">
      {rows.map((patient) => <li key={patient.id}>
        <Link prefetch={false} className="adm-card adm-clinical-patient" href={clinicalPath + '/' + patient.id+(teeth?'?secao=odontograma':'')}>
          <strong>{patient.socialName || patient.name}</strong><span>{teeth?'Abrir odontograma':'Abrir prontuário'} →</span>
        </Link>
      </li>)}
    </ul>
  </div>;
}

type Send = (operation: ClinicalOperation) => Promise<boolean>;
export type ClinicalSave = { send: Send; busy: boolean; canCreate: boolean };
type FormState = { kind: 'new' } | { kind: 'edit' | 'addendum'; id: string };

export function ClinicalPanel({ data, permissions, appointment, actor, initialView = 'evolution' }: {
  data: ClinicalWorkspace; permissions: readonly Permission[]; appointment?: string; actor: string;
  initialView?: 'summary' | 'evolution' | 'anamnesis' | 'teeth';
}) {
  const router = useRouter();
  const [view, setView] = useState<'summary' | 'evolution' | 'anamnesis' | 'teeth'>(initialView);
  const [form, setForm] = useState<FormState>();
  const [finalizing, setFinalizing] = useState<string>();
  const [busy, setBusy] = useState(false);
  const [refreshing, startRefresh] = useTransition();
  const [message, setMessage] = useState<{ kind:'error' | 'success'; text:string }>();
  const attempt = useRef<{ data: string; key: string } | null>(null);
  const inFlight = useRef(false);
  const has = (permission: Permission) => permissions.includes(permission);
  const selected = form && 'id' in form ? data.records.find((record) => record.id === form.id) : undefined;
  const references = Object.fromEntries([...data.records].reverse().map((entry, i) => [entry.id, i + 1]));
  const author = (id: string) => id === actor ? 'Você' : 'Profissional · ' + id.slice(0, 8);
  const locked = busy || refreshing;

  async function send(operation: ClinicalOperation) {
    if (inFlight.current) return false;
    inFlight.current = true;
    setBusy(true);
    setMessage(undefined);
    const payload = JSON.stringify(operation);
    if (attempt.current?.data !== payload) attempt.current = { data: payload, key: crypto.randomUUID() };
    try {
      const response = await adminPost(endpoint, { patient: data.patient.id, key: attempt.current.key, data: operation }, 'write');
      if (!response.ok) {
        const failure = await response.json().catch(() => null);
        setMessage({ kind: 'error', text: failure?.mensagem ?? 'Não foi possível confirmar a gravação.' });
        return false;
      }
      attempt.current = null;
      setMessage({ kind: 'success', text: 'Registro salvo.' });
      startRefresh(() => router.refresh());
      return true;
    } catch {
      setMessage({ kind: 'error', text: 'Conexão interrompida. Reenvie os mesmos dados para confirmar a operação.' });
      return false;
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  }
  const save = { send, busy: locked, canCreate: has('clinical.create') };
  const labelAppointment = (id: string) => {
    const item = data.appointments.find((entry) => entry.id === id);
    if (!item) return 'Atendimento vinculado anteriormente';
    const state = item.started_at ? ' · Início efetivo ' + clinicalDate(item.started_at)
      : item.facts_allowed === false ? ' · Aguardando início' : '';
    return clinicalDate(item.starts_at) + ' · ' + item.service + state;
  };
  const canRecordFacts = (id: string | null) => data.appointments.find((item) => item.id === id)?.facts_allowed !== false;
  const title = (id: string) => 'Registro ' + references[id];
  const linkedRecord=data.records.find((entry)=>entry.state!=='addendum'&&(!appointment||entry.appointment_id===appointment));
  const lineage=appointment&&data.appointments.find(({id})=>id===appointment)?.lineage_id;
  const documentActions=[
    {kind:'prescription',label:'Receituário',allowed:has('documents.clinical')},
    {kind:'certificate',label:'Atestado',allowed:has('documents.clinical')},
    {kind:'attendance',label:'Declaração de horas',allowed:has('documents.attendance')},
  ].filter(({allowed})=>allowed);
  async function createDentalDraft(encounter:string,complaint:string) {
    const content = {complaint,history:'',assessment:'',diagnoses:'',procedures:'',evolution:'',observations:''};
    return send({op:'create',appointment:encounter,content});
  }

  return <div className="adm-ops adm-clinical">
    <Link prefetch={false} className="adm-inline-link" href={clinicalPath}>Voltar para prontuários</Link>
    <AdminTitle title={view==='teeth'?'Odontograma':'Prontuário do paciente'} category="ICON · Área clínica"
      description={view==='teeth'?'Registre condições e procedimentos no dente e na superfície selecionados.':'Acompanhe a evolução clínica e a anamnese.'}
      action={has('patients.read') && <Link prefetch={false} className="adm-button" href={'/admin/pacientes/' + data.patient.id}>Perfil do paciente</Link>}/>
    <AdminIdentity title={data.patient.socialName || data.patient.name} icon="heart">
      {data.patient.socialName&&<span>{data.patient.name}</span>}
      <span>Profissional responsável · {data.professional}</span>
      {appointment&&<span>Atendimento em foco · {labelAppointment(appointment)}</span>}
    </AdminIdentity>
    <div className="adm-auth-actions">
      <AdminTabs label="Seções do prontuário" items={[
        {value:'summary',label:'Resumo'},{value:'anamnesis',label:'Anamnese'},{value:'teeth',label:'Odontograma'},{value:'evolution',label:'Evolução clínica'},
      ]} value={view} onChange={setView}/>
      {appointment && (has('documents.clinical') || has('documents.attendance')) &&
        <Link className="adm-button" prefetch={false} href={'/admin/documentos-clinicos?atendimento='
          + data.appointments.find(({id})=>id===appointment)?.lineage_id}>Documentos do atendimento</Link>}
      {linkedRecord&&has('plans.read')&&has('plans.write')&&
        <Link className="adm-button" prefetch={false} href={'/admin/planos-de-tratamento?registro='+linkedRecord.id}>Plano de tratamento</Link>}
    </div>
    {lineage&&has('documents.write')&&documentActions.length>0&&<nav className="adm-auth-actions" aria-label="Emitir documento vinculado">
      {documentActions.map(({kind,label})=><Link key={kind} className="adm-button" prefetch={false}
        href={'/admin/documentos-clinicos?atendimento='+lineage+'&tipo='+kind}>{label}</Link>)}
    </nav>}
    {view==='summary'&&<div className="adm-dashboard-grid">
      <section className="adm-card adm-dashboard-list"><h2>Evoluções recentes</h2>
        {data.records.length?<ul>{data.records.slice(0,4).map((entry)=><li key={entry.id}>
          <strong>{entry.state==='addendum'?'Adendo':title(entry.id)}</strong><span>{clinicalDate(entry.created_at)}</span>
        </li>)}</ul>:<p>Nenhuma evolução registrada.</p>}
        <AdminButton onClick={()=>setView('evolution')}>Ver evolução e histórico</AdminButton>
      </section>
      <section className="adm-card adm-dashboard-list"><h2>Atendimentos vinculados</h2>
        <ul>{data.appointments.slice(0,5).map((entry)=><li key={entry.id}>{labelAppointment(entry.id)}</li>)}</ul>
      </section>
    </div>}
    <div aria-live="polite" aria-atomic="true">{message && <AdminNotice kind={message.kind}>{message.text}</AdminNotice>}</div>
    {view === 'evolution' && <section className="adm-ops" aria-labelledby="clinical-evolution">
      <div className="adm-clinical-row">
        <h2 id="clinical-evolution">Evolução clínica</h2>
        {save.canCreate && !form && <AdminButton tone="primary" onClick={() => setForm({kind:'new'})}>Criar rascunho</AdminButton>}
      </div>
      {form && (form.kind === 'new' || selected) && <form key={form.kind === 'new' ? 'new' : form.kind + selected?.id + selected?.version}
        className="adm-card adm-patient-section adm-clinical-form" autoComplete="off"
        onSubmit={async (event) => {
          event.preventDefault();
          const fields = new FormData(event.currentTarget);
          if (form.kind === 'addendum' && selected) {
            if (await send({ op: 'addendum', record: selected.id,
              content: { reason: String(fields.get('reason')), text: String(fields.get('text')) } })) setForm(undefined);
            return;
          }
          const content = Object.fromEntries(recordKeys.map((key) => [key, String(fields.get(key))])) as
            Extract<ClinicalOperation, {op:'create'}>['content'];
          const encounter = String(fields.get('appointment') ?? '') || null;
          if (await send(selected
            ? { op:'edit', content, record:selected.id, version:selected.version, appointment:encounter }
            : { op:'create', content, appointment:encounter })) setForm(undefined);
        }}>
        <h3>{form.kind === 'new' ? 'Novo rascunho' : form.kind === 'edit' ? 'Editar rascunho' : 'Adicionar adendo'}</h3>
        {form.kind === 'addendum' ? <>
          <AdminField label="Motivo do adendo"><textarea name="reason" required maxLength={1600}/></AdminField>
          <AdminField label="Correção ou complemento"><textarea name="text" required maxLength={1600}/></AdminField>
        </> : <>
          <AdminField label="Atendimento vinculado"><select name="appointment" defaultValue={selected ? selected.appointment_id ?? '' : appointment ?? ''}>
            <option value="">Sem vínculo específico</option>
            {selected?.appointment_id && !data.appointments.some(({ id }) => id === selected.appointment_id) &&
              <option value={selected.appointment_id}>Atendimento vinculado anteriormente</option>}
            {data.appointments.map((item) => <option key={item.id} value={item.id}>{labelAppointment(item.id)}</option>)}
          </select></AdminField>
          <div className="adm-clinical-grid">{recordKeys.map((key) => <AdminField key={key} label={recordFields[key]}>
            <textarea name={key} maxLength={1600} defaultValue={selected?.state !== 'addendum' ? selected?.content[key] : undefined}/>
          </AdminField>)}</div>
        </>}
        <div className="adm-auth-actions">
          <AdminButton type="submit" tone="primary" disabled={locked}>{form.kind === 'addendum' ? 'Salvar adendo' : 'Salvar rascunho'}</AdminButton>
          <AdminButton disabled={locked} onClick={() => setForm(undefined)}>Cancelar edição</AdminButton>
        </div>
      </form>}
      {!data.records.length && <AdminNotice>Nenhum registro clínico no seu escopo.</AdminNotice>}
      {data.records.map((entry) => <article key={entry.id} className="adm-card adm-patient-section adm-clinical-entry">
        <div className="adm-clinical-row">
          <h3>{entry.state === 'addendum' ? 'Adendo ao ' + title(entry.parent_id).toLowerCase() : title(entry.id)}</h3>
          <strong className="adm-clinical-badge">{entry.state === 'draft' ? 'Rascunho' : entry.state === 'final' ? 'Finalizado' : 'Adendo'}</strong>
        </div>
        <p className="adm-caption">{clinicalDate(entry.created_at)} · {author(entry.author_id)} · Versão {entry.version}</p>
        {entry.appointment_id && <p>{labelAppointment(entry.appointment_id)}</p>}
        {entry.state === 'addendum'
          ? <dl className="adm-facts"><div><dt>Motivo</dt><dd>{entry.content.reason}</dd></div>
            <div><dt>Complemento</dt><dd>{entry.content.text}</dd></div></dl>
          : <EvolutionValues fields={entry.content}/>}
        <details className="adm-clinical-history">
          <summary>Histórico de alterações ({entry.history.length})</summary>
          {entry.history.map((revision) => <details key={revision.version}>
            <summary>Versão {revision.version} · {clinicalDate(revision.created_at)} · {author(revision.author_id)} · {revisionNames[revision.operation]}</summary>
            {revision.content.appointment && <p>{labelAppointment(revision.content.appointment)}</p>}
            {'complaint' in revision.content.fields && <EvolutionValues fields={revision.content.fields}/>}
          </details>)}
        </details>
        <div className="adm-auth-actions">
          {entry.state !== 'addendum' && has('plans.read') && has('plans.write') &&
            <Link className="adm-button" prefetch={false} href={'/admin/planos-de-tratamento?registro='+entry.id}>Planejar tratamento</Link>}
          {entry.state === 'draft' && has('clinical.draft.edit') && <AdminButton disabled={locked} onClick={() => {
            setFinalizing(undefined); setForm({kind:'edit', id:entry.id}); document.getElementById('clinical-evolution')?.scrollIntoView();
          }}>Editar rascunho</AdminButton>}
          {entry.state === 'draft' && has('clinical.finalize') && canRecordFacts(entry.appointment_id) && finalizing !== entry.id &&
            <AdminButton disabled={locked} onClick={() => { setForm(undefined); setFinalizing(entry.id); }}>Finalizar registro</AdminButton>}
          {entry.state === 'final' && has('clinical.addendum') && <AdminButton disabled={locked} onClick={() => {
            setForm({kind:'addendum', id:entry.id}); document.getElementById('clinical-evolution')?.scrollIntoView();
          }}>Adicionar adendo</AdminButton>}
        </div>
        {entry.state === 'draft' && !canRecordFacts(entry.appointment_id) &&
          <p className="adm-caption">Inicie o atendimento vinculado pela Recepção para registrar fatos ou finalizar. <AdminButton
            disabled={locked} onClick={() => startRefresh(() => router.refresh())}>Atualizar jornada</AdminButton></p>}
        {finalizing === entry.id && entry.state === 'draft' && canRecordFacts(entry.appointment_id) && <div className="adm-clinical-form">
          <AdminNotice>Após finalizar, use adendos identificados para registrar correções.</AdminNotice>
          <div className="adm-auth-actions">
            <AdminButton tone="primary" disabled={locked} onClick={async () => {
              if (await send({op:'finalize', record:entry.id, version:entry.version})) setFinalizing(undefined);
            }}>Confirmar finalização</AdminButton>
            <AdminButton disabled={locked} onClick={() => setFinalizing(undefined)}>Voltar</AdminButton>
          </div>
        </div>}
      </article>)}
    </section>}
    {view === 'anamnesis' && <Anamnesis data={data} save={save} author={author}/>}
    {view === 'teeth' && <ClinicalOdontogram key={appointment} data={data} save={save} recordLabel={title} author={author}
      appointment={appointment} labelAppointment={labelAppointment} canRecordFacts={canRecordFacts}
      refresh={() => startRefresh(() => router.refresh())} createDraft={createDentalDraft}/>}
  </div>;
}

const revisionNames = { create: 'Criação', edit: 'Edição', finalize: 'Finalização', addendum: 'Adendo' };

function EvolutionValues({ fields }: {fields: Extract<ClinicalOperation, {op:'create'}>['content']}) {
  return <dl className="adm-facts">{recordKeys.filter((key) => fields[key]).map((key) =>
    <div key={key}><dt>{recordFields[key]}</dt><dd className="adm-clinical-text">{fields[key]}</dd></div>)}</dl>;
}

function Anamnesis({ data, save, author }: {data: ClinicalWorkspace; save: ClinicalSave; author: (id:string) => string}) {
  const [editing, setEditing] = useState(false);
  const latest = data.anamneses[0];
  const positive = (['allergies','medications','cardiovascular','diabetes','hypertension','coagulation','pregnancy'] as const)
    .filter((key) => latest?.content[key].answer === 'sim');

  return <section className="adm-ops" aria-labelledby="clinical-anamnesis">
    <div className="adm-clinical-row">
      <h2 id="clinical-anamnesis">Anamnese</h2>
      {save.canCreate && !editing && <AdminButton tone="primary" onClick={() => setEditing(true)}>
        {latest ? 'Revisar anamnese' : 'Preencher anamnese'}
      </AdminButton>}
    </div>
    {positive.length > 0 && <aside className="adm-clinical-alert">
      <strong>Informações destacadas da versão atual</strong>
      <ul>{positive.map((key) => <li key={key}><strong>{questions[key]}</strong>{latest?.content[key].detail && ' · ' + latest.content[key].detail}</li>)}</ul>
    </aside>}
    {editing && <form className="adm-card adm-patient-section adm-clinical-form" key={latest?.id ?? 'first'} autoComplete="off"
      onSubmit={async (event) => {
        event.preventDefault();
        const fields = new FormData(event.currentTarget);
        const content = Object.fromEntries(questionKeys.map((key) => [key, {
          answer: String(fields.get(key)), detail: String(fields.get(key + '-detail')),
        }])) as ClinicalAnamnesis;
        if (await save.send({op:'anamnesis', content, version:latest?.version ?? 0})) setEditing(false);
      }}>
      <p>Revise as respostas e acrescente detalhes relatados pelo paciente ou observados no atendimento.</p>
      <div className="adm-clinical-grid">{questionKeys.map((key) => <fieldset key={key} className="adm-clinical-question">
        <legend>{questions[key]}</legend>
        <AdminField label={'Resposta · ' + questions[key]}><select name={key} defaultValue={latest?.content[key].answer ?? 'nao-informado'}>
          {Object.entries(answers).map(([value,label]) => <option key={value} value={value}>{label}</option>)}
        </select></AdminField>
        <AdminField label={'Detalhes · ' + questions[key]}><textarea maxLength={500} name={key + '-detail'} defaultValue={latest?.content[key].detail}/></AdminField>
      </fieldset>)}</div>
      <div className="adm-auth-actions">
        <AdminButton tone="primary" type="submit" disabled={save.busy}>Salvar versão</AdminButton>
        <AdminButton disabled={save.busy} onClick={() => setEditing(false)}>Cancelar revisão</AdminButton>
      </div>
    </form>}
    {!latest && <AdminNotice>Nenhuma anamnese registrada.</AdminNotice>}
    {data.anamneses.map((entry, index) => <details key={entry.id} open={index === 0 || undefined} className="adm-card adm-patient-section adm-clinical-history">
      <summary><strong>Versão {entry.version}</strong> · {clinicalDate(entry.created_at)} · {author(entry.author_id)} · Formulário {entry.schema_version}</summary>
      <dl className="adm-facts">{questionKeys.map((key) => <div key={key}><dt>{questions[key]}</dt>
        <dd className="adm-clinical-text"><strong>{answers[entry.content[key].answer]}</strong>{entry.content[key].detail && ' · ' + entry.content[key].detail}</dd>
      </div>)}</dl>
    </details>)}
  </section>;
}
