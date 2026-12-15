export const catalogoHref = '/tratamentos';
export const agendaHref = '/agendamento';
export const contatoAvaliacaoHref = '/contato#avaliacao';
export const agendarHref = contatoAvaliacaoHref;

export function tratamentoHref(slug: string) {
  return catalogoHref + '/' + slug;
}

export function formularioAgendaHref(slug: string) {
  return `${agendaHref}?${new URLSearchParams({ tratamento: slug })}`;
}

export function avaliacaoHref(slug: string) {
  const parametros = new URLSearchParams({ tratamento: slug });
  return `/contato?${parametros}#avaliacao`;
}
