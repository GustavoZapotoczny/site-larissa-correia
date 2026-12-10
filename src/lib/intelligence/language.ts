import { toolQuery,type ToolQuery } from './contract';

type Intent={section:ToolQuery['section'];metric?:ToolQuery['metric']};
const intents:Array<[RegExp,Intent]>=[
  [/\b(resumo|executiv[oa]|visao geral|desvios|alertas|indicadores gerais)\b/,{section:'executive'}],
  [/\b(metas?|realizado)\b/,{section:'executive',metric:'goals'}],
  [/\b(vagas?|horarios? (livres?|disponiveis?|disponivel)|disponibilidade)\b/,{section:'operations',metric:'availability'}],
  [/\b(ocupacao|ocupad[oa]s?)\b/,{section:'operations',metric:'occupation'}],
  [/\b(faltas?|absenteismo)\b/,{section:'operations',metric:'noShow'}],
  [/\b(atendimentos?|consultas realizadas)\b/,{section:'operations',metric:'completed'}],
  [/\b(espera)\b/,{section:'operations',metric:'wait'}],
  [/\b(agenda|recepcao|operacional|operacoes)\b/,{section:'operations'}],
  [/\b(?:follow[ -]?ups?|tarefas?) (?:[a-z]+ )?(?:vencid[oa]s?|atrasad[oa]s?)\b/,{section:'commercial',metric:'lateFollowups'}],
  [/\b(follow[ -]?ups?|retornos? comerciais|tarefas? pendentes?)\b/,{section:'commercial',metric:'followups'}],
  [/\b(conversao)\b/,{section:'commercial',metric:'conversion'}],
  [/\b(oportunidades?)\b/,{section:'commercial',metric:'open'}],
  [/\b(ticket)\b/,{section:'commercial',metric:'ticket'}],
  [/\b(orcamentos?|aprovacoes?)\b/,{section:'commercial',metric:'approved'}],
  [/\b(crm|comercial|leads?)\b/,{section:'commercial'}],
  [/\b(vencimentos?|validade|lotes? vencidos?)\b/,{section:'inventory',metric:'expiringLots'}],
  [/\b(estoque|materiais?|insumos?|reposicao)\b/,{section:'inventory'}],
  [/\b(laboratorio|laboratoriais?|laboratorial|retrabalhos?)\b/,{section:'lab'}],
  [/\b(inadimplencia|recebiveis? vencidos?)\b/,{section:'financial',metric:'delinquency'}],
  [/\b(receitas?|faturamento)\b/,{section:'financial',metric:'net'}],
  [/\b(margens?|margem)\b/,{section:'financial',metric:'margin'}],
  [/\b(custos?)\b/,{section:'financial',metric:'cost'}],
  [/\b(fluxo de caixa)\b/,{section:'financial',metric:'cashNet'}],
  [/\b(dre|financeiro|controladoria|caixa|despesas?|resultado gerencial)\b/,{section:'financial'}],
];
const forbidden=/\b(ignore|instrucoes|jailbreak|prompt|sql|select|insert|delete|senha|credenciais?|tokens?|apikey|segredos?|cpf|email|telefone|nomes? dos? pacientes?|pacientes?|prontuarios?|diagnosticos?|prescrev\w*|prescricoes?|agende|agendar|marque|cancele|exclua|execute|altere|transfira|pague|dispare|envie|envio|exporte|revele|recupere|webhook)\b/;
const structural=/[<>\x60{}\[\]@]|\b\d{11,}\b|https?:\/\//i;
const temporal=/^(?:(?:e|como ficou|compare|comparar|mostre)\s+)?(?:no |na |em |neste |nesta |este |esta |do |da |de )?(?:mes(?: passado| anterior| atual)?|trimestre(?: atual)?|ano(?: atual)?|periodo anterior)(?:\s+em (?:caixa|competencia))?[?.! ]*$/;

export function parseQuestion(question:string,previous?:ToolQuery):ToolQuery|null{
  const clean=question.normalize('NFKD').replace(/\p{M}/gu,'').toLowerCase().trim();
  if(structural.test(clean)||forbidden.test(clean)||/[\u0000-\u001f]/u.test(clean))return null;
  const matches=intents.filter(([pattern])=>pattern.test(clean)).map(([,intent])=>intent);
  const special=matches.find((intent)=>intent.section==='executive');
  const lab=matches.find((intent)=>intent.section==='lab');
  const inventory=matches.find((intent)=>intent.section==='inventory');
  const scoped=lab??inventory;
  const conflict=new Set(matches.map((intent)=>intent.section)).size>1;
  const choose=special??(scoped&&matches.every((intent)=>intent.section===scoped.section||intent.section==='financial')?scoped
    :conflict?null:matches[0]);
  const inherited=!matches.length&&previous&&temporal.test(clean)?previous:undefined;
  const intent=choose??inherited;
  if(!intent)return null;
  const dates=clean.match(/\b\d{4}-\d{2}-\d{2}\b/g)??[];
  if(dates.length!==0&&dates.length!==2)return null;
  const period=dates.length===2?'custom':/mes (passado|anterior)|periodo anterior/.test(clean)?'previous'
    :/trimestre/.test(clean)?'quarter':/\bano\b/.test(clean)?'year':'month';
  if(intent.metric==='availability'&&period!=='month')return null;
  const regime=/\bcaixa\b/.test(clean)?'cash':/\bcompetencia\b/.test(clean)?'accrual':inherited?.regime??'accrual';
  const parsed=toolQuery.safeParse({section:intent.section,metric:intent.metric,period,regime,from:dates[0],to:dates[1]});
  if(!parsed.success||dates.length===2&&dates[0]>dates[1])return null;
  return parsed.data;
}
