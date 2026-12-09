import { z } from 'zod';
import type { DadosContato } from './types';

export function digitosNacionais(valor: string) {
  const digitos = valor.replace(/\D/g, '');
  return digitos.startsWith('55') && (digitos.length === 12 || digitos.length === 13)
    ? digitos.slice(2) : digitos;
}

export function mascaraTelefone(valor: string) {
  const digitos = digitosNacionais(valor).slice(0, 17);
  if (digitos.length <= 2) return digitos;
  if (digitos.length > 11) return digitos;
  const antesDoHifen = digitos.length > 10 ? 7 : 6;
  const parte = digitos.slice(2, antesDoHifen);
  const fim = digitos.slice(antesDoHifen);
  return `(${digitos.slice(0, 2)}) ${parte}${fim ? '-' + fim : ''}`;
}

export const contatoSchema = z.object({
  nome: z.string().trim().min(5, 'Informe seu nome e sobrenome.').max(100, 'Use até 100 caracteres.')
    .regex(/^\p{L}[\p{L}\p{M}.'’\-]*(?:[ \t]+\p{L}[\p{L}\p{M}.'’\-]*)+$/u, 'Informe seu nome e sobrenome.'),
  telefone: z.string().max(32).regex(/^[0-9+() .-]+$/, 'Informe um telefone válido.').transform(digitosNacionais)
    .pipe(z.string().regex(/^[1-9]\d{9,10}$/, 'Informe o DDD e um telefone com 10 ou 11 dígitos.')),
  email: z.string().trim().max(180, 'Use até 180 caracteres.')
    .refine((valor) => !valor || z.string().email().safeParse(valor).success, 'Informe um e-mail válido ou deixe o campo em branco.'),
  ciente: z.boolean().refine(Boolean, 'Confirme que leu o aviso de privacidade.'),
});

export const contatoVazio: DadosContato = { nome: '', telefone: '', email: '', ciente: false };
