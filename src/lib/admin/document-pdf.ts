import 'server-only';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import PDFDocument from 'pdfkit';
import {money,simpleDate,type BudgetDetail} from './treatment';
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

type RxDocument=Extract<DocumentDetail['document'],{kind:'prescription'}>;
async function renderPrescription(doc:RxDocument,stamp:string,receipt=false){
  const c=doc.content;
  if(!('category' in c))throw Error('legacy');
  const brand=await loadBrand();
  const title=receipt?'Comprovante de recebimento':'Receituário odontológico';
  const pdf=new PDFDocument({size:'A4',font:'',autoFirstPage:false,bufferPages:true,
    margins:{left:49,right:49,top:147,bottom:71},info:{Title:title,Author:'ICON Smile Clinic',Subject:documentWarning}});
  const chunks:Buffer[]=[];
  const output=new Promise<Buffer>((resolve,reject)=>{
    pdf.on('data',(b:Buffer)=>chunks.push(b));pdf.on('end',()=>resolve(Buffer.concat(chunks)));pdf.on('error',reject);
  });
  pdf.registerFont('Body',brand.body).registerFont('Title',brand.title);
  const ink='#302920',gold='#795928',x=49,w=497;
  const issued=doc.issuedAt?new Intl.DateTimeFormat('pt-BR',{timeZone:'America/Sao_Paulo'}).format(new Date(doc.issuedAt)):'____/____/________';
  const category=c.category==='simple'?'Receita simples':'Receita de antimicrobiano';
  const copies=receipt?['Documento complementar · Prontuário']:c.category==='simple'?['Via do paciente']:['1ª via · Paciente','2ª via · Retenção pela farmácia'];
  let copy='',size=11,color=ink;
  function font(s=11,t=ink){
    size=s;color=t;return pdf.font('Body').fontSize(s).fillColor(t);
  }
  function rule(y:number){pdf.lineWidth(.6).moveTo(x,y).lineTo(x+w,y).strokeColor('#CFBFAB').stroke();}
  function space(h:number){if(pdf.y+h>769)pdf.addPage();}
  function line(text:string,s=11,t=ink,gap=5){
    const h=font(s,t).heightOfString(text,{width:w,lineGap:2});
    space(Math.min(h,600));
    font(s,t).text(text,x,pdf.y,{width:w,lineGap:2});pdf.y+=gap;
  }
  pdf.on('pageAdded',()=>{
    pdf.image(brand.logo,x,32,{width:128});
    pdf.font('Body').fontSize(10).fillColor(ink).text(documentWarning,x,39,{width:w,align:'right',lineBreak:false});
    pdf.fillColor(gold).fontSize(9).text(stamp,x,56,{width:w,align:'right',lineBreak:false});
    rule(82);
    pdf.font('Title').fillColor(ink).fontSize(26).text(title,x,91,{width:w,lineBreak:false});
    pdf.font('Body').fontSize(10).fillColor(gold).text(category+'   /   '+copy,x,124,{width:w,lineBreak:false});
    font(size,color);pdf.x=x;pdf.y=147;
  });
  for(copy of copies){
    pdf.addPage();
    const top=pdf.y;
    function column(left:number,label:string,values:string[]){
      font(9,gold).text(label,left,top,{width:236});pdf.y+=6;
      values.forEach((text,i)=>{
        font(i===0?12:10).text(text,left,pdf.y,{width:236,lineGap:1});pdf.y+=4;
      });
      return pdf.y;
    }
    const patient=column(x,'PACIENTE',receipt?[doc.facts.patient]:[doc.facts.patient,c.address,c.age+' anos · Sexo '+(c.sex==='NI'?'não informado':c.sex)]);
    const professional=column(311,'CIRURGIÃO-DENTISTA',[doc.facts.professional,'CRO '+c.cro,...receipt?[]:[c.office,c.phone]]);
    pdf.y=Math.max(patient,professional)+10;pdf.x=x;rule(pdf.y);pdf.y+=17;
    if(receipt){
      line('Receituário de '+issued+' · Versão '+doc.version,11,gold);
      line('Referência · '+doc.id,10,ink,25);
      line('Declaro que recebi o receituário odontológico e as orientações relativas à utilização dos medicamentos prescritos, tendo tido oportunidade de esclarecer minhas dúvidas.',13,ink,20);
      line('Para anexar ao prontuário. Este comprovante não é uma via da receita e não implica renúncia a direitos.',10,ink,34);
      line('Cidade ______________________________    Data ____/____/________',11,ink,64);
      line('_______________________________________________________');
      line('Assinatura do paciente ou responsável',10,gold);
    }else{
      const routes=new Map<string,number[]>();
      c.medications.forEach((m,i)=>{
        const route=m.route.trim();
        if(!routes.has(route))routes.set(route,[]);
        routes.get(route)!.push(i);
      });
      let number=0;
      for(const [route,indices] of routes){
        for(const [j,index] of indices.entries()){
          const m=c.medications[index];
          const rows:[string,number,string,number][]=[
            [String(++number).padStart(2,'0')+'    '+m.name+(m.name===m.dcb?'':'  ·  '+m.dcb),13,ink,4],
            [m.strength+'   /   '+m.presentation+'   ·   Quantidade total '+m.quantity+' '+m.unit,10,gold,6],
            ['Modo de usar   '+m.instructions,11,ink,3],
            ['Duração   '+m.duration,10,ink,4],
          ];
          if(m.guidance)rows.push(['Orientações   '+m.guidance,10,ink,4]);
          const need=rows.reduce((h,[text,s,,gap])=>h+font(s).heightOfString(text,{width:w,lineGap:2})+gap,0);
          const via='Via de administração   ·   '+route;
          const header=font(11).heightOfString(via,{width:w,lineGap:2})+12;
          const repeat=pdf.y+Math.min(need+header,610)>769;
          if(repeat)pdf.addPage();
          if(!j||repeat)line(via,11,gold,12);
          for(const row of rows)line(...row);
          pdf.y+=6;rule(pdf.y);pdf.y+=13;
        }
      }
      if(c.notes)line('Orientações complementares   '+c.notes,11,ink,12);
      space((copies.length===2?155:110)+font(10).heightOfString(doc.facts.professional,{width:w}));
      line('Cidade _____________________________     Data '+issued,11,ink,40);
      line('___________________________________________',10);
      line(doc.facts.professional+'   ·   CRO '+c.cro,10);
      line('Assinatura e carimbo do cirurgião-dentista',9,gold,14);
      if(copies.length===2){
        line('Dispensação por item · Data __________   Quantidade __________   Lote __________',9);
        line('Identificação e rubrica do farmacêutico ____________________________________',9);
      }
    }
  }
  const {count}=pdf.bufferedPageRange();
  for(let i=0;i<count;i++){
    pdf.switchToPage(i);rule(785);
    font(8,gold).text('ICON Smile Clinic   ·   '+doc.id+'   ·   v'+doc.version,x,796,{lineBreak:false});
    pdf.text((i+1)+' / '+count,510,796,{lineBreak:false});
  }
  pdf.end();return output;
}

