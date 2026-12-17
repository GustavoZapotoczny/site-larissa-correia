'use client';

import {useId,useState,type ReactNode} from 'react';
import type {LibraryDrug} from '@/lib/admin/documents';
import {searchPharma,type Entry,type Pharma} from '@/lib/admin/pharma';
import {foldSearch} from '@/lib/admin/search';
import {AdminButton} from './Primitives';

const options={
  presentation:['Comprimido','Cápsula','Solução','Suspensão','Gel','Pomada','Creme','Spray'],
  unit:['Comprimidos','Cápsulas','mL','Gotas','Frascos','Tubos'],
  route:['Oral','Tópica','Sublingual'],
  period:['Horas','Dias','Semanas'],
};
type Choice=keyof typeof options;
export const categories={simple:'Receita simples',antimicrobial:'Antimicrobiano',controlled:'Controle especial — emissão indisponível'};
type Category=LibraryDrug['category'];
export type Line=Omit<LibraryDrug,'category'> & {
  patternId?:string;category:Category|''; count:string; period:string; custom:Partial<Record<Choice,boolean>>;
  save:boolean; favorite:boolean; legacy:boolean;
};
export function lineFrom(item?:Partial<LibraryDrug>):Line{
  const match=item?.duration?.match(/^(\d+)\s+(.+)$/);
  const line:Line={name:'',dcb:'',presentation:'',strength:'',instructions:'',quantity:'',unit:'',duration:'',route:'',guidance:'',
    category:'',...item,count:match?.[1]??'',period:match?.[2]??'',custom:{},save:false,favorite:false,legacy:!!item?.duration&&!match};
  for(const key of Object.keys(options) as Choice[])line.custom[key]=!!line[key]&&!options[key].includes(line[key]);
  return line;
}
export function serialize(item:Line){
  const {name,dcb,category,presentation,strength,quantity,unit,route,guidance,instructions,count,period,legacy}=item;
  return {...(item.origin?{origin:item.origin}:{}),name,dcb,category,presentation,strength,quantity,unit,route,guidance,instructions,
    duration:legacy?item.duration:[count,period.trim()].filter(Boolean).join(' ')};
}
export function errors(item:Line,quick:boolean,category?:Category){
  const e:Record<string,string>={};
  if(!item.name.trim())e.name='Informe o nome do medicamento.';
  if(!item.dcb.trim())e.dcb='Informe o princípio ativo (DCB).';
  if(!item.strength.trim())e.strength='Informe a concentração.';
  if(!item.presentation.trim())e.presentation='Informe a forma farmacêutica.';
  if(!item.category)e.category='Selecione a categoria do receituário.';
  if(!quick){
    if(item.category==='controlled')e.category='Controle especial indisponível para emissão.';
    else if(item.category!==category)e.category='Confira a categoria do item e o tipo de receituário.';
    else if(category==='simple'&&/cilina|ciclina|micina|floxacino|metronidazol|cefalexina|ceftriaxona|sulfametoxazol|trimetoprima|clavulanato/i.test(item.dcb+' '+item.name))
      e.dcb='A proteção de emissão bloqueou esta combinação. Confira a DCB e a categoria.';
    if([item.name,item.dcb].some(value=>/(diazepam|diazepan|lorazepam|alprazolam|midazolam|clonazepam|codeina|tramadol|metadona|carbamazepina|amitriptilina|nortriptilina|dormonid)/.test(foldSearch(value).replace(/[^a-z]/g,''))))
      e.dcb='Emissão bloqueada preventivamente. Confira o nome e a DCB.';
    if(!item.instructions.trim())e.instructions='Informe a posologia.';
    if(!item.route.trim())e.route='Selecione a via de administração.';
    if(!item.unit.trim())e.unit='Selecione a unidade.';
  }
  if((!quick||item.quantity)&&!/^[1-9]\d{0,5}$/.test(item.quantity))e.quantity='Informe um inteiro de 1 a 999999.';
  if(!item.legacy&&(!quick||item.period||item.count)){
    if(!/^[1-9]\d{0,5}$/.test(item.count))e.count='Informe uma duração inteira positiva.';
    if(!item.period.trim())e.period='Selecione o período.';
  }
  for(const key of Object.keys(options) as Choice[]){
    if(item.custom[key]&&!item[key].trim())e[key]='Preencha a opção personalizada.';
  }
  return e;
}
export function focusInvalid(root:HTMLElement){
  requestAnimationFrame(()=>{
    const field=root.querySelector<HTMLElement>('[aria-invalid=true],:invalid:not(form,fieldset)');
    if(!field)return;
    const details=field.closest('details');
    if(details)details.open=true;
    field.focus();
    field.scrollIntoView({block:'center'});
  });
}

