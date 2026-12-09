'use client';

import { useRef,useState } from 'react';
import { treatmentCommand,type TreatmentCommand,type TreatmentQuery } from '@/lib/admin/treatment';

export function useTreatment() {
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');
  const pending=useRef(false);
  const retry=useRef<{payload:string;key:string}|null>(null);

  async function run<T>(input:unknown):Promise<T|null> {
    if (pending.current) return null;
    pending.current=true;
    setBusy(true);
    setError('');
    try {
      const response=await fetch('/api/admin/orcamentos',{method:'POST',cache:'no-store',
        headers:{'Content-Type':'application/json'},body:JSON.stringify(input)});
      const value=await response.json();
      if (!response.ok) { setError(value.mensagem || 'Operação indisponível.'); return null; }
      return value as T;
    } catch {
      setError('Conexão indisponível. Repita com os mesmos dados para confirmar a operação.');
      return null;
    } finally {
      pending.current=false;
      setBusy(false);
    }
  }
  async function write(input:TreatmentCommand) {
    const parsed=treatmentCommand.safeParse(input);
    if (!parsed.success) { setError('Confira os campos. Informe valores em reais com vírgula decimal, sem separador de milhares.'); return null; }
    const payload=JSON.stringify(parsed.data);
    if (retry.current?.payload!==payload) retry.current={payload,key:crypto.randomUUID()};
    const result=await run<{id:string}>({action:'write',key:retry.current.key,command:parsed.data});
    if (result) retry.current=null;
    return result;
  }
  const read=<T,>(query:TreatmentQuery)=>run<T>({action:'read',query});
  return {busy,error,read,write,clear:()=>setError('')};
}

export function fieldText(form:FormData,name:string) {
  return String(form.get(name) ?? '');
}
