'use client';

import {useEffect,useRef,useState,type ReactNode} from 'react';
import {FormReview} from './FormReview';
import {type Store,Catalog,PatientChecks,PharmaSheet,pharmaRequest,usePharma} from './Pharma';
import {duplicates,authorized,available,selectedForm,type Entry} from '@/lib/admin/pharma';
import type {ClinicalAnamnesis} from '@/lib/admin/clinical';
import {adminPost} from '@/lib/admin/client-session';
import {model,prescriptionContent,type DocumentDetail,type Drug,type Prescription,type RxModel,type RxPreferences} from '@/lib/admin/documents';
import {foldSearch} from '@/lib/admin/search';
import {AdminButton,AdminNotice} from './Primitives';
import {categories,errors,Field,focusInvalid,lineFrom,MedicationFields,serialize,type ChoiceDrug,type Line} from './PrescriptionFields';

type Source=Extract<DocumentDetail['document'],{kind:'prescription'}>['content'];
type Profile={office:string;cro:string;phone:string;version:number};
type Context={anamnesis?:{version:number;content:Partial<ClinicalAnamnesis>}|null;patient:string;professional:string;profile:Profile|null;age:number|null;address:string|null;allergies:{answer:string;detail:string}|null};
type Version={id:string;version:number;date:string;actor:string;model:RxModel};
type Presentation=ReturnType<typeof selectedForm>;
type Options={prefill?:Presentation;index?:number;row?:Version};
type Props={id?:string;editing?:boolean;initial?:Source;busy?:boolean;children?:ReactNode;submitLabel?:string;
  submit?:(form:FormData,content:Prescription,preferences:RxPreferences)=>void|Promise<void>};
type Category=Drug['category'];
async function request<T>(data:{op:string},signal?:AbortSignal):Promise<T>{
  const res=await adminPost('/api/admin/documentos',{action:'rx',data},data.op==='save'?'write':'read',signal);
  const value=await res.json();
  if(!res.ok)throw Error(value.mensagem||'Não foi possível concluir a operação.');
  return value;
}

function QuickMedication({row,close,save,prefill}:{row?:Version;prefill?:Presentation;close:()=>void;save:(model:RxModel)=>Promise<void>}){
  const dialog=useRef<HTMLDialogElement>(null);
  const [item,setItem]=useState(()=>({...lineFrom(row?.model.medications[0]??prefill),favorite:row?.model.favorite??false}));
  const [show,setShow]=useState(false);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');
  useEffect(()=>{const el=dialog.current!;el.showModal();return ()=>el.close();},[]);
  return <dialog className="rx-dialog" aria-labelledby="rx-quick-title" ref={dialog} onCancel={event=>{event.preventDefault();if(!busy)close();}}>
    <form className="rx-stack rx-card" autoComplete="off" noValidate onSubmit={async event=>{
      event.preventDefault();
      if(busy)return;
      setShow(true);
      const parsed=model.safeParse({name:item.name.trim().slice(0,100),category:item.category,medications:[serialize(item)],favorite:item.favorite,archived:false});
      if(!parsed.success||Object.keys(errors(item,true)).length){focusInvalid(event.currentTarget);return;}
      setBusy(true);setError('');
      try{await save(parsed.data);}
      catch(err){setError(err instanceof Error?err.message:'Gravação não confirmada. Tente novamente.');setBusy(false);}
    }}>
      <div className="rx-brand"><strong>ICON</strong>MANAGEMENT · BIBLIOTECA
        <svg width="32" height="32" viewBox="0 0 32 32" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2.5">
          <g transform="rotate(45 16 16)"><rect x="10" y="1" width="12" height="30" rx="6"/><path d="M10 16H22"/></g>
        </svg>
      </div>
      <h2 id="rx-quick-title">{row?'Editar medicamento':'Novo medicamento'}</h2>
      <p className="rx-hint">Cadastre uma vez e reutilize nas próximas prescrições.</p>
      <MedicationFields quick item={item} change={setItem} show={show}/>
      {error&&<AdminNotice kind="error">{error}</AdminNotice>}
      <div className="rx-actions">
        <AdminButton disabled={busy} onClick={close}>Cancelar</AdminButton>
        <AdminButton disabled={busy} tone="primary" type="submit">{busy?'Salvando…':row?'Atualizar medicamento':'Salvar medicamento'}</AdminButton>
      </div>
    </form>
  </dialog>;
}

