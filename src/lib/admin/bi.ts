import { z } from 'zod';
import { sourceLabels, stageLabels } from './crm';

export const biGrants=['bi.read','bi.financial','bi.operations','bi.commercial','bi.inventory','bi.lab','bi.export','bi.goals'] as const;
export const biSections=['financial','operations','commercial','inventory','lab'] as const;
export const biSection=z.enum(biSections);
export type BiSection=z.infer<typeof biSection>;
export const sectionNames:Record<BiSection,string>={
  financial:'Financeiro',operations:'Operações',commercial:'Comercial',inventory:'Estoque',lab:'Laboratório',
};
export const periods={month:'Mensal',quarter:'Trimestral',year:'Anual',custom:'Personalizado'} as const;
export const regimes={accrual:'Competência',cash:'Caixa'} as const;
export const goalKeys={commercial:['leads','converted'],operations:['completed'],lab:['delivered']} as const;
const section=z.enum(biSections);
const uuid=z.uuid();
const date=z.iso.date();
const period=z.enum(['month','quarter','year','custom']);
const source=z.enum(['website','instagram','whatsapp','phone','referral','other']);
const regime=z.enum(['accrual','cash']);
export const biFilters=z.strictObject({
  section,period,anchor:date.optional(),from:date.optional(),to:date.optional(),regime:regime.optional(),
  professional:uuid.optional(),center:uuid.optional(),supplier:uuid.optional(),origin:source.optional(),
  page:z.int().min(0).max(1000).optional(),trend:z.boolean().optional(),summary:z.boolean().optional(),
});
const goal=z.strictObject({
  section:z.enum(['commercial','operations','lab']),key:z.enum(['leads','converted','completed','delivered']),
  month:date,target:z.int().min(0).max(1_000_000),command:uuid,reason:z.string().trim().min(3).max(200),
});
export const biRequest=z.discriminatedUnion('action',[
  z.strictObject({action:z.literal('read'),filters:biFilters}),
  z.strictObject({action:z.literal('export'),filters:biFilters,format:z.enum(['csv','pdf'])}),
  z.strictObject({action:z.literal('goal'),goal}),
]);
const scalar=z.string().regex(/^-?\d+(?:\.\d+)?$/);
const observation=z.discriminatedUnion('state',[
  z.object({state:z.literal('value'),value:scalar}),z.object({state:z.literal('empty'),value:z.null()}),
  z.object({state:z.literal('unavailable'),value:z.null()}),
]);
const record=z.record(z.string(),observation);
const option=z.object({id:uuid,label:z.string()});
export const biOptions=z.object({
  sections:z.array(section),professionals:z.array(option),centers:z.array(option),suppliers:z.array(option),
  exportable:z.array(section),goals:z.boolean(),
});
export const biSaved=z.object({saved:z.literal(true)});
export const biReport=z.object({
  from:date,to:date,previousFrom:date,previousTo:date,updated:z.string(),section,regime,
  metrics:record,previous:record,details:z.object({rows:z.array(z.object({
    id:z.string(),label:z.string(),group:z.string(),metrics:record,
  })),more:z.boolean()}),
  trend:z.array(z.object({from:date,to:date,metrics:record})),
  goals:z.array(z.object({month:date,key:z.string(),target:z.int()})),
});
export type BiFilters=z.infer<typeof biFilters>;
export type BiReport=z.infer<typeof biReport>;
export type BiOptions=z.infer<typeof biOptions>;
export type BiObservation=z.infer<typeof observation>;
export type BiGoal=z.infer<typeof goal>;

