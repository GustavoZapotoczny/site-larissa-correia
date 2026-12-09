'use client';

import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { AdminButton, AdminEmpty, AdminField, AdminInput, AdminNotice, AdminTable, AdminTitle, MetricGrid } from './Primitives';
import { FinanceDate, field } from './FinanceForms';
import { parseControllerStatement } from '@/lib/admin/controller-statement';
import { buckets, controllerResults, statementLabels, writeGrant, type ControllerCommand, type ControllerQuery, type ControllerResult, type StatementRow } from '@/lib/admin/controller';
import { permits, type AdminProfile } from '@/lib/admin/permissions';
import { localToday, money, readMoney, simpleDate } from '@/lib/admin/treatment';

const endpoint='/api/admin/controladoria';
const storageKey='icon-controller-operation';
const titles={ overview:'Controladoria', dre:'DRE gerencial', bank:'Conciliação bancária' };
const descriptions={
  overview:'Classifique títulos, reconheça a competência e acompanhe o fechamento mensal.',
  dre:'Demonstrativo fictício, sem validade contábil oficial.',
  bank:'Confira extratos fictícios e vincule os movimentos do financeiro.',
};
type Screen=keyof typeof titles;
type Options=ControllerResult<'options'>;
type Run=(command:ControllerCommand)=>Promise<boolean>;

async function send(payload:unknown) {
  return fetch(endpoint,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)});
}

async function fetchResult<K extends ControllerQuery['op']>(query:ControllerQuery & {op:K}):Promise<ControllerResult<K>> {
  const response=await send({action:'read',query});
  const body=await response.json();
  if (!response.ok) throw new Error(body.mensagem ?? 'Consulta indisponível.');
  return controllerResults[query.op].parse(body) as ControllerResult<K>;
}

function Form({children,label,disabled,action}:{children:ReactNode;label:string;disabled?:boolean;action:(data:FormData)=>void}) {
  function submit(event:FormEvent<HTMLFormElement>) {
    event.preventDefault();
    action(new FormData(event.currentTarget));
  }
  return <form className="adm-finance-form" onSubmit={submit}>
    <fieldset disabled={disabled}>{children}<AdminButton type="submit" tone="primary">{label}</AdminButton></fieldset>
  </form>;
}
const cashInput=(data:FormData,name:string)=>{
  const value=field(data,name);
  return value.startsWith('-') ? -readMoney(value.slice(1)) : readMoney(value);
};
const items=(options:Options,kind:'account'|'center')=>options.dimensions.filter((item)=>item.kind===kind);
const errorText=(error:unknown)=>error instanceof Error ? error.message : 'Operação indisponível.';
const percent=(value:number|null)=>value===null ? '—' : value.toLocaleString('pt-BR',{maximumFractionDigits:2})+'%';

function Picker({name,label,options,optional=false,initial}:{name:string;label:string;options:{id:string;name:string}[];optional?:boolean;initial?:string}) {
  return <AdminField label={label}><select aria-label={label} name={name} defaultValue={initial??''} required={!optional}>
    <option value="">{optional?'Todos':'Selecione'}</option>
    {options.map((item)=><option value={item.id} key={item.id}>{item.name}</option>)}
  </select></AdminField>;
}

function DateRange({from,to}:{from?:string;to?:string}) {
  return <><FinanceDate name="from" label="De" initial={from??''} optional/>
    <FinanceDate name="to" label="Até" initial={to??''} optional/></>;
}
function Reason({optional=false}:{optional?:boolean}) {
  return <AdminField label={optional?'Justificativa de divergência':'Justificativa'}><AdminInput name="reason" minLength={2} maxLength={500} required={!optional}/></AdminField>;
}
function Month({value}:{value:string}) {
  return <AdminField label="Mês"><input type="month" name="month" defaultValue={value.slice(0,7)} required/></AdminField>;
}

