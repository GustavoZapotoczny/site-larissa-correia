'use client';

import Link from 'next/link';
import { useState } from 'react';
import { dataPorExtenso, hojePaulista } from '@/lib/agendamento/calendar';
import { agendaStatus, timeInSaoPaulo } from '@/lib/admin/agenda';
import { journeyMilestoneLabels } from '@/lib/admin/agenda-contract';
import { operationLabels } from '@/lib/admin/operations';
import { contactPreferences, type PatientProfile } from '@/lib/admin/patients';
import { AdminButton, AdminEmpty, AdminIdentity, AdminTable, AdminTitle, PanelHeading } from './Primitives';
import { PatientForm, patientPath } from './Patients';

const when = (value:string) => dataPorExtenso(hojePaulista(new Date(value))) + ' · ' + timeInSaoPaulo(value);
const states:Record<string,string> = {
  ...Object.fromEntries(Object.entries(agendaStatus).map(([key,value])=>[key,value.label])),
  'nao-compareceu':'Não compareceu','saiu-sem-atendimento':'Saiu sem atendimento',remarcado:'Remarcado',
  aguardando:'Aguardando',encaixado:'Encaixado',cancelado:'Cancelado',encerrado:'Encerrado',expirado:'Expirado',
};
export function PatientProfileView({ patient, canWrite, clinicalLink, documentsLink, shortcuts }: {
  patient:PatientProfile; canWrite:boolean; clinicalLink?:string; documentsLink?:string;shortcuts:{href:string;label:string}[];
}) {
  const [editing,setEditing]=useState(false);
  const details=patient.details;
  const upcoming=patient.appointments?.filter(({upcoming})=>upcoming).reverse();
  const history=patient.appointments?.filter(({upcoming})=>!upcoming);
  const journey=patient.appointments?.filter(({journey,status})=>journey || status==='nao-compareceu');
  const essentials=[['Nome completo',patient.name],['Nome social',patient.socialName],
    ['Situação',patient.active ? 'Ativo' : 'Inativo'],['Cadastro',patient.complete ? 'Completo' : 'Pendente'],
    ['Criado em',when(patient.createdAt)],['Atualizado em',when(patient.updatedAt)]];
  const registration=details ? [
    ['Data de nascimento',details.birthDate ? dataPorExtenso(details.birthDate) : null],
    ['CPF',details.cpf],['Telefone',details.phone],['E-mail',details.email],['Endereço',details.address],['CEP',details.postalCode],
    ['Responsável legal',details.guardianName],['Telefone do responsável',details.guardianPhone],
    ['Preferência de contato',contactPreferences[details.contactPreference]],['Observações administrativas',details.administrativeNotes],
  ] : [];
  const schedules=[['Próximas consultas',upcoming],['Histórico de agendamentos',history]] as const;

  return <div className="adm-ops">
    <Link className="adm-inline-link" href={patientPath}>Voltar para pacientes</Link>
    <AdminTitle title="Ficha do paciente" category="ICON · Pacientes" description="Dados cadastrais, atendimentos e histórico autorizado."
      action={canWrite && details && !editing && <AdminButton tone="primary" onClick={()=>setEditing(true)}>
        {patient.complete ? 'Editar cadastro' : 'Completar cadastro'}
      </AdminButton>}/>
    <AdminIdentity title={patient.socialName || patient.name} icon="heart">
      <span className="adm-badge" data-tone={patient.active?'success':undefined}>{patient.active?'Paciente ativo':'Paciente inativo'}</span>
      <span>{patient.complete?'Cadastro completo':'Cadastro pendente'}</span>
      {details?.phone&&<span data-private-patient>{details.phone}</span>}
      {details?.email&&<span data-private-patient>{details.email}</span>}
    </AdminIdentity>
    {(clinicalLink || documentsLink || shortcuts.length>0) && <nav className="adm-auth-actions" aria-label="Áreas do paciente">
      {clinicalLink && <>
        <Link className="adm-button" prefetch={false} href={clinicalLink}>Evolução clínica</Link>
        <Link className="adm-button" prefetch={false} href={clinicalLink + '?secao=anamnese'}>Anamnese</Link>
        <Link className="adm-button" prefetch={false} href={clinicalLink + '?secao=odontograma'}>Odontograma</Link>
      </>}
      {documentsLink && <Link className="adm-button" prefetch={false} href={documentsLink}>Documentos do atendimento</Link>}
      {shortcuts.map(({href,label})=><Link key={href} className="adm-button" prefetch={false} href={href}>{label}</Link>)}
    </nav>}
    {editing && details && <PatientForm key={patient.updatedAt} patient={patient} close={()=>setEditing(false)}/>}
    {!editing && <div className="adm-split">
      <section className="adm-card adm-patient-section adm-panel-stack"><PanelHeading title="Resumo cadastral" icon="heart"/>
        <dl className="adm-facts">{essentials.map(([label,value])=><div key={label}><dt>{label}</dt><dd>{value || '—'}</dd></div>)}</dl>
      </section>
      {details && <section className="adm-card adm-patient-section adm-panel-stack"><PanelHeading title="Contato e dados administrativos" icon="plan"/>
        <dl className="adm-facts">{registration.map(([label,value])=><div key={label}><dt>{label}</dt><dd data-private-patient>{value || '—'}</dd></div>)}</dl>
      </section>}
    </div>}
    {schedules.map(([title,entries])=>entries && <section className="adm-patient-section" key={title}>
      <h2>{title}</h2>
      {entries.length ? <AdminTable caption={title} columns={['Data e horário','Serviço','Profissional','Situação']}
        rows={entries.map((row)=>({id:row.id,cells:[when(row.startsAt),row.service,row.professional,states[row.status] || row.status]}))}/>
        : <AdminEmpty title="Nenhuma consulta nesta seção" description="Os registros vinculados aparecem aqui."/>}
    </section>)}
    {journey && <section className="adm-patient-section">
      <h2>Comparecimento e jornada</h2>
      {journey.length ? <AdminTable caption="Histórico de comparecimento e jornada" columns={['Consulta','Situação','Marcos']}
        rows={journey.map(({id,startsAt,status,journey})=>({id,cells:[
          when(startsAt),states[status] || status, journey ? Object.entries(journeyMilestoneLabels).map(([key,label])=>{
            const stamp=journey[key as keyof typeof journeyMilestoneLabels];
            return stamp ? <div key={key}>{label} · {when(stamp)}</div> : null;
          }) : '—',
        ]}))}/> : <AdminEmpty title="Sem jornada registrada" description="Chegada, atendimento, saída e faltas registradas aparecem aqui."/>}
    </section>}
    {patient.waiting && <section className="adm-patient-section"><h2>Lista de espera</h2>
      {patient.waiting.length ? <AdminTable caption="Lista de espera" columns={['Serviço','Período desejado','Situação']}
        rows={patient.waiting.map((row)=>({id:row.id,cells:[
          row.service,dataPorExtenso(row.dateFrom)+' a '+dataPorExtenso(row.dateThrough),states[row.status] || row.status,
        ]}))}/> : <AdminEmpty title="Nenhuma entrada" description="O histórico de espera do paciente aparece aqui."/>}
    </section>}
    {patient.audit && <section className="adm-patient-section"><h2>Histórico administrativo</h2>
      {patient.audit.length ? <AdminTable caption="Histórico administrativo" columns={['Data e horário','Operação','Referência do autor']}
        rows={patient.audit.map((row)=>({id:row.id,cells:[
          when(row.date),row.operation==='patient-create' ? 'Cadastro criado' : row.operation==='patient-edit' ? 'Cadastro atualizado'
            : operationLabels[row.operation as keyof typeof operationLabels] || 'Operação registrada',row.author,
        ]}))}/> : <AdminEmpty title="Nenhum evento administrativo" description="As operações autorizadas aparecem aqui."/>}
    </section>}
  </div>;
}
