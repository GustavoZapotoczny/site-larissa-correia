import type { Motivo } from '@/lib/agendamento/types';

export const motivosGerais = [
  { id: 'avaliacao-geral', label: 'Avaliação geral' },
  { id: 'outros-cuidados', label: 'Outros cuidados' },
] as const satisfies readonly Motivo[];

const motivoPorRotulo: Record<string, string> = {
  'Avaliação geral': motivosGerais[0].id,
  Clareamento: 'clareamento-dental',
  Lentes: 'lentes-de-contato-dental',
  Limpeza: 'limpeza-e-prevencao',
  Criança: 'odontopediatria',
};

export function motivoDoContato(rotulo: string) {
  return motivoPorRotulo[rotulo] ?? motivosGerais[1].id;
}
