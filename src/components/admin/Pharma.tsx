'use client';

import {useEffect,useRef,useState} from 'react';
import {adminPost} from '@/lib/admin/client-session';
import {current,reviewLabels,searchPharma,type Entry,type Pharma,type PharmaCommand,type Presentation} from '@/lib/admin/pharma';
import {answers,questions,type ClinicalAnamnesis} from '@/lib/admin/clinical';
import {documentDateTime} from '@/lib/admin/documents';
import {AdminButton,AdminField,AdminNotice} from './Primitives';
import {Field,categories} from './PrescriptionFields';

export async function pharmaRequest<T>(data:PharmaCommand,signal?:AbortSignal):Promise<T>{
  const res=await adminPost('/api/admin/documentos',{action:'pharma',data},['star','review','archive'].includes(data.op)?'write':'read',signal);
  const value=await res.json();
  if(!res.ok)throw Error(value.mensagem||'Biblioteca indisponível.');
  return value;
}

export function usePharma(){
  const [data,setData]=useState<Pharma>();
  const [error,setError]=useState('');
  const [busy,setBusy]=useState(false);
  const [view,setView]=useState<{entry:Entry;index?:number}>();
  useEffect(()=>{
    const abort=new AbortController();
    pharmaRequest<Pharma>({op:'list'},abort.signal).then(setData).catch(e=>{if(!abort.signal.aborted)setError(e.message);});
    return ()=>abort.abort();
  },[]);
  async function update(cmd:PharmaCommand){
    if(busy||!data)return false;
    setBusy(true);setError('');
    try{
      const result=await pharmaRequest<Omit<Pharma,'catalog'>>(cmd);
      setData({...data,...result});return true;
    }catch(e){setError(e instanceof Error?e.message:'Não foi possível atualizar a biblioteca.');return false;}
    finally{setBusy(false);}
  }
  async function verifyEntry(item:string,version:number,i:number){
    if(busy||!data)return;
    setBusy(true);setError('');
    try{
      const refreshed=await pharmaRequest<Pharma>({op:'list'});
      setData(refreshed);
      const result=current(refreshed,item);
      if(result.latest?.version===version&&result.approved?.forms[i])return result.approved.forms[i];
      setError('A situação da ficha mudou. Confira a última revisão.');
    }catch{setError('Não foi possível reconfirmar a apresentação.');}
    finally{setBusy(false);}
  }
  return {data,error,busy,view,setView,update,verifyEntry};
}
type Store=ReturnType<typeof usePharma>;
function Star({entry,store}:{entry:Entry;store:Store}){
  const on=!!store.data?.favorites.includes(entry.id);
  return <AdminButton tone="plain" disabled={store.busy} className="ph-star" aria-pressed={on}
    aria-label={'Favorito · '+entry.name} onClick={()=>void store.update({op:'star',item:entry.id,favorite:!on})}>{on?'★':'☆'}</AdminButton>;
}
export function Catalog({store,query,favorites}:{store:Store;query:string;favorites:boolean}){
  const [chapter,setChapter]=useState('');
  const [archived,setArchived]=useState(false);
  const {data}=store;
  if(!data)return store.error?null:<p role="status">Carregando catálogo…</p>;
  const results=searchPharma(data,query,chapter,archived).filter(r=>!favorites||data.favorites.includes(r.id));
  return <section className="ph-catalog">
    <div className="rx-row">
      <AdminField label="Categoria">
        <select value={chapter} onChange={e=>setChapter(e.target.value)}>
          <option value="">Todas as categorias</option>
          {data.catalog.chapters.map((c,i)=><option key={c} value={i+1}>{i+1}. {c}</option>)}
        </select>
      </AdminField>
      <small role="status">{results.length} {results.length===1?'ficha':'fichas'} · UFJF/GV 2021</small>
      <label className="rx-check"><input type="checkbox" checked={archived} onChange={e=>setArchived(e.target.checked)}/>Arquivados</label>
    </div>
    <p className="ph-warning">Consulta acadêmica · Conteúdo de 2021 sujeito a erros. Somente apresentações validadas podem ser copiadas.</p>
    <div className="ph-grid">
      {results.map(entry=>{
        const {state}=current(data,entry.id);
        return <article key={entry.id}>
          <div><small>{entry.subgroup||data.catalog.chapters[entry.chapter-1]}</small><h3>{entry.name}</h3>
            {entry.brand&&<span>{entry.brand}</span>}</div>
          <Star store={store} entry={entry}/>
          <div className="rx-row"><span className="ph-state">{reviewLabels[state]}</span>
            <AdminButton onClick={()=>store.setView({entry})}>Consultar</AdminButton></div>
        </article>;
      })}
    </div>
    {!results.length&&<p>Nenhuma ficha encontrada.</p>}
    <small>{data.catalog.source}</small>
  </section>;
}

