import Link from 'next/link';
import { clinica } from '@/content/clinica';
import { Brand } from './Header';

export function Footer({ home = false }: { home?: boolean }) {
  return (
    <footer className="footer">
      <div className="frame">
        <div className="footer-grid">
          <div>
            <Brand home={home}/>
            <p>Odontologia com cuidado, informação e atenção individual.</p>
          </div>
          <nav aria-label="Navegação do rodapé">
            <h2>Explore</h2>
            <a href={home ? '#sobre' : '/#sobre'}>Sobre a doutora</a>
            <Link href="/simulador">Simulador</Link>
            <a href={home ? '#duvidas' : '/#duvidas'}>Perguntas frequentes</a>
          </nav>
          <nav aria-label="Tratamentos no rodapé">
            <h2>Tratamentos</h2>
            <Link href="/tratamentos">Catálogo de tratamentos</Link>
            <a href={home ? '#contato' : '/#contato'}>Consultar disponibilidade</a>
          </nav>
          <div>
            <h2>Contato</h2>
            <p>{clinica.cidade}</p>
            <a href={home ? '#contato' : '/#contato'}>Informações da clínica</a>
          </div>
        </div>
        <div className="footer-legal">
          <div><strong>Responsável técnica</strong><p>{clinica.nomeCompleto} · {clinica.cro}</p></div>
          <small>Site por Zapotech</small>
        </div>
      </div>
    </footer>
  );
}
