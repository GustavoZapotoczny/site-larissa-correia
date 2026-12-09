'use client';

import { useRef, useState, useSyncExternalStore, type FormEvent } from 'react';
import { Icon } from '@/components/home/Icon';
import { AdminButton, AdminField, AdminInput, AdminNotice } from './Primitives';

type AuthAction = 'login' | 'logout' | 'enroll' | 'verify';

async function post(action: AuthAction, input?: object) {
  const response = await fetch('/api/admin/session/' + action, {
    method: 'POST', cache: 'no-store', credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(input ?? {}),
  });
  const body = await response.json().catch(() => null);
  if (!response.ok || !body) {
    throw new Error(typeof body?.mensagem === 'string' ? body.mensagem : 'Não foi possível conectar. Tente novamente.');
  }
  return body;
}

function subscribeReady() { return () => {}; }

function useAdminAction() {
  const ready = useSyncExternalStore(subscribeReady, () => true, () => false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const submitting = useRef(false);
  async function run(action: AuthAction, values?: object, onSuccess?: (value: unknown) => void) {
    if (!ready || submitting.current) return;
    submitting.current = true;
    setBusy(true);
    setError('');
    try {
      const data = await post(action, values);
      if (action === 'logout' && ['revogada', 'encerrada', 'local'].includes(data.estado)) {
        window.location.replace('/admin/login?sessao=' + data.estado);
      } else if (data.destino === '/admin' || data.destino === '/admin/mfa' || data.destino === '/admin/login') {
        window.location.assign(data.destino);
      } else {
        onSuccess?.(data);
      }
    } catch (error) {
      setError(error instanceof Error ? error.message : 'Não foi possível conectar. Tente novamente.');
    } finally {
      submitting.current = false;
      setBusy(false);
    }
  }
  return { run, error, busy, ready };
}

export function LoginForm() {
  const { run, error, busy, ready } = useAdminAction();
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    void run('login', { email: fields.get('email'), password: fields.get('password') });
  }
  return <form className="adm-auth-form" method="post" onSubmit={submit} aria-busy={busy || !ready}>
    <AdminField label="E-mail"><AdminInput format="email" name="email" placeholder="nome@exemplo.com" autoComplete="username" maxLength={254} required/></AdminField>
    <AdminField label="Senha"><AdminInput format="password" name="password" autoComplete="current-password" maxLength={256} required/></AdminField>
    {error && <AdminNotice kind="error">{error}</AdminNotice>}
    <AdminButton type="submit" tone="primary" disabled={busy || !ready}>{busy ? 'Entrando…' : 'Entrar'}<Icon name="arrow" size={17}/></AdminButton>
  </form>;
}

type Enrollment = { factor: string; qr: string; secret: string };
function isEnrollment(value: unknown): value is Enrollment {
  return !!value && typeof value === 'object'
    && 'factor' in value && typeof value.factor === 'string'
    && 'qr' in value && typeof value.qr === 'string' && value.qr.startsWith('data:image/svg+xml;base64,')
    && 'secret' in value && typeof value.secret === 'string';
}

export function MfaForm({ factors, hasPending }: { factors: { id: string; label: string }[]; hasPending: boolean }) {
  const { run, error, busy, ready } = useAdminAction();
  const [setup, setSetup] = useState<Enrollment>();
  const [factor, setFactor] = useState(factors[0]?.id ?? '');
  const active = setup?.factor ?? factor;

  function verify(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    void run('verify', { factor: active, code: fields.get('code') });
  }
  return <div className="adm-auth-form">
    {!active && <>
      <AdminNotice>{hasPending
        ? 'Uma configuração foi iniciada. Gere um novo código de configuração para continuar.'
        : 'Prepare um aplicativo autenticador no seu dispositivo para configurar o segundo fator.'}</AdminNotice>
      <AdminButton tone="primary" disabled={busy || !ready} onClick={() => void run('enroll', {}, (value) => {
        if (!isEnrollment(value)) throw new Error('Não foi possível abrir a configuração do autenticador.');
        setSetup(value);
      })}>{busy ? 'Preparando…' : hasPending ? 'Reiniciar configuração' : 'Configurar autenticador'}</AdminButton>
    </>}
    {setup && <div className="adm-totp">
      <p>Escaneie o QR Code no aplicativo autenticador. Em seguida, informe o código de seis dígitos.</p>
      <div className="adm-qr" data-mfa-secret>
        {/* Auth supplies a private, uncacheable data URL. Next Image does not optimize it. */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={setup.qr} width={168} height={168} alt="QR Code de configuração do autenticador"/>
      </div>
      <details><summary>Usar uma chave manual</summary><code data-mfa-secret>{setup.secret}</code></details>
    </div>}
    {active && <form className="adm-auth-form" method="post" onSubmit={verify} aria-busy={busy || !ready}>
      {factors.length > 1 && <AdminField label="Autenticador">
        <select value={factor} onChange={(event) => setFactor(event.target.value)}>
          {factors.map(({ id, label }) => <option key={id} value={id}>{label}</option>)}
        </select>
      </AdminField>}
      <AdminField label="Código de autenticação">
        <input name="code" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" placeholder="000000" maxLength={6} required/>
      </AdminField>
      <AdminButton type="submit" tone="primary" disabled={busy || !ready}>{busy ? 'Verificando…' : 'Verificar código'}<Icon name="check" size={18}/></AdminButton>
    </form>}
    {error && <AdminNotice kind="error">{error}</AdminNotice>}
  </div>;
}

export function LogoutButton() {
  const { run, error, busy, ready } = useAdminAction();
  return <>
    <AdminButton tone="plain" disabled={busy || !ready} onClick={() => void run('logout')}>{busy ? 'Encerrando…' : 'Sair da sessão'}<Icon name="arrow" size={15}/></AdminButton>
    {error && <AdminNotice kind="error">{error}</AdminNotice>}
  </>;
}
