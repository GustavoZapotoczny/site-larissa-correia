import { z } from 'zod';

export const controllerGrants = ['controller.read','controller.classify','controller.reconcile','controller.close','controller.reopen','controller.export'] as const;
export const writeGrant = {
  dimension:'controller.classify',classify:'controller.classify',recognize:'controller.classify','recognize-reverse':'controller.classify',goal:'controller.classify',
  import:'controller.reconcile',match:'controller.reconcile',unmatch:'controller.reconcile',balance:'controller.reconcile',
  close:'controller.close',reopen:'controller.reopen',
} as const;

export const buckets = {
  revenue:'Receita',deduction:'Dedução',direct:'Custo direto',admin:'Despesa administrativa',
  commercial:'Despesa comercial',financial:'Resultado financeiro',other:'Outros resultados',
} as const;

const id = z.uuid(), date = z.iso.date(), cents = z.number().int(), inputCents = cents.min(-2e12).max(2e12);
const kind = z.enum(['account','center']), bucket = z.enum(['revenue','deduction','direct','admin','commercial','financial','other']);
const reason = z.string().trim().min(2).max(500);
const page = z.number().int().min(0).max(10000).optional();
const period = { from:date.optional(),to:date.optional(),date:date.optional() };
const regime = z.enum(['cash','accrual']);
const reportQuery = z.strictObject({op:z.enum(['report','export']),...period,regime,center:id.optional()});
const query = z.discriminatedUnion('op',[
  reportQuery,
  z.strictObject({op:z.literal('options')}),
  z.strictObject({op:z.literal('titles'),...period,page,pending:z.boolean().optional()}),
  z.strictObject({op:z.enum(['history','recover']),id}),
  z.strictObject({op:z.literal('month'),date}),
  z.strictObject({op:z.literal('bank'),account:id,...period,page}),
]);
export const statementRow = z.strictObject({date,amount:inputCents.refine((value)=>value!==0),reference:z.string().trim().min(1).max(120)});
const command = z.discriminatedUnion('op',[
  z.strictObject({op:z.literal('dimension'),id:id.optional(),kind:kind.optional(),code:z.string().regex(/^[A-Za-z0-9.-]{1,24}$/).optional(),
    name:z.string().trim().min(2).max(100).optional(),bucket:bucket.optional(),active:z.boolean().optional(),reason}),
  z.strictObject({op:z.literal('classify'),id,account:id,center:id,reason}),
  z.strictObject({op:z.enum(['recognize','recognize-reverse']),id,date,reason}),
  z.strictObject({op:z.literal('import'),account:id,rows:z.array(statementRow).min(1).max(500)}),
  z.strictObject({op:z.literal('match'),account:id,statements:z.array(id).min(1).max(50),movements:z.array(id).min(1).max(50),reason:reason.optional()}),
  z.strictObject({op:z.literal('unmatch'),id,reason}),
  z.strictObject({op:z.literal('balance'),account:id,date,amount:inputCents,reason}),
  z.strictObject({op:z.literal('goal'),date,revenue:inputCents.min(0).max(1e12),result:inputCents.min(-1e12).max(1e12),reason}),
  z.strictObject({op:z.enum(['close','reopen']),date,reason}),
]);
export const controllerRequest = z.discriminatedUnion('action',[
  z.strictObject({action:z.literal('read'),query}),
  z.strictObject({action:z.literal('write'),key:id,command}),
  z.strictObject({action:z.literal('export'),format:z.enum(['csv','pdf']),query:reportQuery.extend({op:z.literal('export')})}),
]);
export type ControllerQuery = z.infer<typeof query>;
export type ControllerCommand = z.infer<typeof command>;
export type StatementRow = z.infer<typeof statementRow>;

export const reportMetrics = z.object({
  gross:cents,deductions:cents,net:cents,direct:cents,gross_result:cents,admin:cents,commercial:cents,operating:cents,
  financial:cents,other:cents,result:cents,unclassified:cents,unclassified_count:cents,
  gross_margin:z.number().nullable(),operating_margin:z.number().nullable(),margin:z.number().nullable(),
});
const goal = z.object({revenue:cents,result:cents});
export const controllerReport = reportMetrics.extend({
  from:date,to:date,regime,center:z.string().nullable(),without_competence:cents,
  monthly:z.array(z.object({month:date,goal:goal.nullable(),actual:reportMetrics})),
});
const change = z.object({reason:z.string(),actor:id,created_at:z.string()});
const match = z.object({id,created_at:z.string(),actor:id,reason:z.string(),difference:cents,statement_total:cents,internal_total:cents,
  statement_ids:z.array(id),cash_ids:z.array(id),undone_at:z.string().nullable(),undo_actor:id.nullable(),undo_reason:z.string().nullable()});
const answer = z.object({id:id.optional(),month:date.optional()});
export const controllerResults = {
  options:z.object({dimensions:z.array(z.object({id,kind,code:z.string(),name:z.string(),bucket:bucket.nullable(),active:z.boolean()})),
    banks:z.array(z.object({id,name:z.string()}))}),
  report:controllerReport,export:controllerReport,
  recover:answer.nullable(),write:answer,
  titles:z.array(z.object({id,kind:z.enum(['receivable','payable']),description:z.string(),competency:date,total:cents,
    account_id:id.nullable(),center_id:id.nullable(),recognition:id.nullable(),recognized_on:date.nullable()})),
  history:z.object({classifications:z.array(change.extend({account_id:id,center_id:id})),
    recognitions:z.array(change.extend({id,effective_on:date,reversed_id:id.nullable()}))}),
  month:z.object({month:date,closed:z.boolean(),unclassified:cents,history:z.array(change.extend({closed:z.boolean()})),
    goals:z.array(change.extend(goal.shape)),banks:z.array(z.object({id,name:z.string(),internal:cents,statement:cents.nullable(),
      statement_pending:cents,cash_pending:cents}))}),
  bank:z.object({
    statements:z.array(z.object({id,booked_on:date,amount:cents,reference:z.string(),suggested:id.nullable()})),
    movements:z.array(z.object({id,effective_on:date,amount:cents,kind:z.string()})),
    history:z.array(match),balances:z.array(change.extend({balance:cents})),
  }),
};
export type ControllerResult<K extends keyof typeof controllerResults> = z.infer<typeof controllerResults[K]>;
export const statementLabels = {
  gross:'Receita bruta',deductions:'Deduções',net:'Receita líquida',direct:'Custos diretos',gross_result:'Resultado bruto',
  admin:'Despesas administrativas',commercial:'Despesas comerciais',operating:'Resultado operacional',financial:'Resultado financeiro',
  other:'Outros resultados',result:'Resultado gerencial',unclassified:'Movimentos sem classificação',
} as const;
