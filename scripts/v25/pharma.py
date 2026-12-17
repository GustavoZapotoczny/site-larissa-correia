"""Extração reproduzível da edição UFJF/GV 2021. Execute na raiz com o PDF como argumento."""
import hashlib, json, re, subprocess, sys
from pathlib import Path

source = Path(sys.argv[1])
digest = hashlib.sha256(source.read_bytes()).hexdigest()
assert digest == '385a08f338d0e20a6e43bd98ec38c27442ff10cab0956da1aaeb08e8fd287e51'
pages = subprocess.check_output(['pdftotext','-layout',str(source),'-']).decode().split('\f')[:-1]
assert len(pages)==99
citation = 'UFJF, Campus Governador Valadares, Curso de Odontologia e LAPCOM. Manual de prescrição medicamentosa em Odontologia. 2021. ISBN 978-65-00-21122-1.'
chapters = ['Controle da dor','Antivirais','Antibióticos','Antifúngicos','Antissépticos bucais','Anti-inflamatórios não esteroidais','Anti-inflamatórios esteroidais','Processos alérgicos','Benzodiazepínicos','Controle da hipossalivação','Controle do sangramento','Agentes esclerosantes intralesionais']
starts = [12,28,33,41,50,55,63,71,76,82,85,90]
sub = {13:'1.1 Analgésicos e antitérmicos',22:'1.2 Analgésicos opióides',24:'1.3 Antidepressivos',26:'1.4 Anticonvulsivantes'}
# Índice editorial das apresentações mencionadas. Nunca consumido como entrada de prescrição.
index = """13 Paracetamol|Comprimido:500 mg, 750 mg;Gotas:13,3 mg/gota|Panadol
14 Dipirona|Comprimido:500 mg, 1 g;Gotas:500 mg/mL;Solução oral:50 mg/mL
15 Nimesulida|Comprimido:100 mg
16 Ácido acetilsalicílico|Comprimido:500 mg|aspirina
17 Ácido mefenâmico|Comprimido:500 mg
18 Ibuprofeno|Comprimido:200 mg, 300 mg, 400 mg, 600 mg;Gotas:50 mg/mL, 100 mg/mL
20 Diclofenaco potássico|Comprimido:50 mg
20 Naproxeno|Comprimido:250 mg
22 Paracetamol com fosfato de codeína|Comprimido:7,5 mg ou 30 mg de fosfato de codeína
22 Cloridrato de tramadol|Solução oral;Comprimido:50 mg
24 Amitriptilina|Comprimido:25 mg, 75 mg
24 Nortriptilina|Cápsula:10 mg, 25 mg, 50 mg, 75 mg
26 Carbamazepina|Comprimido:200 mg
29 Aciclovir|Comprimido:200 mg;Creme:50 mg/g|Zovirax®, Aciclovir®
30 Fanciclovir|Comprimido revestido:125 mg, 500 mg|Penvir ®
31 Penciclovir|Creme:1%|PENVIR LÁBIA ®
31 Valaciclovir|Comprimido:500 mg|VALTREX®
34 Amoxicilina|Comprimido:500 mg, 875 mg;Cápsula:500 mg, 875 mg;Suspensão oral:250 mg/5mL
35 Amoxicilina + Ácido clavulânico|Comprimido:500 mg + 125 mg;Suspensão oral:250mg/5mL + 62,5mg/5mL|CLAVULIN ®
36 Cefalexina|Forma não informada:500 mg, 1 g;Solução:250mg mg/5mL
37 Clindamicina|Cápsula:300 mg
38 Azitromicina|Pó para suspensão;Suspensão:200 mg/5mL;Comprimido:500 mg
39 Metronidazol|Comprimido:250 mg;Suspensão oral:200 mg/5mL
40 Tetraciclina|Cápsula:500 mg
43 Nistatina|Suspensão oral:100.000 UI/Ml|Micostatin ®
44 Miconazol|Gel oral:20 mg/g|Daktarin ®
45 Fluconazol|Comprimido:150 mg;Frasco-ampola:2mg/ml;Suspensão oral:50mg/5mL;Cápsula:50mg, 100mg|Flucovil ®
46 Itraconazol|Cápsula:100 mg|Itraspor®
47 Cetoconazol|Comprimido:200 mg|NIZORAL ®
48 Anfotericina B|Frasco-ampola:50 mg|Unianf ®, Anforicin B®
51 Digluconato de clorexidina|Frasco:0,12%
51 PVPI iodopovidona|Frasco:10MG/ML
52 Óleos essenciais e suas combinações|Frasco|LISTERINE®
53 Peróxido de hidrogênio|Frasco:0,013% a 3%
53 Triclosan|Frasco:0,03%|Plax®
54 Cloreto de cetilpiridínio|Pastilha|Neopiridin®
56 Piroxicam|Cápsula:20 mg|Piroxicam®
56 Fenoprofeno|Cápsula:200 mg|Trandor®
57 Fenilbutazona|Drágea:200 mg|Fenilbutazona®
58 Etodolaco|Comprimido revestido:300 mg|Flancox®
58 Cetoprofeno|Cápsula:50 mg|Cetoprofeno®
59 Celecoxibe|Cápsula:200 mg|Celecoxibe®
60 Etoricoxibe|Comprimido:60 mg, 90 mg|Arcoxia®
61 Meloxicam|Comprimido|Meloxicam®
61 Tenoxicam|Comprimido:20 mg|Tenoxicam®
64 Triancinolona acetonida|Bisnaga|OMCILON®, ONCILON®
65 Propionato de clobetazol|Gel:0,5 mg/g;Creme:0,5 mg/g
66 Dexametasona|Elixir:0,1 mg/mL
67 Betametasona|Elixir:0,1 mg/ml
68 Prednisona|Comprimido:5 mg, 20 mg|Meticorten®
68 Prednisolona|Comprimido:5 mg, 20 mg;Xarope:3 mg/mL, 1 mg/mL;Solução em gotas:11 mg/ml
69 Hidrocortisona|Pomada dermatológica:1%
72 Epinefrina|Ampola|Efrinalin®
72 Cloridrato de prometazina|Comprimido:25 mg;Ampola:50 mg em 2 mL|Fenergan®
73 Salbutamol|Comprimido:2 mg, 4 mg;Xarope;Spray aerossol
75 Glucagon|Pó liofilizado|GlucaGen®
77 Diazepam|Comprimido:5 mg, 10 mg
78 Lorazepam|Comprimido:1 mg, 2 mg
79 Alprazolam|Comprimido:1 mg
80 Midazolam|Comprimido revestido:7,5 mg, 15 mg
83 Cloridrato de pilocarpina|Comprimido:5 a 10 mg|Salagen®
83 Saliva artifical|Spray bucal
86 Solução hemostática tópico|Solução|HEMOSTOP
86 Ácido aminocaproico|Injetável:50mg/1ml, 200mg/1mL|Ipsilon
87 Ácido tranexâmico|Comprimido:250mg|Transamin®
88 Transamin® injetável|Solução injetável:50 mg/mL|Transamin®
88 Eltrombopague olamina|Comprimido:25 mg, 50 mg|REVOLADE®
91 Oleato de etanolamina|Solução aquosa|ETHAMOLIN®"""
# Guarda o corpo integral por seção, sem corrigir grafias, números ou unidades.
records=[]
lines=[]
for page,raw in enumerate(pages,1):
    body=raw.strip().splitlines()
    if page>=9:
        assert body.pop().strip()==str(page-4),page
    for line in body:
        text=' '.join(line.split())
        if text: lines.append((page,text))
