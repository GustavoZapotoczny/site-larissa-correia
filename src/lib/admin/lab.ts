import { z } from 'zod';

export const labGrants=['lab.read','lab.manage','lab.request','lab.operate','lab.receive','lab.inspect','lab.install','lab.finance','lab.schedule'] as const;
export type LabGrant=typeof labGrants[number];
export const labStates={
  draft:'Rascunho',requested:'Solicitado',sent:'Enviado ao laboratório',production:'Em produção',proof:'Aguardando prova',
  adjustment:'Em ajuste',finished:'Finalizado pelo laboratório',received:'Recebido pela clínica',checked:'Conferido',
  installed:'Instalado ou entregue',cancelled:'Cancelado',
} as const;
export const labEventNames={proof:'Prova realizada',divergence:'Divergência',delay:'Atraso',return:'Devolução',rework:'Retrabalho',warranty:'Garantia',resolved:'Resolvido'} as const;
export const labTransitions={
  draft:{requested:'lab.request',cancelled:'lab.request'},requested:{sent:'lab.operate',cancelled:'lab.operate'},
  sent:{production:'lab.operate',cancelled:'lab.operate'},production:{proof:'lab.operate',finished:'lab.operate',cancelled:'lab.operate'},
  proof:{adjustment:'lab.inspect',finished:'lab.operate',cancelled:'lab.operate'},
  adjustment:{production:'lab.operate',proof:'lab.operate',finished:'lab.operate',cancelled:'lab.operate'},
  finished:{received:'lab.receive'},received:{checked:'lab.inspect',adjustment:'lab.inspect'},checked:{installed:'lab.install'},
  installed:{},cancelled:{},
} as const;
export const eventGrant={proof:'lab.inspect',divergence:'lab.inspect',delay:'lab.operate',return:'lab.operate',rework:'lab.operate',warranty:'lab.operate',resolved:'lab.inspect'} as const;

const id=z.uuid(), date=z.iso.date(), text=z.string().trim(), version=z.number().int().min(0), integer=z.number().int();
const cents=integer.min(0).max(1e9), days=integer.min(1).max(365), reason=text.max(500);
const state=z.enum(labStatesToArray()), event=z.enum(['proof','divergence','delay','return','rework','warranty','resolved']);
function labStatesToArray(){return ['draft','requested','sent','production','proof','adjustment','finished','received','checked','installed','cancelled'] as const;}
const reference=z.object({kind:z.enum(['impression','digital-model','photo','stl']),code:text.regex(/^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/)});
const specification=z.object({
  material:text.min(2).max(120),shade:text.max(80).optional(),technical:text.max(1000).optional(),
  teeth:z.array(integer).max(32).optional(),arch:z.enum(['upper','lower','both']).optional(),references:z.array(reference).max(12).optional(),
});
const contract={...specification.shape,due:date.optional(),quantity:integer.min(1).max(100),price:cents,reason:reason.optional()};
const revision={id,version:version.min(1)};
const command=z.discriminatedUnion('op',[
  z.strictObject({op:z.literal('partner'),supplier:id,version,specialties:text.min(2).max(200),contact:text.max(160).optional(),
    email:z.union([z.email().max(160),z.literal('')]).optional(),phone:text.max(40).optional(),days,terms:text.max(400).optional(),active:z.boolean()}),
  z.strictObject({op:z.literal('service'),id:id.optional(),supplier:id,version,code:text.max(40).optional(),name:text.min(2).max(120),price:cents,days,active:z.boolean()}),
  z.strictObject({op:z.literal('create'),plan:id,item:id,appointment:id,service:id,...contract}),
  z.strictObject({op:z.literal('edit'),...revision,...contract,reason}),
  z.strictObject({op:z.literal('transition'),...revision,state,date:date.optional(),appointment:id.optional(),confirm:z.boolean().optional(),reason}),
  z.strictObject({op:z.literal('event'),...revision,kind:event,date:date.optional(),related:id.optional(),appointment:id.optional(),reason}),
  z.strictObject({op:z.literal('schedule'),...revision,kind:z.enum(['proof','installation']),service:id,date,time:z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/)}),
  z.strictObject({op:z.literal('payable'),...revision,center:id,category:id,date,due:date,parts:integer.min(1).max(48),reason}),
  z.strictObject({op:z.literal('cost'),...revision,center:id,date,reason}),
  z.strictObject({op:z.literal('consume'),...revision,lot:id,center:id,quantity:integer.min(1).max(1e12),appointment:id,date,confirm:z.literal(true),reason}),
]);
const filters={patient:id.optional(),supplier:id.optional(),plan:id.optional(),page:integer.min(0).max(10000).optional(),
  search:text.max(120).optional(),state:z.union([state,z.enum(['all','overdue'])]).optional(),from:date.optional(),to:date.optional()};
