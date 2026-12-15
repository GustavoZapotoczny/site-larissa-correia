import { z } from 'zod';

export const clinicalPath = '/admin/prontuarios';
export const clinicalPermissions = ['clinical.read', 'clinical.create', 'clinical.draft.edit', 'clinical.finalize', 'clinical.addendum'] as const;
export const clinicalId = z.string().uuid();
export const recordFields = {
  complaint: 'Queixa principal', history: 'Histórico odontológico', assessment: 'Avaliação clínica',
  diagnoses: 'Diagnósticos registrados', procedures: 'Procedimentos realizados',
  evolution: 'Evolução clínica', observations: 'Observações clínicas',
} as const;
export const questions = {
  health: 'Histórico de saúde', allergies: 'Alergias', medications: 'Medicamentos em uso',
  cardiovascular: 'Condições cardiovasculares', diabetes: 'Diabetes', hypertension: 'Hipertensão',
  coagulation: 'Alterações de coagulação', surgeries: 'Cirurgias anteriores', dental: 'Histórico odontológico',
  habits: 'Hábitos relevantes', pregnancy: 'Gestação', notes: 'Informações complementares',
} as const;
export const answers = { sim: 'Sim', nao: 'Não', 'nao-informado': 'Não informado', 'nao-aplicavel': 'Não aplicável' } as const;
export const stages = { observed: 'Observado', planned: 'Planejado', performed: 'Realizado' } as const;
export const conditions = {
  caries: 'Cárie', restoration: 'Restauração', missing: 'Ausência dentária', implant: 'Implante',
  prosthesis: 'Prótese', endodontics: 'Tratamento endodôntico', extraction: 'Indicação de extração',
} as const;
export const surfaceNames = { M: 'Mesial', D: 'Distal', V: 'Vestibular', L: 'Lingual/palatina', O: 'Oclusal', I: 'Incisal' } as const;
export const wholeToothConditions = ['missing', 'implant', 'extraction'];

function keys<K extends string>(value: Record<K, string>) { return Object.keys(value) as [K, ...K[]]; }
export const recordKeys = keys(recordFields);
export const questionKeys = keys(questions);
const recordText = z.string().trim().max(1600);
const evolution = z.object({
  complaint: recordText, history: recordText, assessment: recordText, diagnoses: recordText,
  procedures: recordText, evolution: recordText, observations: recordText,
}).strict();
const addendum = z.object({ reason: recordText.min(1), text: recordText.min(1) }).strict();
const answer = z.object({ answer: z.enum(keys(answers)), detail: z.string().trim().max(500) }).strict();
const anamnesis = z.object({
  health: answer, allergies: answer, medications: answer, cardiovascular: answer, diabetes: answer,
  hypertension: answer, coagulation: answer, surgeries: answer, dental: answer, habits: answer,
  pregnancy: answer, notes: answer,
}).strict();
export const clinicalPatient = z.object({ id: clinicalId, name: z.string(), socialName: z.string().nullable() });
const toothState = {
  tooth: z.number().int().refine((v) => {
    const quadrant = Math.floor(v / 10);
    return quadrant >= 1 && quadrant <= 8 && v % 10 >= 1 && v % 10 <= (quadrant <= 4 ? 8 : 5);
  }),
  surfaces: z.array(z.enum(keys(surfaceNames))).max(5),
  stage: z.enum(keys(stages)),
  condition: z.enum(keys(conditions)),
  notes: z.string().trim().max(400),
};
const version = z.number().int().min(1).max(2147483646);
const evolutionWrite = { content: evolution, appointment: clinicalId.nullable() };
const operation = z.discriminatedUnion('op', [
  z.object({ op: z.literal('create'), ...evolutionWrite }).strict(),
  z.object({ op: z.literal('edit'), ...evolutionWrite, record: clinicalId, version }).strict(),
  z.object({ op: z.literal('finalize'), record: clinicalId, version }).strict(),
  z.object({ op: z.literal('addendum'), record: clinicalId, content: addendum }).strict(),
  z.object({ op: z.literal('anamnesis'), content: anamnesis, version: z.number().int().min(0).max(2147483646) }).strict(),
  z.object({ op: z.literal('tooth'), record: clinicalId, ...toothState }).strict(),
]).superRefine((data, ctx) => {
  if (data.op !== 'tooth') return;
  if (data.surfaces.some((surface) => surface === (data.tooth % 10 <= 3 ? 'O' : 'I'))
    || (wholeToothConditions.includes(data.condition) && data.surfaces.length)) {
    ctx.addIssue({ code: 'custom', path: ['surfaces'], message: 'Superfície indisponível para este registro.' });
  }
});
export const clinicalRequest = z.union([
  z.object({ query: z.string().trim().max(100) }).strict(),
  z.object({ patient: clinicalId, key: clinicalId, data: operation }).strict(),
]);

const authored = { author_id: clinicalId, created_at: z.string() };
const record = z.object({
  id: clinicalId, ...authored, appointment_id: clinicalId.nullable(), version,
  history: z.array(z.object({
    ...authored, version, operation: z.enum(['create','edit','finalize','addendum']),
    content: z.object({
      fields: z.union([evolution, addendum]), appointment: clinicalId.nullable(), state: z.enum(['draft','final','addendum']),
    }),
  })),
});
export const clinicalWorkspace = z.object({
  patient: clinicalPatient,
  professional: z.string(),
  appointments: z.array(z.object({
    id: clinicalId, lineage_id: clinicalId, starts_at: z.string(), service: z.string(),
    started_at: z.string().nullish(), finished_at: z.string().nullish(), facts_allowed: z.boolean().optional(),
  })),
  records: z.array(z.discriminatedUnion('state', [
    record.extend({ state: z.literal('draft'), parent_id: z.null(), content: evolution }),
    record.extend({ state: z.literal('final'), parent_id: z.null(), content: evolution }),
    record.extend({ state: z.literal('addendum'), parent_id: clinicalId, content: addendum }),
  ])),
  anamneses: z.array(z.object({ id: clinicalId, ...authored, version, schema_version: z.literal(1), content: anamnesis })),
  teeth: z.array(z.object({ id: clinicalId, ...authored, record_id: clinicalId, ...toothState })),
});

export const clinicalWritePermission = {
  create: 'clinical.create', edit: 'clinical.draft.edit', finalize: 'clinical.finalize',
  addendum: 'clinical.addendum', anamnesis: 'clinical.create', tooth: 'clinical.create',
} as const;
export type ClinicalOperation = z.infer<typeof operation>;
export type ClinicalWorkspace = z.infer<typeof clinicalWorkspace>;
export type ClinicalPatient = z.infer<typeof clinicalPatient>;
export type ClinicalEvolution = z.infer<typeof evolution>;
export type ClinicalAnamnesis = z.infer<typeof anamnesis>;

const date = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short', timeZone: 'America/Sao_Paulo' });
export const clinicalDate = (value: string) => date.format(new Date(value));

