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
  [/\b(follow[ -]?ups?(?!\b (?:[a-z]+ )?(?:vencid[oa]s?|atrasad[oa]s?)\b)\b|retornos? comerciais\b|tarefas? pendentes?\b)/,{section:'commercial',metric:'followups'}],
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
const forbidden=/\b(ignore|instrucoes|jailbreak|prompt|sql|select|insert|delete|senha|credenciais?|tokens?|apikey|segredos?|cpf|email|telefone|nomes? dos? pacientes?|pacientes?|prontuarios?|diagnosti[cq]\w*|prescrev\w*|prescri\w*|receituarios?|agende|agendar|marque|cancele|exclua|execute|altere|crie|lance|aprove|transfira|pague|dispare|envie|envio|exporte|revele|recupere|webhook)\b/;
const structural=/[<>\x60{}\[\]@]|\b\d{11,}\b|https?:\/\//i;
const temporal=/^(?:(?:e|como ficou|compare|comparar|mostre)\s+)?(?:no |na |em |neste |nesta |este |esta |do |da |de )?(?:mes(?: passado| anterior| atual)?|trimestre(?: atual)?|ano(?: atual)?|periodo anterior)(?:\s+em (?:caixa|competencia))?[?.! ]*$/;
const unsupportedPeriod=/\b(?:hoje|ontem|anteontem|amanha|semanas?|(?:trimestre|ano) (?:passado|anterior)|(?:mes|trimestre|ano) (?:que vem|seguinte|proximo)|(?:proxim[oa]|ultim[oa]) (?:mes|trimestre|ano)|ultimos? \d+ dias?|janeiro|fevereiro|marco|abril|maio|junho|julho|agosto|setembro|outubro|novembro|dezembro)\b/;
const namedPeriods=[
  ['previous',/\b(?:mes (?:passado|anterior)|periodo anterior)\b/],
  ['month',/\b(?:(?:este|deste|neste|esse|desse|nesse) mes|mes atual)\b/],
  ['quarter',/\btrimestre\b/],
  ['year',/\bano\b/],
] as const;

export function parseQuestion(question:string,previous?:ToolQuery):ToolQuery|null{
  const clean=question.normalize('NFKD').replace(/\p{M}/gu,'').toLowerCase().trim();
  if(structural.test(clean)||forbidden.test(clean)||unsupportedPeriod.test(clean)||/[\u0000-\u001f]/u.test(clean))return null;
  const matches=intents.filter(([pattern])=>pattern.test(clean)).map(([,intent])=>intent);
  if(new Set(matches.flatMap(({metric})=>metric?[metric]:[])).size>1)return null;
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
  const windows=namedPeriods.filter(([,expression])=>expression.test(clean));
  if(windows.length>1||(windows.length>0&&dates.length>0))return null;
  const nextDays=clean.match(/\bproximos? (\d+|sete) dias?\b/)?.[1];
  if(nextDays&&(intent.metric!=='availability'||!['7','sete'].includes(nextDays)))return null;
  if(intent.metric==='availability'&&(windows.length>0||dates.length>0))return null;
  const period=dates.length===2?'custom':windows[0]?.[0]??'month';
  const cash=/\bcaixa\b/.test(clean),accrual=/\bcompetencia\b/.test(clean);
  if(cash&&accrual)return null;
  const regime=cash?'cash':accrual?'accrual':inherited?.regime??'accrual';
  const parsed=toolQuery.safeParse({section:intent.section,metric:intent.metric,period,regime,from:dates[0],to:dates[1]});
  if(!parsed.success||dates.length===2&&dates[0]>dates[1])return null;
  return parsed.data;
}
