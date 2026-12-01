import Link from 'next/link';
import { clinica } from '@/content/clinica';
import { Icon } from '@/components/home/Icon';

export default function NotFound() {
  return (
    <main className="section not-found">
      <div className="frame">
        <p className="eyebrow">{clinica.marca}</p>
        <h1>Página não encontrada</h1>
        <Link className="button" href="/">Voltar ao início <Icon name="arrow" size={18}/></Link>
      </div>
    </main>
  );
}
