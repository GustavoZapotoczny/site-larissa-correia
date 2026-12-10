import { z } from 'zod';

export const crmGrants=['crm.read','crm.write','crm.assign','crm.values','crm.care','crm.privacy','crm.campaign'] as const;
export const stageLabels={new:'Novo contato',contacted:'Contato realizado',scheduled:'Avaliação agendada',evaluated:'Avaliação realizada',
  presented:'Orçamento apresentado',negotiation:'Em negociação',converted:'Convertido',lost:'Perdido'} as const;
export const sourceLabels={website:'Site',instagram:'Instagram',whatsapp:'WhatsApp',phone:'Telefone',referral:'Indicação',other:'Outros'} as const;
export const channelLabels={website:'Site',instagram:'Instagram',whatsapp:'WhatsApp',phone:'Telefone',email:'E-mail',sms:'SMS',in_person:'Presencial',other:'Outro'} as const;
export const priorityLabels={normal:'Normal',high:'Alta',urgent:'Urgente'} as const;
export const taskLabels={contact:'Acompanhamento comercial',budget:'Orçamento pendente',no_show:'Falta na agenda',care:'Retorno assistencial',
  reactivation:'Reativação promocional'} as const;
export const taskStateLabels={open:'Em aberto',done:'Concluída',cancelled:'Cancelada'} as const;
export const outcomeLabels={reached:'Contato realizado',unanswered:'Sem resposta',declined:'Recusou',requested_return:'Solicitou retorno'} as const;
export const preferenceLabels={consent:'Registrar consentimento',revoke:'Revogar consentimento',block:'Bloquear marketing',unblock:'Desbloquear marketing'} as const;
export const campaignLabels={draft:'Rascunho',planned:'Planejada',archived:'Arquivada'} as const;

const keys=<T extends Record<string,string>>(labels:T)=>(Object.keys(labels) as (keyof T&string)[]);
const stage=z.enum(keys(stageLabels));
const origin=z.enum(keys(sourceLabels));
const channel=z.enum(keys(channelLabels));
const priority=z.enum(keys(priorityLabels));
const purpose=z.enum(['relationship','care','promotion']);
const promotion=z.enum(['whatsapp','email','sms']);
const taskKind=z.enum(keys(taskLabels));
const taskState=z.enum(keys(taskStateLabels));
const campaignState=z.enum(keys(campaignLabels));
const pref=z.enum(keys(preferenceLabels));
const outcome=z.enum(keys(outcomeLabels));
const id=z.uuid();
const date=z.iso.date();
const number=z.number().int().nonnegative();
const cents=number.max(10_000_000_000);
const timestamp=z.string();
const text=(max:number,min=0)=>z.string().trim().min(min).max(max);
const reason=text(300);
const contacts={name:text(100).optional(),phone:z.string().regex(/^\+55[1-9][0-9]{9,10}$/).optional(),email:z.email().max(180).optional()};
const fields={interest:text(160,2),priority,nextAction:text(160).optional(),estimate:cents.nullable().optional(),owner:id.optional()};
export const crmCommand=z.discriminatedUnion('op',[
  z.strictObject({op:z.literal('create'),patient:id.optional(),appointment:id.optional(),origin,channel,...contacts,...fields,reviewed:z.boolean().optional()}),
  z.strictObject({op:z.literal('edit'),id,version:number,...fields}),
  z.strictObject({op:z.literal('identity'),id,version:number,patient:id,reason:text(300,3)}),
  z.strictObject({op:z.literal('link'),id,version:number,appointment:id.optional(),budget:id.optional()}),
  z.strictObject({op:z.literal('move'),id,version:number,stage,reason:reason.optional()}),
  z.strictObject({op:z.literal('preference'),id,preference:pref,channel:promotion.optional(),evidence:text(160,3)}),
  z.strictObject({op:z.literal('task'),id,kind:taskKind,purpose,appointment:id.optional(),owner:id.optional(),channel:promotion.optional(),
    name:text(120,2),due:date,remind:date,priority}),
  z.strictObject({op:z.literal('task-edit'),id,version:number,purpose,state:taskState,due:date.optional(),remind:date.optional(),priority:priority.optional(),reason:reason.optional()}),
  z.strictObject({op:z.literal('contact'),id,purpose,task:id.optional(),channel,outcome,occurred:z.iso.datetime({offset:true})}),
  z.strictObject({op:z.literal('campaign'),id:id.optional(),version:number.optional(),name:text(100,3),purpose:text(160,3),basis:z.literal('consent'),
    channel:promotion,origin:origin.optional(),template:text(1600,3),state:campaignState}),
]);
const page=number.max(10000).optional();
const search=text(120).optional();
const filters={page,search,stage:stage.optional(),origin:origin.optional(),owner:id.optional()};
export const crmQuery=z.discriminatedUnion('op',[
  z.strictObject({op:z.literal('board'),...filters}),z.strictObject({op:z.literal('list'),...filters}),
  z.strictObject({op:z.literal('metrics'),page,origin:origin.optional(),owner:id.optional(),from:date.optional(),to:date.optional()}),
  z.strictObject({op:z.literal('inbox'),page,search}),z.strictObject({op:z.literal('people'),search}),
  z.strictObject({op:z.literal('duplicates'),...contacts}),z.strictObject({op:z.literal('owners')}),
  z.strictObject({op:z.literal('opportunity'),id,page}),z.strictObject({op:z.literal('evidence'),id}),
  z.strictObject({op:z.literal('tasks'),id:id.optional(),page,search,state:taskState.optional()}),
  z.strictObject({op:z.literal('task-history'),id,page}),z.strictObject({op:z.literal('campaigns'),page,search}),
  z.strictObject({op:z.literal('preview'),id,page}),z.strictObject({op:z.literal('recover'),id}),
]);
export const crmRequest=z.discriminatedUnion('action',[
  z.strictObject({action:z.literal('read'),query:crmQuery}),
  z.strictObject({action:z.literal('write'),key:id,command:crmCommand}),
]);
const answer=z.object({id});
const person=z.object({id,name:z.string()});
const appointment=z.object({id,status:z.string(),starts:timestamp});
const budget=z.object({id,status:z.string(),presented_at:timestamp.nullable(),approved_at:timestamp.nullable(),approved:number.nullable().optional()});
const commercial=z.object({id,stage,priority,origin,owner:id,version:number,name:z.string(),interest:z.string().nullable(),
  nextAction:z.string().nullable(),estimate:number.nullable()});
