'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { AdminButton, AdminEmpty, AdminField, AdminInput, AdminNotice, AdminTable, AdminTitle } from './Primitives';
import { FinanceDate, field } from './FinanceForms';
import { biFilters, biReport, detailGroups, detailLabel, formatObservation, goalKeys, metricInfo, periods, regimes, sectionInfo, sectionNames,
  type BiFilters, type BiGoal, type BiObservation, type BiOptions, type BiReport, type BiSection } from '@/lib/admin/bi';
import { sourceLabels } from '@/lib/admin/crm';
import { localToday, simpleDate } from '@/lib/admin/treatment';

const endpoint='/api/admin/indicadores';
type Calendar=Pick<BiFilters,'period'|'anchor'|'from'|'to'>;
type Dimension=Pick<BiFilters,'regime'|'professional'|'center'|'origin'|'supplier'>;
type Screen='executive'|BiSection;
type Choice={id:string;label:string};
const choices=(labels:Record<string,string>)=>Object.entries(labels).map(([id,label])=>({id,label}));
const moneyTargets=['revenueGoal','resultGoal'];
const financialPairs=[['Meta de receita líquida','net','revenueGoal'],['Meta de resultado','result','resultGoal']] as const;
const observation=(value:number):BiObservation=>({state:'value',value:String(value)});
const displayRange=(from:string,to:string)=>simpleDate(from)+' a '+simpleDate(to);
const sourceMoment=(iso:string)=>new Intl.DateTimeFormat('pt-BR',{dateStyle:'short',timeStyle:'short',timeZone:'America/Sao_Paulo'}).format(new Date(iso));

async function send(payload:unknown,signal?:AbortSignal){
  const response=await fetch(endpoint,{method:'POST',signal,headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)});
  if(!response.ok){
    const body=await response.json();
    throw new Error(body.mensagem??'Consulta indisponível.');
  }
  return response;
}

async function report(filters:BiFilters,signal?:AbortSignal){
  const response=await send({action:'read',filters},signal);
  return biReport.parse(await response.json());
}

function useReports(sections:BiSection[],filters:Calendar,dimensions:Dimension,page:number,screen:Screen,revision:number){
  const queries=JSON.stringify(sections.map((section)=>({section,...filters,...dimensions,page,trend:screen!=='executive',summary:screen==='executive'})));
  const [result,setResult]=useState<{token:string;reports:BiReport[];errors:string[]}|null>(null);
  const key=queries+':'+revision;
  useEffect(()=>{
    const controller=new AbortController();
    const active:BiFilters[]=JSON.parse(queries);
    void Promise.allSettled(active.map((query)=>report(query,controller.signal))).then((settled)=>{
      if(controller.signal.aborted)return;
      setResult({token:key,
        reports:settled.flatMap((item)=>item.status==='fulfilled'?[item.value]:[]),
        errors:settled.flatMap((item,i)=>item.status==='rejected'?[sectionNames[active[i].section]+': '+(item.reason instanceof Error?item.reason.message:'Indisponível.')]:[]),
      });
    });
    return ()=>controller.abort();
  },[queries,key]);
  return result?.token===key?result:null;
}

function Picker({label,name,items,initial,empty,onChange}:{label:string;name:string;items:Choice[];initial:string;empty?:string;onChange?:(id:string)=>void}){
  return <AdminField label={label}><select aria-label={label} name={name} defaultValue={initial} required={!empty}
    onChange={(e)=>onChange?.(e.target.value)}>
    {empty&&<option value="">{empty}</option>}
    {items.map((item)=><option key={item.id} value={item.id}>{item.label}</option>)}
  </select></AdminField>;
}

