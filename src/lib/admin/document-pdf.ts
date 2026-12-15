import 'server-only';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import PDFDocument from 'pdfkit';
import sharp from 'sharp';
import { documentKinds, documentSections, documentWarning, type DocumentDetail } from './documents';

async function loadBrand() {
  const root = process.cwd();
  const [logo, body, title] = await Promise.all([
    sharp(join(root,'public/images/icon-smile-clinic.svg'),{density:160}).png().toBuffer(),
    readFile(join(root,'src/lib/admin/assets/figtree-pdf.ttf')),
    readFile(join(root,'src/lib/admin/assets/cormorant-garamond-pdf.ttf')),
  ]);
  return {logo,body,title};
}

export function makeDocumentPdf(detail:DocumentDetail) {
  const document = detail.document;
  const stamp = detail.current==='cancelled' ? 'CANCELADO' : detail.substituted ? 'SUBSTITUÍDO'
    : document.state==='draft' ? 'RASCUNHO' : 'FINALIZAÇÃO INTERNA DE TESTE';
  return makeIconPdf({title:documentKinds[document.kind],stamp,version:document.version,sections:[...documentSections(document),{title:'Assinatura profissional',fields:[['Espaço reservado para assinatura','Modelo de teste sem assinatura, carimbo ou certificação.']]}]});
}

export async function makeIconPdf({title,stamp,version,sections}:{
  title:string;stamp:string;version:number;sections:readonly {title:string;fields:readonly string[][];pairedRows?:readonly number[]}[];
}) {
  const brand = await loadBrand();
  // Select the embedded Figtree before writing. PDFKit's implicit Helvetica uses an
  // optional runtime module that Next's serverless file tracer does not include.
  const pdf = new PDFDocument({size:'A4',font:'',margins:{top:119,left:54,right:54,bottom:55},autoFirstPage:false,bufferPages:true,
    info:{Title:title,Author:'ICON Smile Clinic',Subject:documentWarning}});
  const buffers:Buffer[] = [];
  const output = new Promise<Buffer>((resolve,reject) => {
    pdf.on('data',(buffer:Buffer) => buffers.push(buffer));
    pdf.on('end',() => resolve(Buffer.concat(buffers)));
    pdf.on('error',reject);
  });
  pdf.registerFont('Body',brand.body).registerFont('Editorial',brand.title);
  const ink='#332C25', gold='#88622E', pale='#E8DDCC';
  let active={font:'Body',size:12,color:ink};
  function style(font:string,size:number,color:string) {
    active={font,size,color};
    return pdf.font(font).fontSize(size).fillColor(color);
  }
  pdf.on('pageAdded',() => {
    const width=pdf.page.width-108;
    pdf.image(brand.logo,54,41,{width:126});
    pdf.font('Body').fontSize(11).fillColor(ink).text(documentWarning,54,53,{width,align:'right',lineBreak:false});
    pdf.fontSize(9).fillColor(gold).text(stamp,54,74,{width,align:'right',lineBreak:false});
    pdf.moveTo(54,99).lineTo(pdf.page.width-54,99).strokeColor(pale).stroke();
    pdf.font(active.font).fontSize(active.size).fillColor(active.color);
    pdf.x=54;
    pdf.y=119;
  });
  pdf.addPage();
  style('Editorial',29,ink).text(title);
  pdf.moveDown(.4);
  style('Body',10,gold).text('Versão ' + version);
  pdf.moveDown();
  for (const section of sections) {
    if (pdf.y>pdf.page.height-125) pdf.addPage();
    style('Editorial',18,ink).text(section.title);
    pdf.moveDown(.25);
    for (let row=0; row<section.fields.length; row++) {
      const [label,value] = section.fields[row];
      const [secondLabel,secondValue] = section.pairedRows?.includes(row) ? section.fields[++row] : [];
      const column = (pdf.page.width - 108 - 18) / 2;
      const firstHeight = secondLabel ? style('Body',12,ink).heightOfString(value,{width:column,lineGap:3}) : 0;
      const secondHeight = secondValue === undefined ? 0 : pdf.heightOfString(secondValue,{width:column,lineGap:3});
      if (secondLabel && secondValue !== undefined && Math.max(firstHeight,secondHeight)<200) {
        if (pdf.y+Math.max(firstHeight,secondHeight)+29>pdf.page.height-55) pdf.addPage();
        const y = pdf.y;
        style('Body',10,gold).text(label,54,y,{width:column});
        const valuesY = pdf.y;
        style('Body',12,ink).text(value,54,valuesY,{width:column,lineGap:3});
        const firstEnd = pdf.y;
        style('Body',10,gold).text(secondLabel,72+column,y,{width:column});
        style('Body',12,ink).text(secondValue,72+column,pdf.y,{width:column,lineGap:3});
        pdf.y = Math.max(firstEnd,pdf.y);
        pdf.x = 54;
        pdf.moveDown(.55);
      } else {
        const fields = secondLabel && secondValue !== undefined ? [[label,value],[secondLabel,secondValue]] : [[label,value]];
        for (const [field,content] of fields) {
          if (pdf.y>pdf.page.height-105) pdf.addPage();
          style('Body',10,gold).text(field);
          style('Body',12,ink).text(content,{lineGap:3});
          pdf.moveDown(.55);
        }
      }
    }
    pdf.moveDown(.4);
  }
  const pages=pdf.bufferedPageRange();
  for (let i=0; i<pages.count; i++) {
    pdf.switchToPage(pages.start+i);
    pdf.font('Body').fontSize(8).fillColor(gold)
      .text('ICON Smile Clinic · ' + (i+1) + ' / ' + pages.count,54,pdf.page.height-40,{lineBreak:false});
  }
  pdf.end();
  return output;
}

export function logPdfFailure(kind: 'clinical' | 'budget', error: unknown) {
  const code = error instanceof Error ? (error as NodeJS.ErrnoException).code : undefined;
  const reason = code === 'ENOENT' ? 'asset_missing' : code === 'MODULE_NOT_FOUND' ? 'dependency_missing' : 'render_failed';
  console.warn({ event: 'admin.pdf.failure', kind, reason });
}