export function makeReceiptPdf(detail:DocumentDetail){
  if(detail.document.kind!=='prescription'||detail.current!=='final'||detail.document.state!=='final'||detail.substituted)
    throw Error('receipt_unavailable');
  return renderPrescription(detail.document,'MODELO PARA O PRONTUÁRIO',true);
}

export function makeDocumentPdf(detail:DocumentDetail) {
  const document = detail.document;
  const stamp = detail.current==='cancelled' ? 'CANCELADO' : detail.substituted ? 'SUBSTITUÍDO'
    : document.state==='draft' ? 'RASCUNHO' : 'FINALIZAÇÃO INTERNA DE TESTE';
  if(document.kind==='prescription'&&'category' in document.content){
    // Mantém a apresentação de documentos já emitidos antes da migration 39.
    if(document.state==='draft'||document.facts.rxLayout===2)return renderPrescription(document,stamp);
    const antimicrobial=document.content.category==='antimicrobial';
    return makeIconPdf({title:antimicrobial?'Receita de antimicrobiano':'Receita simples',stamp,version:document.version,
      sections:documentSections(document),copies:antimicrobial?['1ª via · Paciente','2ª via · Retenção pela farmácia']:['Via do paciente']});
  }
  return makeIconPdf({title:documentKinds[document.kind],stamp,version:document.version,sections:[...documentSections(document),{title:'Assinatura profissional',fields:[['Espaço reservado para assinatura','Modelo de teste sem assinatura, carimbo ou certificação.']]}]});
}