export function ControllerWorkspace({ screen,profile,options,initialReport,initialMonth }:{
  screen:Screen;profile:AdminProfile;options:Options;initialReport:ControllerResult<'report'>|null;initialMonth:ControllerResult<'month'>|null;
}) {
  const [message,setMessage]=useState<{text:string;error?:boolean}|null>(null);
  const [pending,setPending]=useState<{key:string;command?:ControllerCommand}|null>(null);
  const [busy,setBusy]=useState(false);
  const [revision,setRevision]=useState(0);
  const [currentOptions,setOptions]=useState(options);
  const locked=useRef(false);
  const show=(text:string,error=false)=>setMessage({text,error});
  useEffect(()=>{
    const key=sessionStorage.getItem(storageKey);
    if (key) setPending({key});
  },[]);
  function clearPending() {
    sessionStorage.removeItem(storageKey);
    setPending(null);
  }
  async function complete() {
    clearPending();
    setRevision((old)=>old+1);
    show('Operação confirmada.');
    try { setOptions(await fetchResult({op:'options'})); }
    catch { show('Operação confirmada. Atualize a consulta para ver os cadastros.'); }
  }
  async function run(command:ControllerCommand,key=crypto.randomUUID()) {
    if (locked.current) return false;
    locked.current=true;
    setBusy(true);
    setPending({key,command});
    try {
      sessionStorage.setItem(storageKey,key);
      const response=await send({action:'write',key,command});
      const body=await response.json();
      if (!response.ok) {
        if (response.status<500) clearPending();
        throw new Error(body.mensagem??'Operação indisponível.');
      }
      await complete();
      return true;
    } catch(error) {show(errorText(error),true);return false;}
    finally {locked.current=false;setBusy(false);}
  }
  async function recover() {
    if (!pending || locked.current) return;
    locked.current=true;setBusy(true);
    try {
      if (await fetchResult({op:'recover',id:pending.key})) await complete();
      else show('A referência ainda não tem confirmação. Confira os registros antes de retomar.');
    } catch(error) {show(errorText(error),true);}
    finally {locked.current=false;setBusy(false);}
  }
  const disabled=busy||Boolean(pending);
  return <div className="adm-finance adm-controller">
    <AdminTitle title={titles[screen]} category="ICON · Controladoria" description={descriptions[screen]}/>
    {message && <AdminNotice kind={message.error?'error':'success'}>{message.text}</AdminNotice>}
    {pending && <section className="adm-card adm-finance-panel"><h2>Operação pendente</h2><p>Referência {pending.key}</p>
      <div className="adm-tools">
        <AdminButton disabled={busy} onClick={()=>void recover()}>Consultar confirmação</AdminButton>
        {pending.command && <AdminButton disabled={busy} onClick={()=>pending.command&&void run(pending.command,pending.key)}>Repetir com a mesma referência</AdminButton>}
        <AdminButton disabled={busy} onClick={()=>{
          if (window.confirm('Confira o histórico antes de iniciar outra operação. Deseja voltar à consulta?')) {clearPending();setRevision((old)=>old+1);}
        }}>Voltar à consulta</AdminButton>
      </div></section>}
    {screen==='dre' && <Dre initial={initialReport} options={currentOptions} canExport={permits(profile,'controller.export')} show={show}/>}
    {screen==='bank' && <Bank options={currentOptions} run={run} canEdit={permits(profile,'controller.reconcile')} disabled={disabled} revision={revision} show={show}/>}
    {screen==='overview' && <Overview options={currentOptions} initial={initialMonth} run={run} profile={profile} disabled={disabled} revision={revision} show={show}/>}
  </div>;
}

type Show=(message:string,error?:boolean)=>void;

