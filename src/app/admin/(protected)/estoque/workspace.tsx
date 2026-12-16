import { redirect } from 'next/navigation';
import { InventoryWorkspace, type InventoryScreen } from '@/components/admin/Inventory';
import { inventoryResults } from '@/lib/admin/inventory';
import { permits } from '@/lib/admin/permissions';
import { authClient, requireAdmin } from '@/lib/admin/session';

export async function InventoryPage({screen,material}:{screen:InventoryScreen;material?:string}) {
  const {config,token,profile}=await requireAdmin('inventory.read');
  if(screen==='orders'&&!(['inventory.purchase','inventory.receive','inventory.payable'] as const).some((grant)=>permits(profile,grant))) redirect('/admin/acesso-negado');
  const db=authClient(config,token);
  const [options,summary,materials]=await Promise.all([
    db.rpc('admin_inventory_query',{p_data:{op:'options'}}),
    screen==='stock'?db.rpc('admin_inventory_query',{p_data:{op:'summary'}}):null,
    screen==='stock'?db.rpc('admin_inventory_query',{p_data:{op:'materials'}}):null,
  ]);
  return <InventoryWorkspace key={material} screen={screen} profile={profile} material={material}
    initialOptions={inventoryResults.options.safeParse(options.data).data??null}
    initialSummary={inventoryResults.summary.safeParse(summary?.data).data??null}
    initialMaterials={inventoryResults.materials.safeParse(materials?.data).data??[]}/>;
}