offsets=[]
for row in index.splitlines():
    head,forms,*brand=row.split('|')
    start,name=head.split(' ',1)
    hit=[i for i,(n,t) in enumerate(lines) if n==int(start) and t.casefold().startswith(name.casefold()) and (t[:5].isupper() or name.startswith(('Transamin','Amoxicilina +')))]
    assert len(hit)==1,(head,hit)
    offsets.append((hit[0],name,forms,brand))
fields=r'(?:APRESENTAÇÃO|(?:TIPO DE )?USO|POSOLOGIA(?: E MODO DE USAR)?|MODO DE USAR|(?:CONTRA ?)?INDICAÇ(?:ÃO|ÕES)|INTERAÇ(?:ÃO|ÕES)(?: MEDICAMENTOSAS?)?|RECOMENDAÇÕES|OBSERVAÇÕES|DICAS?\*?)'
for j,(start,name,forms,brand) in enumerate(offsets):
    n,heading=lines[start]
    chapter=sum(p<=n for p in starts)
    data=[]
    for page,t in lines[start+1:offsets[j+1][0] if j+1<len(offsets) else len(lines)]:
        if (page in starts and page!=n and (t.upper().startswith('CAPÍTULO') or page!=41)) or page>=93 or re.match(r'1\.[234] ',t):break
        if t.startswith('DE HIDROGÊNIO A 3%'):heading+=' '+t
        else:data.append((page,t))
    sections=[]
    body=' '.join(t for _,t in data)
    parts=re.split(r'(?:^| )('+fields+r')(?::|(?<=DICA)|(?<=DICA\*)) *',body)
    # Na p. 74 o subtítulo SPRAY ocorre sem dois-pontos após contraindicações.
    if name=='Salbutamol':
        field=parts.index('CONTRAINDICAÇÕES')+1
        before,separator,after=parts[field].partition(' SPRAY ')
        assert separator
        parts[field:field+1]=[before,separator.strip(),after]
    if parts[0]:sections.append(dict(label='Texto inicial',value=parts[0]))
    sections.extend(dict(label=l,value=v) for l,v in zip(parts[1::2],parts[2::2]))
    assert all(s['value'].strip() for s in sections),name
    routes=[s['value'] for s in sections if s['label'] in ('USO','TIPO DE USO')]
    assert len(routes)==1,name
    seg=dict(heading=heading,usage=routes[0],pages=sorted(set([n]+[p for p,_ in data])),sections=sections,
             forms=[dict(form=f.partition(':')[0],strength=f.partition(':')[2] or None) for f in forms.split(';')])
    if name=='Transamin® injetável':
        assert records[-1]['name']=='Ácido tranexâmico'
        records[-1]['variants'].append(seg)
        continue
    ingredients={ 'Paracetamol com fosfato de codeína':['Paracetamol','Fosfato de codeína'],
      'Amoxicilina + Ácido clavulânico':['Amoxicilina','Ácido clavulânico'],'Saliva artifical':['Sais minerais','Xilitol'],
      'Solução hemostática tópico':['Cloreto de alumínio'],'Midazolam':['Maleato de midazolam'],
      'PVPI iodopovidona':['Iodopovidona'],'Óleos essenciais e suas combinações':[]}.get(name,[name])
    records.append(dict(id=f'ufjf-{len(records)+1:02}',name=name,ingredients=ingredients,brand=brand[0] if brand else None,
        chapter=chapter,subgroup=sub[max(i for i in sub if n>=i)] if chapter==1 else None,variants=[seg]))
