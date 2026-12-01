export const catalogoHref = '/tratamentos';

export function tratamentoHref(slug: string) {
  return catalogoHref + '/' + slug;
}

export function avaliacaoHref(slug: string) {
  return '/?tratamento=' + encodeURIComponent(slug) + '#contato';
}
