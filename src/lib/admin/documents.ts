import { z } from 'zod';
import {origin,pharmaCommand} from './pharma';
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
const legacyPrescription = z.object({
  medications:z.array(medication).min(1).max(16), notes:z.string().trim().max(2000),
}).strict();
const category=z.enum(['simple','antimicrobial']);
export const rxFields={name:'Medicamento',dcb:'DCB',strength:'Concentração',presentation:'Forma farmacêutica',quantity:'Quantidade',unit:'Unidade',route:'Via',duration:'Duração',instructions:'Posologia',guidance:'Instruções adicionais (opcional)'};
export const rxKeys=Object.keys(rxFields) as (keyof typeof rxFields)[];
export const drug=medication.extend({origin:origin.optional(),category,dcb:medicationText,unit:medicationText,quantity:z.string().regex(/^[1-9][0-9]{0,5}$/),guidance:z.string().trim().max(400)});
const collection=z.strictObject({category,medications:z.array(drug).min(1).max(16)});
export const prescriptionContent=collection.extend({
  address:z.string().trim().min(5).max(300),office:z.string().trim().min(5).max(300),
  age:z.string().regex(/^(0|[1-9][0-9]?|1[01][0-9]|120)$/),sex:z.enum(['F','M','NI']),
  cro:z.string().regex(/^[A-Z]{2}-[1-9][0-9]{0,7}$/),phone:z.string().regex(/^[0-9]{10,11}$/),
  notes:z.string().trim().max(2000),reviewed:z.literal(true),
}).refine(v=>v.medications.every(m=>m.category===v.category)&&(v.category==='simple'||v.sex!=='NI'));
const libraryCategory=z.enum(['simple','antimicrobial','controlled']);
const optionalPattern=z.string().trim().max(400);
export const libraryDrug=drug.extend({
  category:libraryCategory,quantity:z.string().regex(/^([1-9][0-9]{0,5})?$/),unit:optionalPattern,
  duration:optionalPattern,instructions:optionalPattern,route:optionalPattern,
});
export const model=z.strictObject({
  category:libraryCategory,name:z.string().trim().min(1).max(100),favorite:z.boolean(),archived:z.boolean(),
  medications:z.array(libraryDrug).min(1).max(16)
}).refine(m=>m.medications.every(item=>item.category===m.category)&&
  (m.medications.length===1||collection.safeParse({category:m.category,medications:m.medications}).success));
export type LibraryDrug=z.infer<typeof libraryDrug>;
const preferences=z.strictObject({
  profileVersion:z.number().int().nonnegative().optional(),
  items:z.array(z.enum(['skip','save','favorite'])).min(1).max(16),
}).optional();
export type RxPreferences=z.infer<typeof preferences>;
export type RxModel=z.infer<typeof model>;
export type Drug=z.infer<typeof drug>;
export type Prescription=z.infer<typeof prescriptionContent>;
export const certificateContent = z.object({ leave:z.string().trim().min(1).max(300), notes:z.string().trim().max(2000) }).strict();
const attendanceContent = z.object({}).strict();
const content = z.union([prescriptionContent,certificateContent,attendanceContent]);
const idVersion = { id:clinicalId, version:documentVersion };
const write = z.discriminatedUnion('op', [
  z.object({op:z.literal('create'),kind:documentKind,appointment:clinicalId,record:clinicalId.nullable(),content,preferences}).strict(),
  z.object({op:z.literal('revise'),...idVersion,content,preferences}).strict(),
  z.object({op:z.literal('finalize'),...idVersion}).strict(),
  z.object({op:z.literal('cancel'),...idVersion,reason:z.string().trim().min(1).max(500)}).strict(),
  z.object({op:z.literal('replace'),...idVersion,reason:z.string().trim().min(1).max(500),content,preferences}).strict(),
]);
export const documentFilters = z.object({
  patient:z.string().trim().max(100), professional:z.string().trim().max(100), kind:z.union([documentKind,z.literal('')]),
  state:z.union([documentState,z.literal('')]), date:z.union([z.iso.date(),z.literal('')]), page:z.number().int().min(0).max(100),
}).strict();
export const documentRequest = z.discriminatedUnion('action',[
  z.strictObject({action:z.literal('pharma'),data:pharmaCommand}),
  z.strictObject({action:z.literal('rx'),data:z.union([
    z.strictObject({op:z.literal('list')}),
    z.strictObject({op:z.enum(['appointment','document']),id:clinicalId}),
    z.strictObject({op:z.literal('save'),id:clinicalId,key:clinicalId,version:z.number().int().nonnegative(),model})
  ])}),
  z.object({action:z.literal('list'),filters:documentFilters}).strict(),
  z.object({action:z.literal('encounters'),kind:documentKind,query:z.string().trim().max(100),lineage:clinicalId.optional()}).strict(),
  z.object({action:z.literal('write'),key:clinicalId,command:write}).strict(),
]);
const snapshot = z.object({
  id:clinicalId,state:documentState,version:documentVersion,issuedAt:z.string().nullable(),replaces:clinicalId.nullable(),
});
const facts = z.object({rxLayout:z.literal(2).optional(),patient:z.string(),professional:z.string(),visitDate:z.iso.date()});
export const documentDetail = z.object({
  document:z.discriminatedUnion('kind',[
    snapshot.extend({kind:z.literal('prescription'),facts,content:z.union([prescriptionContent,legacyPrescription])}),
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
      if('category' in doc.content){
        const c=doc.content;
        return [{title:c.category==='simple'?'Receita simples':'Receita de antimicrobiano',fields:[
          ...base.slice(0,2),['Endereço residencial',c.address],['Idade e sexo',c.age+' anos · '+(c.sex==='NI'?'Não informado':c.sex)],
          ['CRO/UF informado para teste',c.cro],['Endereço profissional',c.office],['Telefone',c.phone],...base.slice(3)
        ]},...c.medications.map((m,i)=>({title:'Medicamento '+(i+1),fields:rxKeys.filter(k=>m[k]).map(k=>[rxFields[k],m[k]])})),
        ...(c.notes?[{title:'Orientações',fields:[['Complemento',c.notes]]}]:[])];
      }
      return [{title:'Identificação',fields:base},
        ...doc.content.medications.map((item,index) => ({
          title:'Medicamento ' + (index + 1),
          fields:medicationKeys.map((key) => [medicationFields[key],item[key]]), pairedRows:[1,4],
        })), ...(doc.content.notes ? [{title:'Orientações complementares',fields:[['Orientações',doc.content.notes]]}] : [])];
  }
}
