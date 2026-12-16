'use client';

import { useEffect, useRef, useState } from 'react';
import { adminPost } from '@/lib/admin/client-session';
import { drug,rxFields,rxKeys,type DocumentDetail,type Drug,type RxModel } from '@/lib/admin/documents';
import { foldSearch } from '@/lib/admin/search';
import { AdminButton,AdminField,AdminNotice } from './Primitives';

type Source=Extract<DocumentDetail['document'],{kind:'prescription'}>['content'];
type Context={patient:string;professional:string;age:number|null;address:string|null;allergies:{answer:string;detail:string}|null};
type Version={id:string;version:number;date:string;actor:string;model:RxModel};
const blank=(category:Drug['category']):Drug=>({category,name:'',strength:'',presentation:'',instructions:'',route:'',duration:'',quantity:'',unit:'',dcb:'',guidance:''});
async function request<T>(data:{op:string},signal?:AbortSignal):Promise<T>{
  const res=await adminPost('/api/admin/documentos',{action:'rx',data},data.op==='save'?'write':'read',signal);
  const value=await res.json();
  if(!res.ok)throw Error(value.mensagem||'Não foi possível concluir a operação.');
  return value;
}
export function PrescriptionEditor({id,editing,initial}:{id?:string;editing?:boolean;initial?:Source}){
  const prior=initial&&'category' in initial?initial:undefined;
  const [category,setCategory]=useState<Drug['category']>(prior?.category??'simple');
  const [items,setItems]=useState<Drug[]>(()=>initial?initial.medications.map(m=>({...blank(category),...m})):[blank(category)]);
  const [context,setContext]=useState<Context>();
  const [versions,setVersions]=useState<Version[]>([]);
  const [open,setOpen]=useState(false);
  const [tab,setTab]=useState('Biblioteca');
  const [query,setQuery]=useState('');
  const [selected,setSelected]=useState<Version>();
  const [name,setName]=useState('');
  const [busy,setBusy]=useState(false);
  const [message,setMessage]=useState('');
  const [review,setReview]=useState(0);
  const pending=useRef<{body:string;id:string;key:string}|null>(null);
  useEffect(()=>{
    const abort=new AbortController();
    if(!id){
      request<Version[]>({op:'list'},abort.signal).then(rows=>{setVersions(rows);setOpen(true);}).catch(()=>{
        if(!abort.signal.aborted)setMessage('Biblioteca indisponível.');
      });
      return ()=>abort.abort();
    }
    const source={op:editing?'document':'appointment',id};
    request<Context>(source,abort.signal).then(setContext).catch(()=>{if(!abort.signal.aborted)setMessage('Atendimento indisponível. Reabra a seleção.');});
    return ()=>abort.abort();
  },[editing,id]);
  async function library(row?:Version,model?:RxModel){
    if(busy)return;
    setBusy(true);
    setMessage('');
    try{
      if(model){
        if(!model.name.trim()||!model.medications.every(m=>drug.safeParse(m).success&&m.category===model.category))throw Error('Confira o nome do modelo, a categoria e os campos dos itens.');
        const body=JSON.stringify([row?.id,row?.version,model]);
        if(pending.current?.body!==body)pending.current={body,id:row?.id??crypto.randomUUID(),key:crypto.randomUUID()};
        const command={op:'save',key:pending.current.key,id:pending.current.id,version:row?.version??0,model};
        const result=await request<Version[]>(command);
        pending.current=null;
        setVersions(result);
        if(selected?.id===row?.id)setSelected(undefined);
        setMessage('Versão salva na sua biblioteca.');
      }else{
        setVersions(await request<Version[]>({op:'list'}));
        setOpen(true);
      }
    }catch(error){setMessage(error instanceof Error?error.message:'Biblioteca indisponível.');}
    finally{setBusy(false);}
  }
  function copy(row:Version,edit=false){
    const m=row.model;
    setCategory(m.category);
    setItems(structuredClone(m.medications));
    setName(m.name);
    setSelected(edit?row:undefined);
    setOpen(false);
    setReview(v=>v+1);
    setMessage('Itens copiados. Confira a categoria e revise cada campo.');
  }
  const rows=versions.filter((v,i)=>tab==='Histórico'||(!v.model.archived&&versions.findIndex(r=>r.id===v.id)===i&&(tab!=='Favoritos'||v.model.favorite)))
    .filter(({model:m})=>foldSearch([m.name,...m.medications.flatMap(d=>[d.name,d.dcb])].join(' ')).includes(foldSearch(query)));
  const model={name,category,medications:items.map(item=>drug.safeParse(item).data??item),favorite:selected?.model.favorite??false,archived:false};
  const allergy=context?.allergies;
  if(id&&!context)return <AdminNotice>{message||'Conferindo atendimento…'}</AdminNotice>;
  return <div className="rx-editor" onChange={()=>setReview(v=>v+1)}>
    <div className="rx-row"><h2>{id?'Prescrição odontológica':'Biblioteca pessoal'}</h2><AdminButton disabled={busy} aria-expanded={open}
      onClick={()=>open?setOpen(false):void library()}>Meus modelos</AdminButton></div>
    {context&&<div className="rx-banner"><strong>{context.patient}</strong>
      <span role="status">Alergias · {allergy?.answer==='sim'?'Registradas':allergy?.answer==='nao'?'Ausência informada':allergy?.answer==='nao-aplicavel'?'Não aplicável':'Não informadas'} {allergy?.detail}</span>
      <small>Confira a anamnese. Não há verificação automática de interações.</small></div>}
    {open&&<section className="adm-card rx-editor">
      <h2>Medicamentos e modelos personalizados</h2>
      <div className="adm-auth-actions">{['Biblioteca','Favoritos','Histórico'].map(t=><AdminButton key={t} aria-pressed={tab===t} onClick={()=>setTab(t)}>{t}</AdminButton>)}</div>
      <AdminField label="Pesquisar na biblioteca"><input type="search" value={query} onChange={e=>setQuery(e.target.value)}/></AdminField>
      <div className="rx-columns">{['Medicamentos individuais','Modelos de prescrição'].map((title,index)=>{
        const list=rows.filter(r=>Number(r.model.medications.length>1)===index);
        return <section key={title}><h3>{title}</h3>{!list.length&&<p>Nenhum item encontrado.</p>}
        {list.map(r=><article key={r.id+r.version} className="rx-entry">
          <strong>{r.model.favorite?'★ ':''}{r.model.name}</strong> · v{r.version} · {new Date(r.date).toLocaleString('pt-BR')} · Você {r.model.archived?'· Arquivado':''}
          <p>{r.model.medications.map(m=>m.dcb+' · '+m.strength).join(', ')}</p>
          <div className="adm-auth-actions">
            <AdminButton onClick={()=>copy(r)}>Usar no rascunho</AdminButton>
            {tab!=='Histórico'&&<>
              <AdminButton onClick={()=>copy(r,true)}>Editar</AdminButton>
              <AdminButton disabled={busy} onClick={()=>void library(undefined,{...r.model,name:('Cópia · '+r.model.name).slice(0,100)})}>Duplicar</AdminButton>
              <AdminButton disabled={busy} aria-pressed={r.model.favorite} onClick={()=>void library(r,{...r.model,favorite:!r.model.favorite})}>Favorito</AdminButton>
              <AdminButton disabled={busy} onClick={()=>void library(r,{...r.model,archived:true})}>Arquivar</AdminButton>
            </>}
          </div>
        </article>)}</section>;
      })}</div><p>Usar ou editar substitui os itens do rascunho. O modelo original só muda ao atualizar.</p>
    </section>}
    {message&&<AdminNotice>{message}</AdminNotice>}
    <fieldset className="rx-row"><legend>Tipo de receituário</legend>
      {(['simple','antimicrobial'] as const).map(c=><label key={c}><input type="radio" name="category" value={c} checked={category===c}
        onChange={()=>setCategory(c)}/> {c==='simple'?'Receita simples':'Antimicrobianos · duas vias'}</label>)}
      <label><input type="radio" disabled/> Controle especial indisponível</label>
    </fieldset>
    {context&&<div className="rx-columns">
      <section><h3>Dados do paciente</h3>
        <AdminField label="Endereço residencial"><input required minLength={5} maxLength={300} name="address" defaultValue={context.address??prior?.address}/></AdminField>
        <div className="rx-columns"><AdminField label="Idade (anos)"><input required type="number" min={0} max={120} name="age" defaultValue={context.age??prior?.age}/></AdminField>
        <AdminField label="Sexo"><select name="sex" required defaultValue={prior?.sex??''}><option value="">Selecione</option><option value="F">Feminino</option><option value="M">Masculino</option>{category==='simple'&&<option value="NI">Não informado</option>}</select></AdminField></div>
      </section>
      <section><h3>Prescritor · {context.professional}</h3>
        <AdminField label="Endereço profissional completo"><input required minLength={5} maxLength={300} name="office" defaultValue={prior?.office}/></AdminField>
        <div className="rx-columns"><AdminField label="CRO (UF-número)"><input required pattern="[A-Z]{2}[-][1-9][0-9]{0,7}" name="cro" defaultValue={prior?.cro}/></AdminField>
        <AdminField label="Telefone com DDD"><input required inputMode="tel" pattern="[0-9]{10,11}" name="phone" defaultValue={prior?.phone}/></AdminField></div>
      </section>
    </div>}
    <input type="hidden" name="medications" value={JSON.stringify(items)}/>
    <h3>{id?'Medicamentos prescritos':'Itens do modelo'}</h3>
    {items.some(m=>m.category!==category)&&<AdminNotice kind="error">Categoria incompatível. Confira os itens antes de salvar.</AdminNotice>}
    {items.map((m,i)=><section className="rx-entry" key={i}>
      <div className="rx-row"><strong>Item {i+1}</strong>
        <AdminButton disabled={items.length===16} onClick={()=>{setItems([...items,{...m}]);setReview(review+1);}}>Duplicar item</AdminButton>
        <AdminButton disabled={items.length===1} onClick={()=>{setItems(items.filter((_,j)=>i!==j));setReview(review+1);}}>Remover</AdminButton></div>
      <div className="rx-grid">{rxKeys.map(k=><AdminField key={k} label={rxFields[k]}><input value={m[k]} required={k!=='guidance'} maxLength={400}
        pattern={k==='quantity'?'[1-9][0-9]{0,5}':undefined} onChange={e=>setItems(items.map((x,j)=>i===j?{...x,[k]:e.target.value}:x))}/></AdminField>)}
        <AdminField label="Categoria confirmada"><select required value={m.category} onChange={e=>setItems(items.map((x,j)=>i===j?{...x,category:e.target.value as Drug['category']}:x))}>
          <option value="simple">Simples</option><option value="antimicrobial">Antimicrobiano</option></select></AdminField>
      </div>
    </section>)}
    <AdminButton disabled={items.length===16} onClick={()=>{setItems([...items,blank(category)]);setReview(review+1);}}>Adicionar medicamento</AdminButton>
    <details open={!id||!!selected}><summary>Salvar na biblioteca</summary>
      <p>Use apenas dados genéricos nos itens e no nome do modelo. Não inclua informações do paciente.</p>
      <AdminField label="Nome do modelo ou medicamento"><input maxLength={100} value={name} onChange={e=>setName(e.target.value)}/></AdminField>
      <AdminButton disabled={busy} onClick={()=>void library(undefined,model)}>Salvar como novo</AdminButton>
      {selected&&<AdminButton disabled={busy} onClick={()=>void library(selected,model)}>Atualizar modelo v{selected.version}</AdminButton>}
    </details>
    <p className="rx-banner">FICTÍCIO — SEM VALIDADE · Apenas impressão de teste. Receitas eletrônicas, notificações e outras retenções indisponíveis.</p>
    {id&&<label onChange={e=>e.stopPropagation()}><input key={review} required type="checkbox" name="reviewed"/> Revisei a identificação, a categoria de cada item, as alergias, as instruções e o escopo odontológico para este teste.</label>}
  </div>;
}
