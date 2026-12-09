import { adminError, adminJson, readAdminBody } from '@/lib/admin/http';
import { controllerReport, controllerRequest, controllerResults, statementLabels, writeGrant } from '@/lib/admin/controller';
import { csvCell } from '@/lib/admin/controller-statement';
import { makeIconPdf } from '@/lib/admin/document-pdf';
import { permits } from '@/lib/admin/permissions';
import { authClient, getAccess } from '@/lib/admin/session';
import { money } from '@/lib/admin/treatment';

function failure(code?:string) {
  switch (code) {
    case '42501': return adminError(403,'Acesso negado.');
    case 'BK004': case 'BK010': return adminError(409,'Referência duplicada ou operação já registrada. Confira o histórico.');
    case 'BK009': return adminError(404,'Registro indisponível.');
    case 'BK018': return adminError(422,'O período está fechado. Confira também os fechamentos posteriores.');
    case 'BK008': return adminError(422,'A operação exige justificativa ou regularização das pendências do período.');
    case 'BK005': return adminError(422,'Confira os campos, valores e datas.');
    default: return adminError(503,'Operação indisponível. Verifique a referência antes de repetir.');
  }
}

export async function POST(request:Request) {
  const access=await getAccess();
  if (access.kind==='fechado') return adminError(404,'Área indisponível.');
  if (access.kind==='login'||access.kind==='expirado') return adminError(401,'Entre novamente.');
  if (access.kind!=='autorizado'||request.headers.get('origin')!==access.config.origin
    || ![null,'same-origin'].includes(request.headers.get('sec-fetch-site')) || !permits(access.profile,'controller.read')) return failure('42501');
  const input=await readAdminBody(request,controllerRequest,155000);
  if (!input) return adminError(400,'Confira os dados enviados.');
  const db=authClient(access.config,access.token);
  if (input.action==='write') {
    if (!permits(access.profile,writeGrant[input.command.op])) return failure('42501');
    const {data,error}=await db.rpc('admin_controller_write',{p_key:input.key,p_data:input.command});
    const parsed=controllerResults.write.safeParse(data);
    return error||!parsed.success ? failure(error?.code) : adminJson(parsed.data);
  }
  if (input.action==='export' ? !permits(access.profile,'controller.export') : input.query.op==='export') return failure('42501');
  const {data,error}=await db.rpc('admin_controller_query',{p_data:input.query});
  if (error) return failure(error.code);
  if (input.action==='read') {
    const parsed=controllerResults[input.query.op].safeParse(data);
    return parsed.success ? adminJson(parsed.data) : failure();
  }
  const parsed=controllerReport.safeParse(data);
  if (!parsed.success) return failure();
  const report=parsed.data;
  const title='DRE gerencial fictícia';
  const warning='Sem validade contábil oficial';
  const context=[['Período',report.from+' a '+report.to],['Regime',report.regime==='cash'?'Caixa':'Competência'],
    ['Centro de custo',report.center??'Todos'],['Finalidade',warning]];
  const values=Object.entries(statementLabels).map(([key,label])=>[label,report[key as keyof typeof statementLabels]] as const);
  const margins=[
    ['Margem bruta (%)',report.gross_margin],['Margem operacional (%)',report.operating_margin],['Margem gerencial (%)',report.margin],
  ] as const;
  const headers={'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff',
    'Content-Disposition':'attachment; filename="icon-dre.'+input.format+'"'};
  if (input.format==='csv') {
    const rows=[[title],[...context[0]],...context.slice(1),['Linha','Centavos'],...values,...margins.map(([label,value])=>[label,value??'—']),
      ['Títulos sem reconhecimento de competência',report.without_competence],
      ['Mês','Receita líquida em centavos','Meta de receita em centavos','Resultado em centavos','Meta de resultado em centavos'],
      ...report.monthly.map(({month,actual,goal})=>[month,actual.net,goal?.revenue??'—',actual.result,goal?.result??'—'])];
    return new Response('\uFEFF'+rows.map((row)=>row.map(csvCell).join(';')).join('\r\n'),
      {headers:{...headers,'Content-Type':'text/csv; charset=utf-8'}});
  }
  try {
    const pdf=await makeIconPdf({title,stamp:warning,version:18,sections:[
      {title:'Visão gerencial',fields:context},
      {title:'Resultado',fields:[...values.map(([label,value])=>[label,money(value)]),
        ...margins.map(([label,value])=>[label,value===null?'—':String(value)]),
        ['Títulos sem reconhecimento de competência',String(report.without_competence)]]},
      {title:'Metas e realizado',fields:report.monthly.map(({month,actual,goal})=>[month,
        'Receita '+money(actual.net)+' · Resultado '+money(actual.result)
        +(goal ? '\nMeta de receita '+money(goal.revenue)+' · Meta de resultado '+money(goal.result) : '')])},
    ]});
    return new Response(new Uint8Array(pdf),{headers:{...headers,'Content-Type':'application/pdf'}});
  } catch { return failure(); }
}
