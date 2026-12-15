import { z } from 'zod';
import { clinicalId } from './clinical';

export const budgetsPath='/admin/orcamentos';
export const treatmentGrants=['procedures.write','plans.read','plans.write','budgets.read','budgets.write','budgets.decide','budgets.cancel'] as const;
export const budgetStates={
  draft:'Rascunho',presented:'Apresentado',partial:'Aprovado parcialmente',approved:'Aprovado',
  declined:'Recusado',expired:'Expirado',cancelled:'Cancelado',
} as const;
export const treatmentPriorities={routine:'Rotina',priority:'Prioritário',urgent:'Urgente'} as const;
export const budgetOperations={
  'budget-create':'Criação',revise:'Revisão',replace:'Substituição',present:'Apresentação',
  accept:'Aceitação fictícia',decline:'Recusa',expire:'Expiração',cancel:'Cancelamento',
} as const;
const cents=z.number().int().min(0).max(316800000000);
const unitCents=z.number().int().min(0).max(100000000);
const quantity=z.number().int().min(1).max(99);
const version=z.number().int().min(1).max(2147483646);
const idVersion={id:clinicalId,version};
const reason=z.string().trim().min(1).max(500);
const surfaces=z.array(z.enum(['M','D','V','L','O','I'])).max(5);
const status=z.enum(['draft','presented','partial','approved','declined','expired','cancelled']);

const procedureFields={
  code:z.string().trim().toUpperCase().regex(/^[A-Z0-9][A-Z0-9-]{1,23}$/),name:z.string().trim().min(2).max(120),
  category:z.string().trim().min(2).max(65),description:z.string().trim().max(1500),
  price:unitCents,minutes:z.number().int().min(1).max(1440).nullable(),active:z.boolean(),
};
const planFields={stage:z.number().int().min(1).max(99),priority:z.enum(['routine','priority','urgent']),
  quantity,notes:z.string().trim().max(1200)};
const termsInput=z.object({
  items:z.array(z.object({item:clinicalId,quantity,unit:unitCents.nullable(),discount:cents}).strict()).min(1).max(32),
  discount:cents,entry:cents,installments:z.number().int().min(0).max(48),validUntil:z.iso.date(),paymentNotes:z.string().trim().max(500),
}).strict();

