import json,pathlib
p=pathlib.Path('src/main/resources/static/estimation/data'); d=json.loads((p/'development.json').read_text()); i=json.loads((p/'implementation.json').read_text())
v=lambda s,c:s.get(c,{}).get('v')
kb={'version':'05.06.2026-audit.1','ratesDate':'01.05.2026','roles':[], 'analytics':[], 'devops':[], 'documentation':[], 'testing':[], 'development':[], 'sources':{'development':list(d),'implementation':list(i)}}
s=d['Ставки и роли 7тек пресейл']
for r in range(5,68):
 if isinstance(v(s,'G'+str(r)),(float,int)):kb['roles'].append({'name':v(s,'F'+str(r)),'rate':v(s,'G'+str(r))})
s=i['Оценка_Аналитика']; current=None; category='';sub=''
for r in range(2,140):
 a,b,e,f=[v(s,c+str(r)) for c in 'ABEF']
 if a and not b and not any(ch.isdigit() for ch in str(a)):category=a;current=None
 if b:
  current={'id':'a'+str(r),'name':b,'description':v(s,'C'+str(r)) or '', 'unit':v(s,'D'+str(r)) or '', 'category':category,'levels':[],'row':r};kb['analytics'].append(current);sub=''
 if current and isinstance(f,(int,float)) and 'f' not in s.get('F'+str(r),{}):current['levels'].append({'label':(sub+' · ' if sub else '')+(str(e) if e else 'Базовая'),'hours':f,'row':r})
 elif e:sub=str(e)
s=i['Оценка_ DevOps'];category=''
for r in range(4,27):
 a,b,h=[v(s,c+str(r)) for c in ['A','B','D']]
 if a and b is None:category=a
 if isinstance(b,(int,float)):kb['devops'].append({'id':'d'+str(r),'name':category+' · '+a,'single':b,'ha':h,'row':r,'description':v(s,'F'+str(r)) or ''})
for key,sheet,end,skip in [('testing','Оценка_НТ',11,[2]),('documentation','Оценка_Документирование',16,[2,5,8,13])]:
 s=i[sheet]
 for r in range(2,end):
  if r not in skip and v(s,'A'+str(r)):kb[key].append({'id':key+str(r),'name':v(s,'A'+str(r)),'description':v(s,'C'+str(r)) or '', 'row':r})
s=d['Экспертная оценка проекта ']
kb['development']=[v(s,'A'+str(r)) for r in range(2,68) if v(s,'A'+str(r)) and not str(v(s,'A'+str(r))).startswith('Этап')]
kb['warnings']=['В исходном своде внедрения есть #REF!, #N/A и деление на 1,2. Свод прототипа использует финансовый блок экспертной оценки и НДС 22%.','DevOps: выбирается один вариант инфраструктуры согласно примечанию шаблона; исходный пример суммирует оба.','Разработка: P68 исходного файла суммирует P6:P67, пропуская предпроект. В прототипе включены все работы.','Кэш кредитной таблицы местами рассчитан по 20%, при входной ставке 19%. Пересчитывается по выбранной ставке.','Ставка DevOps 3497 руб./ч сохранена из C28 шаблона внедрения, хотя ссылка ведёт на роль НТ. Проверьте ставку перед коммерческим использованием.','Лицензии добавляются к цене отдельно, без НДС и без наценки; это не затраты на труд.']
(p/'knowledge.json').write_text(json.dumps(kb,ensure_ascii=False,indent=2));print({k:len(v) for k,v in kb.items() if isinstance(v,list)})
