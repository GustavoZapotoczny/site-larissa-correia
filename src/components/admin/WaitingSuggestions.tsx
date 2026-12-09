'use client';

import Link from 'next/link';
import { useState } from 'react';
import type { AdminProfile } from '@/lib/admin/permissions';
import { permits } from '@/lib/admin/permissions';
import type { DateKey } from '@/lib/agendamento/types';
import { dataPorExtenso } from '@/lib/agendamento/calendar';
import { operationsSuggestions, type Suggestion } from '@/lib/admin/operations';
import { AdminButton, AdminEmpty, AdminField, AdminNotice } from './Primitives';
import { OperationsIssue, Pager } from './OperationsUI';
import { useOperations } from './OperationsUI';
import type { AgendaCommandController } from './useAgendaCommand';

export function WaitingSuggestions({ today, profile, command, initialDay, professional, entry }: {
  today: DateKey; profile: AdminProfile; command: AgendaCommandController; initialDay?: DateKey; professional?: string; entry?: string;
}) {
  const [date,setDate] = useState(initialDay && initialDay>=today ? initialDay : today);
  const [page,setPage] = useState(0);
  const [selected,setSelected] = useState<Suggestion>();
  const { data,error,refresh } = useOperations('suggestions', {from:date,professional:professional || undefined,entry,page},operationsSuggestions);
  return <section className="adm-ops-suggestions">
    <p className="adm-caption">Sugestões calculadas a partir da disponibilidade atual. A reserva ocorre depois da confirmação.</p>
    <div className="adm-ops-dates">
      <AdminField label="Data dos encaixes"><input type="date" min={today} value={date} onChange={(event)=>{
        if(event.target.value){setDate(event.target.value as DateKey);setSelected(undefined);setPage(0);}
      }}/></AdminField>
      <AdminButton onClick={()=>{setSelected(undefined);refresh();}}>Atualizar sugestões</AdminButton>
    </div>
    <OperationsIssue hasData={!!data} issue={error} retry={refresh}/>
    {command.message && <AdminNotice kind="error">{command.message}</AdminNotice>}
    {selected ? <div className="adm-card adm-ops-record">
      <h3>Confirmar encaixe</h3><strong>{selected.title}</strong>
      <p>{selected.service} · {selected.professional}<br/>{dataPorExtenso(selected.date)} às {selected.time} · {selected.duration} min</p>
      <p className="adm-caption">O horário será revalidado antes de criar a consulta.</p>
      <div className="adm-auth-actions"><AdminButton tone="primary" disabled={command.busy || !!error} onClick={()=>void command.send({
        op:'wait-match',id:selected.id,version:selected.version,date:selected.date,time:selected.time,professionalId:selected.professionalId,
      })}>Confirmar encaixe</AdminButton>
        <AdminButton disabled={command.busy} onClick={()=>setSelected(undefined)}>Voltar às sugestões</AdminButton></div>
    </div> : data && <>
      <p className="adm-caption">{data.metrics.suggestions ?? '—'} opções compatíveis nesta data.</p>
      {!data.rows.length && <AdminEmpty title="Sem encaixes compatíveis" description="Escolha outra data ou atualize a consulta quando houver uma vaga liberada."/>}
      <div className="adm-ops-list">
        {data.rows.map((item)=><article className="adm-card adm-ops-record" key={[item.id,item.startsAt,item.professionalId].join(':')}>
          <div><b>{item.time}</b><span className="adm-badge">{item.duration} min</span></div>
          <h3>{item.title}</h3><p>{item.service} · {item.professional}</p>
          <p className="adm-caption">Compatível com data, horário e serviço. {item.preferred ? 'Profissional preferencial.' : item.flexible ? 'Profissional elegível pela flexibilidade.' : ''}
            {' '}Preparo {item.before} min · Finalização {item.after} min.<br/>
            {Math.max(0,Math.floor((Date.parse(data.now)-Date.parse(item.createdAt))/86400000))} dia(s) na lista.</p>
          <div className="adm-auth-actions">
            {permits(profile,'waiting.match') && permits(profile,'agenda.create') && <AdminButton disabled={!!error || command.busy} onClick={()=>{command.clearMessage();setSelected(item);}}>Selecionar encaixe</AdminButton>}
            <Link className="adm-button adm-secondary" href={'/admin/lista-de-espera?entrada='+item.id}>Detalhes da entrada</Link>
          </div>
        </article>)}
      </div>
      <Pager page={page} more={data.more} select={setPage}/>
    </>}
  </section>;
}