export const treatmentCommand=z.discriminatedUnion('op',[
  z.object({op:z.literal('procedure'),id:clinicalId.optional(),version:version.optional(),...procedureFields}).strict(),
  z.object({op:z.literal('plan-create'),record:clinicalId,title:z.string().trim().min(2).max(120)}).strict(),
  z.object({op:z.literal('plan-item'),...idVersion,item:clinicalId.optional(),event:clinicalId.optional(),
    confirmImport:z.boolean().optional(),procedure:clinicalId,tooth:z.number().int().min(11).max(85).nullable(),surfaces,...planFields}).strict(),
  z.object({op:z.literal('plan-perform'),...idVersion,item:clinicalId,record:clinicalId}).strict(),
  z.object({op:z.literal('budget-create'),id:clinicalId,terms:termsInput}).strict(),
  z.object({op:z.literal('revise'),...idVersion,terms:termsInput}).strict(),
  z.object({op:z.literal('replace'),...idVersion,terms:termsInput,reason}).strict(),
  z.object({op:z.literal('present'),...idVersion}).strict(),
  z.object({op:z.literal('accept'),...idVersion,items:z.array(clinicalId).min(1).max(32),reason}).strict(),
  z.object({op:z.literal('decline'),...idVersion,reason}).strict(),
  z.object({op:z.literal('cancel'),...idVersion,reason}).strict(),
  z.object({op:z.literal('expire'),...idVersion}).strict(),
]);
const optionalDate=z.union([z.iso.date(),z.literal('')]);
export const budgetFilters=z.object({
  subject:clinicalId.optional(),
  patient:z.string().trim().max(100),professional:z.string().trim().max(100),status:z.union([status,z.literal('')]),
  from:optionalDate,to:optionalDate,page:z.number().int().min(0).max(100),
}).strict();
export const treatmentQuery=z.discriminatedUnion('op',[
  z.object({op:z.literal('catalog')}).strict(),
  z.object({op:z.literal('sources'),id:clinicalId.optional(),patient:z.string().trim().max(100).optional(),subject:clinicalId.optional()}).strict(),
  z.object({op:z.literal('plans'),patient:z.string().trim().max(100).optional(),subject:clinicalId.optional()}).strict(),
  z.object({op:z.literal('commercial-plans'),patient:z.string().trim().max(100).optional(),subject:clinicalId.optional()}).strict(),
  z.object({op:z.literal('plan'),id:clinicalId}).strict(),
  z.object({op:z.literal('budget-options'),id:clinicalId}).strict(),
  budgetFilters.extend({op:z.literal('budgets')}),
  z.object({op:z.literal('budget'),id:clinicalId,version:version.optional()}).strict(),
]);
export const treatmentRequest=z.discriminatedUnion('action',[
  z.object({action:z.literal('read'),query:treatmentQuery}).strict(),
  z.object({action:z.literal('write'),key:clinicalId,command:treatmentCommand}).strict(),
]);
export const procedureList=z.array(z.object({id:clinicalId,version,...procedureFields}));
export const sourceList=z.array(z.object({id:clinicalId,patient:z.string(),date:z.string(),state:z.enum(['draft','final'])}));
export const treatmentPlanList=z.array(z.object({id:clinicalId,title:z.string(),patient:z.string(),professional:z.string(),date:z.string()}));
const basicItem=z.object({id:clinicalId,name:z.string(),code:z.string(),price:unitCents,active:z.boolean(),quantity});
const basicPlan=z.object({id:clinicalId,title:z.string(),version,patient:z.string(),professional:z.string()});
export const budgetOptions=basicPlan.extend({items:z.array(basicItem)});
export const treatmentPlan=basicPlan.extend({source:clinicalId,
  items:z.array(basicItem.extend({procedure:clinicalId,tooth:z.number().int().nullable(),surfaces,...planFields,
    performedAt:z.string().nullable(),approvedQuantity:z.number().int().nonnegative(),quoted:z.boolean()})),
  events:z.array(z.object({id:clinicalId,tooth:z.number().int(),surfaces,condition:z.string()})),
  evolutions:z.array(z.object({id:clinicalId,date:z.string()})),
});
const priceRow=z.object({item:clinicalId,code:z.string(),name:z.string(),quantity,unit:unitCents,discount:cents,amount:cents});
const budgetTerms=z.object({patient:z.string(),professional:z.string(),items:z.array(priceRow),subtotal:cents,
  itemDiscounts:cents,discount:cents,net:cents,total:cents,entry:cents,installments:z.array(cents),
  validUntil:z.iso.date(),paymentNotes:z.string()});
const accepted=z.object({items:z.array(priceRow),discount:cents,total:cents,entry:cents,installments:z.array(cents),
  actor:clinicalId,date:z.string(),manifestation:z.string()});
export const budgetDetail=z.object({id:clinicalId,plan:clinicalId,title:z.string(),version,status,current:status,storedStatus:status,
  replaces:clinicalId.nullable(),supersededBy:clinicalId.nullable(),successor:clinicalId.nullable(),
  terms:budgetTerms,acceptance:accepted.nullable(),history:z.array(z.object({version,date:z.string(),operation:z.string(),
    actor:clinicalId,reason:z.string().nullable()})),
});
export const budgetList=z.object({more:z.boolean(),rows:z.array(z.object({id:clinicalId,version,status,
  superseded_by:clinicalId.nullable(),date:z.string(),title:z.string(),patient:z.string(),professional:z.string(),total:cents,approved:cents.nullable(),
}))});