function Review({store,entry}:{store:Store;entry:Entry}){
  const data=store.data!;
  const {latest,state}=current(data,entry.id);
  const [next,setNext]=useState<'review'|'validated'|'required'|'archived'>('review');
  const [note,setNote]=useState('');
  type DraftForm=Omit<Presentation,'category'>&{category:Presentation['category']|''};
  const [forms,setForms]=useState<DraftForm[]>([]);
  const [key,setKey]=useState('');
  const blank:DraftForm={name:'',dcb:'',strength:'',presentation:'',route:'',category:''};
  if(!data.curator&&(latest?.originalState==='validated'||state==='archived'))return null;
  return <details><summary>Registrar revisão</summary>
    <form className="rx-stack" autoComplete="off" onSubmit={async e=>{
      e.preventDefault();
      const ready=forms.filter((form):form is Presentation=>form.category!=='');
      if(next==='validated'&&(!ready.length||ready.length!==forms.length))return;
      const fields=new FormData(e.currentTarget);
      const operation=key||crypto.randomUUID();
      setKey(operation);
      if(await store.update({op:'review',item:entry.id,version:latest?.version??0,key:operation,state:next,note,
        ...(next==='validated'?{approved:{forms:ready,classes:fields.getAll('classes').map(Number),source:String(fields.get('source')),until:String(fields.get('until'))}}:{})})){
        setKey('');setNote('');setNext('review');setForms([]);
      }
    }} onChange={()=>setKey('')}>
      <AdminField label="Situação"><select value={next} onChange={e=>{
        setNext(e.target.value as typeof next);if(!forms.length)setForms([blank]);
      }}>
        <option value="review">Em revisão</option><option value="required">Revisão necessária</option>
        {data.curator&&<option value="archived">Arquivado</option>}
        {data.curator&&state==='review'&&<option value="validated">Validado</option>}
      </select></AdminField>
      <AdminField label="Motivo da revisão · visível à equipe clínica">
        <textarea required minLength={3} maxLength={500} placeholder="Sem dados de pacientes ou orientações terapêuticas" value={note} onChange={e=>setNote(e.target.value)}/>
      </AdminField>
      {next==='validated'&&<>
        <AdminField label="URL da fonte oficial conferida"><input required type="url" name="source" placeholder="https://www.gov.br/…"/></AdminField>
        <AdminField label="Revisar até"><input required type="date" name="until"/></AdminField>
        <AdminField label="Outras categorias verificadas"><select multiple name="classes">{data.catalog.chapters.map((c,i)=><option key={c} value={i+1}>{c}</option>)}</select></AdminField>
        {forms.map((f,i)=><fieldset className="rx-stack" key={i}><legend>Apresentação conferida {i+1}</legend>
          {(['name','dcb','strength','presentation','route','category'] as const).map((key,j)=>
            <Field key={key} required label={['Nome','DCB','Concentração','Forma','Via','Categoria regulatória'][j]} value={f[key]} limit={150}
              choices={key==='category'?{simple:categories.simple,antimicrobial:categories.antimicrobial}:undefined}
              change={v=>setForms(forms.map((it,n)=>n===i?{...it,[key]:v}:it))}/>)}
          {forms.length>1&&<AdminButton onClick={()=>setForms(forms.filter((_,n)=>n!==i))}>Remover apresentação</AdminButton>}
        </fieldset>)}
        <AdminButton disabled={forms.length>=12} onClick={()=>setForms([...forms,blank])}>Outra apresentação</AdminButton>
        <label><input required type="checkbox"/> Conferi DCB, apresentações, bula, enquadramento e normas vigentes. Sem controle especial.</label>
      </>}
      <AdminButton disabled={store.busy||note.trim().length<3||next==='validated'&&forms.some(f=>Object.values(f).some(v=>!v.trim()))} type="submit">Registrar versão</AdminButton>
    </form>
  </details>;
}

