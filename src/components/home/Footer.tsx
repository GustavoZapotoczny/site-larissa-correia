import Link from 'next/link';
import { clinica } from '@/content/clinica';
import { agendarHref } from '@/content/tratamento-links';
import { artigosPublicados } from '@/lib/blog';
import { Brand } from './Header';

export function Footer({ home = false }: { home?: boolean }) {
  const { nomeLegal, cro, profissao, responsavel } = clinica.registro;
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
            <a href={home ? '#inicio' : '/#inicio'}>Início</a>
            <Link href="/sobre">Sobre a ICON</Link>
            <Link href="/simulador">Simulador</Link>
            {artigosPublicados().length > 0 && <Link href="/blog">Blog</Link>}
            <Link href="/contato#duvidas">Dúvidas</Link>
          </nav>
          <nav aria-label="Tratamentos no rodapé">
            <h2>Cuidados</h2>
            <Link href="/tratamentos">Tratamentos</Link>
            <Link href={agendarHref}>Consultar disponibilidade</Link>
          </nav>
          <div>
            <h2>Atendimento</h2>
            <p>{clinica.cidade}</p>
            <Link href="/contato">Contato</Link>
          </div>
        </div>
        <div className="footer-legal">
          <div>
            <strong>Identificação profissional</strong>
            <p>{nomeLegal || 'Identificação legal a confirmar'} · {cro || 'Inscrição da clínica no CRO a confirmar'}</p>
            <p>Responsável técnica: {responsavel.nome} · {profissao} · {responsavel.cro || 'CRO-SP a informar'}</p>
          </div>
          <small>Site por Zapotech</small>
        </div>
      </div>
    </footer>
  );
}
