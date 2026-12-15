import { contatoAvaliacaoHref } from '@/content/tratamento-links';
import { artigosPublicados } from '@/lib/blog';
import { HeaderNavigation } from './HeaderNavigation';

export { Brand } from './HeaderNavigation';

export function Header(props: { home?: boolean; active?: string }) {
  return <HeaderNavigation {...props} bookingHref={contatoAvaliacaoHref} blogDisponivel={artigosPublicados().length > 0}/>;
}