export function PharmaSheet({store,onChoose}:{store:Store;onChoose:(form:Presentation,index?:number)=>void}){
  const dialog=useRef<HTMLDialogElement>(null);
  useEffect(()=>{
    const el=dialog.current!;el.showModal();return ()=>el.close();
  },[]);
  const {entry,index}=store.view!;
  const data=store.data!;
  const {latest,state,approved}=current(data,entry.id);
  const close=()=>store.setView(undefined);
  const history=data.history.filter(r=>r.item===entry.id);
  return <dialog className="rx-dialog ph-sheet" ref={dialog} aria-labelledby="ph-name" onCancel={e=>{e.preventDefault();if(!store.busy)close();}}>
    <header className="rx-row"><b>ICON PHARMA</b><Star store={store} entry={entry}/><AdminButton disabled={store.busy} onClick={close}>Fechar</AdminButton></header>
    <div className="rx-stack">
      <div><small>{data.catalog.chapters[entry.chapter-1]} · {entry.subgroup||'Capítulo '+entry.chapter}</small>
        <h2 id="ph-name">{entry.name}</h2></div>
      <div className="rx-row"><span className="ph-state">{reviewLabels[state]}</span>
        <small>{latest?'Revisão '+latest.version+' · '+documentDateTime(latest.date):'Sem revisão registrada'}</small></div>
      {store.error&&<AdminNotice kind="error">{store.error}</AdminNotice>}
      {approved&&<section className="rx-entry">
        <h3>Apresentações validadas</h3>
        <p>{approved.source} · Revisar até {approved.until}</p>
        {approved.classes.map(i=><small key={i}>{data.catalog.chapters[i-1]}</small>)}
        {approved.forms.map((f,i)=><div key={i}>
          <p>{f.name} · {f.dcb} · {f.presentation} · {f.strength} · {f.route} · {categories[f.category]}</p>
          <AdminButton disabled={store.busy} onClick={async ()=>{
            const checked=await store.verifyEntry(entry.id,latest!.version,i);
            if(checked){onChoose(checked,index);close();}
          }}>{index===undefined?'Adicionar à minha biblioteca':'Usar esta apresentação'}</AdminButton>
        </div>)}
      </section>}
      <p className="ph-warning">Fonte acadêmica de 2021. A transcrição pode conter erros de unidade e de grafia. Não utilize o texto original para prescrever.</p>
      <div className="ph-facts"><b>Princípio ativo ou composição citada</b><p>{entry.ingredients.join(' + ')||'Não informado'}</p>
        <b>Nome comercial citado</b><p>{entry.brand||'Não informado'}</p>
        <b>DCB validada</b><p>{approved?.forms.map(f=>f.dcb).join(', ')||'Não informada'}</p></div>
      {entry.variants.map(v=><section className="rx-stack" key={v.heading}>
        <small>PDF {v.pages.join(', ')} · Impressa {v.pages.map(n=>n-4).join(', ')} · {v.heading}</small>
        <div><p>Uso citado · {v.usage}</p>{v.forms.map((f,i)=><p key={i}>{f.form} · {f.strength||'Concentração não informada'}</p>)}</div>
        {v.sections.filter(s=>!['USO','TIPO DE USO'].includes(s.label)).map((s,i)=><details key={i}><summary>{s.label.toLocaleLowerCase('pt-BR')}</summary>
          <p>{s.value||'Não informado'}</p></details>)}
        {['INDICA','CONTRA','INTERA','POSOLOGIA','ADVERTÊNCIAS','CUIDADOS ESPECIAIS','OBSERVAÇÕES'].map((prefix,i)=>
          !v.sections.some(s=>s.label.startsWith(prefix))&&<small key={prefix}>{['Indicações','Contraindicações','Interações','Posologia','Advertências','Cuidados especiais','Observações'][i]} · Sem campo específico na fonte</small>)}
      </section>)}
      <small>{data.catalog.source} Transcrição v{data.catalog.version}.</small>
      <details><summary>Histórico e autoria</summary>
        {history.map(h=><p key={h.version}>v{h.version} · {reviewLabels[h.originalState]} · {documentDateTime(h.date)} · Autor {h.author} · {h.note} {h.approved?.source}</p>)}
        <p>v1 da fonte · Publicação em 2021. A edição original não foi modificada.</p>
      </details>
      <Review store={store} entry={entry}/>
    </div>
  </dialog>;
}

export function PatientChecks({data}:{data?:{version:number;content:Partial<ClinicalAnamnesis>}|null}){
  return <details className="rx-entry"><summary>Conferir anamnese · {data?'Versão '+data.version:'Sem registro disponível'}</summary>
    {(['medications','pregnancy','cardiovascular','diabetes','hypertension','coagulation','health','notes'] as const).map(k=>{
      const answer=data?.content[k];
      return <p key={k}><b>{questions[k]}</b> · {answer?answers[answer.answer]:'Não informado'} {answer?.detail}</p>;
    })}
    <p>Amamentação, função renal e hepática não têm campos próprios. Confira o histórico e as informações complementares.</p>
    <small>Ausência de alerta não garante segurança. Não há análise automática de contraindicações ou interações.</small>
  </details>;
}

export function Receipt({id,version,url}:{id:string;version:number;url:string}){
  const [stamp,setStamp]=useState('');
  const [error,setError]=useState('');
  const [busy,setBusy]=useState(false);
  useEffect(()=>{
    const abort=new AbortController();
    pharmaRequest<{archived:string|null}>({op:'receipt',id,version},abort.signal).then(r=>setStamp(r.archived??''))
      .catch(e=>{if(!abort.signal.aborted)setError(e.message);});
    return ()=>abort.abort();
  },[id,version]);
  return <section className="rx-entry">
    <h2>Comprovante de recebimento</h2>
    <p>Documento independente para o prontuário. Arquivar o modelo em branco não confirma entrega ou assinatura.</p>
    <div className="adm-auth-actions"><a className="adm-button" href={url+'?comprovante=1&versao='+version}>Baixar comprovante</a>
      {stamp?<span role="status">Modelo arquivado · v{version} · {documentDateTime(stamp)}</span>:
        <AdminButton disabled={busy} onClick={async ()=>{
          setBusy(true);setError('');
          try{setStamp((await pharmaRequest<{archived:string}>({op:'archive',id,version})).archived);}
          catch(e){setError(e instanceof Error?e.message:'Verifique o arquivamento.');}finally{setBusy(false);}
        }}>Arquivar modelo no prontuário</AdminButton>}
    </div>{error&&<AdminNotice kind="error">{error}</AdminNotice>}
  </section>;
}
