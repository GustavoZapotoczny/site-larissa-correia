// node --conditions=react-server scripts/v25/prescription-pdf.mjs <fixture.json> <destino>
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {execFileSync} from 'node:child_process';
import {createRequire} from 'node:module';
import ts from 'typescript';
import path from 'node:path';
const load=createRequire(import.meta.url);
load.extensions['.ts']=(module,file)=>module._compile(ts.transpileModule(fs.readFileSync(file,'utf8'),{
  compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS,esModuleInterop:true},
}).outputText,file);
const {makeIconPdf,makeDocumentPdf}=load('../../src/lib/admin/document-pdf.ts');
const fixture=JSON.parse(fs.readFileSync(process.argv[2],'utf8'));
const dest=process.argv[3];
fs.mkdirSync(dest,{recursive:true});
async function verify(name,buffer){
  const file=path.join(dest,name+'.pdf');
  fs.writeFileSync(file,buffer);
  const pages=execFileSync('pdftotext',['-layout',file,'-'],{encoding:'utf8'}).split('\f').filter(p=>p.trim());
  for(const page of pages)assert.match(page,/FICTÍCIO\s*—\s*SEM VALIDADE/);
  console.log(name,pages.length);
  return pages;
}
async function run(){
  for(const n of [1,3,10,30]){
    const budget=structuredClone(fixture.budgets.full.data);
    const t=budget.terms;
    budget.acceptance=null;
    t.items=Array.from({length:n},(_,i)=>({...t.items[0],code:'DEMO'+String(i+1).padStart(2,'0'),name:'Avaliação odontológica fictícia'+(i%5===4?' · Exemplo com descrição extensa e acentuação para impressão em várias linhas':''),unit:10000,quantity:1,amount:10000,discount:0}));
    t.subtotal=t.net=t.total=n*10000;
    t.discount=t.itemDiscounts=t.entry=0;
    t.installments=[t.total];
    t.paymentNotes='Exemplo sem efeito comercial';
    const pages=await verify('proposta-'+n,await makeIconPdf({title:'Proposta de tratamento',stamp:'RASCUNHO',version:budget.version,budget,sections:[]}));
    if(n<=10)assert.equal(pages.length,1);
    for(const item of t.items)assert.equal(pages.filter(page=>page.includes(item.code)).length,1);
  }
  const rx=fixture.documents.prescription.data;
  const copies=await verify('antimicrobiano',await makeDocumentPdf(rx));
  assert.equal(copies.length,2);
  assert.match(copies[0],/1ª via\s*·\s*Paciente/);
  assert.match(copies[1],/2ª via\s*·\s*Retenção/);
  const c=rx.document.content;
  c.category=c.medications[0].category='simple';
  assert.equal((await verify('simples',await makeDocumentPdf(rx))).length,1);
}
run().catch(e=>{console.error(e);process.exitCode=1;});
