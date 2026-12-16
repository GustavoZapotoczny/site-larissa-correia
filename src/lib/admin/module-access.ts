import type { AdminModule } from './navigation';
import { permits, type AdminProfile } from './permissions';

export function canOpenAdminModule(profile:AdminProfile,{permission,anyPermission,homologationOnly}:AdminModule) {
  return (!homologationOnly || !!profile.homologacao) && permits(profile,permission)
    && (!anyPermission || anyPermission.some((grant)=>permits(profile,grant)));
}
