'use client';

import { useCallback, useEffect, useMemo, useRef, useState, type ChangeEvent, type CSSProperties } from 'react';
import Link from 'next/link';
import { Icon } from '@/components/home/Icon';
import { avaliacaoHref } from '@/content/tratamento-links';
import { readPhoto, simulate, type Photo } from './processPhoto';
import { tones } from './tones';

const demoPath = '/images/icon-simulador-exemplo.webp';
const demoTone = 2;
const demoIntensity = 64;
type Origin = 'example' | 'upload' | 'empty';

export function Simulator() {
  const [photo, setPhoto] = useState<Photo>();
  const [origin, setOrigin] = useState<Origin>('example');
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState('');
  const [tone, setTone] = useState(demoTone);
  const [intensity, setIntensity] = useState(demoIntensity);
  const [divider, setDivider] = useState(50);
  const upload = useRef<HTMLInputElement>(null);
  const camera = useRef<HTMLInputElement>(null);
  const originalCanvas = useRef<HTMLCanvasElement>(null);
  const alteredCanvas = useRef<HTMLCanvasElement>(null);
  const generation = useRef(0);
  const invalidate = useCallback(() => { generation.current++; }, []);
  const enabled = !!photo?.mask && !loading;
  const output = useMemo(() => photo?.mask
    ? new ImageData(new Uint8ClampedArray(photo.original.data), photo.original.width, photo.original.height)
    : undefined, [photo]);

  const process = useCallback(async (blob: Blob, type: Origin, request: number) => {
    try {
      const result = await readPhoto(blob, type === 'example');
      if (request !== generation.current) return;
      setPhoto(result);
      setNotice(result.notice ?? '');
    } catch {
      if (request === generation.current) setNotice('Não foi possível abrir a imagem. Escolha um arquivo JPEG, PNG ou WebP válido.');
    } finally {
      if (request === generation.current) setLoading(false);
    }
  }, []);

  useEffect(() => {
    // Allow effect cleanup to invalidate in-flight operations on route changes.
    let active = true;
    const controller = new AbortController();
    const request = ++generation.current;
    void (async () => {
      try {
        const response = await fetch(demoPath, { signal: controller.signal });
        if (!response.ok) throw new Error('Exemplo indisponível');
        const blob = await response.blob();
        if (active && request === generation.current) {
          await process(blob, 'example', request);
        }
      } catch {
        if (!active) return;
        setNotice('A imagem de exemplo não está disponível. Você pode selecionar uma foto.');
        setLoading(false);
      }
    })();
    return () => { active = false; controller.abort(); invalidate(); };
  }, [invalidate, process]);

  useEffect(() => {
    if (!photo || !originalCanvas.current) return;
    const canvas = originalCanvas.current;
    canvas.width = photo.original.width;
    canvas.height = photo.original.height;
    canvas.getContext('2d')?.putImageData(photo.original, 0, 0);
    return () => { canvas.width = canvas.height = 0; };
  }, [photo]);

  useEffect(() => {
    if (!photo || !output || !alteredCanvas.current) return;
    const canvas = alteredCanvas.current;
    if (canvas.width !== output.width || canvas.height !== output.height) {
      canvas.width = output.width;
      canvas.height = output.height;
    }
    const frame = requestAnimationFrame(() => {
      simulate(photo, tones[tone].strength * intensity / 100, output);
      canvas.getContext('2d')?.putImageData(output, 0, 0);
    });
    return () => cancelAnimationFrame(frame);
  }, [photo, output, tone, intensity]);

  async function selectFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.currentTarget.files?.[0];
    event.currentTarget.value = '';
    if (!file) return;
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || file.size > 16 * 1024 * 1024) {
      setNotice('Selecione uma imagem JPEG, PNG ou WebP de até 16 MB.');
      return;
    }
    const request = ++generation.current;
    setOrigin('upload');
    setPhoto(undefined);
    setTone(demoTone);
    setDivider(50);
    setIntensity(demoIntensity);
    setNotice('');
    setLoading(true);
    await process(file, 'upload', request);
  }

  function remove() {
    invalidate();
    setPhoto(undefined);
    setOrigin('empty');
    setLoading(false);
    setNotice('');
    setDivider(50);
    setTone(demoTone);
    setIntensity(demoIntensity);
  }

  function restore() {
    setIntensity(0);
    setTone(demoTone);
    setDivider(50);
  }

  return (
    <section className="frame whitening-panel" aria-label="Simulador de clareamento">
      <div className="whitening-tool">
        <div className="whitening-grid">
          <div>
            <div className="whitening-preview" aria-busy={loading}
              style={{ '--divider': divider + '%' } as CSSProperties}>
              {photo ? (
                <>
                  <canvas className="whitening-photo" ref={originalCanvas} role="img"
                    aria-label={origin === 'example' ? 'Fotografia ilustrativa de um sorriso' : 'Fotografia original selecionada'}/>
                  {enabled && (
                    <>
                      <canvas className="whitening-photo whitening-result" ref={alteredCanvas} aria-hidden="true"/>
                      <span className="comparison-line" aria-hidden="true"><span>‹ ›</span></span>
                      <input className="comparison-range" type="range" min={0} max={100} value={divider}
                        aria-label="Divisor entre original e simulação" aria-valuetext={divider + '% da imagem original'}
                        onChange={(event) => setDivider(event.currentTarget.valueAsNumber)}/>
                      <span className="comparison-label comparison-after" aria-hidden="true">Simulação</span>
                    </>
                  )}
                  <span className="comparison-label" aria-hidden="true">Original</span>
                </>
              ) : (
                <div className="whitening-placeholder">
                  <Icon name="photo" size={37}/>
                  <p>{loading ? 'Preparando imagem no seu dispositivo…' : 'Envie uma fotografia para começar'}</p>
                </div>
              )}
            </div>
            {origin === 'example' && <p className="whitening-example">Imagem de exemplo ilustrativa</p>}
            <p className="whitening-feedback" role="status">{notice}</p>
          </div>
          <div className="whitening-controls">
            <fieldset disabled={!enabled}>
              <legend>Escolha a tonalidade</legend>
              <div className="whitening-tones">
                {tones.map(({ name, color }, i) => (
                  <button type="button" key={name} style={{ backgroundColor: color }}
                    aria-label={'Tom ' + name} aria-pressed={tone === i} onClick={() => {
                      setTone(i);
                      if (!intensity) setIntensity(demoIntensity);
                    }}>{name}</button>
                ))}
              </div>
            </fieldset>
            <div className="whitening-intensity">
              <label htmlFor="whitening-intensity">Intensidade da simulação</label>
              <output htmlFor="whitening-intensity">{intensity}%</output>
              <input id="whitening-intensity" type="range" min={0} max={100} value={intensity} disabled={!enabled}
                onChange={(event) => setIntensity(event.currentTarget.valueAsNumber)}/>
            </div>
            <p className="whitening-privacy"><Icon name="info" size={23}/>
              Sua foto é processada somente neste dispositivo e não é enviada ao servidor.
            </p>
          </div>
        </div>
        <p className="whitening-guidance" id="whitening-guidance">Use uma foto frontal, bem iluminada, com os dentes visíveis e apenas uma pessoa.</p>
        <div className="whitening-actions">
          <input hidden ref={upload} type="file" accept="image/jpeg,image/png,image/webp" aria-label="Fotografia para simular" onChange={selectFile}/>
          <input hidden ref={camera} type="file" accept="image/jpeg,image/png,image/webp" capture="user" aria-label="Fotografia da câmera" onChange={selectFile}/>
          <button className="button" type="button" disabled={loading} aria-describedby="whitening-guidance" onClick={() => upload.current?.click()}>
            <Icon name="upload" size={19}/> Enviar fotografia
          </button>
          <button className="button secondary" type="button" disabled={loading || !photo} onClick={() => upload.current?.click()}>
            <Icon name="restore" size={19}/> Substituir fotografia
          </button>
          <button className="button secondary" type="button" disabled={origin === 'empty'} onClick={remove}>
            <Icon name="trash" size={19}/> Remover fotografia
          </button>
          <button className="button secondary" type="button" disabled={!enabled} onClick={restore}>
            <Icon name="restore" size={19}/> Restaurar original
          </button>
          <button className="button secondary whitening-camera" type="button" disabled={loading} onClick={() => camera.current?.click()}>
            <Icon name="photo" size={19}/> Usar câmera
          </button>
        </div>
      </div>
      <p className="whitening-disclaimer"><Icon name="info" size={19}/> Simulação ilustrativa. O resultado real depende de avaliação clínica.</p>
      <Link className="button whitening-cta" href={avaliacaoHref('clareamento-dental')}>Quero avaliar meu caso <Icon name="arrow" size={19}/></Link>
    </section>
  );
}