function Filters({screen,calendar,dimension,options,apply,professional}:{screen:Screen;calendar:Calendar;dimension:Dimension;options:BiOptions;
  apply:(calendar:Calendar,dimensions:Dimension)=>void;professional:string|null}){
  const [kind,setKind]=useState(calendar.period);
  const staff=screen==='operations'||screen==='lab';
  function submit(e:FormEvent<HTMLFormElement>){
    e.preventDefault();
    const values=new FormData(e.currentTarget);
    apply(kind==='custom'?{period:kind,from:field(values,'from'),to:field(values,'to')}:{period:kind,anchor:field(values,'anchor')},{
      regime:(field(values,'regime')||undefined) as Dimension['regime'],professional:field(values,'professional')||undefined,
      center:field(values,'center')||undefined,supplier:field(values,'supplier')||undefined,origin:(field(values,'origin')||undefined) as Dimension['origin'],
    });
  }
  return <form className="adm-finance-form" onSubmit={submit}><fieldset>
    <Picker name="period" label="Período" items={choices(periods)} initial={kind} onChange={(id)=>setKind(id as Calendar['period'])}/>
    {kind==='custom'?<>
      <FinanceDate name="from" label="Data inicial" initial={calendar.from??localToday()}/>
      <FinanceDate name="to" label="Data final" initial={calendar.to??localToday()}/>
    </>:<FinanceDate name="anchor" label="Data de referência" initial={calendar.anchor??localToday()}/>}
    {screen==='financial'&&<>
      <Picker name="regime" label="Regime" items={choices(regimes)} initial={dimension.regime??'accrual'}/>
      <Picker name="center" label="Centro de custo" items={options.centers} initial={dimension.center??''} empty="Todos os centros"/>
    </>}
    {staff&&!professional&&options.professionals.length>0&&<Picker name="professional" label="Profissional" items={options.professionals}
      initial={dimension.professional??''} empty="Todos os profissionais"/>}
    {staff&&professional&&<p>Escopo profissional: {options.professionals.find((p)=>p.id===professional)?.label??'próprio'}</p>}
    {screen==='lab'&&options.suppliers.length>0&&<Picker name="supplier" label="Laboratório" items={options.suppliers}
      initial={dimension.supplier??''} empty="Todos os laboratórios"/>}
    {screen==='commercial'&&<Picker name="origin" label="Origem comercial" items={choices(sourceLabels)}
      initial={dimension.origin??''} empty="Todas as origens"/>}
    <AdminButton type="submit" tone="primary">Aplicar filtros</AdminButton>
  </fieldset></form>;
}

const alerts:Partial<Record<BiSection,Array<{key:string;label:string}>>>={
  financial:[{key:'unclassified',label:'Movimentos pendentes de classificação'},{key:'overdue',label:'Saldo a receber em atraso'}],
  operations:[{key:'noShow',label:'Faltas registradas no período'}],
  commercial:[{key:'lateFollowups',label:'Follow-ups comerciais vencidos'}],
  inventory:[{key:'critical',label:'Materiais no estoque mínimo ou abaixo dele'},{key:'expiredLots',label:'Lotes vencidos com saldo'}],
  lab:[{key:'labOverdue',label:'Ordens laboratoriais atrasadas'}],
};
function Alerts({reports}:{reports:BiReport[]}){
  const found=reports.flatMap((r)=>(alerts[r.section]??[]).filter((a)=>Number(r.metrics[a.key]?.value??0)>0)
    .map((a)=>({...a,value:formatObservation(a.key,r.metrics[a.key])})));
  if(!found.length)return null;
  return <section className="adm-card adm-bi-panel">
    <h2>Alertas internos</h2><ul>{found.map((a)=><li key={a.key}>{a.label} · <strong>{a.value}</strong></li>)}</ul>
  </section>;
}

function PanelSummary({data,open}:{data:BiReport;open?:(section:BiSection)=>void}){
  const info=sectionInfo[data.section];
  return <section className="adm-card adm-bi-panel">
    <div className="adm-bi-section-head"><div><h2>{sectionNames[data.section]}</h2><p>{info.source}</p></div>
      {open&&<AdminButton onClick={()=>open(data.section)}>Abrir análise {sectionNames[data.section].toLowerCase()}</AdminButton>}
    </div>
    <dl className="adm-bi-metrics">{info.primary.slice(0,4).map((key)=><div key={key}>
      <dt>{metricInfo[key].label}</dt><dd>{formatObservation(key,data.metrics[key])}</dd>
    </div>)}</dl>
  </section>;
}

