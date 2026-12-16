'use client';

import { adminAction } from '@/lib/admin/client-session';
import Link from 'next/link';

import { useEffect, useRef, useState, type FormEvent } from 'react';
import { AdminButton, AdminEmpty, AdminField, AdminInput, AdminNotice, AdminTable, AdminTitle, MetricGrid, PanelHeading } from './Primitives';
import {
  CashCommandForm, CatalogSelect, ConvertForm, FinanceCatalogForm, FinanceDate, FinancialAction, PayableForm, PostingForm, field,
} from './FinanceForms';
import { financeResults, financeStatus, financeWriteGrant, initialFinanceQuery, type FinanceCommand, type FinanceQuery, type FinanceResult, type FinanceSection } from '@/lib/admin/finance';
import { permits, type AdminProfile } from '@/lib/admin/permissions';
import { localToday, money, simpleDate } from '@/lib/admin/treatment';

const sections = {
  receivable: ['Contas a receber', 'Converta orçamentos aceitos e acompanhe as parcelas dos pacientes.'],
  payable: ['Contas a pagar', 'Acompanhe compromissos, parcelas e pagamentos de fornecedores.'],
  cards: ['Baixa de cartão', 'Confira a previsão e a liquidação líquida pela operadora.'],
  cash: ['Fluxo de caixa', 'Acompanhe movimentos efetivos e compromissos previstos.'],
  catalog: ['Cadastros financeiros', 'Gerencie fornecedores, contas financeiras, categorias e formas de pagamento.'],
};
const catalogLabels = { supplier:'Fornecedores', account:'Contas financeiras', category:'Categorias', method:'Formas de pagamento' };
const historyLabels = {
  post: 'Baixa', reverse: 'Estorno', settle: 'Liquidação', cancel: 'Cancelamento',
  adjust: 'Ajuste', opening: 'Saldo inicial', transfer: 'Transferência interna',
};
function titleStatus(status: keyof typeof financeStatus, receivable: boolean) {
  if (status === 'paid') return receivable ? 'Recebido' : 'Pago';
  return financeStatus[status];
}

function cardStatus(status: keyof typeof financeStatus) {
  if (status === 'paid') return 'Liquidado';
  if (status === 'cancelled') return 'Estornado';
  return financeStatus[status];
}

type MainQuery = Extract<FinanceQuery, { op: 'titles' | 'cards' | 'cash' }>;
type MainResult = FinanceResult<MainQuery['op']>;
type Pending = { key: string; command?: FinanceCommand };

async function request(payload: { action: 'read'; query: FinanceQuery } | { action: 'write'; key: string; command: FinanceCommand }) {
  const response = await adminAction('/api/admin/financeiro',payload);
  return { status: response.status, body: await response.json() };
}

async function readFinance<K extends keyof typeof financeResults>(query: FinanceQuery & { op: K }): Promise<FinanceResult<K>> {
  const { status, body } = await request({ action: 'read', query });
  if (status !== 200) throw new Error(body.mensagem ?? 'Não foi possível carregar os registros.');
  const parsed = financeResults[query.op].safeParse(body);
  if (!parsed.success) throw new Error('Resposta financeira indisponível.');
  return parsed.data as FinanceResult<K>;
}

