// Exercita o filtro e o contrato com uma apresentação exclusivamente sintética.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import fs from 'node:fs';
import ts from 'typescript';

const load=createRequire(import.meta.url);
load.extensions['.ts']=(module,file)=>module._compile(ts.transpileModule(fs.readFileSync(file,'utf8'),{
  compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS,esModuleInterop:true},
}).outputText,file);
const {searchPharma,current,pharmaCommand,duplicates}=load('../../src/lib/admin/pharma.ts');
const catalog=load('../../src/lib/admin/pharma-ufjf.json');
const data={catalog,history:[],favorites:[],curator:false};
assert.equal(catalog.records.length,67);
assert.equal(new Set(catalog.records.map(row=>row.id)).size,67);
assert.equal(catalog.chapters.length,12);
for(const row of catalog.records){
  assert.equal(current(data,row.id).approved,null);
  for(const v of row.variants){
    assert.ok(v.pages.every(n=>n>=13&&n<=92));
    assert.ok(v.forms.length&&v.usage);
    assert.ok(v.sections.some(s=>/POSOLOGIA|MODO DE USAR/.test(s.label)));
  }
}
const sections=searchPharma(data,'salbutamol').find(r=>r.name==='Salbutamol').variants[0].sections;
assert.equal(sections[sections.findIndex(s=>s.label==='CONTRAINDICAÇÕES')+1].label,'SPRAY');
assert.equal(searchPharma(data,'ÁCIDO TRANEXÂMICO')[0].variants.length,2);
assert.equal(searchPharma(data,'transamin').length,1);
assert.ok(searchPharma(data,'antibioticos').length>=7);
assert.equal(searchPharma(data,'ibupro')[0].variants[0].forms.length,2);
assert.deepEqual(duplicates([{dcb:'A + Bê'},{dcb:'be'}]),['be']);
const form={name:'Fictício',dcb:'DCB de teste',presentation:'Simulada',route:'Teste',strength:'Simulada',category:'simple'};
const approved={forms:[form],source:'https://www.gov.br/exemplo-ficticio',classes:[6],until:'2099-01-01'};
const cmd={op:'review',item:'ufjf-01',note:'Fictício',state:'validated',version:1,key:crypto.randomUUID(),approved};
assert.ok(pharmaCommand.safeParse(cmd).success);
for(const field of ['quantity','instructions','duration','guidance']){
  assert.ok(!pharmaCommand.safeParse({...cmd,approved:{...approved,forms:[{...form,[field]:'Não copiar'}]}}).success);
}
data.history.unshift(cmd);
assert.equal(searchPharma(data,'dcb de tes','6')[0].id,cmd.item);
assert.deepEqual(current(data,cmd.item).approved.forms,[form]);
approved.until='2020-01-01';
assert.equal(current(data,cmd.item).approved,null);
approved.until='2099-01-01';
data.history.unshift({...cmd,state:'required',approved:null});
assert.equal(current(data,cmd.item).approved,null);
assert.equal(searchPharma(data,'dcb de tes').length,0);
console.log('OK · 67 fichas, indexação, DCB sintética, múltiplas classes, dados permitidos, vencimento e revogação.');

const {previewFile}=load('../../src/lib/admin/pharma-import.ts');
const {available,selectedForm,authorized,blank}=load('../../src/lib/admin/pharma.ts');
const hash='b'.repeat(64);
const db={catalog,history:[],forms:[],favorites:[],curator:false};
const file='Produto;DCB;Apresentação;Registro;Posologia\n"Teste; Produto";Paracetamol;Teste;001;Não copiar';
const [first,repeat]=previewFile(file+'\n'+file.split('\n')[1],hash,db);
assert.equal(first.item,'ufjf-01');
assert.equal(first.form.name,'Teste; Produto');
assert.equal(first.form.hash,hash);
assert.equal(first.form.registration,'001');
assert.equal(first.form.row,'2');
assert.ok(first.form.issue);
assert.ok(!JSON.stringify(first.form).includes('Não copiar'));
assert.ok(repeat.duplicate);
assert.throws(()=>previewFile('DCB;DCB\na;b',hash,db));
assert.throws(()=>previewFile('Paciente;Contato\na;b',hash,db));
assert.equal(previewFile('[{"DCB":"Exemplo isolado"}]',hash,db)[0].item,'');
assert.equal(previewFile('Produto\tDCB\nTeste\tIbuprofeno',hash,db)[0].item,'ufjf-06');
const presentation={item:'ufjf-01',version:2,id:crypto.randomUUID(),state:'approved',form:{...blank,...form,until:'2099-01-01',unit:'Teste'}};
const linked=selectedForm(presentation);
assert.equal(available(db,linked),false);
assert.equal(available(db,{...linked,origin:{item:'ufjf-01'}}),false);
db.forms.push(presentation);
assert.equal(available(db,linked),true);
assert.equal(available(db,{...linked,origin:undefined,dcb:'Teste + Paracetamol'}),false);
db.forms.unshift({...presentation,version:3,state:'revoked'});
assert.equal(available(db,linked),false);
db.forms[0]={...presentation,version:3,form:{...presentation.form,until:'2000-01-01'}};
assert.equal(authorized(db).length,0);
console.log('OK CSV, TSV, JSON, origem, campos excluídos, duplicidades, divergências e bloqueios por apresentação.');
