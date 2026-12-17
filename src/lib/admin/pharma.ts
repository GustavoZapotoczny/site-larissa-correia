import {z} from 'zod';
import {foldSearch} from './search';
import type source from './pharma-ufjf.json';

type Catalog=typeof source;
export type Entry=Catalog['records'][number];
export const reviewLabels={pending:'Aguardando revisão',review:'Em revisão',validated:'Validado',required:'Revisão necessária',archived:'Arquivado'};
const text=z.string().trim().min(1).max(150);
const approved=z.strictObject({
  source:z.url().regex(/^https:\/\/([a-z0-9-]+\.)*gov\.br\//),until:z.iso.date(),
  classes:z.array(z.number().int().min(1).max(12)).max(12),
  forms:z.array(z.strictObject({name:text,dcb:text,presentation:text,strength:text,route:text,category:z.enum(['simple','antimicrobial'])})).min(1).max(12),
});
const item=z.string().regex(/^ufjf-(0[1-9]|[1-5][0-9]|6[0-7])$/);
const version=z.number().int().nonnegative().max(2147483646);
const review=z.strictObject({op:z.literal('review'),key:z.uuid(),item,version,
  state:z.enum(['review','validated','required','archived']),note:z.string().trim().min(3).max(500),approved:approved.optional()});
export const pharmaCommand=z.discriminatedUnion('op',[
  z.strictObject({op:z.literal('list')}),z.strictObject({op:z.literal('star'),item,favorite:z.boolean()}),review,
  z.strictObject({op:z.enum(['archive','receipt']),id:z.uuid(),version}),
  z.strictObject({op:z.enum(['document','appointment']),id:z.uuid()}),
]);
export type PharmaCommand=z.infer<typeof pharmaCommand>;
export type Presentation=z.infer<typeof approved>['forms'][number];
type Review={item:string;version:number;date:string;author:string;note:string;state:keyof typeof reviewLabels;originalState:keyof typeof reviewLabels;approved:z.infer<typeof approved>|null};
export type Pharma={catalog:Catalog;history:Review[];favorites:string[];curator:boolean};

export function current(data:Pharma,item:string){
  const latest=data.history.find(r=>r.item===item);
  const state=latest?.state??'pending';
  const valid=state==='validated'&&latest?.approved&&latest.approved.until>new Date().toISOString().slice(0,10);
  return {latest,state:state==='validated'&&!valid?'required' as const:state,approved:valid?latest.approved:null};
}
export function searchPharma(data:Pharma,term:string,chapter='',archived=false){
  const query=foldSearch(term.trim());
  return data.catalog.records.filter(row=>{
    const {state,approved}=current(data,row.id);
    const groups=[row.chapter,...(approved?.classes??[])];
    if((state==='archived')!==archived||chapter&&!groups.includes(Number(chapter)))return false;
    return foldSearch([row.name,row.brand,...row.ingredients,row.subgroup,...groups.map(n=>data.catalog.chapters[n-1]),
      ...row.variants.map(v=>v.heading),...approved?.forms.flatMap(f=>[f.name,f.dcb])??[],
      row.id==='ufjf-01'?'acetaminofeno':row.id==='ufjf-62'?'saliva artificial':''].join(' ')).includes(query);
  });
}
export function duplicates(items:{dcb:string}[]){
  const seen=new Set<string>(),result=new Set<string>();
  for(const item of items){
    const parts=foldSearch(item.dcb).split(/\s*(?:\+|;|\bcom\b)\s*/).map(x=>x.trim().replace(/\s+/g,' ')).filter(Boolean);
    for(const key of new Set(parts)){if(seen.has(key))result.add(key);seen.add(key);}
  }
  return [...result];
}