type Unit='currency'|'count'|'percent'|'minutes'|'days'|'quantity';
type Metric={label:string;unit:Unit;rule:string};
const monetary=(label:string,rule:string):Metric=>({label,unit:'currency',rule});
const count=(label:string,rule:string):Metric=>({label,unit:'count',rule});
const percent=(label:string,rule:string):Metric=>({label,unit:'percent',rule});
export const metricInfo:Record<string,Metric>={
  gross:monetary('Receita bruta','Receitas classificadas na DRE do regime selecionado.'),
  deductions:monetary('Deduções','Deduções com o sinal registrado na DRE.'),
  net:monetary('Receita líquida','Receita bruta após deduções, conforme a DRE.'),
  cost:monetary('Custos diretos','Linha de custos da Controladoria. Em competência, inclui custos reconhecidos de materiais e laboratório uma vez.'),
  expense:monetary('Despesas','Despesas administrativas, comerciais e financeiras da DRE, líquidas de estornos.'),
  result:monetary('Resultado gerencial','Resultado final calculado pela Controladoria no regime selecionado.'),
  margin:percent('Margem gerencial','Resultado gerencial dividido pela receita líquida.'),
  unclassified:count('Movimentos sem classificação','Eventos da DRE sem classificação contábil.'),
  cashIn:monetary('Recebido em caixa','Entradas operacionais efetivas, líquidas de estornos. Cartões entram após liquidação.'),
  cashOut:monetary('Saídas em caixa','Pagamentos efetivos, líquidos de estornos.'),
  cashNet:monetary('Fluxo de caixa operacional','Recebimentos menos pagamentos. Saldos iniciais e transferências internas ficam fora.'),
  receivable:monetary('Contas a receber','Saldo aberto das parcelas a receber no fim do período.'),
  payable:monetary('Contas a pagar','Saldo aberto das parcelas a pagar no fim do período.'),
  overdue:monetary('Recebíveis em atraso','Saldo a receber cujo vencimento precede a data de corte.'),
  payableOverdue:monetary('Pagáveis em atraso','Saldo a pagar cujo vencimento precede a data de corte.'),
  delinquency:percent('Inadimplência','Saldo a receber vencido dividido pelo saldo a receber em aberto.'),
  quoted:monetary('Estimativa dos orçamentos apresentados','Valores da primeira apresentação de cada proposta da V16 no período.'),
  approved:monetary('Valor aprovado','Valor registrado no primeiro aceite de cada proposta. Aceites parciais usam o valor aceito.'),
  billed:monetary('Valor faturado','Total dos títulos a receber emitidos no período, pelo valor de emissão.'),
  revenueGoal:monetary('Meta de receita','Metas da Controladoria somadas para meses completos com cobertura integral.'),
  resultGoal:monetary('Meta de resultado','Metas da Controladoria somadas para meses completos com cobertura integral.'),
  treatmentMargin:percent('Margem direta rastreável por tratamento','Apuração restrita a títulos e custos diretos vinculados inequivocamente ao item realizado.'),
  traceRevenue:monetary('Receita rastreada','Receita líquida reconhecida para títulos ligados a um item realizado.'),
  traceCost:monetary('Custo direto rastreado','Custos diretos com vínculo verificável ao tratamento.'),
  traceContribution:monetary('Contribuição direta rastreada','Receita líquida rastreada menos custos diretos atribuíveis.'),
  newPatients:count('Novos pacientes','Cadastros ativos abertos no período. Disponível na visão geral, pois o cadastro pertence à clínica.'),
  seenPatients:count('Pacientes atendidos','Pessoas distintas com visita concluída no período.'),
  recurrent:count('Pacientes recorrentes','Pessoas com duas ou mais visitas concluídas no período.'),
  returning:count('Pacientes em retorno','Pessoas atendidas no período com visita concluída anterior ao seu início.'),
  completed:count('Atendimentos concluídos','Visitas com status concluído na Agenda.'),
  noShow:count('Faltas','Visitas com falta registrada na Agenda.'),
  cancelled:count('Cancelamentos','Visitas do período com status cancelado.'),
  attendance:percent('Comparecimento','Concluídos sobre concluídos mais faltas. Reservas pendentes e cancelamentos ficam fora.'),
  configured:{label:'Disponibilidade configurada',unit:'minutes',rule:'União das jornadas de trabalho configuradas por profissional e dia.'},
  usable:{label:'Disponibilidade após bloqueios',unit:'minutes',rule:'Minutos configurados depois de descontar bloqueios aplicáveis sem sobreposição.'},
  reserved:{label:'Tempo reservado',unit:'minutes',rule:'União das reservas solicitadas, confirmadas, concluídas ou com falta, incluindo margens do horário.'},
  occupation:percent('Ocupação da agenda','Tempo reservado dentro da disponibilidade após bloqueios, dividido pelos minutos disponíveis.'),
  actual:{label:'Tempo efetivo em atendimento',unit:'minutes',rule:'Soma dos minutos entre início e término nas jornadas concluídas com marcos observados.'},
  wait:{label:'Tempo médio de espera',unit:'minutes',rule:'Média entre chegada e início para jornadas concluídas com os dois marcos.'},
  duration:{label:'Duração média',unit:'minutes',rule:'Média de início a término para jornadas concluídas com ambos os marcos.'},
  clinicalFinal:count('Registros clínicos finalizados','Eventos de finalização do profissional autorizado, sem conteúdo do prontuário.'),
  leads:count('Leads adquiridos','Oportunidades cadastradas dentro da janela da coorte.'),
  converted:count('Conversões no período','Oportunidades distintas com evento de conversão. O responsável do evento é preservado.'),
  conversion:percent('Conversão da coorte','Oportunidades da coorte que atingiram a etapa até o fim da janela, divididas pelos leads adquiridos.'),
  open:count('Oportunidades abertas','Posição atual de oportunidades em etapas abertas.'),
  lost:count('Oportunidades perdidas','Oportunidades distintas com transição para perdida no período.'),
  estimate:monetary('Estimativa das oportunidades abertas','Estimativa comercial no estado atual.'),
  presented:count('Orçamentos apresentados','Primeiras apresentações de propostas vinculadas ao CRM.'),
  approvedCount:count('Orçamentos aprovados','Primeiros aceites, integrais ou parciais, de propostas vinculadas ao CRM.'),
  ticket:monetary('Ticket médio aprovado','Soma dos aceites dividida pelos aceites distintos, arredondada ao centavo.'),
  followups:count('Follow-ups em aberto','Tarefas comerciais vigentes e em aberto.'),
  lateFollowups:count('Follow-ups vencidos','Tarefas comerciais em aberto com prazo anterior a hoje.'),
  meanConversion:{label:'Tempo médio de conversão',unit:'days',rule:'Dias corridos entre aquisição e primeira conversão dos leads da coorte convertidos até o fim da janela.'},
  stockValue:monetary('Valor em estoque','Saldo dos valores históricos dos movimentos até a data de corte.'),
  critical:count('Materiais críticos','Materiais ativos com saldo igual ou inferior ao mínimo configurado.'),
  expiredLots:count('Lotes vencidos','Lotes com saldo positivo e validade anterior à data de corte.'),
  expiringLots:count('Lotes a vencer','Lotes com saldo positivo e validade em até 30 dias a partir do corte.'),
  blockedLots:count('Lotes bloqueados','Lotes com saldo positivo e bloqueio vigente.'),
  consumed:count('Materiais com consumo','Materiais com consumo líquido registrado no período.'),
  lostMaterials:count('Materiais com perdas','Materiais com perdas líquidas registradas no período.'),
  discarded:count('Materiais descartados','Materiais com descarte líquido registrado no período.'),
  materialCost:monetary('Custo de consumo, perdas e descartes','Custo direto registrado nos movimentos selecionados, líquido de operações compensatórias.'),
  balance:{label:'Saldo do material',unit:'quantity',rule:'Quantidade em unidade de consumo, derivada do histórico até a data de corte.'},
  minimum:{label:'Estoque mínimo',unit:'quantity',rule:'Limite configurado no cadastro atual do material.'},
  usage:{label:'Consumo líquido',unit:'quantity',rule:'Quantidade consumida na unidade do material, líquida de devoluções e estornos.'},
  lostQuantity:{label:'Perda líquida',unit:'quantity',rule:'Quantidade perdida na unidade do material, líquida de estornos.'},
  discardQuantity:{label:'Descarte líquido',unit:'quantity',rule:'Quantidade descartada na unidade do material, líquida de estornos.'},
  delivered:count('Entregas recebidas','Ordens com primeiro recebimento físico no período.'),
  onTime:percent('Entregas no prazo','Recebimentos até a data prevista na versão de recebimento, divididos pelos recebimentos no período.'),
  labOverdue:count('Ordens atrasadas','Ordens abertas com previsão anterior à data de corte.'),
  rework:count('Retrabalhos','Ocorrências de retrabalho registradas no período.'),
  labCost:monetary('Custo laboratorial reconhecido','Custo explícito do laboratório por data efetiva. Já integra a DRE por competência.'),
};

