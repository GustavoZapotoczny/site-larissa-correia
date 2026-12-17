'use client';

import {useState} from 'react';
import {authorized,blank,current,expired,latestForms,searchPharma,type FormVersion,type Pharma,type Specification} from '@/lib/admin/pharma';
import {previewFile,type Candidate} from '@/lib/admin/pharma-import';
import {foldSearch} from '@/lib/admin/search';
import {documentDateTime} from '@/lib/admin/documents';
import {AdminButton,AdminNotice} from './Primitives';
import {Field,categories} from './PrescriptionFields';
import type {Store} from './Pharma';

const labels={draft:'Em revisão',checked:'Conferida',approved:'Aprovada',revoked:'Revogada',expired:'Vencida'};
const status=(v:FormVersion)=>expired(v)?'expired':v.state;
const keys={name:'Medicamento',dcb:'DCB',ingredients:'Princípios ativos e associações',brand:'Nome comercial (opcional)',
  strength:'Concentração',presentation:'Forma farmacêutica',route:'Via de administração',unit:'Unidade de fornecimento',
  registration:'Registro sanitário (se aplicável)',category:'Categoria regulatória',source:'Fonte oficial (URL)',until:'Revisar até'};
function Importer({data,choose}:{data:Pharma;choose:(c:Candidate)=>void}){
  const [rows,setRows]=useState<Candidate[]>([]);
  const [error,setError]=useState('');
  const [page,setPage]=useState(0);
  const [query,setQuery]=useState('');
  const filtered=rows.filter(r=>[r.form.name,r.form.dcb,r.form.ingredients,r.form.registration,r.form.issue].join(' ').toLowerCase().includes(query.toLowerCase()));
  return <details className="rx-entry"><summary>Importar arquivo oficial</summary>
    <p>CSV, TSV ou JSON local · até 20 MB. Confira a origem antes de importar. A DCB e a CMED isoladas não comprovam registro ou autorização.</p>
    <label>Arquivo estruturado <input type="file" accept=".csv,.tsv,.json" onChange={async e=>{
      const file=e.target.files?.[0];
      setRows([]);setError('');setPage(0);setQuery('');
      if(!file)return;
      const input=e.target;input.disabled=true;
      try{
        if(file.size>20*1024*1024)throw Error('Divida o arquivo em partes menores.');
        const bytes=await file.arrayBuffer();
        const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),v=>v.toString(16).padStart(2,'0')).join('');
        let raw:string;
        try{raw=new TextDecoder('utf8',{fatal:true}).decode(bytes);}catch{raw=new TextDecoder('windows-1252').decode(bytes);}
        setRows(previewFile(raw,hash,data));
      }catch(err){setError(err instanceof SyntaxError?'JSON inválido.':err instanceof Error?err.message:'Não foi possível ler o arquivo.');}
      finally{input.disabled=false;}
    }}/></label>
    {error&&<AdminNotice kind="error">{error}</AdminNotice>}
    {!!rows.length&&<>
      <p role="status">Prévia · {rows.length} linhas · {rows.filter(r=>r.duplicate).length} duplicadas · {rows.filter(r=>r.form.issue).length} com divergências</p>
      <small>SHA-256 · {rows[0].form.hash}</small>
      <Field label="Filtrar prévia" value={query} change={v=>{setQuery(v);setPage(0);}}/>
      {filtered.slice(page*5,page*5+5).map(r=><article key={r.form.row} className="rx-entry">
        <b>{r.form.row} · {r.form.name||r.form.dcb||r.form.ingredients||r.form.brand}</b>
        <p>{[r.form.dcb,r.form.ingredients,r.form.brand,r.form.registration,r.description,r.form.strength,r.form.presentation,r.form.route,r.form.unit].filter(Boolean).join(' · ')}</p>
        <small>{r.form.issue||'Conferência pendente'}</small>
        <AdminButton disabled={r.duplicate} onClick={()=>choose(r)}>{r.duplicate?'Duplicada':'Revisar esta linha'}</AdminButton>
      </article>)}
      <div className="rx-row"><AdminButton disabled={!page} onClick={()=>setPage(page-1)}>Anterior</AdminButton>
        <AdminButton disabled={(page+1)*5>=filtered.length} onClick={()=>setPage(page+1)}>Próximas linhas</AdminButton></div>
    </>}
  </details>;
}