export function Field({label,value,change,placeholder,error,choices,numeric,area,limit=400,required=false}:{
  label:string;value:string;change:(value:string)=>void;placeholder?:string;error?:string;choices?:Record<string,string>;
  numeric?:boolean|'age';area?:boolean;limit?:number;required?:boolean;
}){
  const id=useId();
  const common={id,value,'aria-invalid':!!error,'aria-describedby':error?id+'-error':undefined,'aria-required':required};
  return <div className="rx-field">
    <label htmlFor={id}>{label}{required?' *':''}</label>
    {choices?<select {...common} onChange={e=>change(e.target.value)}>
      <option value="">{placeholder??'Selecione'}</option>
      {Object.entries(choices).map(([key,text])=><option key={key} value={key}>{text}</option>)}
    </select>:area?<textarea {...common} rows={2} maxLength={limit} placeholder={placeholder} onChange={e=>change(e.target.value)}/>:
      <input {...common} type={numeric?'number':'text'} min={numeric==='age'?0:numeric?1:undefined} max={numeric==='age'?120:numeric?999999:undefined}
        inputMode={numeric?'numeric':undefined} maxLength={limit} placeholder={placeholder} onChange={e=>change(e.target.value)}/>}
    {error&&<small id={id+'-error'}>{error}</small>}
  </div>;
}

export type ChoiceDrug=LibraryDrug&{label?:string;patternId?:string};
type FieldsProps={personal?:ReactNode;item:Line;change:(line:Line)=>void;show:boolean;quick?:boolean;category?:Category;
  pharma?:Pharma;consult?:(entry:Entry)=>void;draft?:boolean;drugs?:ChoiceDrug[];create?:()=>void;pick?:(drug:ChoiceDrug)=>void};