export async function makeIconPdf({title,stamp,version,sections,copies,budget}:{
  copies?:string[];budget?:BudgetDetail;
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
  let suffix='';
  pdf.on('pageAdded',() => {
    const width=pdf.page.width-108;
    pdf.image(brand.logo,54,41,{width:126});
    pdf.font('Body').fontSize(11).fillColor(ink).text(documentWarning,54,53,{width,align:'right',lineBreak:false});
    pdf.fontSize(9).fillColor(gold).text(stamp+suffix,54,74,{width,align:'right',lineBreak:false});
    pdf.moveTo(54,99).lineTo(pdf.page.width-54,99).strokeColor(pale).stroke();
    pdf.font(active.font).fontSize(active.size).fillColor(active.color);
    pdf.x=54;
    pdf.y=119;
  });
  const width=487;
  function line(text:string,size=10,gap=6,color=ink){
    const h=style('Body',size,color).heightOfString(text,{width});
    if(pdf.y+h>776)pdf.addPage();
    style('Body',size,color).text(text,54,pdf.y,{width});
    pdf.y+=gap;
  }
  if(budget){
    const {terms:t,acceptance:a}=budget;
    suffix=' · v'+version+' · '+budget.id.slice(0,8).toUpperCase();
    pdf.addPage();
    style('Editorial',26,ink).text('Proposta de tratamento');
    const created=budget.history.find(h=>h.version===version)?.date;
    line(budget.id.toUpperCase()+(created?'   ·   '+new Intl.DateTimeFormat('pt-BR',{timeZone:'America/Sao_Paulo'}).format(new Date(created)):'' )+'   ·   Validade '+simpleDate(t.validUntil),9,10,gold);
    line('Paciente   '+t.patient+'     ·     Profissional   '+t.professional);
    line('Plano   '+budget.title);
    const widths=[193,36,86,80,92];
    function row(values:string[],header=false){
      const h=12+Math.max(...values.map((v,i)=>style('Body',9,ink).heightOfString(v,{width:widths[i]-10})));
      if(!header&&pdf.y+h>776){pdf.addPage();tableHead();}
      const y=pdf.y;
      if(header)pdf.rect(54,y,width,h).fill(gold);
      let x=54;
      values.forEach((v,i)=>{
        style('Body',9,header?'#fff':ink).text(v,x+5,y+6,{width:widths[i]-10,align:i?'right':'left'});
        x+=widths[i];
      });
      pdf.moveTo(54,y+h).lineTo(541,y+h).strokeColor(pale).stroke();
      pdf.x=54;pdf.y=y+h;
    }
    function tableHead(){row(['Tratamento','Qtd.','Unitário','Desconto','Total'],true);}
    tableHead();
    for(const item of t.items)row([item.code+' · '+item.name+(a?(a.items.some(i=>i.item===item.item)?' (aceito)':' (fora do aceite)'):''),
      String(item.quantity),money(item.unit),money(item.discount),money(item.amount)]);
    if(pdf.y>680)pdf.addPage();
    pdf.y+=12;
    line('Subtotal '+money(t.subtotal)+'   ·   Descontos nos itens '+money(t.itemDiscounts)+'   ·   Geral '+money(t.discount));
    line('Total da proposta     '+money(t.total),15,10,gold);
    const payment=(terms:typeof t|NonNullable<typeof a>)=>line('Entrada '+money(terms.entry)+'   ·   '+terms.installments.map((v,i)=>'Parcela '+(i+1)+'  '+money(v)).join('   ·   '));
    payment(t);
    if(t.paymentNotes)line(t.paymentNotes);
    if(a){
      line('Aceite comercial fictício   '+simpleDate(a.date.slice(0,10))+'   ·   '+money(a.total)+'   ·   Desconto proporcional '+money(a.discount),10,6,gold);
      line(a.manifestation);
      payment(a);
    }
    line('Proposta ilustrativa. O aceite comercial não equivale a consentimento clínico.',9,20);
    line('_________________________                           _________________________',10,3);
    line('Profissional responsável                                       Paciente ou responsável',9);
  }else if(copies){
    for(const copy of copies){
      suffix=' · '+copy;
      pdf.addPage();
      style('Editorial',25,ink).text(title);
      line(copy+'    ·    Versão '+version,12,12,gold);
      for(const [index,section] of sections.entries()){
        if(pdf.y>695)pdf.addPage();
        if(index)line(section.title,12,5,gold);
        for(const [label,value] of section.fields)line(label+'   ·   '+value,10,4);
      }
      if(pdf.y>655)pdf.addPage();
      pdf.y+=16;
      line('________________________________________',10,4);
      line('Espaço de teste para assinatura e identificação gráfica do profissional',9,14);
      if(copies.length>1){
        line('Dispensação por item · Data __________   Quantidade __________   Lote __________');
        line('Identificação e rubrica do farmacêutico ____________________________________');
      }
    }
  }else{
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
