import { z } from 'zod';

export const financeGrants = [
  'finance.read', 'finance.receivables', 'finance.create', 'finance.receive', 'finance.pay',
  'finance.adjust', 'finance.reverse', 'finance.cancel', 'finance.manage',
] as const;

export const financeWriteGrant = {
  convert: 'finance.create', payable: 'finance.create', receive: 'finance.receive', pay: 'finance.pay',
  settle: 'finance.pay', reverse: 'finance.reverse', cancel: 'finance.cancel', adjust: 'finance.adjust',
  catalog: 'finance.manage', opening: 'finance.manage', transfer: 'finance.manage',
} as const satisfies Record<string, typeof financeGrants[number]>;

export const financeStatus = {
  open: 'Em aberto', partial: 'Parcial', paid: 'Baixado', overdue: 'Vencido', cancelled: 'Cancelado',
} as const;

const id = z.uuid();
const day = z.iso.date();
const amount = z.number().int().min(-2_000_000_000_000).max(2_000_000_000_000);
const positive = amount.min(1);
const nonnegative = amount.min(0);
const parts = z.number().int().min(1).max(48);
const titleKind = z.enum(['receivable', 'payable']);
const catalogKind = z.enum(['account', 'supplier', 'category', 'method']);
const status = z.enum(['open', 'partial', 'paid', 'overdue', 'cancelled']);
const eventKind = z.enum(['post', 'reverse', 'settle', 'transfer', 'opening', 'cancel', 'adjust']);
const reason = z.string().trim().min(2).max(500);
const filters = {
  search: z.string().trim().max(120).optional(),
  from: day.optional(), to: day.optional(), page: z.number().int().min(0).max(100000).optional(),
};
const read = z.discriminatedUnion('op', [
  z.strictObject({ op: z.literal('titles'), kind: titleKind, status: status.optional(), supplier:id.optional(), subject:id.optional(), ...filters }),
  z.strictObject({ op: z.literal('overview'), kind: titleKind, supplier:id.optional(), subject:id.optional() }),
  z.strictObject({ op: z.literal('cards'), status: z.enum(['open', 'paid', 'cancelled']).optional(), account: id.optional(), ...filters }),
  z.strictObject({ op: z.literal('cash'), from: day.optional(), to: day.optional(), account: id.optional(), page: filters.page }),
  z.strictObject({ op: z.literal('budgets'), search: filters.search, page: filters.page }),
  z.strictObject({ op: z.enum(['detail', 'recover']), id }),
  z.strictObject({ op: z.literal('options') }),
]);
const postFields = { id, date: day, amount: positive, method: id, account: id };
const command = z.discriminatedUnion('op', [
  z.strictObject({
    op: z.literal('convert'), id, version: z.number().int().positive(), due: day,
    entryDue: day.optional(), competency: day, responsible: z.string().trim().min(2).max(120).optional(),
  }),
  z.strictObject({
    op: z.literal('payable'), description: z.string().trim().min(2).max(180), supplier: id, category: id,
    amount: positive, discount: nonnegative.optional(), surcharge: nonnegative.optional(), competency: day, due: day, parts,
  }),
  z.strictObject({ op: z.literal('receive'), ...postFields, due: day.optional(), parts: parts.optional(), fee: nonnegative.optional() }),
  z.strictObject({ op: z.literal('pay'), ...postFields }),
  z.strictObject({ op: z.literal('settle'), id, date: day }),
  z.strictObject({ op: z.enum(['reverse', 'cancel']), id, date: day, reason }),
  z.strictObject({ op: z.literal('adjust'), id, date: day, reason, amount }),
  z.strictObject({ op: z.literal('catalog'), kind: catalogKind, name: z.string().trim().min(2).max(120) }),
  z.strictObject({ op: z.literal('opening'), amount, account: id, date: day, reason }),
  z.strictObject({ op: z.literal('transfer'), amount: positive, account: id, destination: id, date: day, reason }),
]);

export const financeRequest = z.discriminatedUnion('action', [
  z.strictObject({ action: z.literal('read'), query: read }),
  z.strictObject({ action: z.literal('write'), key: id, command }),
]);
export type FinanceCommand = z.infer<typeof command>;
export type FinanceQuery = z.infer<typeof read>;
export type FinanceSection = 'receivable' | 'payable' | 'cards' | 'cash' | 'catalog';

const cents = z.number().int();
const installment = z.object({
  id, title_id: id, number: z.number().int(), due_on: day, amount: cents, received: cents, balance: cents, status,
});
const titles = z.array(installment.extend({
  description: z.string(), patient: z.string().nullable(), supplier: z.string().nullable(), category: z.string().nullable(),
  budget_id: id.nullable(), competency: day,
}));
const options = z.array(z.object({ id, kind: catalogKind, name: z.string(), code: z.string().nullable() }));
const budgets = z.array(z.object({ id, version: z.number(), patient: z.string(), total: cents, entry: cents, installments: z.array(cents) }));
const detail = z.object({
  title: z.object({
    kind: titleKind, description: z.string(), budget_id: id.nullable(), budget_version: z.number().nullable(),
    original: cents, discount: cents, surcharge: cents, total: cents, entry: cents, competency: day, responsible: z.string().nullable(),
  }),
  installments: z.array(installment.extend({ adjustment: cents })),
  events: z.array(z.object({
    id, installment_id: id, related_id: id.nullable(), actor: id.nullable(), kind: eventKind, amount: cents, fee: cents,
    expected_on: day.nullable(), effective_on: day, reason: z.string().nullable(), method: z.string().nullable(),
    account: z.string().nullable(), created_at: z.string(),
  })),
});
const cards = z.array(z.object({
  id, amount: cents, fee: cents, net: cents, card_parts: z.number(), expected_on: day, effective_on: day, settled_on: day.nullable(),
  patient: z.string().nullable(), account: z.string(), method: z.string(), status,
}));
export const financeCash = z.object({
  prior_balance: cents, opening: cents, receipts: cents, payments: cents, transfers: cents, balance: cents,
  expected_receipts: cents, expected_payments: cents, pending_cards: cents,
  overdue_receipts: cents, overdue_receivable_count: z.number(), overdue_payments: cents, overdue_payable_count: z.number(),
  methods: z.array(z.object({ name: z.string(), amount: cents })),
  activity: z.array(z.object({ id, effective_on: day, amount: cents, account: z.string(), kind: eventKind, category: z.string() })),
});
export const financeResults = {
  titles, options, budgets, detail, cards, cash: financeCash, recover: z.object({ id }).nullable(),
  overview:z.object({open:cents,dueToday:cents,overdue:cents,postedMonth:cents}),
};
export type FinanceResult<K extends keyof typeof financeResults> = z.infer<typeof financeResults[K]>;

export function initialFinanceQuery(section: Exclude<FinanceSection, 'catalog'>): Extract<FinanceQuery, { op: 'titles' | 'cards' | 'cash' }> {
  if (section === 'cash' || section === 'cards') return { op: section };
  return { op: 'titles', kind: section };
}