const list=z.object({rows:z.array(commercial),more:z.boolean(),counts:z.partialRecord(stage,number)});
const task=z.object({id,version:number,owner:id,opportunity:id,purpose,kind:taskKind,title:z.string(),state:taskState,due:date,remind:date,
  priority,name:z.string(),channel:promotion.nullable(),overdue:z.boolean(),reminder:z.boolean(),blocked:z.boolean()});
const campaign=z.object({id,name:z.string(),purpose:z.string(),legal_basis:z.literal('consent'),channel:promotion,
  origin:origin.nullable(),template:z.string(),state:campaignState,version:number});
export const crmResults={
  write:answer,recover:answer.nullable(),
  board:list,list,owners:z.array(z.object({id,label:z.string()})),people:z.array(person),
  inbox:z.array(person.extend({protocol:z.string(),received:timestamp,status:z.string()})),
  duplicates:z.object({patients:z.array(person),existingLead:z.boolean()}),
  evidence:z.object({appointments:z.array(appointment.extend({protocol:z.string()})),budgets:z.array(z.object({id,created:timestamp,status:z.string()}))}),
  opportunity:commercial.extend({channel,patient:id.nullable(),created:timestamp,phone:z.string().nullable(),email:z.string().nullable(),
    appointment:appointment.nullable(),budget:budget.nullable(),
    history:z.array(z.object({version:number,operation:z.string(),stage,actor:id,owner:id,reason:z.string().nullable(),date:timestamp,
      snapshot:z.object({interest:z.string(),priority,estimate:number.nullable().optional(),next_action:z.string().nullable()}).nullable()})),
    interactions:z.array(z.object({id,channel,purpose,outcome,actor:id,happened_at:timestamp})),
    preferences:z.object({blocked:z.boolean(),channels:z.record(promotion,z.boolean()),history:z.array(z.object({
      id,channel:promotion.nullable(),action:pref,legal_basis:z.string(),source_note:z.string(),actor:id,recorded_at:timestamp,
    }))}).nullable(),
  }),
  tasks:z.array(task), 'task-history':z.array(z.object({version:number,state:taskState,actor:id,detail:z.string().nullable(),due:date,remind:date,priority,happened_at:timestamp})),
  campaigns:z.array(campaign),preview:z.object({audience:number,message:z.string(),
    history:z.array(z.object({version:number,actor:id,happened_at:timestamp,snapshot:campaign}))}),
  metrics:z.object({cohort:number,origins:z.partialRecord(origin,number),stages:z.partialRecord(stage,number),meanDays:z.number().nullable(),
    open:number,lost:number,lossReasons:z.array(z.object({reason:z.string(),total:number})),presented:number.nullable(),approved:number.nullable(),
    approvedValue:number.nullable(),estimatedValue:number.nullable(),overdue:number,
    owners:z.array(z.object({owner:id,acquired:number,converted:number,lost:number,open:number})),
    reactivation:z.object({patients:number,done:number})}),
};
export type CrmStage=z.infer<typeof stage>;
export type CrmCommand=z.infer<typeof crmCommand>;
export type CrmQuery=z.infer<typeof crmQuery>;
export type CrmResult<K extends keyof typeof crmResults>=z.infer<(typeof crmResults)[K]>;

export const transitions:Record<CrmStage,readonly CrmStage[]>={
  new:['contacted','lost'],contacted:['scheduled','evaluated','lost'],scheduled:['contacted','evaluated','lost'],
  evaluated:['presented','lost'],presented:['negotiation','converted','lost'],negotiation:['presented','converted','lost'],
  converted:[],lost:['contacted'],
};
export function crmGrant(command:CrmCommand){
  if(command.op==='preference')return 'crm.privacy';
  if(command.op==='campaign')return 'crm.campaign';
  if('purpose' in command && command.purpose==='care')return 'crm.care';
  return 'crm.write';
}
