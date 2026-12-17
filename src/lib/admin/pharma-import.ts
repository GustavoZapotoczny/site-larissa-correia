import {blank, keyOf, latestForms, type Pharma,type Specification} from './pharma';

// Somente as colunas permitidas atravessam a prévia. Sem instruções nem doses de uso.
const aliases:Partial<Record<keyof Specification,string[]>>={
  name:['medicamento','produto','nome','nomeproduto','nomedoproduto'],dcb:['dcb','denominacaocomumbrasileira','denominacao'],
  brand:['marca','nomecomercial'],ingredients:['principioativo','principiosativos','substancia','substancias','associacao'],
  registration:['registro','registroanvisa','registrosanitario','numeroregistroproduto','registroproduto'],
  presentation:['formafarmaceutica','forma'],strength:['concentracao'],route:['via','viadeadministracao'],
  unit:['unidade','unidadedefornecimento'],source:['fonte','fonteoficial','url'],
};
function parseTable(raw:string){
  if(raw.trimStart().startsWith('[')){
    const rows:unknown=JSON.parse(raw);
    if(!Array.isArray(rows)||rows.some(r=>!r||typeof r!=='object'||Array.isArray(r)))throw Error('Use uma lista de objetos.');
    return rows as Record<string,unknown>[];
  }
  const first=raw.split(/\r?\n/,1)[0];
  const delimiter=first.includes('\t')?'\t':first.includes(';')?';':',';
  const rows:string[][]=[];
  let field='',row:string[]=[],quoted=false;
  for(let i=0;i<raw.length;i++){
    const c=raw[i];
    if(c==='"'){
      if(quoted&&raw[i+1]==='"'){field+='"';i++;}else quoted=!quoted;
    }else if(!quoted&&c===delimiter){row.push(field);field='';}
    else if(!quoted&&(c==='\n'||c==='\r')){
      if(row.length||field.trim())rows.push([...row,field]);
      row=[];field='';
    }else field+=c;
  }
  if(quoted)throw Error('Aspas incompletas.');
  if(row.length||field.trim())rows.push([...row,field]);
  const header=rows.shift()??[];
  if(new Set(header.map(keyOf)).size!==header.length)throw Error('Colunas repetidas.');
  return rows.map(r=>{
    if(r.length!==header.length)throw Error('Número de colunas inconsistente.');
    return Object.fromEntries(header.map((h,i)=>[h,r[i]]));
  });
}
export type Candidate={form:Specification;item:string;duplicate:boolean;description:string};
export function previewFile(raw:string,hash:string,data:Pharma){
  const rows=parseTable(raw);
  if(!rows.length||rows.length>50000)throw Error('Selecione entre 1 e 50.000 registros.');
  const refs=new Map<string,Set<string>>();
  for(const e of data.catalog.records){
    for(const s of [e.name,...(e.brand||'').split(',')]){
      if(!s.trim())continue;
      const key=keyOf(s);
      if(!refs.has(key))refs.set(key,new Set());
      refs.get(key)!.add(e.id);
    }
  }
  const signature=(f:Specification,description:string)=>[f.name,f.dcb,f.ingredients,f.brand,f.strength,f.presentation,f.route,f.unit,f.registration,description].map(s=>s.trim().toLowerCase()).join('|');
  const existing=latestForms(data).filter(v=>v.state!=='revoked');
  const seen=new Set(existing.map(v=>signature(v.form,'')));
  const ids=new Set(existing.map(v=>v.form.hash+'/'+v.form.row));
  return rows.map((record,i):Candidate=>{
    const fields=Object.fromEntries(Object.entries(record).map(([k,v])=>[keyOf(k),String(v??'').trim()]));
    const form={...blank,hash,row:String(i+(raw.trimStart().startsWith('[')?1:2))};
    for(const k of Object.keys(aliases) as (keyof typeof aliases)[]){
      const value=aliases[k]?.map(alias=>fields[alias]).find(Boolean);
      if(value&&k!=='category')form[k]=value;
    }
    if(!form.name&&!form.dcb&&!form.ingredients&&!form.brand)throw Error('Falta coluna identificadora. Confira o formato.');
    const description=fields.apresentacao||'';
    const found=new Set([form.dcb,form.ingredients,form.name,form.brand].flatMap(s=>Array.from(refs.get(keyOf(s))??[])));
    const item=found.size===1?[...found][0]:'';
    const key=signature(form,description);
    const duplicate=seen.has(key)||ids.has(hash+'/'+form.row);
    seen.add(key);
    const issues=[];
    if(!item)issues.push(found.size?'Vínculos conflitantes':'Vincular à ficha');
    if(!form.dcb)issues.push('DCB ausente');
    if(!form.presentation||!form.strength||!form.unit||!form.route)issues.push('Apresentação incompleta');
    if(form.registration&&existing.some(v=>v.form.registration===form.registration&&signature(v.form,'')!==key))issues.push('Registro com dados diferentes');
    if(description)issues.push('Conferir texto da apresentação');
    form.issue=issues.join(' · ');
    return {form,item,duplicate,description};
  });
}