function Trend({data}:{data:BiReport}){
  const info=sectionInfo[data.section];
  const compatible=Object.keys(data.metrics).filter((key)=>!['open','estimate','followups','lateFollowups',...moneyTargets].includes(key));
  const [metric,setMetric]=useState(info.primary[0]);
  const [selected,setSelected]=useState(0);
  const points=data.trend.map((p)=>({...p,amount:p.metrics[metric]?.value===null?null:Number(p.metrics[metric]?.value)}));
  const maximum=Math.max(1,...points.map((p)=>Number.isFinite(p.amount)?Math.abs(p.amount??0):0));
  const active=points[Math.min(selected,points.length-1)];
  if(!points.length)return null;
  return <section className="adm-card adm-bi-panel">
    <h2>Evolução histórica</h2>
    <p>Selecione um intervalo no gráfico para consultar o valor exato.</p>
    <Picker name="series" label="Indicador do gráfico" items={compatible.map((key)=>({id:key,label:metricInfo[key]?.label??key}))}
      initial={metric} onChange={(key)=>{setMetric(key);setSelected(0);}}/>
    <div className="adm-bi-chart" role="group" aria-label="Evolução do indicador">
      {points.map((point,index)=>{
        const title=formatObservation(metric,point.metrics[metric]);
        const width=Math.abs(point.amount??0)*50/maximum;
        const left=(point.amount??0)<0?50-width:50;
        return <button className="adm-bi-bar" key={point.from} type="button" aria-pressed={index===selected}
          aria-label={displayRange(point.from,point.to)+' · '+title} onClick={()=>setSelected(index)}>
          <span>{simpleDate(point.from)}</span><span className="adm-bi-track" aria-hidden="true">
            {point.amount!==null&&Number.isFinite(point.amount)&&<span data-negative={(point.amount??0)<0} style={{left:left+'%',width:Math.max(width,.5)+'%'}}/>}
          </span><span>{title}</span>
        </button>;
      })}
    </div>
    {active&&<p role="status">{displayRange(active.from,active.to)} · <strong>{formatObservation(metric,active.metrics[metric])}</strong></p>}
  </section>;
}

function MetricTable({data}:{data:BiReport}){
  const keys=Object.keys(data.metrics).filter((key)=>metricInfo[key]);
  return <section className="adm-card adm-bi-panel">
    <h2>Indicadores e critérios</h2>
    <p>Atual: {displayRange(data.from,data.to)} · Anterior: {displayRange(data.previousFrom,data.previousTo)}</p>
    <AdminTable caption="Indicadores e comparação" columns={['Indicador','Período atual','Período anterior','Critério']}
      rows={keys.map((key)=>({id:key,cells:[metricInfo[key].label,formatObservation(key,data.metrics[key]),
        formatObservation(key,data.previous[key]),metricInfo[key].rule]}))}/>
  </section>;
}

function DetailTable({data,page,turn}:{data:BiReport;page:number;turn:(page:number)=>void}){
  const rows=data.details.rows;
  const columns=sectionInfo[data.section].details.filter((key)=>rows.some((row)=>key in row.metrics));
  return <section className="adm-card adm-bi-panel">
    <h2>Detalhamento</h2>
    {rows.length>0?<AdminTable caption="Detalhamento agregado" columns={['Dimensão','Identificação',...columns.map((key)=>metricInfo[key].label)]}
      rows={rows.map((row)=>({id:row.group+':'+row.id,cells:[detailGroups[row.group]??row.group,detailLabel(row.group,row.label),
        ...columns.map((key)=>key in row.metrics?formatObservation(key,row.metrics[key]):'—')]}))}/>
      :<AdminEmpty title="Sem linhas neste recorte" description="Os dados aparecem quando existe uma dimensão atribuível no período."/>}
    {(page>0||data.details.more)&&<div className="adm-tools"><AdminButton disabled={page===0} onClick={()=>turn(page-1)}>Anterior</AdminButton>
      <span>Página {page+1}</span><AdminButton disabled={!data.details.more} onClick={()=>turn(page+1)}>Próxima</AdminButton></div>}
  </section>;
}

