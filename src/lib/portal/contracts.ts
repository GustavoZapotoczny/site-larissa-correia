import { z } from 'zod';

export const uuid=z.uuid();
export const code=z.string().regex(/^[a-f0-9]{64}$/);
const date=z.iso.date();
const page=z.int().min(0).max(100).optional();
const text=(limit:number,minimum=0)=>z.string().trim().min(minimum).max(limit);
const channel=z.enum(['email','sms','whatsapp']);
const money=z.string().regex(/^-?\d+$/);
const timestamp=z.string();
const kind=z.enum(['treatment','document','budget','receipt']);
const stage=z.enum(['planned','performed','followup']);
const state=z.enum(['pending','accepted','declined']);
const requestKind=z.enum(['schedule','move','cancel','attendance','message','profile','access','correction','privacy']);
const query=z.discriminatedUnion('op',[
  z.strictObject({op:z.enum(['home','profile','agenda','treatment','documents','financial','requests']),page}),
  z.strictObject({op:z.literal('slots'),id:uuid.optional(),service:uuid.optional(),day:date}),
]);
const slot={staff:uuid,day:date,time:z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/)};
export const patientCommand=z.discriminatedUnion('op',[
  z.strictObject({op:z.literal('schedule'),service:uuid,...slot}),
  z.strictObject({op:z.literal('move'),id:uuid,...slot}),
  z.strictObject({op:z.enum(['cancel','attendance']),id:uuid}),
  z.strictObject({op:z.enum(['message','profile','access','correction','privacy']),message:text(1000,3)}),
  z.strictObject({op:z.literal('consent'),channel,accepted:z.literal(true)}),
  z.strictObject({op:z.literal('revoke'),channel}),
  z.strictObject({op:z.literal('block')}),
]);
export const patientRequest=z.discriminatedUnion('action',[
  z.strictObject({action:z.literal('read'),query}),
  z.strictObject({action:z.literal('write'),key:uuid,command:patientCommand}),
  z.strictObject({action:z.literal('file'),id:uuid}),
]);
const staffQuery=z.discriminatedUnion('op',[
  z.strictObject({op:z.enum(['identity','people']),search:text(100,2),page}),
  z.strictObject({op:z.literal('requests'),state:state.optional(),page}),
  z.strictObject({op:z.enum(['candidates','releases']),patient:uuid,page}),
]);
const identityFields={patient:uuid,validated:z.literal(true),reason:text(200,3)};
const staffCommand=z.discriminatedUnion('op',[
  z.strictObject({op:z.literal('issue'),account:uuid,...identityFields}),
  z.strictObject({op:z.enum(['revoke-invite','block']),...identityFields}),
  z.strictObject({op:z.literal('decide'),id:uuid,decision:z.enum(['accepted','declined']),reason:text(500,3)}),
  z.strictObject({op:z.literal('publish'),id:uuid,patient:uuid,kind,title:text(120,3),stage:stage.optional(),guidance:text(1200).optional()}),
  z.strictObject({op:z.literal('retract'),id:uuid}),
]);
export const staffRequest=z.discriminatedUnion('action',[
  z.strictObject({action:z.literal('read'),query:staffQuery}),
  z.strictObject({action:z.literal('write'),key:uuid,command:staffCommand}),
]);

const release=z.object({id:uuid,title:z.string(),stage:stage.nullable(),guidance:z.string().nullable(),
  released_at:timestamp,version:z.int(),state:z.enum(['available','cancelled','replaced','revoked']),professional:z.string().nullable()});