function presentationGroup(row:Version){
  const m=row.model.medications[0];
  return [m.name,m.strength,m.presentation,m.route].filter(Boolean).join(' · ');
}

type Personal={entry?:Entry;row?:Version;line?:Line};
function Pattern({store,config,close,save}:{store:Store;config:Personal;close:()=>void;save:(m:RxModel)=>Promise<void>}){
  const {row,line}=config;
  const original=row?.model.medications[0];
  const data=store.data!;
  const entry=config.entry??data.catalog.records.find(e=>e.id===original?.origin?.item);
  const forms=entry?authorized(data,entry.id):[];
  const [item,setItem]=useState<Line>(()=>({...(line??lineFrom(original??(entry?{name:entry.name,origin:{item:entry.id}}:undefined))),
    favorite:row?.model.favorite??false}));
  const [title,setTitle]=useState(row?.model.name??'');
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');
  const [show,setShow]=useState(false);
  const ref=useRef<HTMLDialogElement>(null);
  useEffect(()=>{const el=ref.current!;el.showModal();return ()=>el.close();},[]);
  const pending=!!entry&&!available(data,item);
  const linked=item.origin&&'id' in item.origin?item.origin:undefined;
  return <dialog ref={ref} className="rx-dialog ph-pattern" aria-labelledby="pattern-title" onCancel={e=>{e.preventDefault();if(!busy)close();}}>
    <form className="rx-card rx-stack" noValidate autoComplete="off" onSubmit={async e=>{
      e.preventDefault();if(busy)return;
      setShow(true);setError('');
      const parsed=model.safeParse({name:title,medications:[serialize(item)],category:item.category,favorite:item.favorite,archived:false});
      if(!parsed.success||Object.keys(errors(item,true)).length){
        setError('Confira o nome do padrão e os campos indicados.');focusInvalid(e.currentTarget);return;
      }
      setBusy(true);
      try{await save(parsed.data);}catch(err){setError(err instanceof Error?err.message:'Gravação indisponível.');setBusy(false);}
    }}>
      <div className="rx-brand"><strong>ICON PHARMA</strong>BIBLIOTECA PESSOAL</div>
      <h2 id="pattern-title">Meu padrão de prescrição</h2>
      {forms.length>0&&<Field label="Apresentação aprovada" value={linked?.id??''}
        choices={Object.fromEntries(forms.map(v=>[v.id,[v.form.name,v.form.strength,v.form.presentation,v.form.route,'v'+v.version].join(' · ')]))}
        change={id=>{
          const chosen=forms.find(v=>v.id===id);
          if(chosen)setItem({...lineFrom({...item,...selectedForm(chosen),duration:serialize(item).duration}),favorite:item.favorite});
        }}/>}
      {pending&&<p className="ph-warning">Rascunho pendente · Defina seu padrão sem dados de pacientes. O uso fica bloqueado até vincular uma apresentação aprovada.</p>}
      <MedicationFields quick item={item} change={setItem} show={show} personal={<Field label="Nome do padrão" required
        value={title} change={setTitle} limit={100} placeholder="Como deseja encontrar este padrão?" error={show&&!title.trim()?'Informe um nome.':undefined}/>}/>
      {error&&<AdminNotice kind="error">{error}</AdminNotice>}
      <div className="rx-actions">
        <AdminButton disabled={busy} onClick={close}>Cancelar</AdminButton>
        <AdminButton disabled={busy} type="submit" tone="primary">{row?'Atualizar meu padrão':'Salvar meu padrão'}</AdminButton>
      </div>
    </form>
  </dialog>;
}

function phoneMask(phone:string){
  const digits=phone.replace(/\D/g,'').slice(0,11);
  if(digits.length<=2)return digits;
  const split=digits.length===11?7:6;
  return '('+digits.slice(0,2)+') '+digits.slice(2,split)+(digits.length>split?'-'+digits.slice(split):'');
}

