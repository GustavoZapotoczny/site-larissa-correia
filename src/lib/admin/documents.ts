import { z } from 'zod';
import { clinicalId } from './clinical';

export const documentsPath = '/admin/documentos-clinicos';
export const documentGrants = ['documents.clinical','documents.attendance','documents.write','documents.finalize','documents.cancel'] as const;
export const documentKinds = {
  prescription: 'Receituário odontológico',
  certificate: 'Atestado odontológico',
  attendance: 'Declaração de comparecimento e horas',
} as const;
export const documentStates = { draft:'Rascunho', final:'Finalizado para teste', cancelled:'Cancelado' } as const;
export const documentOperations = { create:'Criação', revise:'Revisão', finalize:'Finalização', cancel:'Cancelamento', replace:'Substituição' } as const;
export const documentWarning = 'MODELO FICTÍCIO — SEM VALIDADE';
export const medicationFields = {
  name:'Medicamento informado', strength:'Concentração', presentation:'Apresentação', instructions:'Posologia',
  route:'Via de administração', duration:'Duração', quantity:'Quantidade',
} as const;
export const medicationKeys = Object.keys(medicationFields) as (keyof typeof medicationFields)[];
export const documentKind = z.enum(['prescription','certificate','attendance']);
const documentState = z.enum(['draft','final','cancelled']);
export const documentVersion = z.number().int().min(1).max(2147483646);
const medicationText = z.string().trim().min(1).max(400);
const medication = z.object({
  name:medicationText, strength:medicationText, presentation:medicationText, instructions:medicationText,
  route:medicationText, duration:medicationText, quantity:medicationText,
}).strict();
export const prescriptionContent = z.object({
  medications:z.array(medication).min(1).max(16), notes:z.string().trim().max(2000),
}).strict();
export const certificateContent = z.object({ leave:z.string().trim().min(1).max(300), notes:z.string().trim().max(2000) }).strict();
const attendanceContent = z.object({}).strict();
const content = z.union([prescriptionContent,certificateContent,attendanceContent]);
const idVersion = { id:clinicalId, version:documentVersion };
const write = z.discriminatedUnion('op', [
  z.object({op:z.literal('create'),kind:documentKind,appointment:clinicalId,record:clinicalId.nullable(),content}).strict(),
  z.object({op:z.literal('revise'),...idVersion,content}).strict(),
  z.object({op:z.literal('finalize'),...idVersion}).strict(),
  z.object({op:z.literal('cancel'),...idVersion,reason:z.string().trim().min(1).max(500)}).strict(),
  z.object({op:z.literal('replace'),...idVersion,reason:z.string().trim().min(1).max(500),content}).strict(),
]);
export const documentFilters = z.object({
  patient:z.string().trim().max(100), professional:z.string().trim().max(100), kind:z.union([documentKind,z.literal('')]),
  state:z.union([documentState,z.literal('')]), date:z.union([z.iso.date(),z.literal('')]), page:z.number().int().min(0).max(100),
}).strict();
export const documentRequest = z.discriminatedUnion('action',[
  z.object({action:z.literal('list'),filters:documentFilters}).strict(),
  z.object({action:z.literal('encounters'),kind:documentKind,query:z.string().trim().max(100),lineage:clinicalId.optional()}).strict(),
  z.object({action:z.literal('write'),key:clinicalId,command:write}).strict(),
]);
const snapshot = z.object({
  id:clinicalId,state:documentState,version:documentVersion,issuedAt:z.string().nullable(),replaces:clinicalId.nullable(),
});
const facts = z.object({patient:z.string(),professional:z.string(),visitDate:z.iso.date()});
export const documentDetail = z.object({
  document:z.discriminatedUnion('kind',[
    snapshot.extend({kind:z.literal('prescription'),facts,content:prescriptionContent}),
    snapshot.extend({kind:z.literal('certificate'),facts,content:certificateContent}),
    snapshot.extend({kind:z.literal('attendance'),facts:facts.extend({arrival:z.string(),departure:z.string(),seconds:z.number().int().nonnegative()}),content:attendanceContent}),
  ]),
  current:documentState,successor:clinicalId.nullable(),substituted:z.boolean(),
  history:z.array(z.object({version:documentVersion,operation:z.enum(['create','revise','finalize','cancel','replace']),
    reason:z.string().nullable(),actor:clinicalId,date:z.string()})),
});
export const documentRows = z.object({more:z.boolean(),rows:z.array(z.object({
  id:clinicalId,kind:documentKind,state:documentState,version:documentVersion,patient:z.string(),professional:z.string(),date:z.string(),
}))});
export const documentEncounters = z.array(z.object({
  appointment:clinicalId,patient:z.string(),professional:z.string(),visitAt:z.string(),
  records:z.array(z.object({id:clinicalId,date:z.string()})),
}));

export type DocumentKind = z.infer<typeof documentKind>;
export type DocumentDetail = z.infer<typeof documentDetail>;
export type DocumentCommand = z.infer<typeof write>;
export type DocumentContent = z.infer<typeof content>;
export type DocumentEncounters = z.infer<typeof documentEncounters>;
export type DocumentRows = z.infer<typeof documentRows>;
export type DocumentFilters = z.infer<typeof documentFilters>;

const durationList = new Intl.ListFormat('pt-BR',{type:'conjunction'});
function duration(seconds:number) {
  const units = [
    [Math.floor(seconds / 3600),'hora','horas'],
    [Math.floor(seconds % 3600 / 60),'minuto','minutos'],
    [seconds % 60,'segundo','segundos'],
  ] as const;
  return durationList.format(units.flatMap(([value,singular,plural]) =>
    value ? [value + ' ' + (value===1?singular:plural)] : [])) || '0 segundos';
}
export const documentDateTime = (value:string) =>
  new Intl.DateTimeFormat('pt-BR',{dateStyle:'short',timeStyle:'short',timeZone:'America/Sao_Paulo'}).format(new Date(value));
export function documentSections(doc:DocumentDetail['document']) {
  const base = [['Paciente',doc.facts.patient],['Profissional responsável',doc.facts.professional],
    ['CRO e UF','Identificação de teste sem registro profissional informado'],
    ['Data de atendimento ou comparecimento',doc.facts.visitDate.split('-').reverse().join('/')]];
  if (doc.issuedAt) base.push(['Emissão interna de teste',documentDateTime(doc.issuedAt)]);
  switch (doc.kind) {
    case 'attendance':
      return [{title:'Comparecimento registrado',fields:[...base,['Chegada efetiva',documentDateTime(doc.facts.arrival)],
        ['Saída efetiva',documentDateTime(doc.facts.departure)],['Permanência efetiva',duration(doc.facts.seconds)]]}];
    case 'certificate':
      return [{title:'Identificação e afastamento',fields:[...base,['Período determinado pelo profissional',doc.content.leave],
        ...(doc.content.notes ? [['Observações autorizadas',doc.content.notes]] : [])]}];
    case 'prescription':
      return [{title:'Identificação',fields:base},
        ...doc.content.medications.map((item,index) => ({
          title:'Medicamento ' + (index + 1),
          fields:medicationKeys.map((key) => [medicationFields[key],item[key]]), pairedRows:[1,4],
        })), ...(doc.content.notes ? [{title:'Orientações complementares',fields:[['Orientações',doc.content.notes]]}] : [])];
  }
}