export function FinanceWorkspace({ section, profile, initial, initialItems, budgetSearch, initialBudgets, initialOverview, subject, initialPayable, supplier }: {
  section: FinanceSection; profile: AdminProfile; initial: MainResult | null; initialItems: FinanceResult<'options'>;
  budgetSearch: string; initialBudgets: FinanceResult<'budgets'> | null;
  initialOverview:FinanceResult<'overview'>|null;subject?:string;initialPayable?:boolean;supplier?:string;
}) {
  const [query, setQuery] = useState<MainQuery>(() => {
    const query=initialFinanceQuery(section === 'catalog' ? 'payable' : section);
    return query.op==='titles'?{...query,subject,supplier}:query;
  });
  const [results, setResults] = useState(initial);
  const [items, setItems] = useState(initialItems);
  const [overview,setOverview] = useState(initialOverview);
  const [createPayable,setCreatePayable] = useState(!!initialPayable);
  const [detail, setDetail] = useState<FinanceResult<'detail'> | null>(null);
  const [detailId, setDetailId] = useState<string | null>(null);
  const [settling, setSettling] = useState<string | null>(null);
  const [budgets, setBudgets] = useState<FinanceResult<'budgets'> | null>(initialBudgets);
  const [budgetId, setBudgetId] = useState(initialBudgets?.find(({id})=>id===budgetSearch)?.id ?? '');
  const [budgetFilters, setBudgetFilters] = useState({ search: budgetSearch, page: 0 });
  const [catalogKind,setCatalogKind] = useState<keyof typeof catalogLabels>('supplier');
  const [message, setMessage] = useState<{ text: string; error?: boolean } | null>(null);
  const [busy, setBusy] = useState(false);
  const [pending, setPending] = useState<Pending | null>(null);
  const locked = useRef(false);
  const detailsPanel = useRef<HTMLElement>(null);
  const settlementPanel = useRef<HTMLElement>(null);
  const storageKey = 'icon-finance-operation';
  const [title, description] = sections[section];
  const can = (op: keyof typeof financeWriteGrant) => permits(profile, financeWriteGrant[op]);
  const disabled = busy || Boolean(pending);

  useEffect(() => {
    const key = sessionStorage.getItem(storageKey);
    if (key) setPending({ key });
  }, []);

  useEffect(() => {
    if (detailId) detailsPanel.current?.focus();
  }, [detailId]);

  useEffect(() => {
    if (settling) settlementPanel.current?.focus();
  }, [settling]);

  function notify(error: unknown) {
    setMessage({ text: error instanceof Error ? error.message : 'Operação indisponível.', error: true });
  }

  async function refresh(next: MainQuery, currentDetail = detailId) {
    const [listing,totals]=await Promise.all([
      readFinance(next),
      next.op==='titles'&&initialOverview
        ? readFinance({op:'overview',kind:next.kind,supplier:next.supplier,subject:next.subject}).catch(()=>null) : null,
    ]);
    setResults(listing);
    setOverview(totals);
    if (currentDetail) setDetail(await readFinance({ op: 'detail', id: currentDetail }));
  }

  async function apply(next: MainQuery) {
    setBusy(true);
    setMessage(null);
    try {
      await refresh(next, null);
      setQuery(next);
      setDetail(null);
      setDetailId(null);
      setSettling(null);
    } catch (error) { notify(error); }
    finally { setBusy(false); }
  }

  function finalize() {
    sessionStorage.removeItem(storageKey);
    setPending(null);
  }

  async function afterWrite(command?: FinanceCommand) {
    finalize();
    setMessage({ text: 'Operação confirmada.' });
    setSettling(null);
    if (command?.op === 'convert') {
      setBudgets((current) => current?.filter((item) => item.id !== command.id) ?? null);
      setBudgetId('');
    }
    try {
      if (section !== 'catalog') await refresh(query);
      if (section === 'receivable' && budgets !== null) {
        setBudgets(await readFinance({ op:'budgets', ...budgetFilters }));
      }
      setItems(await readFinance({ op: 'options' }));
    } catch {
      setMessage({ text: 'Operação confirmada. Atualize a página para consultar os saldos.' });
    }
  }

  async function send(command: FinanceCommand, key = crypto.randomUUID()) {
    if (locked.current) return false;
    locked.current = true;
    setBusy(true);
    setMessage(null);
    setPending({ key, command });
    try {
      sessionStorage.setItem(storageKey, key);
      const { status, body } = await request({ action: 'write', command, key });
      if (status === 200 && body.id) {
        await afterWrite(command);
        return true;
      }
      if (status < 500) finalize();
      throw new Error(body.mensagem ?? 'Confira a confirmação antes de tentar novamente.');
    } catch (error) {
      notify(error);
      return false;
    } finally {
      setBusy(false);
      locked.current = false;
    }
  }

  async function recover() {
    if (!pending || locked.current) return;
    locked.current = true;
    setBusy(true);
    try {
      const result = await readFinance({ op: 'recover', id: pending.key });
      if (result) await afterWrite(pending.command);
      else setMessage({ text: 'Nenhuma confirmação para esta referência. Repita com a mesma referência ou volte ao saldo antes de iniciar outra operação.' });
    } catch (error) { notify(error); }
    finally { setBusy(false); locked.current = false; }
  }

  async function openDetail(id: string) {
    setBusy(true);
    try {
      setDetail(await readFinance({ op: 'detail', id }));
      setDetailId(id);
    } catch (error) { notify(error); }
    finally { setBusy(false); }
  }

  async function lookupBudgets(search: string, page: number) {
    setBusy(true);
    setMessage(null);
    setBudgetId('');
    try {
      const eligible = await readFinance({ op: 'budgets', search, page });
      setBudgets(eligible);
      setBudgetFilters({ search, page });
      if (eligible.length === 1) setBudgetId(eligible[0].id);
    } catch (error) { setBudgets(null); notify(error); }
    finally { setBusy(false); }
  }

  function filter(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const dates = { from: field(data, 'from') || undefined, to: field(data, 'to') || undefined };
    const account = field(data, 'account') || undefined;
    const status = field(data, 'status') as keyof typeof financeStatus || undefined;
    const search = field(data, 'search') || undefined;
    if (query.op === 'cash') void apply({ op: 'cash', ...dates, account });
    else if (query.op === 'cards') void apply({ op: 'cards', ...dates, account, search,
      status: status === 'open' || status === 'paid' || status === 'cancelled' ? status : undefined });
    else void apply({ op: 'titles', kind: query.kind, ...dates, search, status, subject,
      supplier:field(data,'supplier')||undefined });
  }

  const budget = budgets?.find((row) => row.id === budgetId);
  const rows = query.op === 'titles' ? financeResults.titles.safeParse(results).data : undefined;
  const cards = query.op === 'cards' ? financeResults.cards.safeParse(results).data : undefined;
  const cash = query.op === 'cash' ? financeResults.cash.safeParse(results).data : undefined;
  const page = query.page ?? 0;
  const row = detail?.installments.find((item) => item.id === detailId);
  const selectedCard = cards?.find((item) => item.id === settling);
  const receivable = section === 'receivable';
  const canPost = can(receivable?'receive':'pay');

  return <div className="adm-finance">
    <AdminTitle title={title} category="ICON · Financeiro" description={subject?'Registros financeiros vinculados ao paciente.':description}
      action={section==='payable'&&can('payable')&&<AdminButton tone="primary" aria-expanded={createPayable}
        onClick={()=>setCreatePayable(!createPayable)}>{createPayable?'Fechar cadastro':'Nova conta a pagar'}</AdminButton>}/>
    {pending && <section className="adm-card adm-finance-panel">
      <h2>Confirmação pendente</h2>
      <p>Referência {pending.key}</p>
      <div className="adm-tools">
        <AdminButton disabled={busy} onClick={() => void recover()}>Verificar operação anterior</AdminButton>
        {pending.command && <AdminButton disabled={busy} onClick={() => pending.command && void send(pending.command, pending.key)}>Repetir com a mesma referência</AdminButton>}
        <AdminButton disabled={busy} onClick={async () => {
          if (window.confirm('Voltar para consulta? Confira o saldo e o histórico antes de lançar novamente.')) {
            finalize();
            if (section !== 'catalog') {
              await apply(query);
              return;
            }
            setMessage(null);
            try { setItems(await readFinance({ op:'options' })); }
            catch (error) { notify(error); }
          }
        }}>Voltar ao saldo</AdminButton>
      </div>
    </section>}
    {message && <AdminNotice kind={message.error ? 'error' : 'success'}>{message.text}</AdminNotice>}
    {section === 'catalog' ? <section className="adm-card adm-finance-panel">
      <div className="adm-tools" role="group" aria-label="Tipos de cadastro">
        {(Object.keys(catalogLabels) as (keyof typeof catalogLabels)[]).map((kind)=>
          <AdminButton key={kind} aria-pressed={catalogKind===kind} tone={catalogKind===kind ? 'primary' : 'secondary'}
            onClick={()=>setCatalogKind(kind)}>{catalogLabels[kind]}</AdminButton>)}
      </div>
      <h2>{catalogLabels[catalogKind]}</h2>
      <FinanceCatalogForm key={catalogKind} kind={catalogKind} send={send} disabled={disabled}/>
      <AdminTable caption={catalogLabels[catalogKind]} columns={['Nome']}
        rows={items.filter(({kind})=>kind===catalogKind).map(({id,name})=>({ id, cells:[name] }))}/>
    </section> : <>
    {receivable && permits(profile,'finance.read') && can('convert') && <details className="adm-card adm-finance-panel"
      open={budgetSearch ? true : undefined} onToggle={(event) => {
        if (event.currentTarget.open && budgets === null && !busy && !budgetSearch) void lookupBudgets('',0);
      }}>
      <summary>Converter orçamento aprovado</summary>
      <form className="adm-tools adm-filter" onSubmit={(event) => {
        event.preventDefault();
        void lookupBudgets(field(new FormData(event.currentTarget), 'budget'), 0);
      }}>
        <AdminField label="Paciente ou referência do orçamento"><AdminInput name="budget" format="search" maxLength={120} defaultValue={budgetSearch}/></AdminField>
        <AdminButton type="submit" disabled={busy}>Buscar orçamentos</AdminButton>
      </form>
      {!!budgets?.length && <AdminField label="Orçamento"><select aria-label="Orçamento" value={budgetId} onChange={(event) => setBudgetId(event.target.value)}>
        <option value="">Selecione</option>{budgets.map((item) => <option key={item.id} value={item.id}>{item.patient} · {money(item.total)} · {item.id}</option>)}
      </select></AdminField>}
      {budgets?.length === 0 && <div className="adm-caption" role="status">
        <p>Nenhum orçamento elegível para esta busca. A conversão exige aceitação total ou parcial, valor aprovado maior que zero e nenhuma conta a receber já vinculada.</p>
        {budgetSearch && <AdminButton disabled={busy} onClick={()=>void apply({op:'titles',kind:'receivable',search:budgetSearch})}>Ver parcelas desta proposta</AdminButton>}
      </div>}
      {(budgetFilters.page > 0 || budgets?.length === 25) && <div className="adm-tools">
        <AdminButton disabled={busy || budgetFilters.page === 0} onClick={() => void lookupBudgets(budgetFilters.search, budgetFilters.page - 1)}>Anteriores</AdminButton>
        <AdminButton disabled={busy || (budgets?.length ?? 0) < 25} onClick={() => void lookupBudgets(budgetFilters.search, budgetFilters.page + 1)}>Próximos</AdminButton>
      </div>}
      {budget && <ConvertForm key={budget.id} budget={budget} send={send} disabled={disabled}/>}
    </details>}
    {overview&&<MetricGrid values={[
      {label:'Em aberto',value:money(overview.open),icon:'plan'},
      {label:'Vencendo hoje',value:money(overview.dueToday),icon:'calendar'},
      {label:'Vencidas',value:money(overview.overdue),icon:'info',tone:'warning'},
      {label:receivable?'Recebido no mês':'Pago no mês',value:money(overview.postedMonth),icon:'check',tone:'success'},
    ]}/>}
    {section === 'payable' && can('payable') && createPayable && <section className="adm-card adm-finance-panel">
      <PanelHeading title="Nova conta a pagar" icon="plan"/>
      <PayableForm items={items} canAdjust={can('adjust')} send={async (command)=>{
        const saved=await send(command);
        if(saved)setCreatePayable(false);
        return saved;
      }} disabled={disabled}/>
    </section>}
    {(section === 'payable' || section === 'cash') && can('catalog') &&
      <Link className="adm-button" href="/admin/financeiro/cadastros">Abrir cadastros financeiros</Link>}
    {section === 'cash' && can('opening') && <>
      <details className="adm-card adm-finance-panel"><summary>Saldo inicial</summary>
        <CashCommandForm op="opening" items={items} send={send} disabled={disabled}/></details>
      <details className="adm-card adm-finance-panel"><summary>Transferência interna</summary>
        <CashCommandForm op="transfer" items={items} send={send} disabled={disabled}/></details>
    </>}

    <form className="adm-card adm-finance-panel adm-tools adm-filter" onSubmit={filter}>
      {section==='payable'&&<CatalogSelect items={items} kind="supplier" name="supplier" label="Fornecedor" initial={supplier} optional/>}
      {section !== 'cash' && <AdminField label="Busca"><AdminInput name="search" format="search" maxLength={120}/></AdminField>}
      {section !== 'cash' && <AdminField label="Situação"><select aria-label="Situação" name="status" defaultValue="">
        <option value="">Todas</option>{(section === 'cards' ? ['open', 'paid', 'cancelled'] as const : Object.keys(financeStatus) as (keyof typeof financeStatus)[])
          .map((status) => <option key={status} value={status}>{section === 'cards' ? cardStatus(status) : titleStatus(status, receivable)}</option>)}
      </select></AdminField>}
      <FinanceDate name="from" label="De" optional initial=""/><FinanceDate name="to" label="Até" optional initial=""/>
      {(section === 'cards' || section === 'cash') && <CatalogSelect items={items} kind="account" name="account" label="Conta financeira" optional/>}
      <AdminButton type="submit" tone="primary" disabled={busy}>Filtrar</AdminButton>
    </form>
    {rows?.length ? <AdminTable caption={title} columns={[receivable?'Paciente':'Fornecedor','Descrição', 'Vencimento', 'Valor original', 'Baixas', 'Saldo', 'Situação', 'Ações']}
      numeric={[3,4,5]}
      rows={rows.map((item) => ({
        id: item.id, cells: [
          <strong key="contact">{item.patient ?? item.supplier ?? '—'}</strong>,
          <span key="title">{item.description} · {item.number === 0 ? 'Entrada' : 'Parcela ' + item.number}</span>,
          simpleDate(item.due_on), money(item.amount), money(item.received), item.status === 'cancelled' ? '—' : money(item.balance),
          <span key="status" className="adm-badge" data-tone={item.status==='overdue'?'warning':item.status==='paid'?'success':undefined}>
            {item.balance>0&&item.due_on===localToday()&&['open','partial'].includes(item.status)?'Vence hoje':titleStatus(item.status,receivable)}
          </span>,
          <div key="details" className="adm-tools">
            <AdminButton disabled={busy} onClick={()=>void openDetail(item.id)}>Detalhes</AdminButton>
            {canPost&&item.balance>0&&item.status!=='cancelled'&&
              <AdminButton tone="primary" disabled={disabled} onClick={()=>void openDetail(item.id)}>{receivable?'Receber':'Pagar'}</AdminButton>}
          </div>,
        ],
      }))}/> : null}
    {cards?.length ? <AdminTable caption={title} columns={['Recebimento', 'Bruto', 'Taxa', 'Líquido', 'Parcelas', 'Previsão', 'Data efetiva', 'Situação', 'Ações']}
      numeric={[1,2,3,4]}
      rows={cards.map((item) => ({
        id: item.id, cells: [<span key="method">{item.patient ?? 'Paciente'}<br/>{item.method} · {item.account}</span>,
          money(item.amount), money(item.fee), money(item.net), item.card_parts, simpleDate(item.expected_on),
          item.settled_on ? simpleDate(item.settled_on) : '—', cardStatus(item.status),
          item.status === 'open' && can('settle') ? <AdminButton key="settle" disabled={busy} onClick={() => setSettling(item.id)}>Conferir</AdminButton> : '—'],
      }))}/> : null}
    {!rows?.length && !cards?.length && !cash && <AdminEmpty
      title={results === null ? 'Consulta indisponível' : 'Nenhum registro encontrado'}
      description={results === null ? 'Tente buscar novamente.' : 'Ajuste os filtros ou registre uma operação.'}/>}
    {cash && <>
      <h2>Realizado {query.from || query.to ? '' : 'no mês atual'}</h2>
      <MetricGrid values={[
        { label: 'Saldo anterior', value: money(cash.prior_balance) }, { label: 'Saldo inicial no período', value: money(cash.opening) },
        { label: 'Entradas líquidas', value: money(cash.receipts) }, { label: 'Saídas líquidas', value: money(cash.payments) },
        { label: 'Transferências internas', value: money(cash.transfers) }, { label: 'Saldo acumulado', value: money(cash.balance) },
      ]}/>
      <h2>Previsão e inadimplência</h2>
      <MetricGrid values={[
        { label: 'Cartões a liquidar no período', value: money(cash.pending_cards) },
        ...(query.op === 'cash' && query.account ? [] : [
          { label: 'Previsão de recebimentos no período', value: money(cash.expected_receipts) },
          { label: 'Previsão de pagamentos no período', value: money(cash.expected_payments) },
          { label: 'Inadimplência atual · ' + cash.overdue_receivable_count + ' parcelas', value: money(cash.overdue_receipts) },
          { label: 'Contas a pagar vencidas · ' + cash.overdue_payable_count + ' parcelas', value: money(cash.overdue_payments) },
        ]),
      ]}/>
      {cash.methods.length > 0 && <AdminTable caption="Recebimentos de pacientes por forma" columns={['Forma de pagamento', 'Valor recebido dos pacientes']}
        rows={cash.methods.map((item) => ({ id: item.name, cells: [item.name, money(item.amount)] }))}/>}
      {cash.activity.length > 0 && <AdminTable caption="Movimentos de caixa" columns={['Data efetiva', 'Conta', 'Movimento', 'Valor']}
        rows={cash.activity.map((item) => ({ id: item.id + item.account, cells: [
          simpleDate(item.effective_on), item.account, historyLabels[item.kind], money(item.amount),
        ] }))}/>}
    </>}
    {(page > 0 || (rows?.length ?? cards?.length ?? cash?.activity.length) === 25) && <div className="adm-tools">
      <AdminButton disabled={busy || page === 0} onClick={() => void apply({ ...query, page: page - 1 })}>Anterior</AdminButton>
      <span>Página {page + 1}</span>
      <AdminButton disabled={busy || (rows?.length ?? cards?.length ?? cash?.activity.length ?? 0) < 25}
        onClick={() => void apply({ ...query, page: page + 1 })}>Próxima</AdminButton>
    </div>}
    {selectedCard && <section ref={settlementPanel} tabIndex={-1} className="adm-card adm-finance-panel">
      <h2>Liquidação manual</h2>
      <p>{selectedCard.account} · Bruto {money(selectedCard.amount)} · Taxa {money(selectedCard.fee)} · Líquido {money(selectedCard.net)}</p>
      <FinancialAction id={selectedCard.id} op="settle" send={send} disabled={disabled}/>
    </section>}
    {detail && row && <section ref={detailsPanel} tabIndex={-1} className="adm-card adm-finance-panel">
      <div className="adm-tools"><h2>Detalhes do título</h2>
        <AdminButton onClick={() => { setDetail(null); setDetailId(null); }}>Fechar detalhes</AdminButton></div>
      <p>{detail.title.description} · Competência {simpleDate(detail.title.competency)}</p>
      <p>Valor original {money(detail.title.original)} · Desconto {money(detail.title.discount)} · Acréscimo {money(detail.title.surcharge)}
        {' · '}Total original do título {money(detail.title.total)}</p>
      {detail.title.budget_id && <p>Orçamento {detail.title.budget_id} · Versão {detail.title.budget_version}
        {' · '}Entrada {money(detail.title.entry)}</p>}
      {detail.title.responsible && <p>Responsável financeiro: {detail.title.responsible}</p>}
      <AdminTable caption="Parcelas do título" columns={['Parcela', 'Vencimento', 'Valor contratado', 'Ajustes', 'Saldo', 'Situação']}
        rows={detail.installments.map((installment) => ({ id: installment.id, cells: [
          installment.number || 'Entrada', simpleDate(installment.due_on), money(installment.amount), money(installment.adjustment),
          installment.status === 'cancelled' ? '—' : money(installment.balance), titleStatus(installment.status, receivable),
        ] }))}/>
      <h3>{row.number ? 'Parcela ' + row.number : 'Entrada'}</h3>
      {row.status !== 'cancelled' && row.balance > 0 && can(receivable ? 'receive' : 'pay') && <PostingForm
        key={row.id + ':' + row.balance} row={row} receivable={receivable} items={items} send={send} disabled={disabled}/>}
      {row.status !== 'cancelled' && can('adjust') && <details><summary>Desconto ou acréscimo</summary>
        <FinancialAction key={row.id} id={row.id} op="adjust" send={send} disabled={disabled}/></details>}
      {row.status !== 'cancelled' && row.received === 0 && can('cancel') && <details><summary>Cancelar parcela</summary>
        <FinancialAction key={row.id} id={row.id} op="cancel" send={send} disabled={disabled}/></details>}
      {detail.events.length > 0 && <AdminTable caption="Histórico do título" columns={['Data', 'Parcela', 'Movimento', 'Valor', 'Forma', 'Justificativa e ação']}
        rows={detail.events.map((event) => {
          const number = detail.installments.find((item) => item.id === event.installment_id)?.number;
          const reversable = can('reverse') && event.kind === 'post' && !detail.events.some((item) => item.related_id === event.id && item.kind === 'reverse');
          return { id: event.id, cells: [simpleDate(event.effective_on), number || 'Entrada', historyLabels[event.kind],
            money(event.amount), event.method ?? '—', <div key="event">{event.reason ?? '—'}
              {reversable && <details><summary>Estornar baixa</summary><FinancialAction id={event.id} op="reverse" send={send} disabled={disabled}/></details>}
            </div>] };
        })}/>}
    </section>}
    </>}
  </div>;
}