function Dre({initial,options,canExport,show}:{initial:ControllerResult<'report'>|null;options:Options;canExport:boolean;show:Show}) {
  const [report,setReport]=useState(initial);
  const [query,setQuery]=useState<Extract<ControllerQuery,{op:'report'|'export'}>>({op:'report',regime:'cash'});
  const [loading,setLoading]=useState(false);
  const [range,setRange]=useState('month');
  async function load(data:FormData) {
    setLoading(true);
    const choice=field(data,'range');
    const month=field(data,'month')||localToday().slice(0,7);
    const year=field(data,'year')||localToday().slice(0,4);
    const next={
      op:'report' as const,regime:field(data,'regime')==='accrual'?'accrual' as const:'cash' as const,
      center:field(data,'center')||undefined,
      ...(choice==='annual'?{from:year+'-01-01',to:year+'-12-31'}:
        choice==='custom'?{from:field(data,'from'),to:field(data,'to')}:{date:month+'-01'}),
    };
    try {setReport(await fetchResult(next));setQuery(next);}
    catch(error) {show(errorText(error),true);}
    finally {setLoading(false);}
  }
  async function download(format:'csv'|'pdf') {
    setLoading(true);
    try {
      const response=await send({action:'export',format,query:{...query,op:'export'}});
      if (!response.ok) throw new Error((await response.json()).mensagem);
      const url=URL.createObjectURL(await response.blob());
      const link=document.createElement('a');
      link.href=url;link.download='icon-dre.'+format;link.click();
      setTimeout(()=>URL.revokeObjectURL(url),1000);
    } catch(error) {show(errorText(error),true);}
    finally {setLoading(false);}
  }
  return <>
    <section className="adm-card adm-finance-panel">
      <Form label="Consultar DRE" disabled={loading} action={(data)=>void load(data)}>
        <AdminField label="Regime"><select aria-label="Regime" name="regime"><option value="cash">Caixa</option><option value="accrual">Competência</option></select></AdminField>
        <AdminField label="Período"><select aria-label="Período" name="range" value={range} onChange={(event)=>setRange(event.target.value)}>
          <option value="month">Mensal</option><option value="annual">Anual</option><option value="custom">Personalizado</option></select></AdminField>
        {range==='month' && <Month value={localToday()}/>}
        {range==='annual' && <AdminField label="Ano"><input name="year" type="number" min={1900} max={9999} defaultValue={localToday().slice(0,4)} required/></AdminField>}
        {range==='custom' && <><FinanceDate name="from" label="De"/><FinanceDate name="to" label="Até"/></>}
        <Picker name="center" label="Centro de custo" options={items(options,'center')} optional/>
      </Form>
      {canExport && report && <div className="adm-tools"><AdminButton disabled={loading} onClick={()=>void download('csv')}>Exportar CSV</AdminButton>
        <AdminButton disabled={loading} onClick={()=>void download('pdf')}>Exportar PDF</AdminButton></div>}
    </section>
    {report ? <>
      <h2>{report.regime==='cash'?'Caixa':'Competência'} · {simpleDate(report.from)} a {simpleDate(report.to)}</h2>
      <MetricGrid values={[
        {label:'Receita líquida',value:money(report.net)},{label:'Resultado gerencial',value:money(report.result)},
        {label:'Margem bruta',value:percent(report.gross_margin)},{label:'Margem operacional',value:percent(report.operating_margin)},
        {label:'Margem gerencial',value:percent(report.margin)},{label:'Títulos sem reconhecimento de competência',value:report.without_competence},
      ]}/>
      <AdminTable caption="Linhas da DRE" columns={['Linha','Valor']} rows={Object.entries(statementLabels).map(([key,label])=>({
        id:key,cells:[label,money(report[key as keyof typeof statementLabels])],
      }))}/>
      {report.unclassified_count>0 && <AdminNotice>{report.unclassified_count} movimentos sem classificação ficaram fora do resultado.</AdminNotice>}
      <h2>Metas mensais e realizado no período</h2>
      {report.center && <p>As metas mensais correspondem à operação consolidada.</p>}
      <AdminTable caption="Metas e realizado" columns={['Mês','Meta de receita','Receita realizada','Diferença','Meta de resultado','Resultado realizado','Diferença']}
        rows={report.monthly.map(({month,goal,actual})=>({id:month,cells:[
          month.slice(0,7),goal?money(goal.revenue):'—',money(actual.net),goal?money(actual.net-goal.revenue):'—',
          goal?money(goal.result):'—',money(actual.result),goal?money(actual.result-goal.result):'—',
        ]}))}/>
    </> : <AdminEmpty title="Consulta indisponível" description="Selecione um período para consultar a DRE."/>}
  </>;
}