export function PrescriptionEditor(props:Props){
  const {id,editing,initial}=props;
  const prior=initial&&'category' in initial?initial:undefined;
  const [category,setCategory]=useState<Category>(prior?.category??'simple');
  const [items,setItems]=useState<Line[]>(()=>initial?initial.medications.map(m=>lineFrom({category,...m})):[lineFrom({category})]);
  const [context,setContext]=useState<Context>();
  const [versions,setVersions]=useState<Version[]>([]);
  const [open,setOpen]=useState(!id);
  const store=usePharma();
  const [tab,setTab]=useState('Catálogo');
  const [history,setHistory]=useState(false);
  const [query,setQuery]=useState('');
  const [selected,setSelected]=useState<Version>();
  const [name,setName]=useState('');
  const [busy,setBusy]=useState(false);
  const [message,setMessage]=useState('');
  const [review,setReview]=useState(false);
  const [quick,setQuick]=useState<Options>();
  const [personal,setPersonal]=useState<Personal>();
  const [central,setCentral]=useState(false);
  const [template,setTemplate]=useState(false);
  const [show,setShow]=useState(false);
  const [showItems,setShowItems]=useState(false);
  const [validateName,setValidateName]=useState(false);
  const [remember,setRemember]=useState(false);
  const [facts,setFacts]=useState({age:'',sex:'',address:'',cro:'',office:'',phone:''});
  const pending=useRef<{body:string;id:string;key:string}|null>(null);
  const root=useRef<HTMLFormElement>(null);
  useEffect(()=>{
    const abort=new AbortController();
    const fail=()=>{if(!abort.signal.aborted)setMessage('Dados indisponíveis. Reabra a seleção.');};
    request<Version[]>({op:'list'},abort.signal).then(setVersions).catch(fail);
    if(id){
      pharmaRequest<Context>({op:editing?'document':'appointment',id},abort.signal).then(c=>{
        if(abort.signal.aborted)return;
        setContext(c);
        setFacts({age:String(c.age??prior?.age??''),sex:prior?.sex??'',address:c.address??prior?.address??'',
          office:prior?.office??c.profile?.office??'',phone:phoneMask(prior?.phone??c.profile?.phone??''),cro:prior?.cro??c.profile?.cro??''});
      }).catch(fail);
    }
    return ()=>abort.abort();
  },[editing,id,prior]);

  async function persist(m:RxModel,row?:Version){
    const body=JSON.stringify([row?.id,row?.version,m]);
    if(pending.current?.body!==body)pending.current={body,id:row?.id??crypto.randomUUID(),key:crypto.randomUUID()};
    const command={op:'save',key:pending.current.key,id:pending.current.id,version:row?.version??0,model:m};
    const result=await request<Version[]>(command);
    pending.current=null;
    setVersions(result);
    if(selected?.id===row?.id)setSelected(undefined);
    setMessage('Versão salva na sua biblioteca.');
  }
  async function library(m:RxModel,row?:Version){
    if(busy)return;
    setBusy(true);setMessage('');
    try{await persist(m,row);}
    catch(error){setMessage(error instanceof Error?error.message:'Biblioteca indisponível.');}
    finally{setBusy(false);}
  }
  function replace(index:number,item:Line){
    setItems(current=>current.map((x,j)=>index===j?item:x));
    setReview(false);
  }
  async function recheck(lines:ChoiceDrug[]){
    if(!lines.some(d=>d.origin))return true;
    setBusy(true);
    try{
      const data=await pharmaRequest<import('@/lib/admin/pharma').Pharma>({op:'list'});
      if(lines.every(d=>available(data,d)))return true;
      setMessage('A aprovação mudou. Reabra a biblioteca para conferir a apresentação.');
    }catch{setMessage('Não foi possível verificar a apresentação. Tente novamente.');}
    finally{setBusy(false);}
    return false;
  }
  async function pick(index:number,d:ChoiceDrug){
    if(!available(store.data,d)){setMessage('Apresentação pendente ou bloqueada. Consulte a ficha.');return;}
    if(d.category==='controlled'){setMessage('Controle especial disponível apenas para cadastro.');return;}
    if(d.origin&&!(await recheck([d])))return;
    if(items.length===1)setCategory(d.category);
    replace(index,lineFrom(d));
    setMessage('Medicamento selecionado. Confira os dados antes de salvar.');
  }
  async function copy(row:Version,edit=false){
    const m=row.model;
    if(m.category==='controlled'||!m.medications.every(d=>available(store.data,d))){
      setMessage('Há itens indisponíveis. Confira as aprovações antes de usar o modelo.');return;
    }
    if(id&&items.some(x=>x.name||x.instructions||x.dcb)&&!window.confirm('Substituir os itens atuais pelos itens deste modelo?'))return;
    if(m.medications.some(d=>d.origin)&&!(await recheck(m.medications)))return;
    setCategory(m.category);
    setItems(m.medications.map(d=>lineFrom(d)));
    setName(m.name);setTemplate(true);
    setSelected(edit?row:undefined);setOpen(false);setReview(false);setShowItems(false);setValidateName(false);
    setMessage('Itens copiados. O original só muda com atualização explícita.');
  }
  const active=versions.filter((v,i)=>!v.model.archived&&versions.findIndex(r=>r.id===v.id)===i);
  const drugs:ChoiceDrug[]=active.filter(r=>r.model.medications.length===1&&available(store.data,r.model.medications[0]))
    .sort((a,b)=>Number(b.model.favorite)-Number(a.model.favorite)).map(r=>({...r.model.medications[0],patternId:r.id,label:(r.model.favorite?'★ ':'')+r.model.name}));
  if(store.data)for(const v of authorized(store.data)){
    drugs.push({...selectedForm(v),quantity:'',duration:'',instructions:'',guidance:'',
      label:(store.data.favorites.includes(v.item)?'★ ':'')+'Apresentação aprovada · '+v.form.brand});
  }
  const repeated=duplicates(items);
  const rows=(history?versions:active).filter(r=>tab!=='Favoritos'||r.model.favorite)
    .filter(r=>tab==='Favoritos'||(r.model.medications.length>1)===(tab==='Modelos de prescrição'))
    .filter(({model:m})=>foldSearch([m.name,...m.medications.flatMap(d=>[d.name,d.dcb,d.strength,d.presentation,d.route])].join(' ')).includes(foldSearch(query)));
  const allergy=context?.allergies;
  const medications=items.map(serialize);
  const issues=items.some(item=>Object.keys(errors(item,false,category)).length);
  const phone=facts.phone.replace(/\D/g,'');
  const invalid={
    age:/^(0|[1-9]\d?|1[01]\d|120)$/.test(facts.age)?'':'Informe a idade de 0 a 120 anos.',
    sex:!facts.sex||category==='antimicrobial'&&facts.sex==='NI'?'Informe o sexo para esta receita.':'',
    address:facts.address.trim().length>300?'Limite o endereço a 300 caracteres.':facts.address.trim().length<5?'Informe o endereço residencial completo.':'',
    office:facts.office.trim().length<5?'Informe o endereço profissional completo.':'',
    cro:/^[A-Z]{2}-[1-9]\d{0,7}$/.test(facts.cro)?'':'Use a UF seguida do número do CRO.',
    phone:phone.length<10?'Informe o DDD e o telefone com 10 ou 11 dígitos.':'',
  };
  function field(key:keyof typeof facts,label:string,placeholder:string){
    return <Field label={label} placeholder={placeholder} value={facts[key]} numeric={key==='age'?'age':false}
      limit={300} choices={key==='sex'?{F:'Feminino',M:'Masculino',...(category==='simple'?{NI:'Não informado'}:{})}:undefined}
      error={show?invalid[key]:undefined} change={v=>{
        if(key==='phone')v=phoneMask(v);
        if(key==='cro')v=v.toUpperCase().replace(/[^A-Z0-9]/g,'').replace(/^([A-Z]{2})(.+)$/,'$1-$2');
        setFacts({...facts,[key]:v});setReview(false);
      }}/>;
  }
  function saveModel(update?:Version){
    setShowItems(true);setValidateName(true);
    const parsed=model.safeParse({name,category,medications,favorite:update?.model.favorite??false,archived:false});
    if(issues||!parsed.success){focusInvalid(root.current!);return;}
    void library(parsed.data,update);
  }
  if(id&&!context)return <AdminNotice>{message||'Conferindo atendimento…'}</AdminNotice>;
  return <div className="rx-editor" inert={busy} aria-busy={busy}>
    <div className="rx-row"><div>{id?<h2>Dados da prescrição</h2>:<><h2 className="ph-title">ICON PHARMA</h2><p>Biblioteca farmacológica odontológica</p></>}</div>
      <div className="adm-auth-actions">
        {!id&&<><AdminButton tone="primary" onClick={()=>setQuick({})}>Novo medicamento</AdminButton>
          <AdminButton onClick={()=>{setItems([lineFrom({category}),lineFrom({category})]);setTemplate(true);setSelected(undefined);setName('');setOpen(false);setShowItems(false);setValidateName(false);}}>Novo modelo</AdminButton></>}
        {(id||template)&&<AdminButton disabled={busy} aria-expanded={open} onClick={()=>{if(!open){setTab('Modelos de prescrição');setQuery('');setHistory(false);}setOpen(!open);}}>{open?'Recolher biblioteca':'ICON Pharma · Meus modelos'}</AdminButton>}
      </div>
    </div>
    {context&&<div className="rx-banner"><strong>{context.patient}</strong>
      <span role="status">Alergias · {allergy?.answer==='sim'?'Registradas':allergy?.answer==='nao'?'Ausência informada':allergy?.answer==='nao-aplicavel'?'Não aplicável':'Não informadas'} {allergy?.detail}</span>
      <small>Confira a anamnese. Não há verificação automática de interações.</small></div>}
    {context&&<PatientChecks data={context.anamnesis}/>}
    {store.error&&!store.view&&<AdminNotice kind="error">{store.error}</AdminNotice>}
    {personal&&store.data&&<Pattern config={personal} store={store} close={()=>setPersonal(undefined)} save={async m=>{
      await persist(m,personal.row);setPersonal(undefined);
    }}/>}
    {store.view&&<PharmaSheet store={store} personalize={entry=>setPersonal({entry})} onChoose={(form,index)=>{
      if(index===undefined)setQuick({prefill:form});
      else pick(index,{...form,quantity:'',duration:'',instructions:'',guidance:''});
    }}/>}
    {message&&<p role="status" className="rx-banner">{message}</p>}
    {open&&<section className="adm-card rx-editor">
      {id&&<h2 className="ph-title">ICON PHARMA</h2>}
      <div className="ph-tabs">{['Catálogo','Favoritos','Meus medicamentos','Modelos de prescrição'].map(t=>
        <AdminButton key={t} aria-pressed={tab===t} onClick={()=>{setTab(t);setHistory(false);setCentral(false);}}>{t}</AdminButton>)}</div>
      {tab==='Catálogo'&&store.data?.curator&&<AdminButton aria-expanded={central} onClick={()=>setCentral(!central)}>{central?'Voltar ao catálogo':'Central de revisão'}</AdminButton>}
      {central&&tab==='Catálogo'?<FormReview store={store}/>:<>
      <Field label="Pesquisar na biblioteca"  placeholder="Medicamento, princípio ativo, DCB ou categoria" value={query} change={setQuery}/>
      {tab!=='Catálogo'&&<>
        <div className="rx-row"><h3>Biblioteca pessoal</h3>
          <AdminButton aria-pressed={history} onClick={()=>setHistory(!history)}>Histórico</AdminButton></div>
        <div className="rx-columns">{['Medicamentos individuais','Modelos de prescrição'].map((title,index)=>{
        const list=rows.filter(r=>Number(r.model.medications.length>1)===index);
        if(!index&&!history)list.sort((a,b)=>presentationGroup(a).localeCompare(presentationGroup(b),'pt-BR'));
        if(!list.length&&tab!=='Favoritos'&&index!==Number(tab==='Modelos de prescrição'))return null;
        return <section key={title}><h3>{title}</h3>{!list.length&&<p>Nenhum item encontrado.</p>}
        {list.map((r,i)=><div key={r.id+r.version}>
          {!index&&!history&&(!i||presentationGroup(r)!==presentationGroup(list[i-1]))&&<h4 className="ph-group">{presentationGroup(r)}</h4>}
          <article className="rx-entry">
          <p><strong>{r.model.favorite?'★ ':''}{r.model.name}</strong> · v{r.version} · {new Date(r.date).toLocaleString('pt-BR')} · Você {r.model.archived?'· Arquivado':''}</p>
          <p>{categories[r.model.category]} · {r.model.medications.map(m=>[m.name,m.dcb,m.strength,m.presentation,m.origin?.item,m.origin&&'version' in m.origin?'v'+m.origin.version:''].filter(Boolean).join(' · ')).join(', ')}</p>
          {!r.model.medications.every(d=>available(store.data,d))&&<small className="ph-warning">Pendente ou bloqueado · indisponível para uso</small>}
          <details><summary>Ver dados salvos</summary>{r.model.medications.map((m,i)=><p key={i}>{[m.quantity,m.unit,m.route,m.duration,m.instructions,m.guidance].filter(Boolean).join(' · ')}</p>)}</details>
          <div className="adm-auth-actions">
            {r.model.medications.every(d=>available(store.data,d))&&(id||index===1)&&!history&&<AdminButton onClick={()=>copy(r)}>Usar no rascunho</AdminButton>}
            {!history&&<>
              <AdminButton onClick={()=>index?copy(r,true):r.model.medications[0].origin||r.model.name!==r.model.medications[0].name?setPersonal({row:r}):setQuick({row:r})}>Editar</AdminButton>
              {!index&&<AdminButton onClick={()=>setPersonal({line:lineFrom(r.model.medications[0])})}>Novo padrão</AdminButton>}
              <AdminButton disabled={busy} onClick={()=>void library({...r.model,name:('Cópia · '+r.model.name).slice(0,100)})}>Duplicar</AdminButton>
              <AdminButton disabled={busy} aria-pressed={r.model.favorite} onClick={()=>void library({...r.model,favorite:!r.model.favorite},r)}>Favorito</AdminButton>
              <AdminButton disabled={busy} onClick={()=>void library({...r.model,archived:true},r)}>Arquivar</AdminButton>
            </>}
          </div>
        </article></div>)}</section>;
      })}</div><p>Usar um modelo substitui os itens do rascunho. O original só muda ao atualizar.</p></>}
      {(tab==='Catálogo'||tab==='Favoritos')&&<Catalog query={query} store={store} favorites={tab==='Favoritos'}/>}
      </>}
    </section>}
    {quick&&<QuickMedication row={quick.row} prefill={quick.prefill} close={()=>setQuick(undefined)} save={async m=>{
      await persist(m,quick.row);
      if(quick.index!==undefined)pick(quick.index,m.medications[0]);
      setQuick(undefined);
    }}/>}
    {(id||template)&&<form className="rx-editor" ref={root} autoComplete="off" noValidate onSubmit={event=>{
      event.preventDefault();
      if(!id||!props.submit||props.busy)return;
      const form=new FormData(event.currentTarget);
      setShow(true);setShowItems(true);setValidateName(false);
      const parsed=prescriptionContent.safeParse({...facts,phone,category,medications,reviewed:review,notes:form.get('notes')});
      if(issues||!parsed.success||!event.currentTarget.checkValidity()){focusInvalid(event.currentTarget);return;}
      void props.submit(form,parsed.data,{items:items.map(m=>m.favorite?'favorite':m.save?'save':'skip'),
        ...(remember?{profileVersion:context?.profile?.version??0}:{})});
    }}>
      <div className="rx-stack" data-checked={show}>{props.children}</div>
      {context&&<div className="rx-columns">
        <section><h3>Dados do paciente</h3>
          {field('address','Endereço residencial','Rua, número, bairro, cidade e UF')}
          <div className="rx-pair">{field('age','Idade (anos)','Anos')}{field('sex','Sexo','Selecione')}</div>
        </section>
        <section><h3>Prescritor · {context.professional}</h3>
          {field('office','Endereço profissional completo','Rua, número, bairro, cidade e UF')}
          <div className="rx-pair">{field('cro','CRO (UF-número)','UF-00000')}{field('phone','Telefone com DDD','(00) 00000-0000')}</div>
          <label className="rx-check"><input type="checkbox" checked={remember} onChange={e=>setRemember(e.target.checked)}/>Salvar dados profissionais para as próximas prescrições</label>
          <small>O CRO informado não comprova habilitação.</small>
        </section>
      </div>}
      <fieldset className="rx-row"><legend>Tipo de receituário</legend>
        {(['simple','antimicrobial'] as const).map(c=><label key={c}><input type="radio" name="category" checked={category===c} onChange={()=>{
          setCategory(c);setReview(false);
          setItems(items.map(m=>!m.name&&!m.dcb?{...m,category:c}:m));
        }}/> {categories[c]}</label>)}
        <label><input type="radio" disabled/> Controle especial indisponível</label>
      </fieldset>
      {!!repeated.length&&<p role="status" className="ph-warning">Possível duplicidade de princípio ativo · {repeated.join(', ')}. Confira os itens.</p>}
      <div className="rx-cards">{items.map((item,i)=><section className="rx-card rx-stack" key={i}>
        <h2>Prescrição odontológica{items.length>1?' · '+(i+1):''}</h2>
        <MedicationFields draft={!!id} item={item} category={category} change={m=>replace(i,m)} show={showItems} drugs={drugs} pharma={store.data} consult={entry=>store.setView({entry,index:i})}
          create={()=>setQuick({index:i})} pick={d=>pick(i,d)}/>
        {item.category!==category&&<Field label="Conferir classificação do item" choices={{simple:categories.simple,antimicrobial:categories.antimicrobial}}
          value={item.category} error={showItems?errors(item,false,category).category:undefined} change={v=>replace(i,{...item,category:v as Category})}/>}
        <div className="adm-auth-actions">
          <AdminButton disabled={!item.name||!store.data} onClick={()=>setPersonal({line:item})}>Salvar como novo padrão</AdminButton>
          {item.patternId&&<AdminButton onClick={()=>setPersonal({line:item,row:active.find(r=>r.id===item.patternId)})}>Atualizar padrão</AdminButton>}
          {items.length>1&&[-1,1].map(step=><AdminButton key={step} disabled={!items[i+step]} onClick={()=>{
            const result=[...items];result.splice(i,1);result.splice(i+step,0,item);setItems(result);setReview(false);
          }}>{step<0?'Mover para cima':'Mover para baixo'}</AdminButton>)}
        </div>
        {items.length>1&&<AdminButton onClick={()=>{setItems(items.filter((_,j)=>j!==i));setReview(false);}}>Remover item {i+1}</AdminButton>}
      </section>)}</div>
      <div className="adm-auth-actions">
        <AdminButton disabled={items.length>=16} onClick={()=>{setItems([...items,lineFrom({category})]);setReview(false);}}>Adicionar medicamento</AdminButton>
        {id&&<AdminButton onClick={()=>{setItems([...items,{...items[items.length-1]}]);setReview(false);}} disabled={items.length>=16}>Duplicar último item</AdminButton>}
      </div>
      <details open={!id||!!selected}><summary>Salvar na biblioteca</summary>
        <p>Não inclua dados de paciente no modelo. A gravação da receita não atualiza o original.</p>
        <Field label="Nome do modelo ou medicamento" value={name} change={setName} limit={100} error={validateName&&!name.trim()?'Informe o nome do modelo.':undefined}/>
        <AdminButton disabled={busy} onClick={()=>saveModel()}>Salvar como novo</AdminButton>
        {selected&&<AdminButton disabled={busy} onClick={()=>saveModel(selected)}>Atualizar modelo v{selected.version}</AdminButton>}
      </details>
      {id&&<>
        <label className="adm-field"><span>Orientações complementares (opcional)</span><textarea name="notes" maxLength={2000} defaultValue={initial?.notes} onChange={()=>setReview(false)}/></label>
        <p className="rx-banner">FICTÍCIO — SEM VALIDADE · Apenas impressão de teste. Receitas eletrônicas e outras retenções indisponíveis.</p>
        <label className="rx-check"><input type="checkbox" checked={review} aria-invalid={show&&!review} onChange={e=>setReview(e.target.checked)}/>Revisei a identificação, a categoria de cada item, as alergias, as instruções e o escopo odontológico para este teste.</label>
        {show&&!review&&<small className="rx-error">Confirme a revisão profissional.</small>}
        <AdminButton type="submit" tone="primary" disabled={props.busy||busy}>{props.submitLabel}</AdminButton>
      </>}
    </form>}
  </div>;
}