export type TreatmentCommand=z.infer<typeof treatmentCommand>;
export type TreatmentQuery=z.infer<typeof treatmentQuery>;
export type BudgetFilters=z.infer<typeof budgetFilters>;
export type TreatmentPlan=z.infer<typeof treatmentPlan>;
export type Procedure=z.infer<typeof procedureList>[number];
export type BudgetOptions=z.infer<typeof budgetOptions>;
export type BudgetDetail=z.infer<typeof budgetDetail>;
export type BudgetTermsInput=z.infer<typeof termsInput>;
export type BudgetList=z.infer<typeof budgetList>;
export type SourceList=z.infer<typeof sourceList>;
export type TreatmentPlanList=z.infer<typeof treatmentPlanList>;

const currency=new Intl.NumberFormat('pt-BR',{style:'currency',currency:'BRL'});
export const money=(value:number)=>currency.format(value/100);
export const plainMoney=(value:number)=> (value/100).toFixed(2).replace('.',',');
export function readMoney(value:string) {
  const normalized=value.trim();
  if (!/^\d{1,10}(,\d{1,2})?$/.test(normalized)) return NaN;
  const [reais,minor='']=normalized.split(',');
  return Number(reais)*100+Number(minor.padEnd(2,'0'));
}
export const simpleDate=(value:string)=>value.split('-').reverse().join('/');
export const localToday=(date=new Date())=>new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Sao_Paulo',dateStyle:'short'}).format(date);

export function budgetSections(budget:BudgetDetail,compact=false) {
  const {terms,acceptance}=budget;
  const acceptedIds=new Set(acceptance?.items.map(({item})=>item));
  function payment(entry:number,installments:number[]) {
    const rows=installments.map((value,i)=>['Parcela '+(i+1),money(value)]);
    if (!compact) return [['Entrada',money(entry)],...rows];
    return [['Entrada',money(entry)],...Array.from({length:Math.ceil(rows.length/3)},(_,i)=>[
      'Parcelas '+(i*3+1)+' a '+Math.min(i*3+3,rows.length),
      rows.slice(i*3,i*3+3).map(([label,value])=>label+' · '+value).join('   |   '),
    ])];
  }
  return [
    { title:'Identificação da proposta',fields:[
      ['Proposta',budget.id.toUpperCase()],['Paciente',terms.patient],['Profissional responsável',terms.professional],
      ['Plano de tratamento',budget.title],['Validade',simpleDate(terms.validUntil)],
    ]},
    ...terms.items.map((line,i)=>({title:(i+1)+'. '+line.name,fields:[
      ...(compact ? [
        ['Código interno e quantidade',line.code+' · '+line.quantity+' un.'],
        ['Composição do valor','Unitário '+money(line.unit)+' · Desconto '+money(line.discount)+' · Total '+money(line.amount)],
      ] : [
        ['Código interno',line.code],['Quantidade',String(line.quantity)],['Valor unitário',money(line.unit)],
        ['Desconto do item',money(line.discount)],['Valor do item',money(line.amount)],
      ]),
      ...(acceptance ? [['Aceitação',acceptedIds.has(line.item) ? 'Aceito' : 'Fora da seleção aceita']] : []),
    ]})),
    {title:'Valores e condições da proposta',fields:[
      ['Subtotal',money(terms.subtotal)],['Descontos nos itens',money(terms.itemDiscounts)],['Desconto geral',money(terms.discount)],
      ['Total da proposta',money(terms.total)],...payment(terms.entry,terms.installments),
      ...(terms.paymentNotes ? [['Condições complementares',terms.paymentNotes]] : []),
    ]},
    ...(acceptance ? [{title:'Aceitação comercial fictícia',fields:[
      ['Total aprovado',money(acceptance.total)],['Desconto geral proporcional',money(acceptance.discount)],
      ...payment(acceptance.entry,acceptance.installments),
    ]}] : []),
  ];
}