assert len(records)==67 and len(set(r['name'] for r in records))==67
assert set(r['chapter'] for r in records)==set(range(1,13))
catalog=dict(source=citation,edition='2021',version=1,sha256=digest,chapters=chapters,records=records)
Path('src/lib/admin/pharma-ufjf.json').write_text(json.dumps(catalog,ensure_ascii=False,indent=2)+'\n')
out=Path('docs/v25.12')
def refs(r):return sorted(set(p for v in r['variants'] for p in v['pages']))
def matrix(file,heading,rows):
    (out/file).write_text(f'# {heading}\n\n{citation}\n\n'+'\n'.join(rows)+'\n')
matrix('INVENTARIO.md','Inventário acadêmico',[
    '67 fichas, 68 blocos. Denominações editoriais sem homologação DCB. Travessão indica ausência de informação identificada. As apresentações são índices de leitura e incluem menções fora do campo de apresentação. Consulte a transcrição antes da revisão.','',
    '| ID | Capítulo | Ficha | Nome citado | Formas | PDF |','|---|---|---|---|---|---|']+
    ['| {} | {} | {} | {} | {} | {} |'.format(r['id'],r['chapter'],r['name'],r['brand'] or '—',', '.join(f['form'] for v in r['variants'] for f in v['forms']),', '.join(map(str,refs(r)))) for r in records])
special={1:'Capa',2:'Folha de rosto',3:'Ficha catalográfica e autorização de reprodução',4:'Créditos',5:'Apresentação',6:'Sumário',7:'Sumário',8:'Sumário',9:'Receita simples e vias',10:'Modelo simples e declaração',11:'Modelo azul histórico',21:'Somente numeração',42:'Somente numeração',49:'Somente numeração'}
trace=[]
for p in range(1,100):
    names=[r['id']+' '+r['name'] for r in records if p in refs(r)]
    if p in starts:names.append(chapters[starts.index(p)]+' · abertura')
    if p in special:names.append(special[p])
    if p>=93:names.append('Referências bibliográficas')
    assert names,p
    trace.append(f"| {p} | {p-4 if p>=9 else '—'} | {' · '.join(names)} |")
matrix('PAGINAS.md','Matriz de rastreabilidade', [f'PDF SHA-256 `{digest}`','','| PDF | Impressa | Conteúdo |','|---|---|---|']+trace)
matrix('REFERENCIAS.md','Bibliografia transcrita da fonte', ['As referências podem atravessar páginas e conter endereços quebrados. Não representam consultas recentes.']+[f'\n## PDF {i}\n\n```text\n{pages[i-1].strip()}\n```' for i in range(93,100)])
