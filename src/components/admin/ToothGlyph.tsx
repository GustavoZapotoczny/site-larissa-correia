import { conditions, stages, surfaceNames, type ClinicalWorkspace } from '@/lib/admin/clinical';

type ToothEvent = ClinicalWorkspace['teeth'][number];
type Surface = keyof typeof surfaceNames;
type Condition = keyof typeof conditions;

const glyphs = {
  central: { crown:'M11 10 Q25 6 39 10 L37 31 Q34 44 25 45 Q16 44 13 31Z', top:'M13 16 Q25 13 37 16', center:'M17 22 Q25 20 33 22', scale:1 },
  lateral: { crown:'M13 11 Q25 6 36 11 Q40 19 36 32 Q33 44 25 45 Q17 42 14 32Z', top:'M15 17 Q25 13 35 17', center:'M18 22 Q25 20 32 22', scale:.95 },
  canine: { crown:'M11 23 Q14 15 25 7 Q30 8 39 22 L37 33 Q34 43 25 45 Q16 44 13 34Z', top:'M15 20 L25 13 L35 20', center:'M20 25 L25 20 L30 25', scale:1 },
  premolar: { crown:'M9 21 Q9 12 18 9 Q33 5 40 15 Q47 28 37 40 Q31 47 19 44 Q7 40 9 21Z', top:'M14 19 Q24 11 36 19', center:'M17 27 Q24 22 34 28 M25 23 L25 32', scale:1 },
  molar: { crown:'M8 20 Q5 14 14 11 Q20 7 25 10 Q34 5 40 12 Q46 16 43 24 Q46 33 39 37 Q36 44 28 41 Q20 46 13 40 Q6 38 8 30 Q4 25 8 20Z', top:'M13 17 Q20 13 25 16 Q30 12 38 16', center:'M14 25 L22 23 L27 27 L36 23 M22 16 V22 M27 34 V27', scale:1.08 },
} as const;
export const conditionSymbols: Record<Condition,string> = {
  caries:'C', restoration:'R', missing:'×', implant:'IM', prosthesis:'PR', endodontics:'EN', extraction:'EX',
};

export function toothSurfaces(tooth:number): Surface[] {
  return ['M','D','V','L',tooth % 10 <= 3 ? 'I' : 'O'];
}

function morphology(tooth:number) {
  const quadrant = Math.floor(tooth / 10);
  const position = tooth % 10;
  const primary = quadrant > 4;
  const form = position === 1 ? 'central' : position === 2 ? 'lateral' : position === 3 ? 'canine' :
    !primary && position <= 5 ? 'premolar' : 'molar';
  const lower = [3,4,7,8].includes(quadrant);
  const width = glyphs[form].scale * (primary ? .86 : 1) * (lower && position < 3 ? .88 : 1);
  const depth = form === 'molar' ? (position === (primary ? 5 : 7) ? .87 : position === 8 ? .77 : 1) : 1;
  return { ...glyphs[form], width, depth, right:[1,4,5,8].includes(quadrant), form };
}

export function ToothGlyph({tooth,events}: {tooth:number; events:ToothEvent[]}) {
  const shape = morphology(tooth);
  const latest = events[0];
  return <svg aria-hidden="true" viewBox="0 0 50 50" className="adm-tooth-svg" data-form={shape.form}>
    <g transform={`translate(25 25) scale(${shape.right ? shape.width : -shape.width} ${shape.depth}) translate(-25 -25)`}>
      <path data-stage={latest?.stage} d={shape.crown}/>
      <path className="adm-tooth-ridge" d={shape.top+' '+shape.center}/>
    </g>
    {latest && <text className="adm-tooth-symbol" x="25" y="32" textAnchor="middle">{conditionSymbols[latest.condition]}</text>}
  </svg>;
}

export function ToothSurfaces({tooth,events,selected,onToggle}:{
  tooth:number; events:ToothEvent[]; selected:Surface[]; onToggle?:(surface:Surface)=>void;
}) {
  const shape = morphology(tooth);
  const center = toothSurfaces(tooth)[4];
  const regions: {surface:Surface; path:string; x:number; y:number}[] = [
    {surface:'V',path:'M14 12 Q25 6 36 12 L31 19 H19 Z',x:25,y:15},
    {surface:shape.right?'D':'M',path:'M14 12 L19 19 V31 L14 38 Q7 25 14 12 Z',x:14,y:26},
    {surface:center,path:'M19 19 H31 V31 H19 Z',x:25,y:26},
    {surface:shape.right?'M':'D',path:'M36 12 Q43 25 36 38 L31 31 V19 Z',x:36,y:26},
    {surface:'L',path:'M14 38 L19 31 H31 L36 38 Q25 44 14 38 Z',x:25,y:38},
  ];
  return <svg viewBox="5 5 40 40" className="adm-tooth-map" role="group" aria-label={'Mapa de superfícies do dente '+tooth}>
    {regions.map(({surface,path,x,y}) => {
      const related = events.filter((event)=>!event.surfaces.length||event.surfaces.includes(surface));
      const latest=related[0];
      const stateList = Object.keys(stages).filter((stage)=>related.some((event)=>event.stage===stage)) as (keyof typeof stages)[];
      const label = surfaceNames[surface]+(latest?', '+conditions[latest.condition]+' · '+stateList.map((stage)=>stages[stage]).join(', '):'');
      return <g key={surface} className="adm-tooth-map-region" role={onToggle?'button':undefined} tabIndex={onToggle?0:undefined}
        aria-label={label} aria-pressed={onToggle?selected.includes(surface):undefined}
        onClick={onToggle?()=>onToggle(surface):undefined} onKeyDown={onToggle?(event)=>{
          if (event.key==='Enter'||event.key===' ') {event.preventDefault();onToggle(surface);}
        }:undefined}>
        <title>{label}</title><path d={path} data-stage={latest?.stage}/>
        <text x={x} y={y} textAnchor="middle" aria-hidden="true">{surface}</text>
        {latest && <text className="adm-tooth-map-condition" x={x} y={y+2.7} textAnchor="middle" aria-hidden="true">{conditionSymbols[latest.condition]}</text>}
      </g>;
    })}
  </svg>;
}