function Bank({options,run,canEdit,disabled,revision,show}:{
  options:Options;run:Run;canEdit:boolean;disabled:boolean;revision:number;show:Show;
}) {
  type Filter=Extract<ControllerQuery,{op:'bank'}>;
  const [filters,setFilters]=useState<Filter|null>(null);
  const [data,setData]=useState<ControllerResult<'bank'>|null>(null);
  const [localBusy,setLocalBusy]=useState(false);
  const [preview,setPreview]=useState<StatementRow[]>([]);
  const [statements,setStatements]=useState<string[]>([]);
  const [movements,setMovements]=useState<string[]>([]);
  const [undo,setUndo]=useState<string|null>(null);
  const busy=disabled||localBusy;
  const refresh=useRef<(query:Filter)=>Promise<void>>(async()=>{});
  refresh.current=async(query)=>{
    setLocalBusy(true);
    try {setData(await fetchResult(query));}
    catch(error){setData(null);show(errorText(error),true);}
    finally{setLocalBusy(false);}
  };
  useEffect(()=>{
    if (filters) {setStatements([]);setMovements([]);void refresh.current(filters);}
  },[filters,revision]);
  const total=(rows:{id:string;amount:number}[],selected:string[])=>rows.filter((row)=>selected.includes(row.id)).reduce((sum,row)=>sum+row.amount,0);
  const toggle=(selection:string[],id:string)=>selection.includes(id)?selection.filter((item)=>item!==id):[...selection,id];
  const statementTotal=total(data?.statements??[],statements),internalTotal=total(data?.movements??[],movements);

  return <>
    <section className="adm-card adm-finance-panel">
      <Form label="Consultar conta" disabled={busy} action={(form)=>{
        setPreview([]);setUndo(null);
        setFilters({op:'bank',account:field(form,'account'),from:field(form,'from')||undefined,to:field(form,'to')||undefined,
          date:(field(form,'month')||localToday().slice(0,7))+'-01'});
      }}>
        <Picker name="account" label="Conta bancária" options={options.banks} initial={filters?.account}/>
        <Month value={filters?.date??localToday()}/><DateRange from={filters?.from} to={filters?.to}/>
      </Form>
    </section>
    {filters&&canEdit && <details className="adm-card adm-finance-panel"><summary>Importar extrato fictício</summary>
      <p>CSV com data ISO, valor decimal e referência única. OFX com data de lançamento, valor e FITID.</p>
      <AdminField label="Extrato CSV ou OFX"><input type="file" accept=".csv,.ofx" disabled={busy} onChange={(event)=>{
        const file=event.target.files?.[0];setPreview([]);
        if (!file) return;
        if (file.size>150000) {show('Use arquivos de até 150 KB.',true);return;}
        void file.text().then((content)=>setPreview(parseControllerStatement(content,/\.ofx$/i.test(file.name)?'ofx':'csv')))
          .catch((error)=>show(errorText(error),true));
      }}/></AdminField>
      {preview.length>0 && <>
        <p>{preview.length} transações · Total {money(preview.reduce((sum,row)=>sum+row.amount,0))}</p>
        <AdminTable caption="Prévia do extrato" columns={['Data','Referência','Valor']} rows={preview.map((row)=>({
          id:row.reference,cells:[simpleDate(row.date),row.reference,money(row.amount)],
        }))}/>
        <AdminButton disabled={busy} onClick={()=>void run({op:'import',account:filters.account,rows:preview}).then((ok)=>{if(ok)setPreview([]);})}>Confirmar importação</AdminButton>
      </>}
    </details>}
    {filters&&data && <>
      <div className="adm-split">
        <AdminTable caption="Extrato pendente" columns={['Data','Referência','Valor','Correspondência']} rows={data.statements.map((row)=>({
          id:row.id,cells:[simpleDate(row.booked_on),row.reference,money(row.amount),
            <div key={row.id}>{canEdit&&<label><input type="checkbox" checked={statements.includes(row.id)} disabled={busy}
              onChange={()=>setStatements(toggle(statements,row.id))}/> Selecionar</label>}
              {canEdit&&row.suggested&&<AdminButton disabled={busy} onClick={()=>{
                setStatements([...new Set([...statements,row.id])]);setMovements([...new Set([...movements,row.suggested!])]);
              }}>Usar sugestão</AdminButton>}</div>],
        }))}/>
        <AdminTable caption="Movimentos internos pendentes" columns={['Data','Operação','Valor','Correspondência']}
          rows={data.movements.map((row)=>({id:row.id,cells:[simpleDate(row.effective_on),
            ({settle:'Liquidação',post:'Baixa',reverse:'Estorno',transfer:'Transferência'} as Record<string,string>)[row.kind]??row.kind,money(row.amount),
            canEdit?<label key={row.id}><input type="checkbox" checked={movements.includes(row.id)} disabled={busy}
              onChange={()=>setMovements(toggle(movements,row.id))}/> Selecionar</label>:'—']}))}/>
      </div>
      {canEdit&&statements.length>0&&movements.length>0 && <section className="adm-card adm-finance-panel">
        <h2>Confirmar correspondência</h2>
        <p>Extrato {money(statementTotal)} · Interno {money(internalTotal)} · Divergência {money(statementTotal-internalTotal)}</p>
        <Form label="Conciliar seleção" disabled={busy} action={(form)=>void run({op:'match',account:filters.account,
          statements,movements,reason:field(form,'reason')||undefined})}><Reason optional={statementTotal===internalTotal}/></Form>
      </section>}
      <section className="adm-card adm-finance-panel"><h2>Histórico de conciliação</h2>
        <AdminTable caption="Histórico de conciliação" columns={['Referência','Data','Extrato','Interno','Divergência','Justificativa','Situação']}
          rows={data.history.map((row)=>({id:row.id,cells:[row.id,simpleDate(row.created_at.slice(0,10)),money(row.statement_total),
            money(row.internal_total),money(row.difference),row.undone_at?row.undo_reason:row.reason,
            row.undone_at?'Desconciliado':canEdit?<AdminButton key={row.id} disabled={busy} onClick={()=>setUndo(row.id)}>Desconciliar</AdminButton>:'Conciliado']}))}/>
        {undo&&canEdit&&<Form label="Confirmar desconciliação" disabled={busy} action={(form)=>void run({op:'unmatch',id:undo,reason:field(form,'reason')}).then((ok)=>{if(ok)setUndo(null);})}><Reason/></Form>}
      </section>
      {((filters.page??0)>0 || Math.max(data.statements.length,data.movements.length,data.history.length)===50) && <div className="adm-tools">
        <AdminButton disabled={busy||!filters.page} onClick={()=>setFilters({...filters,page:(filters.page??0)-1})}>Anterior</AdminButton>
        <AdminButton disabled={busy||Math.max(data.statements.length,data.movements.length,data.history.length)<50}
          onClick={()=>setFilters({...filters,page:(filters.page??0)+1})}>Próxima</AdminButton>
      </div>}
    </>}
  </>;
}

