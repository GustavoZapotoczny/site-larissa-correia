import { biReport, biRequest, biSaved, detailGroups, detailLabel, formatObservation, metricInfo, regimes, sectionInfo, sectionNames, type BiReport } from '@/lib/admin/bi';
import { csvCell } from '@/lib/admin/controller-statement';
import { makeIconPdf } from '@/lib/admin/document-pdf';
import { adminError, adminJson, readAdminBody } from '@/lib/admin/http';
import { permits, type Permission } from '@/lib/admin/permissions';
import { authClient, getAccess } from '@/lib/admin/session';

const grants:Record<BiReport['section'],Permission[]>={
  financial:['bi.financial','finance.read','controller.read'],
  operations:['bi.operations','patients.read','agenda.read','reception.read'],
  commercial:['bi.commercial','crm.read'],
  inventory:['bi.inventory','inventory.read'],
  lab:['bi.lab','lab.read'],
};
function failure(code?:string){
  if(code==='42501')return adminError(403,'Acesso negado para esta fonte ou filtro.');
  if(code==='BK005')return adminError(422,'Confira o período, os filtros e os valores.');
  if(code==='BK004')return adminError(409,'Já existe uma operação com essa referência.');
  return adminError(503,'Indicadores indisponíveis no momento.');
}

export async function POST(request:Request){
  const access=await getAccess();
  if(access.kind==='fechado')return adminError(404,'Área indisponível.');
  if(access.kind==='login'||access.kind==='expirado')return adminError(401,'Entre novamente.');
  if(access.kind!=='autorizado'||request.headers.get('origin')!==access.config.origin
    || ![null,'same-origin'].includes(request.headers.get('sec-fetch-site'))||!permits(access.profile,'bi.read'))return failure('42501');

  const input=await readAdminBody(request,biRequest);
  if(!input)return adminError(400,'Confira os campos informados.');
  const {config,token,profile}=access;
  const db=authClient(config,token);
  const mayRead=(section:BiReport['section'])=>grants[section].every((grant)=>permits(profile,grant));
  if(input.action==='goal'){
    if(!permits(profile,'bi.goals')||!mayRead(input.goal.section))return failure('42501');
    const {data,error}=await db.rpc('admin_bi_goal',{p_data:input.goal});
    const saved=biSaved.safeParse(data);
    return error||!saved.success?failure(error?.code):adminJson(saved.data);
  }

  const {section}=input.filters;
  if(!mayRead(section))return failure('42501');
  if(input.action==='export'&&(!permits(profile,'bi.export')||(section==='financial'&&!permits(profile,'controller.export'))))return failure('42501');
  const {data,error}=await db.rpc('admin_bi_query',{p_data:{...input.filters,op:input.action==='export'?'export':'report'}});
  if(error)return failure(error.code);
  const parsed=biReport.safeParse(data);
  if(!parsed.success)return failure();
  if(input.action==='read')return adminJson(parsed.data);

  const report=parsed.data;
  const title='ICON Business Intelligence · '+sectionNames[section];
  const context=[
    ['Período',report.from+' a '+report.to],['Comparação',report.previousFrom+' a '+report.previousTo],
    ['Fonte',sectionInfo[section].source],['Atualizado em',report.updated],
    ['Detalhes',('Página '+((input.filters.page??0)+1))],
  ];
  if(section==='financial')context.push(['Regime',regimes[report.regime]]);
  const rows=Object.entries(report.metrics).map(([key,value])=>({
    label:metricInfo[key]?.label??key,rule:metricInfo[key]?.rule??'',value:formatObservation(key,value),
    previous:formatObservation(key,report.previous[key]),
  }));
  const detail=report.details.rows.flatMap((row)=>Object.entries(row.metrics).map(([key,value])=>[
    detailGroups[row.group]??row.group,detailLabel(row.group,row.label),metricInfo[key]?.label??key,formatObservation(key,value),
  ]));
  const goals=report.goals.map(({month,key,target})=>[month,metricInfo[key]?.label??key,String(target)]);
  const time=report.trend.flatMap(({from,to,metrics})=>Object.entries(metrics).map(([key,value])=>[
    from+' a '+to,metricInfo[key]?.label??key,formatObservation(key,value),
  ]));
  const headers={'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff',
    'Content-Disposition':'attachment; filename="icon-bi-'+section+'.'+input.format+'"'};
  if(input.format==='csv'){
    const csv=[[title],['Finalidade','Relatório de homologação fictícia'],...context,
      ['Indicador','Atual','Anterior','Critério'],...rows.map((r)=>[r.label,r.value,r.previous,r.rule]),
      ['Dimensão','Identificação','Indicador','Valor'],...detail,
      ['Mês','Meta','Valor'],...goals,['Janela histórica','Indicador','Valor'],...time];
    return new Response('\uFEFF'+csv.map((line)=>line.map(csvCell).join(';')).join('\r\n'),
      {headers:{...headers,'Content-Type':'text/csv; charset=utf-8'}});
  }
  try{
    const pdf=await makeIconPdf({title,stamp:'Relatório gerencial fictício',version:22,sections:[
      {title:'Período e fontes',fields:context},
      {title:'Indicadores',fields:rows.map((r)=>[r.label,r.value+' · Anterior: '+r.previous+'\n'+r.rule])},
      ...(detail.length?[{title:'Detalhamento da página',fields:detail.map(([group,name,label,value])=>[group+' · '+name,label+': '+value])}]:[]),
      ...(goals.length?[{title:'Metas',fields:goals.map(([month,label,value])=>[month+' · '+label,value])}]:[]),
    ]});
    return new Response(new Uint8Array(pdf),{headers:{...headers,'Content-Type':'application/pdf'}});
  }catch{return failure();}
}
