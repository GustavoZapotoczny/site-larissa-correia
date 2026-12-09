import { agendaHref, contatoAvaliacaoHref } from '@/content/tratamento-links';
import { bookingMode } from '@/lib/agendamento/server/config';
import { artigosPublicados } from '@/lib/blog';
import { HeaderNavigation } from './HeaderNavigation';

export { Brand } from './HeaderNavigation';

export function Header(props: { home?: boolean; active?: string }) {
  const bookingHref = bookingMode().kind === 'demonstracao' ? agendaHref : contatoAvaliacaoHref;
  return <HeaderNavigation {...props} bookingHref={bookingHref} blogDisponivel={artigosPublicados().length > 0}/>;
}