function Revision({store,item,row,initial,done}:{store:Store;item:string;row?:FormVersion;initial?:Candidate;done:(id:string)=>void}){
  const data=store.data!;
  const [form,setForm]=useState(initial?.form??row?.form??blank);
  const [note,setNote]=useState('');
  const [confirmed,setConfirmed]=useState(false);
  const [ref,setRef]=useState(initial?initial.item:item);
  const [id]=useState(()=>row?.id??crypto.randomUUID());
  const [key,setKey]=useState(()=>crypto.randomUUID());
  const unchanged=row&&Object.keys(form).every(k=>form[k as keyof Specification]===row.form[k as keyof Specification]);
  const ready=!!ref&&note.trim().length>=3&&!store.busy&&Object.values(form).every(v=>v.length<=400);
  const complete=Object.keys(keys).every(k=>['brand','registration'].includes(k)||form[k as keyof Specification].trim())
    &&!form.issue.trim()&&/^https:\/\/([a-z0-9-]+\.)*gov\.br\/\S+$/.test(form.source)&&form.until>new Date().toISOString().slice(0,10);
  async function save(state:FormVersion['state']){
    if(await store.update({op:'form',version:row?.version??0,id,item:ref,form,note,state,key,confirmed}))done(ref);
  }
  return <section className="rx-stack rx-entry" onChange={()=>setKey(crypto.randomUUID())}>
    <h3>{initial?'Confirmar importação':row?'Revisar apresentação':'Nova apresentação'}</h3>
    {initial&&<><Field label="Vincular à ficha" choices={Object.fromEntries(data.catalog.records.map(e=>[e.id,e.name]))} value={ref} change={setRef}/>
      <p>{initial.description}</p></>}
    {form.hash&&<small>SHA-256 · {form.hash} · Linha {form.row}</small>}
    <div className="ph-fields">{(Object.keys(keys) as (keyof typeof keys)[]).map(k=>k==='until'?
      <label className="rx-field" key={k}>{keys[k]}<input type="date" value={form.until} onChange={e=>setForm({...form,until:e.target.value})}/></label>:
      <Field key={k} label={keys[k]} value={form[k]} change={v=>{setConfirmed(false);setForm({...form,[k]:v});}}
        choices={k==='category'?categories:undefined}/>)}</div>
    <Field label="Divergências em aberto" value={form.issue} change={issue=>setForm({...form,issue})}/>
    <Field area label="Registro da revisão" placeholder="Descreva a conferência e a resolução de divergências, sem dados pessoais" value={note} change={setNote} limit={500}/>
    <small>Informe o vínculo e o motivo. Para concluir a conferência, preencha os dados obrigatórios, use fonte gov.br, data futura e resolva as divergências.</small>
    {row?.state==='checked'&&unchanged&&complete&&form.category!=='controlled'&&<label className="rx-check">
      <input type="checkbox" checked={confirmed} onChange={e=>setConfirmed(e.target.checked)}/>Conferi registro, DCB, bula e normas vigentes e aprovo individualmente esta apresentação.</label>}
    {store.error&&<AdminNotice kind="error">{store.error}</AdminNotice>}
    <div className="adm-auth-actions">
      <AdminButton disabled={store.busy} onClick={()=>done(item)}>Cancelar</AdminButton>
      <AdminButton disabled={!ready} onClick={()=>save('draft')}>{initial?'Confirmar importação como rascunho':'Salvar progresso'}</AdminButton>
      {!initial&&<AdminButton disabled={!ready||!complete} onClick={()=>save('checked')}>Concluir conferência documental</AdminButton>}
      {row?.state==='checked'&&<AdminButton tone="primary" disabled={!ready||!complete||!confirmed||!unchanged} onClick={()=>save('approved')}>Aprovar apresentação</AdminButton>}
      {row?.state==='approved'&&<AdminButton disabled={!ready||!unchanged} onClick={()=>save('revoked')}>Revogar aprovação</AdminButton>}
    </div>
    {row?.state==='approved'&&<small>Salvar nova versão interrompe imediatamente o uso da aprovação anterior.</small>}
  </section>;
}

