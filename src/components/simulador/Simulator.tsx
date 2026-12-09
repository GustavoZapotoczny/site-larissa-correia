'use client';

import { useCallback, useEffect, useRef, useState, type ChangeEvent } from 'react';
import Link from 'next/link';
import { Icon } from '@/components/home/Icon';
import { avaliacaoHref } from '@/content/tratamento-links';
import { readPhoto, type Photo, type PhotoStage } from './processPhoto';
import { Comparison } from './Comparison';
import { isSupportedPhoto, photoAccept } from './decodePhoto';
import { downloadComparison } from './exportPhoto';
import { tones } from './tones';

const demoPath = '/images/icon-simulador-exemplo.webp';
const demoTone = 2;
const demoIntensity = 64;
type Origin = 'example' | 'upload' | 'empty';
const stageText: Record<PhotoStage, string> = {
  preparing: 'Preparando sua fotografia.',
  detecting: 'Identificando a região do sorriso.',
  rendering: 'Preparando a simulação.',
};

export function Simulator() {
  const [photo, setPhoto] = useState<Photo>();
  const [origin, setOrigin] = useState<Origin>('example');
  const [stage, setStage] = useState<PhotoStage | null>('preparing');
  const [expanded, setExpanded] = useState(false);
  const [saving, setSaving] = useState(false);
  const loading = stage !== null;
  const [notice, setNotice] = useState('');
  const [tone, setTone] = useState(demoTone);
  const [intensity, setIntensity] = useState(demoIntensity);
  const [divider, setDivider] = useState(50);
  const upload = useRef<HTMLInputElement>(null);
  const camera = useRef<HTMLInputElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const expandButton = useRef<HTMLButtonElement>(null);
  const active = useRef<AbortController | null>(null);
  const cancelCurrent = useCallback(() => { active.current?.abort(); }, []);
  const enabled = !!photo?.mask && !loading;
  const strength = tones[tone].strength * intensity / 100;

  const process = useCallback(async (source: Blob | string, type: 'example' | 'upload', controller: AbortController) => {
    const { signal } = controller;
    try {
      let blob: Blob;
      if (typeof source === 'string') {
        const response = await fetch(source, { signal });
        if (!response.ok) throw new Error('A imagem de exemplo não está disponível. Você pode selecionar uma foto.');
        blob = await response.blob();
      } else {
        blob = source;
      }
      const result = await readPhoto(blob, type === 'example', signal, setStage);
      if (signal.aborted) return;
      setPhoto(result);
      setOrigin(type);
      setTone(demoTone);
      setDivider(50);
      setIntensity(demoIntensity);
      setNotice(result.notice ?? (type === 'upload' ? 'Fotografia pronta para comparar.' : ''));
    } catch (error) {
      if (!signal.aborted) {
        setNotice(error instanceof Error ? error.message : 'Não foi possível preparar a fotografia.');
      }
    } finally {
      if (!signal.aborted) setStage(null);
      if (active.current === controller) active.current = null;
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    active.current = controller;
    void process(demoPath, 'example', controller);
    return cancelCurrent;
  }, [cancelCurrent, process]);

  function selectFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.currentTarget.files?.[0];
    event.currentTarget.value = '';
    if (!file) return;
    if (!isSupportedPhoto(file) || file.size > 16 * 1024 * 1024) {
      setNotice('Selecione uma imagem JPEG, PNG, WebP ou HEIC/HEIF de até 16 MB.');
      return;
    }
    cancelCurrent();
    const controller = new AbortController();
    active.current = controller;
    setNotice('');
    setStage('preparing');
    void process(file, 'upload', controller);
  }

  function cancel() {
    cancelCurrent();
    setStage(null);
    setNotice('Processamento cancelado.');
    uploadButton.current?.focus();
  }

  function remove() {
    cancelCurrent();
    setPhoto(undefined);
    setOrigin('empty');
    setStage(null);
    setNotice('');
    setDivider(50);
    setTone(demoTone);
    setIntensity(demoIntensity);
  }

  const uploadButton = useRef<HTMLButtonElement>(null);

  async function save() {
    if (!photo?.mask || saving) return;
    setSaving(true);
    try {
      await downloadComparison(photo, strength);
      setNotice('Download da simulação iniciado neste dispositivo.');
    } catch {
      setNotice('Não foi possível salvar a simulação neste navegador. Tente novamente.');
    } finally {
      setSaving(false);
    }
  }

  function restore() {
    setIntensity(0);
    setTone(demoTone);
    setDivider(50);
  }

  const toneControls = (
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
  );

  return (
    <section className="frame whitening-panel" aria-label="Simulador de clareamento">
      <div className="whitening-tool">
        <div className="whitening-grid">
          <div>
            <Comparison photo={photo} strength={strength} divider={divider} setDivider={setDivider}
              example={origin === 'example'} loading={loading}>
              {stage && (
                <div className="whitening-progress">
                  <span className="whitening-indicator" aria-hidden="true"/>
                  <p aria-hidden="true">{stageText[stage]}</p>
                  <button type="button" className="button secondary" onClick={cancel}>Cancelar processamento</button>
                </div>
              )}
            </Comparison>
            <p className="sr-only" role="status">{stage ? stageText[stage] : ''}</p>
            {origin === 'example' && <p className="whitening-example">Imagem de exemplo ilustrativa</p>}
            <p className="whitening-feedback" role="status">{notice}</p>
          </div>
          <div className="whitening-controls">
            {toneControls}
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
          <input hidden ref={upload} type="file" accept={photoAccept} aria-label="Fotografia para simular" onChange={selectFile}/>
          <input hidden ref={camera} type="file" accept={photoAccept} capture="user" aria-label="Fotografia da câmera" onChange={selectFile}/>
          <button ref={uploadButton} className="button" type="button" aria-describedby="whitening-guidance" onClick={() => upload.current?.click()}>
            <Icon name="upload" size={19}/> Enviar fotografia
          </button>
          <button className="button secondary" type="button" disabled={!photo} onClick={() => upload.current?.click()}>
            <Icon name="restore" size={19}/> Substituir fotografia
          </button>
          <button className="button secondary" type="button" disabled={!photo && !loading} onClick={remove}>
            <Icon name="trash" size={19}/> Remover fotografia
          </button>
          <button className="button secondary" type="button" disabled={!enabled} onClick={restore}>
            <Icon name="restore" size={19}/> Restaurar original
          </button>
          <button className="button secondary whitening-camera" type="button" onClick={() => camera.current?.click()}>
            <Icon name="photo" size={19}/> Usar câmera
          </button>
        </div>
        <div className="whitening-actions whitening-secondary-actions">
          <button ref={expandButton} type="button" className="button secondary" disabled={!enabled}
            aria-haspopup="dialog" onClick={() => { setExpanded(true); dialog.current?.showModal(); }}>
            Ampliar comparação
          </button>
          <button type="button" className="button secondary" disabled={!enabled || saving} onClick={save}>
            {saving ? 'Preparando arquivo…' : 'Salvar minha simulação'}
          </button>
        </div>
      </div>
      <dialog className="whitening-dialog" ref={dialog} aria-labelledby="whitening-dialog-title"
        onClose={() => { setExpanded(false); expandButton.current?.focus(); }}>
        {expanded && (
          <>
            <header>
              <h2 id="whitening-dialog-title">Comparação ampliada</h2>
              <button type="button" className="button secondary" autoFocus onClick={() => dialog.current?.close()}>Fechar</button>
            </header>
            <Comparison photo={photo} strength={strength} divider={divider} setDivider={setDivider} example={origin === 'example'}/>
            <div className="whitening-controls">{toneControls}</div>
          </>
        )}
      </dialog>
      <p className="whitening-disclaimer"><Icon name="info" size={19}/> Simulação ilustrativa. O resultado real depende de avaliação clínica.</p>
      <Link className="button whitening-cta" href={avaliacaoHref('clareamento-dental')}>Quero avaliar meu caso <Icon name="arrow" size={19}/></Link>
    </section>
  );
}
