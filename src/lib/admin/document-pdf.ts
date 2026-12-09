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
  return makeIconPdf({title:documentKinds[document.kind],stamp,version:document.version,sections:documentSections(document)});
}

export async function makeIconPdf({title,stamp,version,sections}:{
  title:string;stamp:string;version:number;sections:readonly {title:string;fields:readonly string[][]}[];
}) {
  const brand = await loadBrand();
  const pdf = new PDFDocument({size:'A4',margins:{top:119,left:54,right:54,bottom:55},autoFirstPage:false,bufferPages:true,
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
    for (const [label,value] of section.fields) {
      if (pdf.y>pdf.page.height-105) pdf.addPage();
      style('Body',10,gold).text(label);
      style('Body',12,ink).text(value,{lineGap:3});
      pdf.moveDown(.55);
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
