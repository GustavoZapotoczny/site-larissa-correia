import { hojePaulista, somarDias } from '@/lib/agendamento/calendar';
import { timeInSaoPaulo } from '@/lib/admin/agenda';
import { operationalAgenda } from '@/lib/admin/agenda-contract';
import { financeResults } from '@/lib/admin/finance';
import { adminError, adminJson, readAdminBody } from '@/lib/admin/http';
import { inventoryResults } from '@/lib/admin/inventory';
import { adminHref, adminNavigation } from '@/lib/admin/navigation';
import { canOpenAdminModule } from '@/lib/admin/module-access';
import { patientList } from '@/lib/admin/patients';
import { permits } from '@/lib/admin/permissions';
import { foldSearch, searchRequest, type AdminSearchItem, type AdminSearchResult } from '@/lib/admin/search';
import { authClient, getAccess } from '@/lib/admin/session';
import { budgetList } from '@/lib/admin/treatment';

export async function POST(request:Request) {
  const access=await getAccess();
  if(access.kind==='fechado') return adminError(404,'Área indisponível.');
  if(access.kind==='login'||access.kind==='expirado') return adminError(401,'Sua sessão expirou.');
  if(access.kind==='erro') return adminError(503,'A autorização está indisponível.');
  if(access.kind!=='autorizado'||request.headers.get('origin')!==access.config.origin
    || ![null,'same-origin'].includes(request.headers.get('sec-fetch-site'))||new URL(request.url).search) {
    return adminError(403,'Pesquisa indisponível para esta sessão.');
  }
  const input=await readAdminBody(request,searchRequest,1024);
  if(!input) return adminError(400,'Informe pelo menos dois caracteres.');
  const {term}=input;
  const {profile}=access;
  const db=authClient(access.config,access.token);
  const today=hojePaulista();
  const keyword=foldSearch(term);
  const items:AdminSearchResult['items']=adminNavigation.flatMap(({items})=>items)
    .filter((item)=>canOpenAdminModule(profile,item)&&foldSearch(item.name).includes(keyword))
    .slice(0,6).map(({name,path})=>({category:'Funcionalidades',label:name,href:adminHref(path)}));
  if(permits(profile,'clinical.read')&&['odontograma','mapa dental','mapa dentário','dentes','arcada dentária','ficha dental'].some(t=>foldSearch(t).includes(keyword))){
    items.unshift({category:'Funcionalidades',label:'Odontograma',href:'/admin/prontuarios?secao=odontograma'});
  }
  const unavailable:AdminSearchResult['unavailable']=[];
  const maySchedule=permits(profile,'agenda.read')&&permits(profile,'agenda.create')&&permits(profile,'patients.link');
  const [patients,appointments,budgets,materials,finance]=await Promise.all([
    permits(profile,'patients.read')?db.rpc('admin_patient_list',{p_search:term,p_state:'',p_page:0}):null,
    permits(profile,'agenda.read')?db.rpc('admin_agenda_read',{p_from:somarDias(today,-14),p_through:somarDias(today,27),p_search:term}):null,
    permits(profile,'budgets.read')?db.rpc('admin_treatment_query',{p_data:{op:'budgets',patient:term,page:0}}):null,
    permits(profile,'inventory.read')?db.rpc('admin_inventory_query',{p_data:{op:'materials',search:term}}):null,
    permits(profile,'finance.read')?db.rpc('admin_finance_query',{p_data:{op:'options'}}):null,
  ]);

  function collect<T>(category:AdminSearchItem['category'], result:{data:unknown;error:unknown}|null,
    parse:(value:unknown)=>T|undefined, map:(data:T)=>Omit<AdminSearchItem,'category'>[]) {
    if(!result) return;
    const value= !result.error ? parse(result.data) : undefined;
    if(value===undefined) { unavailable.push(category); return; }
    items.push(...map(value).slice(0,6).map((entry)=>({category,...entry})));
  }

  collect('Pacientes',patients,(value)=>patientList.safeParse(value).data,({rows})=>rows.map((row)=>({
    label:row.socialName||row.name,detail:row.active?'Cadastro ativo':'Cadastro inativo',href:'/admin/pacientes/'+row.id,
    ...(maySchedule&&row.active&&{action:{label:'Agendar',href:'/admin/agenda?nova=1&paciente='+row.id}}),
  })));
  collect('Consultas',appointments,(value)=>operationalAgenda.safeParse(value).data,({events})=>events
    .filter((event)=>event.kind==='appointment').map((event)=>({
      label:event.title,detail:hojePaulista(new Date(event.startsAt)).split('-').reverse().join('/')+' · '+timeInSaoPaulo(event.startsAt),
      href:'/admin/agenda?data='+hojePaulista(new Date(event.startsAt))+'&atendimento='+event.id,
    })));
  collect('Orçamentos',budgets,(value)=>budgetList.safeParse(value).data,({rows})=>rows.map((row)=>({
    label:row.patient,detail:row.title,href:'/admin/orcamentos/'+row.id,
  })));
  collect('Materiais',materials,(value)=>inventoryResults.materials.safeParse(value).data,(rows)=>rows.map((row)=>({
    label:row.name,detail:row.code,href:'/admin/estoque?material='+row.id,
  })));
  collect('Fornecedores',finance,(value)=>financeResults.options.safeParse(value).data,(rows)=>rows
    .filter(({name,kind})=>kind==='supplier'&&foldSearch(name).includes(keyword)).map((row)=>({
      label:row.name,href:'/admin/financeiro/contas-a-pagar?fornecedor='+row.id,
    })));
  return adminJson({items,unavailable});
}
