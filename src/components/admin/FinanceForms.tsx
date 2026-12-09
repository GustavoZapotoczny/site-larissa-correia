'use client';

import { useState, type FormEvent, type ReactNode } from 'react';
import { AdminButton, AdminField, AdminInput } from './Primitives';
import type { FinanceCommand, FinanceResult } from '@/lib/admin/finance';
import { localToday, money, plainMoney, readMoney } from '@/lib/admin/treatment';

export const field = (data: FormData, name: string) => String(data.get(name) ?? '').trim();
const number = (data: FormData, name: string) => Number(field(data, name));
const cents = (data: FormData, name: string) => {
  const value = field(data, name);
  return value.startsWith('-') ? -readMoney(value.slice(1)) : readMoney(value);
};
export type SendFinance = (command: FinanceCommand) => Promise<boolean>;

export function FinanceDate({ name = 'date', label = 'Data efetiva', initial = localToday(), optional = false }: {
  name?: string; label?: string; initial?: string; optional?: boolean;
}) {
  return <AdminField label={label}><AdminInput format="date" name={name} defaultValue={initial} required={!optional}/></AdminField>;
}

function MoneyField({ name = 'amount', label = 'Valor (R$)', value, signed = false }: {
  name?: string; label?: string; value?: number; signed?: boolean;
}) {
  return <AdminField label={label}><AdminInput format="money" name={name} required
    pattern={signed ? '-?[0-9]+(,[0-9]{1,2})?' : '[0-9]+(,[0-9]{1,2})?'}
    defaultValue={value === undefined ? undefined : plainMoney(value)}/></AdminField>;
}

export function CatalogSelect({ items, kind, name, label, optional = false, onChange }: {
  items: FinanceResult<'options'>; kind: FinanceResult<'options'>[number]['kind'];
  name: string; label: string; optional?: boolean; onChange?: (value: string) => void;
}) {
  return <AdminField label={label}><select aria-label={label} name={name} defaultValue="" required={!optional} onChange={(event) => onChange?.(event.target.value)}>
    <option value="">{optional ? 'Todas' : 'Selecione'}</option>
    {items.filter((item) => item.kind === kind).map((item) => <option value={item.id} key={item.id}>{item.name}</option>)}
  </select></AdminField>;
}

export function FinanceForm({ children, label, disabled, build, send }: {
  children: ReactNode; label: string; disabled: boolean;
  build: (data: FormData) => FinanceCommand; send: SendFinance;
}) {
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    await send(build(new FormData(form)));
  }
  return <form className="adm-finance-form" onSubmit={submit}>
    <fieldset disabled={disabled}>{children}<AdminButton type="submit" tone="primary">{label}</AdminButton></fieldset>
  </form>;
}

function Parts({ label = 'Parcelas' }: { label?: string }) {
  return <AdminField label={label}><input name="parts" type="number" min={1} max={48} step={1} defaultValue={1} required/></AdminField>;
}

export function PayableForm({ items, canAdjust, send, disabled }: {
  items: FinanceResult<'options'>; canAdjust: boolean; send: SendFinance; disabled: boolean;
}) {
  return <FinanceForm label="Criar conta a pagar" send={send} disabled={disabled} build={(data) => ({
    op: 'payable', description: field(data, 'description'), supplier: field(data, 'supplier'), category: field(data, 'category'),
    amount: cents(data, 'amount'), discount: canAdjust ? cents(data, 'discount') : undefined,
    surcharge: canAdjust ? cents(data, 'surcharge') : undefined, due: field(data, 'due'), competency: field(data, 'competency'),
    parts: number(data, 'parts'),
  })}>
    <AdminField label="Descrição"><AdminInput name="description" minLength={2} maxLength={180} required/></AdminField>
    <CatalogSelect items={items} kind="supplier" name="supplier" label="Fornecedor"/>
    <CatalogSelect items={items} kind="category" name="category" label="Categoria"/>
    <MoneyField label="Valor original (R$)"/>
    {canAdjust && <><MoneyField name="discount" label="Desconto autorizado (R$)" value={0}/>
      <MoneyField name="surcharge" label="Acréscimo autorizado (R$)" value={0}/></>}
    <FinanceDate name="competency" label="Competência"/><FinanceDate name="due" label="Primeiro vencimento"/><Parts/>
  </FinanceForm>;
}

export function ConvertForm({ budget, send, disabled }: { budget: FinanceResult<'budgets'>[number]; send: SendFinance; disabled: boolean }) {
  return <>
    <p>{budget.patient} · Orçamento {budget.id} · Versão {budget.version}</p>
    <p>Total aprovado {money(budget.total)} · Entrada {money(budget.entry)}
      {budget.installments.length > 0 && ' · Parcelas: ' + budget.installments.map(money).join(' + ')}</p>
    <FinanceForm label="Confirmar conversão" disabled={disabled} send={send} build={(data) => ({
      op: 'convert', id: budget.id, version: budget.version, due: field(data, 'due'),
      competency: field(data, 'competency'), entryDue: field(data, 'entryDue') || undefined,
      responsible: field(data, 'responsible') || undefined,
    })}>
      <AdminField label="Responsável financeiro, quando aplicável"><AdminInput name="responsible" minLength={2} maxLength={120}/></AdminField>
      <FinanceDate name="competency" label="Competência"/>
      <FinanceDate name="due" label={budget.installments.length ? 'Primeiro vencimento' : 'Vencimento de referência'}/>
      {budget.entry > 0 && <FinanceDate name="entryDue" label="Vencimento da entrada"/>}
    </FinanceForm>
  </>;
}

