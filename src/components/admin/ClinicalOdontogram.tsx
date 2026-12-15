'use client';

import { useState, type FormEvent } from 'react';
import { clinicalDate, conditions, stages, surfaceNames, wholeToothConditions, type ClinicalWorkspace } from '@/lib/admin/clinical';
import type { ClinicalSave } from './Clinical';
import { AdminButton, AdminField, AdminNotice, AdminTabs, PanelHeading } from './Primitives';
import { conditionSymbols, ToothGlyph, ToothSurfaces, toothSurfaces } from './ToothGlyph';

type ToothEvent = ClinicalWorkspace['teeth'][number];
type Surface = keyof typeof surfaceNames;
type Condition = keyof typeof conditions;

const dentitions = {
  permanent: [[1,2],[4,3]],
  primary: [[5,6],[8,7]],
} as const;

function arch([left,right]: readonly [number,number], count: number) {
  return [
    ...Array.from({length:count}, (_, i) => left * 10 + count - i),
    ...Array.from({length:count}, (_, i) => right * 10 + i + 1),
  ];
}

export function ClinicalOdontogram({ data, save, recordLabel, author, appointment, labelAppointment, canRecordFacts, refresh, createDraft }: {
  data: ClinicalWorkspace; save: ClinicalSave; recordLabel:(id:string)=>string; author:(id:string)=>string;
  appointment?:string; labelAppointment:(id:string)=>string; canRecordFacts:(id:string|null)=>boolean; refresh: () => void;
  createDraft:(appointment:string,complaint:string)=>Promise<boolean>;
}) {
  const [dentition, setDentition] = useState<keyof typeof dentitions|'mixed'>('permanent');
  const [guideOpen,setGuideOpen] = useState(false);
  const [tooth, setTooth] = useState(11);
  const [condition, setCondition] = useState<Condition>('caries');
  const [surfaces, setSurfaces] = useState<Surface[]>([]);
  const events = new Map<number,ToothEvent[]>();
  for (const event of data.teeth) {
    const previous = events.get(event.tooth) ?? [];
    previous.push(event);
    events.set(event.tooth, previous);
  }
  const recordOptions = data.records.filter((record) => record.state === 'draft' && (!appointment || record.appointment_id === appointment));
  const [recordId,setRecordId] = useState('');
  const [stage,setStage] = useState<keyof typeof stages>('observed');
  const record = recordOptions.find(({id})=>id===recordId) ?? (recordOptions.length === 1 ? recordOptions[0] : undefined);
  const waitingForStart = record && !canRecordFacts(record.appointment_id);
  const [historySurface, setHistorySurface] = useState<Surface|''>('');
  const history = events.get(tooth) ?? [];
  const visibleHistory = history.filter((event)=>!historySurface||!event.surfaces.length||event.surfaces.includes(historySurface));
  const rows = dentition === 'mixed' ? (['permanent','primary'] as const) : [dentition];
  const whole = wholeToothConditions.includes(condition);
  const applicable = toothSurfaces(tooth);
  const teeth = rows.flatMap((type)=>dentitions[type].flatMap((quadrants)=>arch(quadrants,type==='permanent'?8:5)));
  const toothIndex = teeth.indexOf(tooth);
  const nextTooth = (direction:number) => {
    const selected=teeth[toothIndex+direction];
    if(selected)select(selected);
  };
  function select(value:number) { setTooth(value); setSurfaces([]); setHistorySurface(''); }
  function toggle(surface:Surface) {
    setSurfaces((previous)=>previous.includes(surface)?previous.filter((item)=>item!==surface):[...previous,surface]);
  }
  const canSelect = save.canCreate&&recordOptions.length>0&&!whole&&!save.busy;
  async function register(event:FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const fields = new FormData(form);
    if (!record || (waitingForStart && stage !== 'planned')) return;
    if (await save.send({ op:'tooth', record:record.id, condition, tooth, stage, surfaces, notes:String(fields.get('notes')) })) {
      const notes = form.elements.namedItem('notes') as HTMLTextAreaElement | null;
      if (notes) notes.value = '';
    }
  }

  return <section className="adm-ops" aria-labelledby="clinical-teeth">
    <div className="adm-clinical-row">
      <h2 id="clinical-teeth">Odontograma</h2>
      <AdminTabs label="Dentição" value={dentition} items={[
        {value:'permanent',label:'Permanente'},{value:'primary',label:'Decídua'},{value:'mixed',label:'Mista'},
      ]} onChange={(value)=>{setDentition(value);if(value!=='mixed')select(value==='primary'?51:11);}}/>
    </div>
    <div className="adm-odontogram-layout"><div className="adm-panel-stack">
    <div className="adm-card adm-patient-section adm-clinical-form">
      <p className="adm-caption">Nomenclatura FDI · selecione um dente. Em telas estreitas, deslize a arcada para ver os demais.</p>
      <div className="adm-tooth-scroll" tabIndex={0} role="region" aria-label="Arcadas dentárias">
        <div className="adm-tooth-arch">
          {rows.map((type) => {
            const count = type === 'permanent' ? 8 : 5;
            const label = type === 'permanent' ? 'permanente' : 'decídua';
            return <div key={type} className="adm-tooth-dentition" data-dentition={type}>
              {dentitions[type].map((quadrants, row) => <div key={row} className="adm-tooth-row" role="group"
                aria-label={`Arcada ${row===0?'superior':'inferior'} ${label}`}>
                {arch(quadrants,count).map((value, i) => <button type="button" key={value} className="adm-tooth"
                  data-divider={i === count ? 'true' : undefined} aria-pressed={tooth === value}
                  aria-label={'Dente ' + value + ((events.get(value)?.length ?? 0) > 0 ? ', com histórico' : '')}
                  onClick={() => select(value)}>
                  <ToothGlyph tooth={value} events={events.get(value) ?? []}/><span>{value}</span>
                </button>)}
              </div>)}
            </div>;
          })}
        </div>
      </div>
      <ul className="adm-tooth-legend" aria-label="Legenda">
        {Object.entries(stages).map(([stage,label]) => <li key={stage}><span data-stage={stage}/>{label}</li>)}
      </ul>
      <details className="adm-tooth-conditions"><summary>Símbolos das condições</summary>
        <ul className="adm-tooth-legend">{Object.entries(conditionSymbols).map(([key,symbol])=>
          <li key={key}><strong>{symbol}</strong> {conditions[key as Condition]}</li>)}</ul>
      </details>
    </div>
      <div className="adm-card adm-patient-section adm-panel-stack">
        <PanelHeading title={'Histórico do dente '+tooth} icon="clock"/>
        <AdminField label="Filtrar histórico por superfície"><select value={historySurface} onChange={(event)=>setHistorySurface(event.target.value as Surface|'')}>
          <option value="">Todas as superfícies</option>
          {applicable.map((surface)=><option key={surface} value={surface}>{surfaceNames[surface]}</option>)}
        </select></AdminField>
        {!visibleHistory.length && <p className="adm-caption">Sem registros para esta seleção.</p>}
        <ol className="adm-clinical-tooth-history">{visibleHistory.map((event) => <li key={event.id}>
          <strong>{conditions[event.condition]} · {stages[event.stage]}</strong>
          <p>{event.surfaces.length ? event.surfaces.map((key) => surfaceNames[key]).join(', ') : 'Dente inteiro'} · {recordLabel(event.record_id)}</p>
          <p className="adm-caption">{clinicalDate(event.created_at)} · {author(event.author_id)}</p>
          {event.notes && <p className="adm-clinical-text">{event.notes}</p>}
        </li>)}</ol>
      </div>
      </div><div className="adm-panel-stack">
      {save.canCreate && (recordOptions.length ? <form className="adm-card adm-patient-section adm-clinical-form" onSubmit={register} autoComplete="off">
        <PanelHeading title={'Dente '+tooth} icon="tooth" action={<div className="adm-tools">
          <AdminButton aria-label="Dente anterior" disabled={toothIndex<=0} onClick={()=>nextTooth(-1)}>‹</AdminButton>
          <AdminButton aria-label="Próximo dente" disabled={toothIndex>=teeth.length-1} onClick={()=>nextTooth(1)}>›</AdminButton>
        </div>}/>
        <ToothSurfaces tooth={tooth} events={history} selected={surfaces} onToggle={canSelect?toggle:undefined}/>
        <AdminField label="Evolução vinculada"><select name="record" required value={record?.id ?? ''} onChange={(e)=>setRecordId(e.target.value)}>
          <option value="">Selecione o rascunho</option>
          {recordOptions.map((item) => <option key={item.id} value={item.id}>
            {recordLabel(item.id)} · {item.appointment_id ? labelAppointment(item.appointment_id) : 'Sem atendimento vinculado'}
          </option>)}
        </select></AdminField>
        <AdminField label="Situação"><select name="stage" value={stage} onChange={(e)=>setStage(e.target.value as keyof typeof stages)}>
          {Object.entries(stages).map(([value,label]) =>
            <option key={value} value={value} disabled={waitingForStart && value !== 'planned'}>{label}</option>)}</select></AdminField>
        {waitingForStart && <AdminNotice>Para registrar uma condição observada ou um procedimento realizado, inicie este atendimento na Recepção.
          <AdminButton disabled={save.busy} onClick={refresh}>Atualizar jornada</AdminButton></AdminNotice>}
        <AdminField label="Condição ou procedimento"><select value={condition} onChange={(event) => {
          const next = event.target.value as Condition;
          setCondition(next);
          if (wholeToothConditions.includes(next)) setSurfaces([]);
        }}>{Object.entries(conditions).map(([value,label]) => <option key={value} value={value}>{label}</option>)}</select></AdminField>
        <fieldset className="adm-clinical-question" disabled={whole}>
          <legend>Superfícies anatômicas</legend>
          <p className="adm-caption">Sem seleção, o registro vale para o dente inteiro.</p>
          <div className="adm-tooth-surfaces">{applicable.map((key) => <label key={key}>
            <input type="checkbox" checked={surfaces.includes(key)} onChange={() => toggle(key)}/>{surfaceNames[key]}
          </label>)}</div>
        </fieldset>
        <AdminField label="Observação do dente"><textarea name="notes" maxLength={400}/></AdminField>
        <AdminButton tone="primary" type="submit" disabled={save.busy || !record || !!waitingForStart && stage !== 'planned'}>Salvar registro do dente</AdminButton>
      </form> : <section className="adm-card adm-patient-section adm-panel-stack">
        <PanelHeading title={'Registrar no dente '+tooth} icon="tooth"/>
        {guideOpen ? <form className="adm-clinical-form" onSubmit={async (event)=>{
          event.preventDefault();
          const fields=new FormData(event.currentTarget);
          const encounter=appointment??String(fields.get('encounter')??'');
          const complaint=String(fields.get('complaint')??'').trim();
          if(encounter&&complaint&&await createDraft(encounter,complaint))setGuideOpen(false);
        }}>
          {appointment ? <p className="adm-caption">{labelAppointment(appointment)}</p> : <AdminField label="Atendimento vinculado">
            <select name="encounter" required defaultValue=""><option value="">Selecione a consulta</option>
              {data.appointments.map(({id})=><option value={id} key={id}>{labelAppointment(id)}</option>)}
            </select>
          </AdminField>}
          <AdminField label="Queixa ou motivo da evolução"><textarea name="complaint" maxLength={1600} required autoFocus/></AdminField>
          <div className="adm-auth-actions"><AdminButton tone="primary" type="submit" disabled={save.busy}>Criar rascunho vinculado</AdminButton>
            <AdminButton onClick={()=>setGuideOpen(false)}>Cancelar</AdminButton></div>
        </form> : <><p>Vincule um rascunho à consulta para registrar neste dente.</p>
          <AdminButton tone="primary" disabled={!data.appointments.length||save.busy} onClick={()=>setGuideOpen(true)}>Editar / registrar</AdminButton></>}
      </section>)}
      {!save.canCreate&&<section className="adm-card adm-patient-section adm-panel-stack">
        <PanelHeading title={'Dente '+tooth} icon="tooth"/>
        <ToothSurfaces tooth={tooth} events={history} selected={[]} />
      </section>}
    </div></div>
  </section>;
}
