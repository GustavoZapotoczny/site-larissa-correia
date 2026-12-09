import { ControllerWorkspace } from '@/components/admin/Controller';
import { controllerResults } from '@/lib/admin/controller';
import { authClient, requireAdmin } from '@/lib/admin/session';
import { localToday } from '@/lib/admin/treatment';

export async function ControllerPage({screen}:{screen:'overview'|'dre'|'bank'}) {
  const {config,token,profile}=await requireAdmin('controller.read');
  const client=authClient(config,token);
  const [options,initial]=await Promise.all([
    client.rpc('admin_controller_query',{p_data:{op:'options'}}),
    screen==='bank' ? null : client.rpc('admin_controller_query',{p_data:screen==='dre'
      ? {op:'report',regime:'cash'} : {op:'month',date:localToday().slice(0,7)+'-01'}}),
  ]);
  return <ControllerWorkspace screen={screen} profile={profile}
    options={controllerResults.options.safeParse(options.data).data??{dimensions:[],banks:[]}}
    initialMonth={screen==='overview'?controllerResults.month.safeParse(initial?.data).data??null:null}
    initialReport={screen==='dre'?controllerResults.report.safeParse(initial?.data).data??null:null}/>;
}