const query=z.discriminatedUnion('op',[
  z.strictObject({op:z.enum(['options','orders','metrics']),...filters}),
  z.strictObject({op:z.enum(['order','recover','partner-history']),id}),
]);
export const labRequest=z.discriminatedUnion('action',[
  z.strictObject({action:z.literal('read'),query}),z.strictObject({action:z.literal('write'),key:id,command}),
]);
export type LabCommand=z.infer<typeof command>;
export type LabQuery=z.infer<typeof query>;
export function labGrant(cmd:LabCommand):LabGrant|null {
  switch(cmd.op){
    case 'partner':case 'service':return 'lab.manage';
    case 'create':case 'edit':return 'lab.request';
    case 'event':return eventGrant[cmd.kind];
    case 'payable':case 'cost':return 'lab.finance';
    case 'schedule':return 'lab.schedule';
    case 'consume':return 'lab.install';
    default:return null;
  }
}

const choice=z.object({id,name:z.string()});
const appointment=z.object({id,starts_at:z.string(),protocol:z.string()});
const partner=z.object({id,name:z.string(),version,active:z.boolean(),days,specialties:z.string(),
  contact:z.string().nullable(),phone:z.string().nullable(),email:z.string().nullable(),terms:z.string().nullable()});
const service=z.object({id,supplier:id,code:z.string(),version,name:z.string(),price:cents.nullable(),days,active:z.boolean()});
const list=z.object({id,number:integer,state,expected_on:date,requested_on:date.nullable(),version,created_at:z.string(),
  work:z.string(),laboratory:z.string(),patient:z.string().nullable(),total:integer.nullable(),overdue:z.boolean()});
const record=z.object({actor:id,date});
const resultId=z.object({id});
export const labResults={
  options:z.object({suppliers:z.array(choice),partners:z.array(partner),catalog:z.array(service),categories:z.array(choice),
    centers:z.array(choice),agendaServices:z.array(choice),plans:z.array(z.object({id,title:z.string(),patient_id:id,patient:z.string(),
      items:z.array(choice),appointments:z.array(appointment)}))}),
  orders:z.array(list),
  metrics:z.object({stages:z.record(z.string(),integer),due:integer,late:integer,production:z.number().nullable(),reworks:integer,cost:integer.nullable(),
    suppliers:z.array(z.object({laboratory:z.string(),delivered:integer,on_time:integer,late:integer,reworks:integer,cost:integer.nullable()}))}),
  order:z.object({id,number:integer,version,state,expected_on:date,requested_on:date.nullable(),quantity:integer,price:cents.nullable(),
    total:integer.nullable(),work:z.string(),laboratory:z.string(),patient:z.string().nullable(),professional:z.string().nullable(),
    patient_id:id.nullable(),plan:id.nullable(),origin_appointment:id.nullable(),record:id.nullable(),payable:id.nullable(),
    cost:z.object({id,date,amount:integer}).nullable(),
    versions:z.array(record.extend({version,state,action:z.string(),expected_on:date,quantity:integer,price:cents.nullable(),
      specification:specification.extend({arch:z.enum(['upper','lower','both']).nullable()}).nullable(),note:z.string().nullable(),appointment:id.nullable()})),
    events:z.array(record.extend({id,kind:event,reason:z.string().nullable(),related:id.nullable(),resolved:z.boolean()})),
    appointments:z.array(z.object({id,purpose:z.enum(['proof','installation']),starts_at:z.string(),status:z.string()})),
    stock:z.array(z.object({id,date,quantity:integer,name:z.string(),unit:z.string()}))}),
  'partner-history':z.object({partner:z.array(z.object({version,specialties:z.string(),contact:z.string(),email:z.string(),phone:z.string(),
      terms:z.string(),lead_days:days,active:z.boolean(),actor:id,created_at:z.string()})),
    catalog:z.array(z.object({code:z.string(),version,name:z.string(),reference_price:cents,lead_days:days,active:z.boolean(),actor:id,created_at:z.string()}))}),
  recover:resultId.nullable(),write:resultId,
};
export type LabResult<K extends keyof typeof labResults>=z.infer<typeof labResults[K]>;
