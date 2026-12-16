'use client';

import { useState, type ReactNode } from 'react';
import { permits, type AdminProfile } from '@/lib/admin/permissions';
import { PatientDirectory } from './Patients';
import { AdminTabs } from './Primitives';

export function ReceptionWorkspace({profile,children}:{profile:AdminProfile;children:ReactNode}) {
  const [tab,setTab]=useState<'queue'|'patients'>('queue');
  const [loaded,setLoaded]=useState(false);
  if(!permits(profile,'patients.read'))return children;
  return <div className="adm-ops">
    <AdminTabs label="Recepção e cadastro" items={[{value:'queue',label:'Fila de atendimento'},{value:'patients',label:'Pacientes'}]}
      value={tab} onChange={(value)=>{setTab(value);if(value==='patients')setLoaded(true);}}/>
    <div hidden={tab!=='queue'}>{children}</div>
    <div hidden={tab!=='patients'}>{loaded&&<PatientDirectory canWrite={permits(profile,'patients.write')}
      canSchedule={permits(profile,'agenda.read')&&permits(profile,'agenda.create')&&permits(profile,'patients.link')}
      canClinical={permits(profile,'clinical.read')} canReceive={permits(profile,'finance.receive')}/>}</div>
  </div>;
}