export function FormReview({store}:{store:Store}){
  const [query,setQuery]=useState('');
  const [filter,setFilter]=useState('');
  const [id,setId]=useState('');
  const [edit,setEdit]=useState<{row?:FormVersion;initial?:Candidate}>();
  if(!store.data?.curator)return null;
  const data=store.data;
  const forms=latestForms(data);
  const records=data.catalog.records;
  const pending=(item:string)=>!forms.some(v=>v.item===item)&&current(data,item).state==='pending';
  const reviewing=(item:string)=>forms.some(v=>v.item===item&&v.state==='draft')||current(data,item).state==='review';
  const matching=new Set([...searchPharma(data,query),...searchPharma(data,query,'',true)].map(e=>e.id));
  for(const v of forms){
    if(foldSearch(Object.values(v.form).join(' ')).includes(foldSearch(query.trim())))matching.add(v.item);
  }
  const queue=records.filter(e=>matching.has(e.id)).filter(e=>!filter||(filter==='pending'?pending(e.id):
    forms.some(v=>v.item===e.id&&(filter==='issue'?v.form.issue:status(v)===filter))));
  const selected=queue.find(e=>e.id===id)??queue[0];
  const metrics={'Fichas':records.length,'Aguardando':records.filter(e=>pending(e.id)).length,'Em revisão':records.filter(e=>reviewing(e.id)).length,
    'Conferidas':forms.filter(v=>status(v)==='checked').length,'Aprovadas':authorized(data).length,'Vencidas':forms.filter(expired).length,
    'Divergências':forms.filter(v=>v.form.issue).length};
  function done(ref:string){setId(ref);setEdit(undefined);setQuery('');setFilter('');}
  return <section className="ph-review rx-stack">
    <div><h2>Central de revisão</h2><small>Curadoria profissional · Cada apresentação exige conferência e aprovação separadas.</small></div>
    <div className="ph-metrics">{Object.entries(metrics).map(([name,n])=><div key={name}>{name}<b>{n}</b></div>)}</div>
    {!edit&&<Importer data={data} choose={initial=>setEdit({initial})}/>}
    {edit?<Revision store={store} item={selected?.id??''} {...edit} done={done}/>:<>
      <div className="ph-fields"><Field label="Pesquisar ficha ou apresentação" value={query} change={setQuery}/>
        <Field label="Filtrar revisão" value={filter} change={setFilter} placeholder="Todas" choices={{pending:'Aguardando revisão',...labels,issue:'Divergências'}}/></div>
      {selected?<section className="rx-entry rx-stack">
        <div className="rx-row"><h3>{selected.name}</h3><small>{queue.indexOf(selected)+1} de {queue.length}</small>
          <AdminButton onClick={()=>setId(queue[(queue.indexOf(selected)+1)%queue.length].id)}>Próximo medicamento →</AdminButton></div>
        <div className="adm-auth-actions"><AdminButton onClick={()=>store.setView({entry:selected})}>Consultar ficha</AdminButton>
        <AdminButton tone="primary" onClick={()=>setEdit({})}>Nova apresentação</AdminButton></div>
        {forms.filter(v=>v.item===selected.id).map(v=><article key={v.id} className="rx-entry">
          <b>{v.form.name||v.form.dcb||'Rascunho'} · {v.form.strength} · {v.form.presentation}</b>
          <p>{labels[status(v)]} · v{v.version} · {v.form.issue}</p>
          <AdminButton onClick={()=>setEdit({row:v})}>Revisar apresentação</AdminButton>
          <details><summary>Histórico documental</summary>
            {data.forms.filter(h=>h.id===v.id).map(h=><p key={h.version}>v{h.version} · {labels[h.state]} · {documentDateTime(h.created_at)} · {h.actor} · {h.note} · {Object.values(h.form).filter(Boolean).join(' · ')}</p>)}
          </details>
        </article>)}
      </section>:<p>Nenhuma ficha encontrada.</p>}
    </>}
  </section>;
}
