import { z } from 'zod';

export const sources=['financial','operations','commercial','inventory','lab'] as const;
export const metricKeys={
  financial:['net','cost','expense','margin','result','cashNet','delinquency','overdue','receivable','payable','revenueGoal','resultGoal'],
  operations:['occupation','configured','usable','reserved','attendance','completed','noShow','wait'],
  commercial:['conversion','leads','converted','open','followups','lateFollowups','estimate','approved','ticket'],
  inventory:['critical','expiredLots','expiringLots','stockValue','materialCost'],
  lab:['delivered','onTime','labOverdue','rework','labCost'],
} as const;
export const topics=['executive',...sources] as const;
const section=z.enum(sources);
export const periodNames={month:'Este mês',previous:'Mês passado',quarter:'Este trimestre',year:'Este ano',custom:'Período personalizado'} as const;
const presets=['month','previous','quarter','year','custom'] as const;
export const toolQuery=z.strictObject({
  section:z.enum(topics),metric:z.enum([...Object.values(metricKeys).flat(),'availability','goals']).optional(),
  period:z.enum(presets),regime:z.enum(['cash','accrual']),from:z.iso.date().optional(),to:z.iso.date().optional(),
});
export type ToolQuery=z.infer<typeof toolQuery>;
export type Topic=ToolQuery['section'];

const observation=z.discriminatedUnion('state',[
  z.strictObject({state:z.literal('value'),value:z.string().regex(/^-?\d{1,30}(\.\d{1,6})?$/)}),
  z.strictObject({state:z.enum(['empty','unavailable']),value:z.null()}),
]);
const metrics=z.partialRecord(z.enum(Object.values(metricKeys).flat()),observation);
const calendar=z.iso.date();
const goalKey=z.enum(['leads','converted','completed','delivered']);
export const evidence=z.strictObject({
  sections:z.array(z.strictObject({section,from:calendar,to:calendar,previousFrom:calendar,previousTo:calendar,
    metrics,previous:metrics,goals:z.array(z.strictObject({month:calendar,key:goalKey,target:z.int().min(0).max(1_000_000)})).max(48)})).max(5),
  availability:z.array(z.strictObject({day:calendar,times:z.array(z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/)).max(144)})).max(7),
  updated:z.iso.datetime({offset:true}),
});
export type Evidence=z.infer<typeof evidence>;
export type Observation=z.infer<typeof observation>;

const count=(min:number,max:number)=>z.int().min(min).max(max);
export const policy=z.strictObject({
  enabled:z.boolean(),hours:count(1,168),retention:count(1,30),
  request_bytes:count(1500,24000),user_bytes:count(1500,2_000_000),clinic_bytes:count(1500,10_000_000),
  user_calls:count(1,1000),clinic_calls:count(1,5000),user_parallel:count(1,3),clinic_parallel:count(1,10),timeout_ms:count(250,4000),
}).refine((p)=>p.request_bytes<=p.user_bytes&&p.user_bytes<=p.clinic_bytes&&p.user_calls<=p.clinic_calls&&p.user_parallel<=p.clinic_parallel);
export type Policy=z.infer<typeof policy>;
export const options=z.strictObject({
  sections:z.array(section).max(5),manage:z.boolean(),enabled:z.boolean(),retention:count(1,30),timeout:count(250,4000),policy:policy.nullable(),
  usage:z.strictObject({calls:z.int().nonnegative(),bytes:z.int().nonnegative(),limitCalls:z.int().positive(),limitBytes:z.int().positive(),hours:count(1,168)}),
});
export type Options=z.infer<typeof options>;
const recordFields={id:z.uuid(),query:toolQuery,facts:evidence,state:z.enum(['complete','degraded'])};
export const record=z.strictObject({...recordFields,created:z.iso.datetime({offset:true})});
export type HistoryEntry=z.infer<typeof record>;
export const history=z.array(record).max(20);
export const reservation=z.strictObject({id:z.uuid(),facts:evidence,timeout:count(250,4000)});

export const suggestionKeys=['receivables','occupancy','followups','stock','lab'] as const;
export const suggestionNotes={
  receivables:'Revise os recebíveis em atraso na Controladoria antes de decidir o acompanhamento.',
  occupancy:'Confira as janelas livres na Agenda Pro antes de propor ajustes na oferta.',
  followups:'Revise as tarefas comerciais vencidas e confirme a próxima ação com o responsável.',
  stock:'Confira os lotes e saldos críticos no Estoque antes de planejar reposição.',
  lab:'Valide os prazos em atraso com o responsável pelo Laboratório.',
};
const references=z.string().regex(/^(financial|operations|commercial|inventory|lab)\.[A-Za-z]+$/);
export const decision=z.strictObject({focus:z.array(references).max(10),suggestions:z.array(z.enum(suggestionKeys)).max(5)});
export type Decision=z.infer<typeof decision>;
export const answer=z.strictObject({...recordFields,decision});
export type Answer=z.infer<typeof answer>;
export const request=z.discriminatedUnion('action',[
  z.strictObject({action:z.literal('ask'),question:z.string().trim().min(2).max(400),previous:z.uuid().optional()}),
  z.strictObject({action:z.literal('history')}),
  z.strictObject({action:z.literal('options')}),
  z.strictObject({action:z.literal('delete'),id:z.uuid().nullable()}),
  z.strictObject({action:z.literal('manage'),policy}),
]);