function GoalPanel({data,canEdit,save}:{data:BiReport;canEdit:boolean;save:(goal:BiGoal)=>Promise<boolean>}){
  const keys=goalKeys[data.section as keyof typeof goalKeys];
  const [saving,setSaving]=useState(false);
  const [pending,setPending]=useState<BiGoal|null>(null);
  if(!keys&&data.section!=='financial')return null;
  const monthly=data.goals.map(({month,key,target})=>{
    const end=new Date(Date.UTC(Number(month.slice(0,4)),Number(month.slice(5,7)),0)).toISOString().slice(0,10);
    const matching=month===data.from&&data.to===end?data.metrics[key]:
      data.trend.find((window)=>window.from===month&&window.to===end)?.metrics[key];
    return {id:month+key,cells:[simpleDate(month),metricInfo[key]?.label??key,formatObservation(key,observation(target)),formatObservation(key,matching)]};
  });
  async function persist(item:BiGoal){
    setPending(item);setSaving(true);
    try{if(await save(item))setPending(null);}
    finally{setSaving(false);}
  }
  function submit(e:FormEvent<HTMLFormElement>){
    e.preventDefault();
    if(data.section!=='operations'&&data.section!=='commercial'&&data.section!=='lab')return;
    const form=new FormData(e.currentTarget);
    const month=field(form,'month');
    void persist({section:data.section,key:field(form,'key') as BiGoal['key'],month:month+'-01',
      target:Number(field(form,'target')),reason:field(form,'reason'),command:crypto.randomUUID()});
  }
  return <section className="adm-card adm-bi-panel">
    <h2>Metas e realizado</h2>
    {data.section==='financial'?<AdminTable caption="Metas da Controladoria" columns={['Meta','Alvo','Realizado']}
      rows={financialPairs.map(([label,actual,target])=>({id:target,cells:[label,formatObservation(target,data.metrics[target]),
        formatObservation(actual,data.metrics[actual])]}))}/>
      :monthly.length>0?<AdminTable caption="Metas mensais" columns={['Mês','Indicador','Alvo','Realizado']}
        rows={monthly}/>:<p>Sem metas para meses completos neste recorte.</p>}
    {canEdit&&keys&&<details><summary>Registrar meta mensal</summary>
      <form className="adm-finance-form" onSubmit={submit}><fieldset disabled={saving||pending!==null}>
        <AdminField label="Mês da meta"><input type="month" name="month" required defaultValue={data.from.slice(0,7)}/></AdminField>
        <Picker name="key" label="Indicador da meta" items={keys.map((key)=>({id:key,label:metricInfo[key].label}))} initial={keys[0]}/>
        <AdminField label="Valor da meta"><input type="number" name="target" min={0} max={1_000_000} step={1} required/></AdminField>
        <AdminField label="Justificativa da meta"><AdminInput name="reason" minLength={3} maxLength={200} required/></AdminField>
        <AdminButton type="submit" tone="primary">Salvar meta</AdminButton>
      </fieldset></form>
      {pending&&<div className="adm-tools">
        <AdminButton disabled={saving} onClick={()=>void persist(pending)}>Repetir com a mesma referência</AdminButton>
        <AdminButton disabled={saving} onClick={()=>setPending(null)}>Voltar ao formulário</AdminButton>
      </div>}
    </details>}
  </section>;
}

