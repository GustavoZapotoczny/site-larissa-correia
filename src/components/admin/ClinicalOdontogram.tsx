'use client';

import { useState, type FormEvent } from 'react';
import { clinicalDate, conditions, stages, surfaceNames, wholeToothConditions, type ClinicalWorkspace } from '@/lib/admin/clinical';
import type { ClinicalSave } from './Clinical';
import { AdminButton, AdminField, AdminNotice } from './Primitives';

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

function ToothGlyph({ tooth, events }: {tooth:number; events:ToothEvent[]}) {
  const posterior = tooth % 10 >= 4;
  const right = [1,4,5,8].includes(Math.floor(tooth / 10));
  const regions: [Surface, string][] = [
    ['V','M14 12 Q25 4 36 12 L31 20 H19 Z'],
    [right ? 'D' : 'M','M14 12 L19 20 V30 L14 38 Q7 25 14 12 Z'],
    [posterior ? 'O' : 'I','M19 20 H31 V30 H19 Z'],
    [right ? 'M' : 'D','M36 12 Q43 25 36 38 L31 30 V20 Z'],
    ['L','M14 38 L19 30 H31 L36 38 Q25 46 14 38 Z'],
  ];
  return <svg aria-hidden="true" viewBox="0 0 50 50" className="adm-tooth-svg">
    {regions.map(([surface, path]) => {
      const status = events.find((event) => !event.surfaces.length || event.surfaces.includes(surface))?.stage;
      return <path key={surface} data-stage={status} d={path}/>;
    })}
  </svg>;
}

export function ClinicalOdontogram({ data, save, recordLabel, author }: {
  data: ClinicalWorkspace; save: ClinicalSave; recordLabel:(id:string)=>string; author:(id:string)=>string;
}) {
  const [dentition, setDentition] = useState<keyof typeof dentitions>('permanent');
  const [tooth, setTooth] = useState(11);
  const [condition, setCondition] = useState<Condition>('caries');
  const [surfaces, setSurfaces] = useState<Surface[]>([]);
  const events = new Map<number,ToothEvent[]>();
  for (const event of data.teeth) {
    const previous = events.get(event.tooth) ?? [];
    previous.push(event);
    events.set(event.tooth, previous);
  }
  const recordOptions = data.records.filter((record) => record.state === 'draft');
  const history = events.get(tooth) ?? [];
  const count = dentition === 'permanent' ? 8 : 5;
  const whole = wholeToothConditions.includes(condition);
  const applicable: Surface[] = ['M','D','V','L',tooth % 10 <= 3 ? 'I' : 'O'];
  function select(value:number) { setTooth(value); setSurfaces([]); }
  async function register(event:FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const fields = new FormData(form);
    if (await save.send({ op:'tooth', record:String(fields.get('record')), condition, tooth,
      stage:String(fields.get('stage')) as keyof typeof stages, surfaces, notes:String(fields.get('notes')) })) {
      const notes = form.elements.namedItem('notes') as HTMLTextAreaElement | null;
      if (notes) notes.value = '';
    }
  }

  return <section className="adm-ops" aria-labelledby="clinical-teeth">
    <div className="adm-clinical-row">
      <h2 id="clinical-teeth">Odontograma</h2>
      <div className="adm-auth-actions" role="group" aria-label="Dentição">
        <AdminButton aria-pressed={dentition === 'permanent'} onClick={() => { setDentition('permanent'); select(11); }}>Permanente</AdminButton>
        <AdminButton aria-pressed={dentition === 'primary'} onClick={() => { setDentition('primary'); select(51); }}>Decídua</AdminButton>
      </div>
    </div>
    <div className="adm-card adm-patient-section adm-clinical-form">
      <p className="adm-caption">Nomenclatura FDI · selecione um dente. Em telas estreitas, deslize a arcada para ver os demais.</p>
      <div className="adm-tooth-scroll" tabIndex={0} role="region" aria-label="Arcadas dentárias">
        <div className="adm-tooth-arch">
          {dentitions[dentition].map((quadrants, row) => <div key={row} className="adm-tooth-row" role="group"
            aria-label={row === 0 ? 'Arcada superior' : 'Arcada inferior'}>
            {arch(quadrants,count).map((value, i) => <button type="button" key={value} className="adm-tooth"
              data-divider={i === count ? 'true' : undefined} aria-pressed={tooth === value}
              aria-label={'Dente ' + value + ((events.get(value)?.length ?? 0) > 0 ? ', com histórico' : '')}
              onClick={() => select(value)}>
              <ToothGlyph tooth={value} events={events.get(value) ?? []}/><span>{value}</span>
            </button>)}
          </div>)}
        </div>
      </div>
      <ul className="adm-tooth-legend" aria-label="Legenda">
        {Object.entries(stages).map(([stage,label]) => <li key={stage}><span data-stage={stage}/>{label}</li>)}
      </ul>
    </div>
    <div className="adm-clinical-grid">
      <div className="adm-card adm-patient-section">
        <h3>Histórico do dente {tooth}</h3>
        {!history.length && <p className="adm-caption">Sem registros para este dente.</p>}
        <ol className="adm-clinical-tooth-history">{history.map((event) => <li key={event.id}>
          <strong>{conditions[event.condition]} · {stages[event.stage]}</strong>
          <p>{event.surfaces.length ? event.surfaces.map((key) => surfaceNames[key]).join(', ') : 'Dente inteiro'} · {recordLabel(event.record_id)}</p>
          <p className="adm-caption">{clinicalDate(event.created_at)} · {author(event.author_id)}</p>
          {event.notes && <p className="adm-clinical-text">{event.notes}</p>}
        </li>)}</ol>
      </div>
      {save.canCreate && (recordOptions.length ? <form className="adm-card adm-patient-section adm-clinical-form" onSubmit={register} autoComplete="off">
        <h3>Registrar no dente {tooth}</h3>
        <AdminField label="Evolução vinculada"><select name="record" required>
          {recordOptions.map((record) => <option key={record.id} value={record.id}>{recordLabel(record.id)} · {clinicalDate(record.created_at)}</option>)}
        </select></AdminField>
        <AdminField label="Situação"><select name="stage">{Object.entries(stages).map(([value,label]) =>
          <option key={value} value={value}>{label}</option>)}</select></AdminField>
        <AdminField label="Condição ou procedimento"><select value={condition} onChange={(event) => {
          const next = event.target.value as Condition;
          setCondition(next);
          if (wholeToothConditions.includes(next)) setSurfaces([]);
        }}>{Object.entries(conditions).map(([value,label]) => <option key={value} value={value}>{label}</option>)}</select></AdminField>
        <fieldset className="adm-clinical-question" disabled={whole}>
          <legend>Superfícies anatômicas</legend>
          <p className="adm-caption">Sem seleção, o registro vale para o dente inteiro.</p>
          <div className="adm-tooth-surfaces">{applicable.map((key) => <label key={key}>
            <input type="checkbox" checked={surfaces.includes(key)} onChange={(event) => {
              setSurfaces(event.target.checked ? [...surfaces, key] : surfaces.filter((item) => item !== key));
            }}/>{surfaceNames[key]}
          </label>)}</div>
        </fieldset>
        <AdminField label="Observação do dente"><textarea name="notes" maxLength={400}/></AdminField>
        <AdminButton tone="primary" type="submit" disabled={save.busy}>Salvar registro do dente</AdminButton>
      </form> : <AdminNotice>Crie um rascunho de evolução para vincular um novo registro odontológico.</AdminNotice>)}
    </div>
  </section>;
}
