import type { Metadata } from 'next';
import Image from 'next/image';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { headers } from 'next/headers';
import { patientConfig } from '@/lib/portal/server';
import './portal.css';

export const metadata:Metadata={title:'Portal do Paciente | ICON Smile Clinic',robots:{index:false,follow:false}};
export const dynamic='force-dynamic';
export default async function Layout({children}:{children:React.ReactNode}){
  const config=patientConfig();
  if(!config||(await headers()).get('host')!==config.host)notFound();
  return <div className="pt-root">
    <a className="pt-skip" href="#conteudo-portal">Ir para o conteúdo</a>
    <header className="pt-header"><div>
      <Link href="/" aria-label="Site da ICON Smile Clinic"><Image src="/images/icon-smile-clinic.svg"
        alt="" width={163} height={53} unoptimized priority/></Link>
      <Link href="/portal">Portal do Paciente</Link>
    </div></header>
    <main id="conteudo-portal" tabIndex={-1} className="pt-main">{children}</main>
    <footer className="pt-footer">ICON Smile Clinic · Portal fictício de homologação</footer>
  </div>;
}
