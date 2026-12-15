import type { Artigo } from './types';

export function dataEditorial(data: string | null) {
  if (!data || !/^\d{4}-\d{2}-\d{2}$/.test(data)) return null;
  const date = new Date(data + 'T03:00:00Z');
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === data ? date : null;
}

export function artigoPublicado(artigo: Artigo) {
  const data = dataEditorial(artigo.dataPublicacao);
  return artigo.revisao === 'aprovada' && artigo.publicacao === 'publicado' && data !== null && data.getTime() <= Date.now();
}