function Overview({options,initial,run,profile,disabled,revision,show}:{
  options:Options;initial:ControllerResult<'month'>|null;run:Run;profile:AdminProfile;disabled:boolean;revision:number;show:Show;
}) {
  const [month,setMonth]=useState(initial?.month??localToday().slice(0,7)+'-01');
  const [summary,setSummary]=useState(initial);
  const [titleRows,setTitleRows]=useState<ControllerResult<'titles'>>([]);
  const [history,setHistory]=useState<ControllerResult<'history'>|null>(null);
  const [selected,setSelected]=useState<string|null>(null);
  const [page,setPage]=useState(0);
  const [pendingOnly,setPendingOnly]=useState(false);
  const [dimensionKind,setDimensionKind]=useState<'account'|'center'>('account');
  const [loading,setLoading]=useState(false);
  const can=(op:keyof typeof writeGrant)=>permits(profile,writeGrant[op]);
  const busy=loading||disabled;
  const reload=useRef<(date:string,page:number,pending:boolean)=>Promise<void>>(async()=>{});
  reload.current=async(date,page,pending)=>{
    setLoading(true);
    try {
      const [m,rows]=await Promise.all([fetchResult({op:'month',date}),fetchResult({op:'titles',date,page,pending})]);
      setSummary(m);setTitleRows(rows);
      if (selected) setHistory(await fetchResult({op:'history',id:selected}));
    } catch(error){show(errorText(error),true);}
    finally{setLoading(false);}
  };
  useEffect(()=>{void reload.current(month,page,pendingOnly);},[month,page,pendingOnly,revision]);
  const selectedTitle=titleRows.find((item)=>item.id===selected);
  const activeAccount=items(options,'account').filter((item)=>item.active);
  const centers=items(options,'center').filter((item)=>item.active);
  const dimensionName=(id:string|null)=>options.dimensions.find((item)=>item.id===id)?.name??'Sem classificação';

  return <>
    <section className="adm-card adm-finance-panel">
      <Form label="Consultar mês" disabled={busy} action={(form)=>{
        setSelected(null);setHistory(null);setPage(0);setMonth(field(form,'month')+'-01');
      }}><Month value={month}/></Form>
      {summary&&<><h2>{summary.closed?'Período fechado':'Período aberto'}</h2>
        <p>{summary.unclassified} movimentos de caixa sem classificação.</p>
        <AdminTable caption="Conferência bancária do mês" columns={['Conta','Saldo interno','Saldo informado','Diferença','Extrato pendente','Interno pendente']}
          rows={summary.banks.map((row)=>({id:row.id,cells:[row.name,money(row.internal),row.statement===null?'Pendente':money(row.statement),
            row.statement===null?'—':money(row.statement-row.internal),row.statement_pending,row.cash_pending]}))}/>
        {!summary.closed&&can('balance')&&<details><summary>Informar saldo final do extrato</summary>
          <Form label="Registrar saldo do extrato" disabled={busy} action={(form)=>void run({op:'balance',date:month,
            account:field(form,'account'),amount:cashInput(form,'amount'),reason:field(form,'reason')})}>
            <Picker name="account" label="Conta do extrato" options={options.banks}/>
            <AdminField label="Saldo final (R$)"><AdminInput format="money" name="amount" pattern="-?[0-9]+(,[0-9]{1,2})?" required/></AdminField><Reason/>
          </Form></details>}
        {((summary.closed&&can('reopen'))||(!summary.closed&&can('close'))) && <details>
          <summary>{summary.closed?'Reabrir o período':'Fechar o período'}</summary>
          <Form label={summary.closed?'Confirmar reabertura':'Confirmar fechamento'} disabled={busy}
            action={(form)=>void run({op:summary.closed?'reopen':'close',date:month,reason:field(form,'reason')})}><Reason/></Form>
        </details>}
        {summary.history.length>0&&<AdminTable caption="Histórico de fechamento" columns={['Data','Estado','Responsável','Justificativa']}
          rows={summary.history.map((row,index)=>({id:row.created_at+index,cells:[simpleDate(row.created_at.slice(0,10)),row.closed?'Fechado':'Reaberto',row.actor,row.reason]}))}/>}
      </>}
    </section>

    <section className="adm-card adm-finance-panel"><h2>Metas mensais</h2>
      {summary?.goals[0]&&<MetricGrid values={[{label:'Meta de receita líquida',value:money(summary.goals[0].revenue)},
        {label:'Meta de resultado gerencial',value:money(summary.goals[0].result)}]}/>}
      {can('goal')&&!summary?.closed&&<Form label="Registrar metas" disabled={busy} action={(form)=>void run({
        op:'goal',date:month,revenue:cashInput(form,'revenue'),result:cashInput(form,'result'),reason:field(form,'reason'),
      })}>
        <AdminField label="Meta de receita líquida (R$)"><AdminInput name="revenue" format="money" required/></AdminField>
        <AdminField label="Meta de resultado (R$)"><AdminInput name="result" format="money" pattern="-?[0-9]+(,[0-9]{1,2})?" required/></AdminField><Reason/>
      </Form>}
      {summary&&summary.goals.length>0&&<AdminTable caption="Histórico de metas" columns={['Receita','Resultado','Responsável','Justificativa']}
        rows={summary.goals.map((row,index)=>({id:row.created_at+index,cells:[money(row.revenue),money(row.result),row.actor,row.reason]}))}/>}
    </section>

    <details className="adm-card adm-finance-panel"><summary>Plano de contas e centros de custo</summary>
      {can('dimension')&&<Form label="Cadastrar classificação" disabled={busy} action={(form)=>void run({op:'dimension',
        kind:dimensionKind,code:field(form,'code'),name:field(form,'name'),bucket:dimensionKind==='account'?field(form,'bucket') as keyof typeof buckets:undefined,
        reason:field(form,'reason')})}>
        <AdminField label="Tipo"><select name="kind" aria-label="Tipo" value={dimensionKind} onChange={(event)=>setDimensionKind(event.target.value==='center'?'center':'account')}>
          <option value="account">Conta gerencial</option><option value="center">Centro de custo</option></select></AdminField>
        <AdminField label="Código"><AdminInput name="code" maxLength={24} required/></AdminField>
        <AdminField label="Nome"><AdminInput name="name" maxLength={100} required/></AdminField>
        {dimensionKind==='account'&&<AdminField label="Grupo da DRE"><select aria-label="Grupo da DRE" name="bucket">
          {Object.entries(buckets).map(([key,label])=><option key={key} value={key}>{label}</option>)}</select></AdminField>}
        <Reason/>
      </Form>}
      <AdminTable caption="Plano de contas e centros de custo" columns={['Código','Nome','Grupo','Situação','Ações']}
        rows={options.dimensions.map((item)=>({id:item.id,cells:[item.code,item.name,item.bucket?buckets[item.bucket]:'Centro de custo',
          item.active?'Ativo':'Inativo',can('dimension')?<details key={item.id}><summary>{item.active?'Inativar':'Reativar'}</summary>
            <Form label="Confirmar situação" disabled={busy} action={(form)=>void run({op:'dimension',id:item.id,active:!item.active,reason:field(form,'reason')})}><Reason/></Form>
          </details>:'—']}))}/>
    </details>

    <section className="adm-card adm-finance-panel"><h2>Títulos financeiros</h2>
      <label><input type="checkbox" checked={pendingOnly} onChange={(event)=>{setPendingOnly(event.target.checked);setPage(0);}}/> Somente pendências de classificação ou competência</label>
      <AdminTable caption="Títulos para classificação" columns={['Título','Referência de competência','Valor','Conta','Centro de custo','Competência reconhecida','Ações']}
        rows={titleRows.map((item)=>({id:item.id,cells:[item.description,simpleDate(item.competency),money(item.total),
          dimensionName(item.account_id),dimensionName(item.center_id),item.recognized_on?simpleDate(item.recognized_on):'Pendente',
          <AdminButton key={item.id} disabled={busy} onClick={()=>{
            setSelected(item.id);setHistory(null);
            void fetchResult({op:'history',id:item.id}).then(setHistory).catch((error)=>show(errorText(error),true));
          }}>Detalhes</AdminButton>]}))}/>
      {(page>0||titleRows.length===25)&&<div className="adm-tools">
        <AdminButton disabled={busy||page===0} onClick={()=>{setSelected(null);setPage(page-1);}}>Anterior</AdminButton>
        <AdminButton disabled={busy||titleRows.length<25} onClick={()=>{setSelected(null);setPage(page+1);}}>Próxima</AdminButton>
      </div>}
      {selectedTitle&&<section key={selectedTitle.id}><h3>{selectedTitle.description} · {money(selectedTitle.total)}</h3>
        <p>A competência exige confirmação da prestação do serviço ou da incorrência da despesa.</p>
        {can('classify')&&<Form label="Classificar título" disabled={busy} action={(form)=>void run({op:'classify',id:selectedTitle.id,
          account:field(form,'account'),center:field(form,'center'),reason:field(form,'reason')})}>
          <Picker name="account" label="Conta gerencial" options={activeAccount.filter((item)=>selectedTitle.kind==='receivable'
            ? item.bucket==='revenue'||item.bucket==='other' : item.bucket!=='revenue')}/>
          <Picker name="center" label="Centro de custo" options={centers}/><Reason/>
        </Form>}
        {can('recognize')&&<Form label={selectedTitle.recognition?'Estornar reconhecimento':'Reconhecer competência'} disabled={busy}
          action={(form)=>void run({op:selectedTitle.recognition?'recognize-reverse':'recognize',id:selectedTitle.recognition??selectedTitle.id,
            date:field(form,'date'),reason:field(form,'reason')})}>
          <FinanceDate label="Data do reconhecimento" initial={selectedTitle.recognized_on?localToday():selectedTitle.competency}/><Reason/>
        </Form>}
        {history&&<><AdminTable caption="Histórico de classificação" columns={['Conta','Centro','Responsável','Justificativa']}
          rows={history.classifications.map((item,index)=>({id:item.created_at+index,cells:[
            dimensionName(item.account_id),dimensionName(item.center_id),item.actor,item.reason,
          ]}))}/><AdminTable caption="Histórico de competência" columns={['Data','Operação','Responsável','Justificativa']}
          rows={history.recognitions.map((item)=>({id:item.id,cells:[simpleDate(item.effective_on),item.reversed_id?'Estorno':'Reconhecimento',item.actor,item.reason]}))}/></>}
      </section>}
    </section>
  </>;
}