export function BiDashboard({options,professional}:{options:BiOptions;professional:string|null}){
  const [screen,setScreen]=useState<Screen>('executive');
  const [calendar,setCalendar]=useState<Calendar>({period:'month',anchor:localToday()});
  const [dimensions,setDimensions]=useState<Dimension>({});
  const [page,setPage]=useState(0);
  const [revision,setRevision]=useState(0);
  const [notice,setNotice]=useState<{message:string;error?:boolean}|null>(null);
  const [exporting,setExporting]=useState(false);
  const current=useReports(screen==='executive'?options.sections:[screen],calendar,dimensions,page,screen,revision);
  const reports=current?.reports??[];
  const currentReport=reports[0];
  const title=screen==='executive'?'Painel executivo':sectionNames[screen];
  function switchScreen(next:Screen){setScreen(next);setDimensions({});setPage(0);setNotice(null);}
  function apply(newCalendar:Calendar,newDimensions:Dimension){
    const sample=biFilters.safeParse({section:screen==='executive'?options.sections[0]:screen,...newCalendar,...newDimensions});
    if(!sample.success||(newCalendar.period==='custom'&&newCalendar.from!>newCalendar.to!)){
      setNotice({message:'Confira o intervalo informado.',error:true});return;
    }
    setCalendar(newCalendar);setDimensions(newDimensions);setPage(0);setNotice(null);
  }
  async function save(goal:BiGoal){
    try{
      await send({action:'goal',goal});
      setNotice({message:'Meta registrada.'});setRevision((value)=>value+1);
      return true;
    }catch(error){setNotice({message:error instanceof Error?error.message:'Meta indisponível.',error:true});return false;}
  }
  async function download(format:'csv'|'pdf'){
    if(screen==='executive'||!currentReport||exporting)return;
    setExporting(true);
    try{
      const response=await send({action:'export',format,filters:{section:screen,...calendar,...dimensions,page,trend:false}});
      const url=URL.createObjectURL(await response.blob());
      const link=document.createElement('a');
      link.href=url;link.download='icon-bi-'+screen+'.'+format;
      link.click();
      window.setTimeout(()=>URL.revokeObjectURL(url),1000);
      setNotice({message:'Relatório gerado.'});
    }catch(error){setNotice({message:error instanceof Error?error.message:'Exportação indisponível.',error:true});}
    finally{setExporting(false);}
  }

  return <div className="adm-bi">
    <AdminTitle category="ICON Business Intelligence" title={title}
      description={screen==='executive'?'Indicadores consolidados das áreas às quais você tem acesso.':sectionInfo[screen].source}/>
    {options.sections.length===0?<AdminEmpty title="Sem fontes autorizadas" description="O acesso a cada análise depende da permissão correspondente no módulo de origem."/>:<>
      <nav className="adm-tools adm-bi-tabs" aria-label="Análises do ICON BI">
        <AdminButton aria-pressed={screen==='executive'} onClick={()=>switchScreen('executive')}>Executivo</AdminButton>
        {options.sections.map((section)=><AdminButton key={section} aria-pressed={screen===section} onClick={()=>switchScreen(section)}>{sectionNames[section]}</AdminButton>)}
      </nav>
      <section className="adm-card adm-bi-panel">
        <h2>Recorte da análise</h2>
        <Filters key={screen} calendar={calendar} dimension={dimensions} screen={screen} options={options} professional={professional} apply={apply}/>
        {currentReport&&<p>Dados consultados em {sourceMoment(currentReport.updated)} · {displayRange(currentReport.from,currentReport.to)}
          {screen==='executive'&&options.sections.includes('financial')?' · Financeiro por competência':''}</p>}
        {screen!=='executive'&&options.exportable.includes(screen)&&<div className="adm-tools adm-bi-tabs">
          <AdminButton disabled={!currentReport||exporting} onClick={()=>void download('csv')}>Exportar CSV</AdminButton>
          <AdminButton disabled={!currentReport||exporting} onClick={()=>void download('pdf')}>Exportar PDF fictício</AdminButton>
        </div>}
      </section>
      {notice&&<AdminNotice kind={notice.error?'error':'success'}>{notice.message}</AdminNotice>}
      {!current&&<p role="status">Consultando indicadores…</p>}
      {current?.errors.map((error)=><AdminNotice key={error} kind="error">{error}</AdminNotice>)}
      <Alerts reports={reports}/>
      {screen==='executive'?<div className="adm-bi-overview">{reports.map((item)=><PanelSummary key={item.section} data={item} open={switchScreen}/>)}</div>
        :currentReport&&<>
          <PanelSummary data={currentReport}/>
          <GoalPanel key={screen} data={currentReport} canEdit={options.goals} save={save}/>
          <Trend key={screen} data={currentReport}/>
          <MetricTable data={currentReport}/>
          <DetailTable data={currentReport} page={page} turn={setPage}/>
        </>}
    </>}
  </div>;
}