export const sectionInfo:Record<BiSection,{source:string;primary:string[];details:string[]}> = {
  financial:{source:'Orçamentos V16, Financeiro V17 e Controladoria V18',primary:['net','cost','result','margin','cashNet','delinquency','receivable','payable'],
    details:['net','cost','result','margin','traceRevenue','traceCost','traceContribution','treatmentMargin']},
  operations:{source:'Agenda, Recepção, Pacientes e Clinical',primary:['seenPatients','completed','occupation','attendance','noShow','wait'],
    details:['completed','noShow','configured','occupation','wait','duration']},
  commercial:{source:'CRM V21 e versões de orçamento da V16',primary:['leads','conversion','open','lost','ticket','lateFollowups'],
    details:['leads','conversion','lost','converted']},
  inventory:{source:'Movimentos e lotes do Estoque V19',primary:['stockValue','consumed','lostMaterials','critical','expiredLots','materialCost'],
    details:['balance','minimum','usage','lostQuantity','discardQuantity','stockValue','materialCost']},
  lab:{source:'Ordens, versões, ocorrências e custos do Laboratório V20',primary:['delivered','onTime','labOverdue','rework','labCost'],
    details:['delivered','onTime','labOverdue','rework','labCost']},
};
const decimal=new Intl.NumberFormat('pt-BR',{maximumFractionDigits:3});

export function formatObservation(metric:string,entry?:BiObservation){
  if(!entry||entry.state==='unavailable')return 'Indisponível';
  if(entry.state==='empty')return 'Sem dados';
  const unit=metricInfo[metric]?.unit;
  if(unit==='currency'){
    const cents=entry.value.split('.')[0];
    const digits=cents.replace(/^-/,'').padStart(3,'0');
    const whole=digits.slice(0,-2).replace(/\B(?=(\d{3})+(?!\d))/g,'.');
    return (cents.startsWith('-')?'− ':'')+'R$ '+whole+','+digits.slice(-2);
  }
  const labels={percent:'%',days:' dias',minutes:' min',count:'',quantity:''};
  return decimal.format(Number(entry.value))+(unit?labels[unit]:'');
}

export function detailLabel(group:string,label:string){
  if(group==='origin')return sourceLabels[label as keyof typeof sourceLabels]??label;
  if(group==='stage')return stageLabels[label as keyof typeof stageLabels]??label;
  return label;
}
export const detailGroups:Record<string,string>={center:'Centro de custo',treatment:'Tratamento',professional:'Profissional',origin:'Origem',
  stage:'Etapa atingida',loss:'Motivo de perda',owner:'Responsável no evento',material:'Material',supplier:'Fornecedor'};