export function MedicationFields({personal,item,change,show,draft,quick=false,category,pharma,consult,drugs=[],create,pick}:FieldsProps){
  const [search,setSearch]=useState(false);
  const [guidanceEdited,setGuidanceEdited]=useState(false);
  const hasGuidance=personal||item.guidance||guidanceEdited;
  const [active,setActive]=useState(0);
  const listId=useId();
  const term=item.name.trim();
  const academic=pharma&&term?searchPharma(pharma,term):[];
  const related=academic.find(a=>[a.name,...a.ingredients,...(a.brand?.split(',')??[])].some(n=>foldSearch(n.trim().replace('®',''))===foldSearch(term)));
  const matches:(ChoiceDrug|Entry)[]=drugs.filter(d=>foldSearch([d.name,d.dcb,d.label,d.strength,d.presentation].join(' ')).includes(foldSearch(item.name.trim()))).slice(0,25);
  matches.push(...academic.slice(0,10));
  const e=show?errors(item,quick,category):{};
  const set=(changes:Partial<Line>)=>change({...item,...changes});
  function choose(d:ChoiceDrug|Entry){
    setSearch(false);
    if('variants' in d)consult?.(d);else pick?.(d);
  }
  function dropdown(key:Choice,label:string){
    const custom=item.custom[key];
    const extra=key==='period'?{legacy:false}:{};
    return <div className="rx-select">
      <Field label={label} value={custom?'Outra':item[key]} placeholder={key==='period'?'Período':'Selecione'}
        required={quick&&key==='presentation'} choices={Object.fromEntries([...options[key],'Outra'].map(v=>[v,v]))}
        error={custom?undefined:e[key]} change={v=>set({...extra,[key]:v==='Outra'?'':v,custom:{...item.custom,[key]:v==='Outra'}})}/>
      {custom&&<Field label={label+(key==='period'?' personalizado':' personalizada')} value={item[key]} limit={key==='period'?380:400} error={e[key]}
        placeholder="Especifique" change={v=>set({...extra,[key]:v})}/>}
    </div>;
  }
  const pattern=<>
    <div className="rx-pair">
      <Field numeric label={quick?'Quantidade habitual':'Quantidade'} value={item.quantity} placeholder={quick?'Quantidade':'Quantidade total'} error={e.quantity} change={quantity=>set({quantity})}/>
      {dropdown('unit','Unidade')}
    </div>
    <div className="rx-pair">
      {dropdown('route','Via de administração')}
      <div className="rx-duration">
        <Field numeric label="Duração" value={item.count} placeholder="Qtd." error={e.count} change={count=>set({count,legacy:false})}/>
        {dropdown('period','Período')}
        {item.legacy&&<span>Original preservado até editar a duração · {item.duration}</span>}
      </div>
    </div>
    <Field area label={quick?'Posologia habitual':'Posologia'} value={item.instructions} change={instructions=>set({instructions})}
      placeholder={quick?'Digite suas orientações personalizadas.':'Informe as orientações de administração...'} error={e.instructions}/>
    {!hasGuidance&&!quick&&<button type="button" className="ph-lookup" onClick={()=>setGuidanceEdited(true)}>Adicionar orientações complementares</button>}
    {hasGuidance&&<Field area label="Instruções adicionais" value={item.guidance} change={guidance=>{setGuidanceEdited(true);set({guidance});}}/>}
  </>;
  return <>
    {quick?<Field required label="Nome do medicamento" value={item.name} change={name=>set({name})} error={e.name}
      placeholder="Digite o nome comercial ou genérico"/>:
      <div className="rx-search">
        <div className="rx-field">
          <label htmlFor={listId+'-input'}>Medicamento</label>
          <input id={listId+'-input'} role="combobox" aria-controls={listId} aria-expanded={search} aria-autocomplete="list"
            aria-activedescendant={search&&matches[active]?listId+active:undefined} aria-invalid={!!e.name} aria-describedby={e.name?listId+'-error':undefined}
            placeholder="Buscar na minha biblioteca..." value={item.name} maxLength={400}
            onChange={event=>{set({name:event.target.value});setSearch(true);setActive(0);}}
            onFocus={()=>{setSearch(!e.name);setActive(0);}} onBlur={()=>setSearch(false)}
            onKeyDown={event=>{
              if(event.key==='Escape'&&search){event.preventDefault();setSearch(false);}
              if(event.key==='Enter'&&search){event.preventDefault();if(matches[active])choose(matches[active]);else setSearch(false);}
              if(event.key==='ArrowDown'||event.key==='ArrowUp'){
                event.preventDefault();setSearch(true);
                const next=Math.max(0,Math.min(matches.length-1,active+(event.key==='ArrowDown'?1:-1)));
                setActive(next);document.getElementById(listId+next)?.scrollIntoView({block:'nearest'});
              }
            }}/>
          <ul id={listId} role="listbox" aria-label="Minha biblioteca" hidden={!search}>
            {matches.map((d,i)=><li id={listId+i} role="option" key={i} aria-selected={active===i}
              onMouseDown={ev=>ev.preventDefault()} onClick={()=>choose(d)}>{'variants' in d?'Consultar ficha · '+d.name+' · UFJF 2021':(d.label?d.label+' · ':'')+d.name+' · '+d.dcb+' · '+d.strength+' · '+d.presentation}</li>)}
            {!matches.length&&<li role="option" aria-disabled="true" aria-selected="false">Nenhum resultado. Use + Novo ou preencha manualmente.</li>}
          </ul>
          {e.name&&<small id={listId+'-error'}>{e.name}</small>}
        </div>
        <AdminButton onClick={create}>+ Novo</AdminButton>
        {related&&<button className="ph-lookup" type="button" onClick={()=>consult?.(related)}>Consultar ficha · {related.name}</button>}
      </div>}
    {personal}
    <Field required={quick} label="Princípio ativo (DCB)" value={item.dcb} change={dcb=>set({dcb})} error={e.dcb}
      placeholder={quick?'Nome oficial do princípio ativo':'Preenchido conforme o medicamento cadastrado'}/>
    <div className="rx-pair">
      <Field required={quick} label="Concentração" value={item.strength} change={strength=>set({strength})} error={e.strength} placeholder={quick?'Ex.: ___ mg':'Informe a concentração'}/>
      {dropdown('presentation','Forma farmacêutica')}
    </div>
    {quick?<><Field required label="Categoria do receituário" choices={categories} placeholder="Selecione a categoria"
      value={item.category} change={v=>set({category:v as Line['category']})} error={e.category}/>
      <p className="rx-hint">Classificação a ser conferida pelo prescritor.</p>
      {personal?pattern:<details className="rx-pattern"><summary><svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" aria-hidden="true">
        <path d="M1 4h7m4 0h3M1 12h3m4 0h7"/><circle cx="10" cy="4" r="2"/><circle cx="6" cy="12" r="2"/></svg>Meu padrão de prescrição<span>Opcional · preenchimento reutilizável</span></summary>
        <div className="rx-stack">{pattern}</div>
      </details>}
      <label className="rx-check"><input type="checkbox" checked={item.favorite} onChange={ev=>set({favorite:ev.target.checked})}/>☆ Adicionar aos meus favoritos</label>
    </>:<>
      {pattern}
      {draft&&<><label className="rx-check"><input type="checkbox" checked={item.save} onChange={ev=>set({save:ev.target.checked,favorite:item.favorite&&ev.target.checked})}/>Salvar medicamento na minha biblioteca</label>
      <label className="rx-check"><input type="checkbox" checked={item.favorite} onChange={ev=>set({favorite:ev.target.checked,save:item.save||ev.target.checked})}/>Marcar como favorito</label></>}

    </>}
  </>;
}
