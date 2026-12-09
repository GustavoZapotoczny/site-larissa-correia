import { statementRow, type StatementRow } from './controller';

function cents(value:string, comma = false) {
  const normalized = comma ? value.trim().replace(',','.') : value.trim();
  const match = /^(-?)(\d{1,11})(?:\.(\d{1,2}))?$/.exec(normalized);
  if (!match) throw new Error('Valor inválido. Use duas casas decimais e omita separadores de milhar.');
  return (match[1] === '-' ? -1 : 1) * (Number(match[2])*100 + Number((match[3] ?? '').padEnd(2,'0')));
}

function csvRows(text:string, delimiter:string) {
  const rows:string[][] = [];
  let row:string[] = [], value = '', quoted = false, ended = false;
  for (let index = 0; index < text.length; index++) {
    const char = text[index];
    if (quoted) {
      if (char === '"' && text[index+1] === '"') { value += '"'; index++; }
      else if (char === '"') { quoted = false; ended = true; }
      else value += char;
    } else if (char === delimiter || char === '\n') {
      row.push(value.trim());
      value = '';
      ended = false;
      if (char === '\n') { if (row.some(Boolean)) rows.push(row); row = []; }
    } else if (char === '"' && value === '' && !ended) quoted = true;
    else if (ended || char === '"') throw new Error('Aspas inválidas no CSV.');
    else value += char;
  }
  if (quoted) throw new Error('Campo CSV incompleto.');
  row.push(value.trim());
  if (row.some(Boolean)) rows.push(row);
  return rows;
}

export function parseControllerStatement(text:string, format:'csv'|'ofx'):StatementRow[] {
  if (text.length>150000) throw new Error('Use arquivos de até 150 mil caracteres.');
  const content=text.replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n');
  let raw:StatementRow[];
  if (format==='csv') {
    const delimiter=content.split('\n',1)[0].includes(';') ? ';' : ',';
    const [header,...records]=csvRows(content,delimiter);
    if (header?.map((field)=>field.toLowerCase()).join(',')!=='data,valor,referencia') {
      throw new Error('Use o cabeçalho data, valor e referencia, nessa ordem.');
    }
    raw=records.map(([date,amount,reference,...extra])=>{
      if (amount===undefined || reference===undefined || extra.length) throw new Error('Confira as três colunas do CSV.');
      return {date,amount:cents(amount,delimiter===';'),reference};
    });
  } else {
    if (/<!DOCTYPE|<!ENTITY/i.test(content)) throw new Error('O extrato contém uma declaração OFX incompatível.');
    const blocks=[...content.matchAll(/<STMTTRN\b[^>]*>([\s\S]*?)<\/STMTTRN\s*>/gi)];
    if ((content.match(/<STMTTRN\b/gi)?.length ?? 0)!==blocks.length) throw new Error('Transação OFX incompleta.');
    raw=blocks.map(([,line])=>{
      const value=(tag:string)=>new RegExp('<'+tag+'\\s*>([^<\\r\\n]+)','i').exec(line)?.[1].trim() ?? '';
      const stamp=value('DTPOSTED').slice(0,8);
      const date=stamp.slice(0,4)+'-'+stamp.slice(4,6)+'-'+stamp.slice(6,8);
      return {date,amount:cents(value('TRNAMT')),reference:value('FITID')};
    });
  }
  if (!raw.length || raw.length>500) throw new Error('Use de 1 a 500 transações fictícias por arquivo.');
  const rows=raw.map((row,index)=>{
    const result=statementRow.safeParse(row);
    if (!result.success) throw new Error('Confira data ISO, valor diferente de zero e referência na linha '+(index+1)+'.');
    return result.data;
  });
  if (new Set(rows.map((row)=>row.reference)).size!==rows.length) throw new Error('O arquivo contém referências repetidas.');
  return rows;
}

export function csvCell(value:string|number) {
  if (typeof value==='number') return String(value);
  const literal=/^[\s\u0000-\u001f]*[=+\-@\t\r\n]/u.test(value) ? "'"+value : value;
  return '"'+literal.replaceAll('"','""')+'"';
}
