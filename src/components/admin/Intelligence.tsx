'use client';

import { adminAction } from '@/lib/admin/client-session';

import { useEffect,useRef,useState,type FormEvent,type ReactNode } from 'react';
import { AdminButton,AdminEmpty,AdminField,AdminNotice,AdminTable,AdminTitle } from './Primitives';
import { field } from './FinanceForms';
import { formatObservation,metricInfo,regimes,sectionInfo,sectionNames } from '@/lib/admin/bi';
import { answer,history,options,periodNames,policy,suggestionNotes,
  type Answer,type Evidence,type HistoryEntry,type Observation,type Options,type Policy,type ToolQuery } from '@/lib/intelligence/contract';

const api='/api/admin/intelligence';
const queries={
  financial:'Qual foi a receita deste mês?',operations:'Como está a ocupação deste mês?',commercial:'Quais follow-ups estão pendentes?',
  inventory:'Quais indicadores de estoque exigem atenção?',lab:'Como estão os prazos do laboratório?',
};
const primary={
  financial:['net','cost','margin','delinquency','cashNet','result','overdue'],
  operations:['occupation','completed','attendance','usable','reserved'],
  commercial:['conversion','open','estimate','followups','lateFollowups','approved'],
  inventory:['critical','expiringLots','expiredLots','stockValue'],
  lab:['delivered','onTime','labOverdue','labCost'],
};
const policyNames:Record<keyof Omit<Policy,'enabled'>,string>={
  hours:'Janela móvel em horas',retention:'Retenção do histórico em dias',request_bytes:'Bytes de contexto por consulta',
  user_bytes:'Bytes por usuário na janela',clinic_bytes:'Bytes da clínica na janela',user_calls:'Consultas por usuário na janela',
  clinic_calls:'Consultas da clínica na janela',user_parallel:'Simultâneas por usuário',clinic_parallel:'Simultâneas da clínica',
  timeout_ms:'Tempo máximo do adaptador em ms',
};
const day=(value:string)=>value.slice(0,10).split('-').reverse().join('/');
const topicTitle=(query:ToolQuery)=>query.section==='executive'?'Visão executiva':query.metric==='availability'?'Horários disponíveis'
  :query.metric&&metricInfo[query.metric]?metricInfo[query.metric].label:sectionNames[query.section];
const alertMetrics=['overdue','noShow','lateFollowups','critical','expiredLots','labOverdue'];
const number=new Intl.NumberFormat('pt-BR');

async function send(payload:unknown,signal?:AbortSignal){
  const response=await adminAction(api,payload,['history','options'],signal);
  const data=await response.json();
  if(!response.ok)throw new Error(data.mensagem??'Operação indisponível.');
  return data;
}

function Panel({title,children}:{title:string;children:ReactNode}){
  return <section className="adm-card adm-bi-panel"><h2>{title}</h2>{children}</section>;
}
function heading(key:string){return metricInfo[key]?.label??key;}
function trend(current?:Observation,prior?:Observation){
  if(current?.state!=='value'||prior?.state!=='value')return 'Comparação indisponível';
  function scaled(value:string){
    const [whole,fraction='']=value.replace(/^-/,'').split('.');
    return BigInt((value.startsWith('-')?'-':'')+whole+fraction.padEnd(6,'0'));
  }
  const left=scaled(current.value),right=scaled(prior.value);
  return left===right?'Igual ao período anterior':left>right?'Acima do período anterior':'Abaixo do período anterior';
}

