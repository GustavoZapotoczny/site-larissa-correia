'use client';

import Link from 'next/link';
import Image from 'next/image';
import { useState,useSyncExternalStore,type FormEvent } from 'react';

const subscribe=()=>()=>{};
const clientReady=()=>true;
const serverReady=()=>false;
const base='/portal/api/session/';
export async function sessionAction(action:string,body:unknown={}){
  const response=await fetch(base+action,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
  const data=await response.json();
  if(!response.ok)throw new Error(data.mensagem??'Acesso indisponível.');
  return data;
}

export function PortalAuth({view,factors}:{view:'entrar'|'seguranca'|'convite'|'recuperar';factors:{id:string;name:string}[]}){
  const ready=useSyncExternalStore(subscribe,clientReady,serverReady);
  const [notice,setNotice]=useState('');
  const [busy,setBusy]=useState(false);
  const [enrolled,setEnrolled]=useState<{factor:string;qr:string;secret:string}|null>(null);
  const titles={entrar:'Entre no Portal do Paciente',seguranca:'Verificação em duas etapas',convite:'Ative o seu convite',recuperar:'Recuperar acesso'};
  function run(action:string,payload:unknown={}){
    if(busy||!ready)return;
    setBusy(true);setNotice('');
    void sessionAction(action,payload).then((data)=>{
      if(data.next){window.location.assign(data.next);return;}
      if(action==='enroll')setEnrolled(data);
      if(data.message)setNotice(data.message);
    }).catch((error:unknown)=>setNotice(error instanceof Error?error.message:'Acesso indisponível.')).finally(()=>setBusy(false));
  }
  function submit(event:FormEvent<HTMLFormElement>){
    event.preventDefault();
    const fields=Object.fromEntries(new FormData(event.currentTarget));
    if(view==='entrar')run('login',fields);
    if(view==='seguranca')run('verify',{factor:enrolled?.factor??fields.factor,code:fields.code});
    if(view==='convite')run('claim',fields);
  }
  return <section className="pt-card pt-auth" aria-labelledby="pt-auth-title">
    <p className="pt-kicker">ICON Smile Clinic</p>
    <h1 id="pt-auth-title">{titles[view]}</h1>
    {view==='entrar'&&<p>Use a conta fornecida pela clínica para consultar suas informações em um espaço privado.</p>}
    {view==='recuperar'&&<p>Solicite a recuperação à clínica pelos canais institucionais. O acesso é revisado após validação da identidade.</p>}
    {view==='seguranca'&&<p>Use um aplicativo autenticador para confirmar seu acesso.</p>}
    {view==='convite'&&<p>Digite o código individual fornecido pela clínica após a validação da identidade.</p>}
    {notice&&<p className="pt-notice" role="alert">{notice}</p>}
    {view==='recuperar'?<Link href="/portal/entrar">Voltar à entrada</Link>:<>
      {view==='seguranca'&&factors.length===0&&!enrolled&&<button disabled={busy||!ready} onClick={()=>run('enroll')}>Configurar autenticador</button>}
      {enrolled&&<div className="pt-factor">
        <Image src={enrolled.qr} alt="Código QR do autenticador" width={180} height={180} unoptimized/>
        <p>Chave para configuração manual</p><code>{enrolled.secret}</code>
      </div>}
      <form method="post" onSubmit={submit}>
        {view==='entrar'&&<>
          <label>E-mail <input name="email" type="email" autoComplete="username" required maxLength={254}/></label>
          <label>Senha <input name="password" type="password" autoComplete="current-password" required maxLength={256}/></label>
        </>}
        {view==='convite'&&<label>Código do convite <input name="code" type="password" autoComplete="off" spellCheck={false} minLength={64} maxLength={64} required/></label>}
        {view==='seguranca'&&(enrolled||factors.length>0)&&<>
          {!enrolled&&<label>Autenticador <select name="factor" aria-label="Autenticador">{factors.map((factor)=><option key={factor.id} value={factor.id}>{factor.name}</option>)}</select></label>}
          <label>Código de seis dígitos <input name="code" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" required/></label>
        </>}
        {(view!=='seguranca'||enrolled||factors.length>0)&&<button className="pt-primary" type="submit" disabled={busy||!ready}>
          {view==='entrar'?'Entrar':view==='seguranca'?'Verificar código':'Ativar acesso'}</button>}
      </form>
      {view==='entrar'?<Link href="/portal/recuperar">Recuperar acesso com a clínica</Link>
        :<button disabled={busy||!ready} onClick={()=>run('logout')}>Encerrar sessão</button>}
    </>}
  </section>;
}
