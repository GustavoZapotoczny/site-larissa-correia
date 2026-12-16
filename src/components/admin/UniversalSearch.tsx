'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { Icon } from '@/components/home/Icon';
import { adminPost, adminSessionExpired } from '@/lib/admin/client-session';
import { searchCategories, searchResponse, type AdminSearchResult } from '@/lib/admin/search';
import { AdminButton, AdminField, AdminNotice } from './Primitives';
import { AdminDrawer } from './Drawer';

export function UniversalSearch() {
  const [open,setOpen]=useState(false);
  const input=useRef<HTMLInputElement>(null);
  const trigger=useRef<HTMLButtonElement>(null);
  const path=usePathname();

  function close() {
    setOpen(false);
    requestAnimationFrame(()=>trigger.current?.focus());
  }

  useEffect(()=>{
    const keyboard=(event:KeyboardEvent)=>{
      if ((event.ctrlKey||event.metaKey)&&event.key.toLowerCase()==='k'&&!document.querySelector('dialog[open]')) {
        event.preventDefault();
        setOpen(true);
      }
    };
    const expired=()=>setOpen(false);
    window.addEventListener('keydown',keyboard);
    window.addEventListener(adminSessionExpired,expired);
    return ()=>{
      window.removeEventListener('keydown',keyboard);
      window.removeEventListener(adminSessionExpired,expired);
    };
  },[]);

  return <>
    <AdminButton ref={trigger} className="adm-global-trigger" aria-label="Pesquisar no ICON" aria-haspopup="dialog"
      aria-keyshortcuts="Control+K Meta+K" onClick={()=>setOpen(true)}>
      <Icon name="search" size={17}/><span>Buscar no ICON</span><kbd>Ctrl K</kbd>
    </AdminButton>
    <AdminDrawer title="Pesquisa no ICON" open={open} close={close}>
      {open&&<SearchResults key={path} input={input} close={close}/>}
    </AdminDrawer>
  </>;
}

function SearchResults({input,close}:{input:React.RefObject<HTMLInputElement|null>;close:()=>void}) {
  const patient=usePathname().match(/^\/admin\/(?:pacientes|prontuarios)\/([a-f0-9-]{36})$/i)?.[1];
  const [term,setTerm]=useState('');
  const [response,setResponse]=useState<AdminSearchResult>();
  const [error,setError]=useState('');
  const [busy,setBusy]=useState(false);

  useEffect(()=>{
    if(term.trim().length<2) return;
    const abort=new AbortController();
    const timer=window.setTimeout(async()=>{
      try{
        const res=await adminPost('/api/admin/pesquisa',{term:term.trim()},'read',abort.signal);
        const data=await res.json();
        if(!res.ok) throw new Error(data.mensagem||'Não foi possível consultar a pesquisa.');
        if(!abort.signal.aborted)setResponse(searchResponse.parse(data));
      }catch(cause){
        if(!abort.signal.aborted)setError(cause instanceof Error&&!('issues' in cause)?cause.message:'A consulta está indisponível.');
      }finally{
        if(!abort.signal.aborted)setBusy(false);
      }
    },280);
    return ()=>{window.clearTimeout(timer);abort.abort();};
  },[term]);

  return <div className="adm-search-results">
    <AdminField label="Nome, CPF, telefone ou funcionalidade"><input ref={input} autoFocus type="search" value={term}
      autoComplete="off" maxLength={80} onKeyDown={(event)=>{
        if(event.key==='Escape') {event.preventDefault();close();}
      }} onChange={(event)=>{
        const value=event.target.value;
        setTerm(value);setResponse(undefined);setError('');setBusy(value.trim().length>=2);
      }}/></AdminField>
    <p className="adm-caption">Consultas dos últimos 14 dias até os próximos 27 dias. CPF completo para perfis autorizados.</p>
    {busy&&<p role="status">Buscando…</p>}
    {error&&<AdminNotice kind="error">{error}</AdminNotice>}
    {response?.unavailable.length ? <AdminNotice>Consulta parcial. Indisponível: {response.unavailable.join(', ')}.</AdminNotice> : null}
    {response&&<p role="status">{response.items.length?response.items.length+' resultados':'Nenhum resultado encontrado'}</p>}
    {response&&searchCategories.map((category)=>{
      const group=response.items.filter((item)=>item.category===category);
      return group.length>0&&<section key={category} aria-label={category}>
        <h3>{category}</h3>
        <ul>{group.map((item,index)=><li key={item.href+index}>
          <Link href={patient&&item.href==='/admin/prontuarios?secao=odontograma'?'/admin/prontuarios/'+patient+'?secao=odontograma':item.href} prefetch={false} onClick={close}><strong>{item.label}</strong>{item.detail&&<small>{item.detail}</small>}</Link>
          {item.action&&<Link href={item.action.href} prefetch={false} className="adm-button adm-secondary" onClick={close}>{item.action.label}</Link>}
        </li>)}</ul>
      </section>;
    })}
  </div>;
}