function Report({entry,decision,executive=false}:{entry:HistoryEntry|Answer;decision?:Answer['decision'];executive?:boolean}){
  const {query,facts,state}=entry;
  const target=query.metric;
  const alerts=facts.sections.flatMap((section)=>alertMetrics.filter((key)=>Number(section.metrics[key as keyof typeof section.metrics]?.value)>0)
    .map((key)=>({key,value:formatObservation(key,section.metrics[key as keyof typeof section.metrics])})));
  return <div className="adm-bi adm-intelligence-answer">
    <Panel title={topicTitle(query)}>
      <p>{periodNames[query.period]} · Consultado em {new Intl.DateTimeFormat('pt-BR',{dateStyle:'short',timeStyle:'short',timeZone:'America/Sao_Paulo'}).format(new Date(facts.updated))}</p>
      {state==='degraded'&&<AdminNotice kind="info">O adaptador ficou indisponível. Os dados das fontes continuam disponíveis abaixo.</AdminNotice>}
      <p>Demonstração com adaptador determinístico local. Fatos e estimativas vêm das fontes autorizadas.</p>
    </Panel>
    {alerts.length>0&&<Panel title="Alertas observados"><ul>{alerts.map((entry)=><li key={entry.key}>{heading(entry.key)} · {entry.value}</li>)}</ul></Panel>}
    {facts.sections.map((section)=>{
      const picked=target&&target!=='availability'&&target!=='goals'&&target in section.metrics?[target]:primary[section.section];
      const order=decision?.focus.filter((ref)=>ref.startsWith(section.section+'.')).map((ref)=>ref.split('.')[1])??[];
      const keys=[...new Set([...(!target&&!executive?order:[]),...picked])].filter((key)=>key in section.metrics);
      return <Panel key={section.section} title={sectionNames[section.section]}>
        <p>{sectionInfo[section.section].source} · {day(section.from)} a {day(section.to)} · Anterior de {day(section.previousFrom)} a {day(section.previousTo)}
          {section.section==='financial'?' · '+regimes[query.regime]:''}</p>
        <AdminTable caption="Indicadores, fonte e comparação" columns={['Indicador','Tipo','Período atual','Período anterior','Comparação','Critério']}
          rows={keys.map((item)=>{
            const key=item as keyof typeof section.metrics;
            return {id:key,cells:[heading(key),key==='estimate'?'Estimativa comercial':'Fato observado',formatObservation(key,section.metrics[key]),
              formatObservation(key,section.previous[key]),trend(section.metrics[key],section.previous[key]),metricInfo[key]?.rule??'—']};
          })}/>
        <Goals data={section}/>
      </Panel>;
    })}
    {target==='availability'&&<Panel title="Horários de avaliação geral na Agenda Pro">
      <p>Janelas publicadas para os próximos sete dias no escopo da sessão. A disponibilidade pode mudar antes da confirmação na Agenda.</p>
      {facts.availability.length?<ul>{facts.availability.map(({day:value,times})=><li key={value}>{day(value)} · {times.join(', ')}</li>)}</ul>
        :<p>A fonte não retornou horários para este recorte. Confira a disponibilidade na Agenda Pro.</p>}
    </Panel>}
    {decision&&decision.suggestions.length>0&&<Panel title="Sugestões para decisão humana"><ul>
      {decision.suggestions.map((key)=><li key={key}>{suggestionNotes[key]}</li>)}
    </ul></Panel>}
  </div>;
}
function Goals({data}:{data:Evidence['sections'][number]}){
  const pairs=data.section==='financial'?[['revenueGoal','net'],['resultGoal','result']] as const:[];
  return <>
    {pairs.length>0&&<AdminTable caption="Metas financeiras" columns={['Meta','Alvo','Realizado']}
      rows={pairs.map(([goal,value])=>({id:goal,cells:[heading(goal),formatObservation(goal,data.metrics[goal]),formatObservation(value,data.metrics[value])]}))}/>}
    {data.goals.length>0&&<AdminTable caption="Metas operacionais e comerciais" columns={['Mês','Indicador','Alvo','Realizado']}
      rows={data.goals.map((goal)=>({id:goal.key+goal.month,cells:[day(goal.month),heading(goal.key),number.format(goal.target),
        data.from===goal.month&&data.from.slice(0,7)===data.to.slice(0,7)?formatObservation(goal.key,data.metrics[goal.key]):'Consulte o recorte mensal']}))}/>}
  </>;
}

