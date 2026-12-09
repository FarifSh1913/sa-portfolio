import zipfile,xml.etree.ElementTree as E,json,pathlib,os
# Offline audit utility. Override ESTIMATION_TEMPLATE_DIR to use a different source directory.
source=pathlib.Path(os.environ.get("ESTIMATION_TEMPLATE_DIR",str(pathlib.Path.home()/"Downloads")))
pathlib.Path("/private/tmp/estimation-audit").mkdir(parents=True,exist_ok=True)
N={'m':'http://schemas.openxmlformats.org/spreadsheetml/2006/main'}
for typ,path in [('development',source/'Шаблон оценки_разработка_05.06.2026.xlsx'),('implementation',source/'Шаблон_оценки_внедрение_05.06.2026.xlsx')]:
 z=zipfile.ZipFile(path); strings=[]
 if 'xl/sharedStrings.xml' in z.namelist():
  strings=[''.join(x.itertext()) for x in E.fromstring(z.read('xl/sharedStrings.xml')).findall('m:si',N)]
 rel={r.attrib['Id']:r.attrib['Target'].lstrip('/') for r in E.fromstring(z.read('xl/_rels/workbook.xml.rels'))}
 out={}
 for s in E.fromstring(z.read('xl/workbook.xml')).findall('m:sheets/m:sheet',N):
  target=rel[s.attrib['{http://schemas.openxmlformats.org/officeDocument/2006/relationships}id']]; target=target if target.startswith('xl/') else 'xl/'+target
  cells={}
  for c in E.fromstring(z.read(target)).findall('.//m:sheetData/m:row/m:c',N):
   v=c.find('m:v',N); f=c.find('m:f',N); val=v.text if v is not None else None
   if c.attrib.get('t')=='s':val=strings[int(val)] if val else ''
   elif c.attrib.get('t')=='inlineStr':val=''.join(c.find('m:is',N).itertext())
   elif val is not None:
    try:val=float(val)
    except:pass
   if val is not None or f is not None: cells[c.attrib['r']]={'v':val,**({'f':f.text,'fa':f.attrib} if f is not None else {})}
  out[s.attrib['name']]=cells
 pathlib.Path('src/main/resources/static/estimation/data/'+typ+'.json').write_text(json.dumps(out,ensure_ascii=False))
 with open('/private/tmp/estimation-audit/'+typ+'.txt','w') as o:
  for name,cells in out.items():
   o.write('\nSHEET '+name+'\n')
   for a,c in cells.items():o.write(a+' '+str(c)+'\n')
 print(typ,[(n,len(c)) for n,c in out.items()])
