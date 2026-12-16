import { z } from 'zod';

export const searchRequest=z.strictObject({term:z.string().trim().min(2).max(80)});
export const searchCategories=['Funcionalidades','Pacientes','Consultas','Orçamentos','Materiais','Fornecedores'] as const;
export const searchResponse=z.object({
  items:z.array(z.object({
    category:z.enum(searchCategories),label:z.string(),detail:z.string().optional(),href:z.string().startsWith('/admin'),
    action:z.object({label:z.string(),href:z.string().startsWith('/admin')}).optional(),
  })),
  unavailable:z.array(z.enum(searchCategories)),
});
export type AdminSearchResult=z.infer<typeof searchResponse>;
export type AdminSearchItem=AdminSearchResult['items'][number];
export const foldSearch=(value:string)=>value.normalize('NFD').replace(/\p{Diacritic}/gu,'').toLocaleLowerCase('pt-BR');
