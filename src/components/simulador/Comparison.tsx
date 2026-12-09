import { useEffect, useMemo, useRef, type CSSProperties, type ReactNode } from 'react';
import { Icon } from '@/components/home/Icon';
import { simulate, type Photo } from './processPhoto';

export function Comparison({ photo, strength, divider, setDivider, example, loading, children }: {
  photo?: Photo;
  strength: number;
  divider: number;
  setDivider: (value: number) => void;
  example: boolean;
  loading?: boolean;
  children?: ReactNode;
}) {
  const original = useRef<HTMLCanvasElement>(null);
  const altered = useRef<HTMLCanvasElement>(null);
  const output = useMemo(() => photo?.mask
    ? new ImageData(new Uint8ClampedArray(photo.original.data), photo.original.width, photo.original.height)
    : undefined, [photo]);

  useEffect(() => {
    const canvas = original.current;
    if (!photo || !canvas) return;
    canvas.width = photo.original.width;
    canvas.height = photo.original.height;
    canvas.getContext('2d')?.putImageData(photo.original, 0, 0);
    return () => { canvas.width = canvas.height = 0; };
  }, [photo]);

  useEffect(() => {
    const canvas = altered.current;
    if (!output || !canvas) return;
    canvas.width = output.width;
    canvas.height = output.height;
    return () => { canvas.width = canvas.height = 0; };
  }, [output]);

  useEffect(() => {
    const canvas = altered.current;
    if (!photo || !output || !canvas) return;
    const frame = requestAnimationFrame(() => {
      simulate(photo, strength, output);
      canvas.getContext('2d')?.putImageData(output, 0, 0);
    });
    return () => cancelAnimationFrame(frame);
  }, [photo, output, strength]);

  return (
    <div className="whitening-preview" aria-busy={!!loading}
      style={{ '--divider': divider + '%' } as CSSProperties}>
      {photo ? (
        <>
          <canvas className="whitening-photo" ref={original} role="img"
            aria-label={example ? 'Fotografia ilustrativa de um sorriso' : 'Fotografia original selecionada'}/>
          {output && (
            <>
              <canvas className="whitening-photo whitening-result" ref={altered} aria-hidden="true"/>
              <span className="comparison-line" aria-hidden="true"><span>‹ ›</span></span>
              <input className="comparison-range" type="range" min={0} max={100} value={divider}
                aria-label="Divisor entre original e simulação" aria-valuetext={divider + '% da imagem original'}
                disabled={loading} onChange={(event) => setDivider(event.currentTarget.valueAsNumber)}/>
              <span className="comparison-label comparison-after" aria-hidden="true">Simulação</span>
            </>
          )}
          <span className="comparison-label" aria-hidden="true">Original</span>
        </>
      ) : !loading && (
        <div className="whitening-placeholder">
          <Icon name="photo" size={37}/>
          <p>Envie uma fotografia para começar</p>
        </div>
      )}
      {children}
    </div>
  );
}