export function PostingForm({ receivable, row, items, send, disabled }: {
  receivable: boolean; row: FinanceResult<'detail'>['installments'][number];
  items: FinanceResult<'options'>; send: SendFinance; disabled: boolean;
}) {
  const [method, setMethod] = useState('');
  const code = items.find((item) => item.id === method)?.code;
  const card = receivable && (code === 'debit-card' || code === 'credit-card');
  return <FinanceForm label={receivable ? 'Registrar recebimento' : 'Registrar pagamento'} send={send} disabled={disabled} build={(data) => ({
    op: receivable ? 'receive' : 'pay', id: row.id, amount: cents(data, 'amount'), date: field(data, 'date'),
    account: field(data, 'account'), method: field(data, 'method'),
    ...(card ? { due: field(data, 'due'), fee: cents(data, 'fee'), parts: code === 'debit-card' ? 1 : number(data, 'parts') } : {}),
  })}>
    <MoneyField value={row.balance}/>
    <FinanceDate/>
    <CatalogSelect items={items} kind="account" name="account" label="Conta financeira"/>
    <CatalogSelect items={items} kind="method" name="method" label="Forma de pagamento" onChange={setMethod}/>
    {card && <><MoneyField name="fee" label="Taxa total da operadora (R$)" value={0}/>
      <FinanceDate name="due" label="Previsão da liquidação"/>
      {code === 'credit-card' && <Parts label="Parcelas no cartão"/>}</>}
  </FinanceForm>;
}

export function FinancialAction({ id, op, send, disabled }: {
  id: string; op: 'reverse' | 'cancel' | 'adjust' | 'settle'; send: SendFinance; disabled: boolean;
}) {
  const labels = { reverse: 'Confirmar estorno', cancel: 'Cancelar parcela', adjust: 'Registrar ajuste', settle: 'Confirmar liquidação' };
  return <FinanceForm label={labels[op]} send={send} disabled={disabled} build={(data) => {
    const date = field(data, 'date');
    if (op === 'settle') return { op, id, date };
    const reason = field(data, 'reason');
    return op === 'adjust' ? { op, id, date, reason, amount: cents(data, 'amount') } : { op, id, date, reason };
  }}>
    <FinanceDate/>
    {op === 'adjust' && <MoneyField signed label="Ajuste em reais (negativo para desconto)"/>}
    {op !== 'settle' && <AdminField label="Justificativa"><AdminInput name="reason" minLength={2} maxLength={500} required/></AdminField>}
  </FinanceForm>;
}

export function FinanceCatalogForm({ send, disabled }: { send: SendFinance; disabled: boolean }) {
  return <FinanceForm label="Adicionar cadastro" send={send} disabled={disabled} build={(data) => ({
    op: 'catalog', kind: field(data, 'kind') as 'account' | 'supplier' | 'category' | 'method', name: field(data, 'name'),
  })}>
    <AdminField label="Tipo"><select aria-label="Tipo" name="kind"><option value="supplier">Fornecedor</option>
      <option value="category">Categoria de despesa</option><option value="account">Conta financeira</option>
      <option value="method">Forma de pagamento</option></select></AdminField>
    <AdminField label="Nome"><AdminInput name="name" minLength={2} maxLength={120} required/></AdminField>
  </FinanceForm>;
}

export function CashCommandForm({ op, items, send, disabled }: {
  op: 'opening' | 'transfer'; items: FinanceResult<'options'>; send: SendFinance; disabled: boolean;
}) {
  return <FinanceForm label={op === 'opening' ? 'Registrar saldo inicial' : 'Transferir entre contas'} send={send} disabled={disabled}
    build={(data) => {
      const movement = { amount: cents(data, 'amount'), account: field(data, 'account'), date: field(data, 'date'), reason: field(data, 'reason') };
      return op === 'opening' ? { op, ...movement } : { op, ...movement, destination: field(data, 'destination') };
    }}>
    <CatalogSelect items={items} kind="account" name="account" label={op === 'opening' ? 'Conta financeira' : 'Conta de origem'}/>
    {op === 'transfer' && <CatalogSelect items={items} kind="account" name="destination" label="Conta de destino"/>}
    <MoneyField signed={op === 'opening'}/><FinanceDate/>
    <AdminField label="Justificativa"><AdminInput name="reason" minLength={2} maxLength={500} required/></AdminField>
  </FinanceForm>;
}