export function Intelligence({initial}:{initial:Options}){
  const [status,setStatus]=useState(initial);
  const [screen,setScreen]=useState<'copilot'|'executive'|'governance'>('copilot');
  const [items,setItems]=useState<HistoryEntry[]>([]);
  const [active,setActive]=useState<HistoryEntry|Answer|null>(null);
  const [result,setDecision]=useState<Answer['decision']>();
  const [question,setQuestion]=useState('');
  const [pending,setPending]=useState(false);
  const [notice,setNotice]=useState<{message:string;error?:boolean}|null>(null);
  const busy=useRef(false);
  const confirmRef=useRef<HTMLDialogElement>(null);
  const [deleteScope,setDeleteScope]=useState<string|null>(null);
  const [key,setKey]=useState(0);
  useEffect(()=>{
    const controller=new AbortController();
    void send({action:'history'},controller.signal).then((data)=>{if(!controller.signal.aborted)setItems(history.parse(data));})
      .catch(()=>{if(!controller.signal.aborted)setNotice({message:'Histórico indisponível.',error:true});});
    return ()=>controller.abort();
  },[key]);
  async function refresh(){
    setStatus(options.parse(await send({action:'options'})));
    setKey((previous)=>previous+1);
  }
  async function run(task:()=>Promise<void>){
    if(busy.current)return;
    busy.current=true;setPending(true);setNotice(null);
    try{await task();}
    catch(error){setNotice({message:error instanceof Error?error.message:'Operação indisponível.',error:true});}
    finally{busy.current=false;setPending(false);}
  }
  function ask(text:string,followUp=false){
    void run(async()=>{
      const response=answer.parse(await send({action:'ask',question:text,...(followUp&&active?{previous:active.id}:{})}));
      setActive(response);setDecision(response.decision);setQuestion('');
      await refresh();
    });
  }
  function confirmRemoval(id:string|null){
    setDeleteScope(id);
    confirmRef.current?.showModal();
  }
  const visible=screen==='executive'?(active?.query.section==='executive'?active:null):active;
  return <div className="adm-bi">
    <AdminTitle title="ICON Intelligence" description="Copilot gerencial com fontes oficiais, decisões humanas e controle de consumo."/>
    <nav className="adm-tools adm-bi-tabs" aria-label="Áreas do ICON Intelligence">
      <AdminButton aria-pressed={screen==='copilot'} onClick={()=>setScreen('copilot')}>Copilot</AdminButton>
      <AdminButton aria-pressed={screen==='executive'} onClick={()=>setScreen('executive')}>Análise executiva</AdminButton>
      <AdminButton aria-pressed={screen==='governance'} onClick={()=>setScreen('governance')}>Governança</AdminButton>
    </nav>
    {notice&&<AdminNotice kind={notice.error?'error':'success'}>{notice.message}</AdminNotice>}
    {screen==='copilot'&&<Panel title="Copilot">
      <p>Adaptador determinístico de demonstração. Faça perguntas sobre indicadores autorizados, por exemplo, receita do mês passado.</p>
      <div className="adm-tools adm-bi-tabs">{status.sections.map((source)=><AdminButton key={source} disabled={pending||!status.enabled}
        onClick={()=>setQuestion(queries[source])}>{queries[source]}</AdminButton>)}</div>
      <form className="adm-finance-form" method="post" onSubmit={(event)=>{event.preventDefault();ask(question,true);}}>
        <fieldset disabled={pending||!status.enabled||!status.sections.length}>
          <AdminField label="Pergunta gerencial"><textarea rows={3} maxLength={400} required value={question}
            onChange={(event)=>setQuestion(event.target.value)} aria-describedby="copilot-input-help"/></AdminField>
          <AdminButton type="submit" tone="primary">Consultar Copilot</AdminButton>
        </fieldset>
      </form>
      <p id="copilot-input-help">Use temas agregados. Datas personalizadas usam AAAA-MM-DD.</p>
    </Panel>}
    {screen==='executive'&&<Panel title="Análise executiva">
      <p>Comparações, metas e alertas das fontes disponíveis para a sessão.</p>
      <div className="adm-tools adm-bi-tabs">
        <AdminButton disabled={pending||!status.enabled||!status.sections.length} onClick={()=>ask('Resumo executivo deste mês')}>Gerar resumo executivo</AdminButton>
        <AdminButton disabled={pending||!status.enabled||!status.sections.length} onClick={()=>ask('Metas versus realizado neste trimestre')}>Consultar metas do trimestre</AdminButton>
      </div>
    </Panel>}
    {screen==='governance'&&<Panel title="Governança">
      <p>Modo local de demonstração · Chamadas externas desativadas · Custo real de fornecedor: indisponível.</p>
      <dl className="adm-bi-metrics">
        <div><dt>Consultas na janela de {status.usage.hours} h</dt><dd>{status.usage.calls}/{status.usage.limitCalls}</dd></div>
        <div><dt>Contexto reservado</dt><dd>{number.format(status.usage.bytes)} de {number.format(status.usage.limitBytes)} bytes</dd></div>
        <div><dt>Retenção das consultas</dt><dd>{status.retention} dias</dd></div>
        <div><dt>Estado da clínica</dt><dd>{status.enabled?'Ativo para demonstração':'Desativado'}</dd></div>
      </dl>
      <p>Bytes medidos do contexto local. Estimativa monetária indisponível até a homologação de um provedor.</p>
      {status.manage&&status.policy&&<PolicyForm config={status.policy} pending={pending} save={(value)=>void run(async()=>{
        await send({action:'manage',policy:value});await refresh();setNotice({message:'Política atualizada.'});
      })}/>}
    </Panel>}
    {pending&&<p role="status">Processando consulta…</p>}
    {!status.sections.length&&<AdminEmpty title="Sem fontes autorizadas" description="O acesso aos indicadores depende das concessões de origem."/>}
    {screen!=='governance'&&visible&&<Report entry={visible} decision={result} executive={screen==='executive'}/>}
    {screen!=='executive'&&<Panel title="Meu histórico">
      <p>O histórico guarda o tema e os dados agregados autorizados. O texto digitado fica fora do armazenamento.</p>
      {items.length>0?<ul className="adm-intelligence-history">{items.map((entry)=><li key={entry.id}>
        <AdminButton disabled={pending} onClick={()=>{setActive(entry);setDecision(undefined);setScreen('copilot');}}>
          {topicTitle(entry.query)} · {day(entry.created)}
        </AdminButton><AdminButton disabled={pending} onClick={()=>confirmRemoval(entry.id)}>Excluir consulta</AdminButton>
      </li>)}</ul>:<p>Nenhuma consulta disponível.</p>}
      <AdminButton disabled={pending||items.length===0} onClick={()=>confirmRemoval(null)}>Excluir meu histórico</AdminButton>
    </Panel>}
    <dialog ref={confirmRef} className="adm-card adm-bi-panel" aria-labelledby="intelligence-delete-heading">
      <h2 id="intelligence-delete-heading">Excluir histórico do Copilot</h2>
      <p>{deleteScope?'Excluir esta consulta?':'Excluir todas as suas consultas?'}</p>
      <div className="adm-tools adm-bi-tabs"><AdminButton onClick={()=>confirmRef.current?.close()}>Cancelar</AdminButton>
        <AdminButton tone="primary" onClick={()=>{confirmRef.current?.close();void run(async()=>{
          await send({action:'delete',id:deleteScope});if(!deleteScope||active?.id===deleteScope){setActive(null);setDecision(undefined);}
          await refresh();setNotice({message:'Histórico excluído.'});
        });}}>Confirmar exclusão</AdminButton>
      </div>
    </dialog>
  </div>;
}

function PolicyForm({config,save,pending}:{config:Policy;save:(value:Policy)=>void;pending:boolean}){
  const [message,setMessage]=useState('');
  function submit(event:FormEvent<HTMLFormElement>){
    event.preventDefault();
    const data=new FormData(event.currentTarget);
    const candidate=policy.safeParse({enabled:field(data,'enabled')==='on',
      ...Object.fromEntries(Object.keys(policyNames).map((name)=>[name,Number(field(data,name))]))});
    if(!candidate.success){setMessage('Confira os limites e a hierarquia entre consulta, usuário e clínica.');return;}
    setMessage('');save(candidate.data);
  }
  return <form key={JSON.stringify(config)} className="adm-finance-form" method="post" onSubmit={submit}><fieldset disabled={pending}>
    <label><input type="checkbox" name="enabled" defaultChecked={config.enabled}/> Habilitar demonstração na clínica</label>
    {Object.entries(policyNames).map(([id,name])=><AdminField key={id} label={name}>
      <input type="number" name={id} defaultValue={config[id as keyof typeof policyNames]} min={1} required/>
    </AdminField>)}
    <AdminButton type="submit" tone="primary">Salvar política</AdminButton>
    {message&&<p role="alert">{message}</p>}
  </fieldset></form>;
}