const summary=z.object({name:z.string(),phone:z.string().nullable(),email:z.string().nullable(),
  next:z.object({id:uuid,start:timestamp,service:z.string(),professional:z.string()}).nullable(),
  preferences:z.object({blocked:z.boolean(),channels:z.record(channel,z.string().nullable()),history:z.array(z.object({
    channel:channel.nullable(),action:z.string(),legal_basis:z.string(),recorded_at:timestamp,
  }))}).nullable(),
});
const part=z.object({number:z.int(),due:date,amount:money,paid:money,balance:money,status:z.string()});
export const patientResults={
  home:summary,profile:summary,treatment:z.array(release),documents:z.array(release),write:z.object({id:uuid}),
  agenda:z.object({services:z.array(z.object({id:uuid,name:z.string()})),visits:z.array(z.object({
    id:uuid,starts_at:timestamp,ends_at:timestamp,status:z.string(),professional:z.string(),service:z.string(),actionable:z.boolean(),attendance:z.boolean(),
  }))}),
  slots:z.array(z.object({staff:uuid,professional:z.string(),time:z.string()})),
  financial:z.object({titles:z.array(z.object({id:uuid,created_at:timestamp,amount:money,parts:z.array(part),
    payments:z.array(z.object({id:uuid,day:date,kind:z.enum(['post','reverse']),amount:money}))})),
    releases:z.array(z.object({id:uuid,kind:z.enum(['budget','receipt']),title:z.string(),released_at:timestamp,amount:money.nullable(),state:z.string().nullable()}))}),
  requests:z.array(z.object({id:uuid,kind:requestKind,state,created_at:timestamp,decided_at:timestamp.nullable(),response:z.string().nullable(),
    desired_day:date.nullable(),desired_start:z.string().nullable()})),
  file:z.object({title:z.string(),kind:z.enum(['prescription','certificate','attendance','receipt']),version:z.int(),issued:timestamp,
    facts:z.object({patient:z.string().nullable().optional(),professional:z.string().nullable().optional(),visitDate:z.string().nullable().optional(),
      arrival:z.string().nullable().optional(),departure:z.string().nullable().optional(),amount:money.optional()}),
    content:z.object({leave:z.string().nullable().optional(),medications:z.array(z.object({
      name:z.string(),strength:z.string(),presentation:z.string(),instructions:z.string(),route:z.string(),duration:z.string(),quantity:z.string(),
    })).optional()}),
  }),
};
const people=z.array(z.object({id:uuid,name:z.string(),state:z.enum(['pending','active','blocked']).nullable()}));
export const staffResults={
  identity:people,people,
  requests:z.array(z.object({id:uuid,patient:z.string(),kind:requestKind,state,created_at:timestamp,message:z.string().nullable(),
    desired_day:date.nullable(),desired_start:z.string().nullable(),service:z.string().nullable(),professional:z.string().nullable()})),
  candidates:z.array(z.object({id:uuid,kind,name:z.string()})),
  releases:z.array(z.object({id:uuid,kind,title:z.string(),version:z.int(),released_at:timestamp,revoked_at:timestamp.nullable()})),
  write:z.object({id:uuid}),
};
export type PatientQuery=z.infer<typeof query>;
export type PatientCommand=z.infer<typeof patientCommand>;
export type StaffQuery=z.infer<typeof staffQuery>;
export type StaffCommand=z.infer<typeof staffCommand>;
export type PatientResult<K extends keyof typeof patientResults>=z.infer<(typeof patientResults)[K]>;
export type StaffResult<K extends keyof typeof staffResults>=z.infer<(typeof staffResults)[K]>;

export const requestNames={schedule:'Agendamento',move:'Remarcação',cancel:'Cancelamento',attendance:'Confirmação de comparecimento',
  message:'Mensagem à clínica',profile:'Atualização cadastral',access:'Acesso a dados',correction:'Correção de dados',privacy:'Solicitação de privacidade'};
export const requestStates={pending:'Aguardando análise',accepted:'Aceita',declined:'Recusada'};
export const releaseNames={treatment:'Tratamento',document:'Documento',budget:'Orçamento',receipt:'Comprovante'};
export const stageNames={planned:'Planejamento',performed:'Realizado',followup:'Acompanhamento'};
export const channelNames={email:'E-mail',sms:'SMS',whatsapp:'WhatsApp'};
export const appointmentNames:Record<string,string>={solicitado:'Solicitada',confirmado:'Confirmada',concluido:'Concluída',
  cancelado:'Cancelada','nao-compareceu':'Falta'};
export const proposalNames:Record<string,string>={presented:'Apresentado',approved:'Aprovado',partial:'Aprovado em parte',declined:'Recusado',expired:'Vencido'};
export const paymentNames:Record<string,string>={open:'Em aberto',overdue:'Vencida',paid:'Paga',cancelled:'Cancelada',partial:'Parcial'};
export const formatDate=(value:string)=>value.slice(0,10).split('-').reverse().join('/');
export const formatMoment=(value:string)=>new Intl.DateTimeFormat('pt-BR',{dateStyle:'short',timeStyle:'short',timeZone:'America/Sao_Paulo'}).format(new Date(value));
export const brl=(value:string)=>'R$ '+new Intl.NumberFormat('pt-BR',{minimumFractionDigits:2,maximumFractionDigits:2}).format(Number(value)/100);

export const views={inicio:'Início',agenda:'Agenda',tratamento:'Tratamento',financeiro:'Financeiro',documentos:'Documentos',comunicacao:'Comunicação',perfil:'Perfil'} as const;
