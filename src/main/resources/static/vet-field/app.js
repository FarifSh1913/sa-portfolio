import {api,query,id,entity,pageData,documentView,uid} from './api.js';
import {Draft} from './draft.js';
import {$,root,base,screen,el,text,button,link,heading,errorBox,notice,empty,summary,modal,inputField,selectField,pager,chooser,table,busyAction} from './ui.js';
import {schemas,titles,columns} from './schema.js';
let context=null,draft=null,currentWizard=null,registryRefresh=null;
const route=location.pathname.slice(base.length)||'/',params=new URLSearchParams(location.search);
const can=permission=>context?.permissions?.includes(permission)===true;
const feature=key=>context?.capabilities?.[key]===true;
const required=(resource,key)=>resource==='animals'&&key==='speciesId'||context?.validation?.[resource]?.required?.includes(key)===true;
const closeModal=()=>$('#vet-field-dialog').close();
$('#vet-field-dialog-close').addEventListener('click',closeModal);
const modes=['','vet-field-compact','vet-field-hidden'];let mode=route==='/'?0:route==='/acts/new'?2:1;
function setMode(){root.classList.remove(...modes.filter(Boolean));if(modes[mode])root.classList.add(modes[mode]);$('#vet-field-menu').setAttribute('aria-expanded',String(mode===0));}setMode();
$('#vet-field-menu').addEventListener('click',()=>{mode=(mode+1)%3;setMode();});
for(const a of root.querySelectorAll('nav a'))if(a.pathname===base+(route==='/'?'':route.startsWith('/acts')?'/acts':route))a.setAttribute('aria-current','page');
window.addEventListener('beforeunload',event=>{if(draft?.dirty||draft?.flight||draft?.finalizing){event.preventDefault();event.returnValue='';}});
root.addEventListener('click',async event=>{
 const a=event.target.closest('a');if(!a||a.target==='_blank'||a.hasAttribute('download')||event.ctrlKey||event.metaKey||event.shiftKey||!draft||draft.finished)return;
 event.preventDefault();if(draft.finalizing){notice(new Error('Дождитесь подтверждения создания акта.'));return;}try{await draft.flush();location.assign(a.href);}catch(e){notice(new Error('Переход отменён: черновик не сохранён. '+e.message));}
});
function actLink(record){return link(record.number||'Продолжить черновик',record.status==='DRAFT'?'/acts/new?draft='+id(record.id):'/acts/'+id(record.id));}
async function showDocument(path,title){const doc=await documentView(path,title),body=modal(title),a=el('a','Открыть PDF для просмотра и печати','button');a.href=doc.url;a.target='_blank';a.rel='noopener';body.append(el('p','Используйте кнопку печати в просмотрщике PDF.','muted'),a);const frame=el('iframe',undefined,'document');frame.title=title;frame.src=doc.url;body.append(frame);$('#vet-field-dialog').addEventListener('close',()=>URL.revokeObjectURL(doc.url),{once:true});}
async function sendEmail(record){
 const body=modal('Отправить акт владельцу'),email=record.ownerEmail||record.owner?.email;
 if(!email){body.append(empty('У владельца не указан e-mail. Добавьте его в карточке владельца.'));return;}
 body.append(el('p','Получатель: '+email));const state=el('div'),send=button('Отправить',null, 'primary');
 send.addEventListener('click',async()=>{if(send.disabled)return;send.disabled=true;state.replaceChildren();try{const response=await api('/acts/'+id(record.id)+'/email',{method:'POST',body:{}});if(!response?.deliveryId||!['SENT','QUEUED'].includes(response.status))throw new Error('Интегра не подтвердила отправку.');state.append(el('p',response.status==='SENT'?'Письмо отправлено.':'Интегра приняла письмо в очередь отправки.','success'));}catch(e){state.append(errorBox(e));send.disabled=false;}});body.append(send,state);
}
function documentActions(record){const bar=el('div',undefined,'actions');if(feature('print')&&record.permissions?.print)bar.append(busyAction(button('Распечатать акт'),()=>showDocument('/acts/'+id(record.id)+'/print','Акт '+text(record.number))));if(feature('email')&&record.permissions?.email)bar.append(button('Отправить на e-mail владельца',()=>sendEmail(record)));return bar;}
async function home(){
 screen.replaceChildren(heading('Полевой ветеринар','Вакцинация и документы — прямо на выезде'));
 const hero=el('section',undefined,'card'),copy=el('div');hero.classList.add('vet-field-hero');copy.append(el('h2','Оформить вакцинацию'),el('p','Выберите животное и владельца, внесите сведения и создайте акт.'));hero.append(copy,link('＋ Создать акт','/acts/new','button'));hero.lastChild.classList.add('vet-field-primary');screen.append(hero);
 const quick=el('div',undefined,'quick');for(const [path,label,icon]of [['animals','Животные','♧'],['owners','Владельцы','♙'],['acts','Акты','▤'],['vaccination','Вакцинация','✚']]){const a=link(undefined, '/'+path);a.append(el('span',icon),el('b',label));quick.append(a);}screen.append(quick);
 const content=el('div',undefined,'grid');screen.append(content);
 try{const data=await api('/home');const acts=el('section',undefined,'card');acts.append(el('h2','Последние оформленные акты'));if(!data.recentActs?.length)acts.append(empty());for(const act of data.recentActs||[]) {const row=el('div',undefined,'result');row.append(el('div',(act.number||'Без номера')+' · '+text(act.animalName)),actLink(act));acts.append(row);}const animals=el('section',undefined,'card');animals.append(el('h2','Недавно открытые животные'));if(!data.recentAnimals?.length)animals.append(empty('Открытые животные появятся здесь.'));for(const animal of data.recentAnimals||[])animals.append(button(animal.name||animal.identifier||animal.id,()=>openEntity('animals',animal.id)));const drafts=el('section',undefined,'card');drafts.append(el('h2','Черновики'),el('p',String(data.draftCount??0)+' незавершённых актов'));if(data.resumeDraft)drafts.append(actLink({...data.resumeDraft,status:'DRAFT'}));else drafts.append(link('Открыть реестр','/acts?status=DRAFT'));content.append(acts,animals,drafts);}catch(e){content.append(errorBox(e));}
}
function buildForm(resource,data={},onChange=()=>{}){
 const form=el('form',undefined,'form'),values={},controls={};
 for(const [key,label,type='text',source]of schemas[resource]){
  const mandatory=required(resource,key),title=label+(mandatory?' *':'');let field;
  if(type==='lookup'||type==='entity'){
   const selected=data[key]?{id:data[key],name:data[key.endsWith('Id')?key.replace(/Id$/,'Name'):key+'Name']||data[key]}:null;
   field=chooser(title,type==='lookup'?'/lookups':'/'+source,item=>{values[key]=item?.id||null;onChange(key,values[key],item);},{selected,required:mandatory,params:type==='lookup'?{type:source,...(source==='breeds'&&data.speciesId?{speciesId:data.speciesId}:{})}:{}});
   values[key]=data[key]??null;
  }else if(type==='select'){field=selectField(title,source,data[key]??source[0][0]);values[key]=field.input.value;field.input.required=mandatory;field.input.addEventListener('change',()=>{values[key]=field.input.value;onChange(key,values[key]);});}
  else {field=inputField(title,type,data[key]);values[key]=data[key]??'';field.input.required=mandatory;if(type==='number')field.input.step='any';field.input.addEventListener('input',()=>{values[key]=field.input.value;onChange(key,values[key]);});}
  field.input.name=key;if(type==='textarea')field.wrap.classList.add('vet-field-wide');controls[key]=field;form.append(field.wrap);
 }
 return {form,controls,values,read(){return structuredClone(values);},fill(patch){for(const [key,v]of Object.entries(patch)){if(!(key in controls))continue;values[key]=v;if(controls[key].set)controls[key].set(v?{id:v,name:patch[key.endsWith('Id')?key.replace(/Id$/,'Name'):key+'Name']||v}:null);else controls[key].input.value=v??'';onChange(key,v);}}};
}
function passportPanel(editor,existing,scan=false){
 const panel=el('div',undefined,'card'),choice=selectField('Паспорт',[['NO','Нет паспорта'],['YES','Есть паспорт']],scan||existing?.passportNumber?'YES':'NO');panel.append(choice.wrap);
 const area=el('div'),file=inputField('Сфотографировать страницу паспорта','file'),state=el('div');file.input.accept='image/jpeg,image/png';file.input.setAttribute('capture','environment');const recognize=button('Распознать страницу');area.append(el('p','Сфотографируйте физический паспорт. Проверьте распознанные данные перед сохранением.','muted'),file.wrap,recognize,state);panel.append(area);
 const update=()=>{area.hidden=choice.input.value!=='YES';editor.controls.passportNumber.wrap.hidden=choice.input.value!=='YES';if(choice.input.value==='NO'){editor.fill({passportNumber:''});editor.controls.passportNumber.input.required=false;}else editor.controls.passportNumber.input.required=required('animals','passportNumber');};choice.input.addEventListener('change',update);update();
 if(!feature('passportOcr')){recognize.disabled=true;file.input.disabled=true;state.append(empty('Функция недоступна: API распознавания паспорта не подключён.'));}
 recognize.addEventListener('click',async()=>{const image=file.input.files[0];if(!image){state.replaceChildren(errorBox(new Error('Выберите фотографию.')));return;}if(image.size>10*1024*1024||!['image/jpeg','image/png'].includes(image.type)){state.replaceChildren(errorBox(new Error('Нужен JPEG или PNG до 10 МБ.')));return;}
  recognize.disabled=true;state.replaceChildren(el('p','Распознавание…'));try{const form=new FormData();form.append('file',image);const result=await api('/passport/recognize',{method:'POST',body:form});if(!result?.fields)throw new Error('Интегра не вернула распознанные поля.');const preview=summary(schemas.animals.map(([key,label])=>[key,label]),result.fields);state.replaceChildren(el('p','Проверьте распознанные сведения. Они будут перенесены в форму только после подтверждения.'),preview,button('Подтвердить и заполнить поля',()=>{editor.fill(result.fields);state.replaceChildren(el('p','Поля заполнены. Проверьте и сохраните животное.','success'));}));}catch(e){state.replaceChildren(errorBox(e));}finally{recognize.disabled=!feature('passportOcr');}});
 return panel;
}
async function editEntity(resource,record={},onSaved,scan=false){
 const editing=!!record.id,body=modal((editing?'Редактирование: ':'Добавить: ')+titles[resource]),editor=buildForm(resource,record),state=el('div'),actions=el('div',undefined,'actions'),save=button('Сохранить',null,'primary');
 if(resource==='animals')body.append(passportPanel(editor,record,scan));body.append(editor.form,state);actions.append(save,button('Отмена',closeModal));body.append(actions);
 let duplicateSignature=null,saveSignature=null,saveKey=null;
 save.addEventListener('click',async()=>{if(save.disabled||!editor.form.reportValidity())return;save.disabled=true;state.replaceChildren();try{
  const payload=editor.read();const signature=JSON.stringify(payload);if(signature!==saveSignature){saveSignature=signature;saveKey=uid();}
  if(resource==='owners'){
   const signature=JSON.stringify(payload);
   if(duplicateSignature!==signature){const duplicates=pageData(await api('/owners/duplicates'+query({name:payload.name,phone:payload.phone,email:payload.email,excludeId:record.id})));if(duplicates.items.length){state.append(el('p','Найдены возможные дубли. Проверьте существующих владельцев.'));
    for(const candidate of duplicates.items){const row=el('div',undefined,'result');row.append(el('span',candidate.name+' · '+text(candidate.phone)),button('Использовать владельца',()=>{closeModal();onSaved?.(candidate);}));state.append(row);}
    state.append(button('Проверено: это другой владелец',()=>{duplicateSignature=signature;state.replaceChildren(el('p','Повторно нажмите «Сохранить», чтобы создать отдельную запись.'));}));return;}}
  }
  const result=entity(await api('/'+resource+(editing?'/'+id(record.id):''),{method:editing?'PUT':'POST',body:payload,version:record.version,key:saveKey}));closeModal();if(onSaved)await onSaved(result);registryRefresh?.();
 }catch(e){state.replaceChildren(errorBox(e));}finally{save.disabled=false;}});
 editor.form.addEventListener('submit',event=>{event.preventDefault();save.click();});
}
async function deleteEntity(resource,record,onDeleted){
 const body=modal('Удалить запись?');body.append(el('p','Интегра проверит права и связанные документы. Удаление будет выполнено только при отсутствии запрета.'));const state=el('div'),remove=button('Удалить',null,'danger');body.append(remove,button('Отмена',closeModal),state);
 remove.addEventListener('click',async()=>{remove.disabled=true;try{await api('/'+resource+'/'+id(record.id),{method:'DELETE',version:record.version});closeModal();onDeleted?.();registryRefresh?.();}catch(e){state.replaceChildren(errorBox(e));remove.disabled=false;}});
}
async function openEntity(resource,recordId){
 const body=modal(titles[resource]);body.append(el('p','Загрузка…'));
 try{const record=entity(await api('/'+resource+'/'+id(recordId)));if(!$('#vet-field-dialog').open)return;body.replaceChildren();body.append(summary(schemas[resource].map(([key,label])=>[key.endsWith('Id')?key.replace(/Id$/,'Name'):key,label]),record));
  if(resource==='animals'){
   body.append(el('h3','Владелец'),el('p',record.ownerName||'Владелец не указан'));
   if(record.ownerId)body.append(button('Карточка владельца',()=>openEntity('owners',record.ownerId)));
   if(feature('recentAnimals'))api('/animals/'+id(recordId)+'/viewed',{method:'POST',body:{}}).catch(()=>{});
  }
  if(record.animals){body.append(el('h3','Связанные животные'));for(const animal of record.animals)body.append(button(animal.name||animal.identifier,()=>openEntity('animals',animal.id)));}
  if(resource==='animals'||resource==='owners'){body.append(el('h3','История вакцинаций и актов'));if(!record.acts?.length)body.append(empty('Связанных актов пока нет.'));for(const act of record.acts||[])body.append(actLink(act));}
  if(resource==='vaccines'){body.append(summary([['expiryDate','Срок годности'],['batch','Партия']],record));body.append(el('h3','Сертификаты / документы'));if(!record.certificates?.length)body.append(empty('Документы отсутствуют.'));for(const certificate of record.certificates||[])body.append(busyAction(button('Просмотреть сертификат · '+text(certificate.name)),()=>showDocument('/certificates/'+id(certificate.id)+'/content','Сертификат')));}
  const actions=el('div',undefined,'actions');if(record.permissions?.edit)actions.append(button('Редактировать',()=>editEntity(resource,record)));
  if(resource==='animals'&&record.permissions?.edit)actions.append(button('Сканировать паспорт',()=>editEntity(resource,record,null,true)));
  if(record.permissions?.delete)actions.append(button('Удалить',()=>deleteEntity(resource,record),'danger'));body.append(actions);
 }catch(e){body.replaceChildren(errorBox(e));}
}
function registry(resource,container=screen){
 const state={page:0,size:20,total:0,busy:false,q:params.get('q')||'',status:params.get('status')||''},outer=el('div'),head=heading(titles[resource],'Поиск и работа с реестром'),tools=el('div',undefined,'tools'),search=inputField('Поиск','search'),results=el('div'),pages=el('div');search.wrap.classList.add('vet-field-search');tools.append(search.wrap);
 if(resource==='acts'&&can('acts.create'))head.append(link('＋ Создать акт','/acts/new'));else if(resource!=='acts'&&can(resource+'.create'))head.append(button('＋ Добавить',()=>editEntity(resource,{},()=>load()),'primary'));
 const filters=resource==='animals'?[['speciesId','Вид','species'],['ownerId','Владелец','owners']]:resource==='owners'?[['type','Тип',[['','Все'],['PERSON','Физическое лицо'],['LEGAL_ENTITY','Юридическое лицо'],['FARM','Хозяйство']]],['region','Регион']]:resource==='acts'?[['dateFrom','Дата с','date'],['dateTo','Дата по','date'],['status','Статус',[['','Все'],['DRAFT','Черновик'],['NEW','Новый']]],['animalId','Животное','animals'],['ownerId','Владелец','owners']]:resource==='vaccines'?[['manufacturerId','Производитель','manufacturers'],['diseaseId','Заболевание','diseases']]:[['status','Статус']];
 let timer,controller,version=0;
 const changed=()=>{clearTimeout(timer);state.page=0;timer=setTimeout(load,350);};
 search.input.addEventListener('input',()=>{state.q=search.input.value;changed();});
 for(const [key,label,type]of filters){let field;if(['species','owners','animals','manufacturers','diseases'].includes(type)){field=chooser(label,type==='species'?'/lookups':'/'+type,item=>{state[key]=item?.id||'';changed();},{params:type==='species'?{type:'species'}:{}});}else{field=Array.isArray(type)?selectField(label,type,state[key]||''):inputField(label,type==='date'?'date':'search',state[key]||'');field.input.addEventListener('input',()=>{state[key]=field.input.value;changed();});}tools.append(field.wrap);}
 outer.append(head,tools,results,pages);container.append(outer);
 async function load(){const current=++version;controller?.abort();controller=new AbortController();state.busy=true;results.replaceChildren(el('p','Загрузка…'));pages.replaceChildren(pager(state,load));outer.setAttribute('aria-busy','true');
  try{const {busy,total,...filter}=state;const data=pageData(await api('/'+resource+query(filter),{signal:controller.signal}));if(current!==version)return;state.total=data.total;
   if(state.page>0&&state.page*state.size>=state.total){state.page=Math.max(0,Math.ceil(state.total/state.size)-1);return load();}
   results.replaceChildren(data.items.length?table(columns[resource],data.items,item=>resource==='acts'?location.assign(base+'/acts/'+id(item.id)):openEntity(resource,item.id)):empty('Записи не найдены. Измените условия поиска.'));
  }catch(e){if(e.name!=='AbortError'&&current===version)results.replaceChildren(errorBox(e),button('Повторить',load));}finally{if(current===version){state.busy=false;outer.setAttribute('aria-busy','false');pages.replaceChildren(pager(state,load));}}
 }
 registryRefresh=load;load();
}
async function vaccination(){screen.replaceChildren(heading('Вакцинация','Справочники препаратов, заболеваний и производителей'));const tabs=el('div',undefined,'tabs'),content=el('div');screen.append(tabs,content);for(const key of ['vaccines','diseases','manufacturers']){const tab=button(titles[key],()=>{for(const b of tabs.children)b.setAttribute('aria-selected','false');tab.setAttribute('aria-selected','true');content.replaceChildren();registry(key,content);});tab.setAttribute('role','tab');tab.setAttribute('aria-selected',String(key==='vaccines'));tabs.append(tab);}tabs.setAttribute('role','tablist');registry('vaccines',content);}
async function actPage(recordId){
 screen.replaceChildren(heading('Карточка акта'),el('p','Загрузка…'));
 try{const record=entity(await api('/acts/'+id(recordId)));screen.replaceChildren(heading(record.number?'Акт '+record.number:'Черновик акта'));const card=el('section',undefined,'card');card.append(el('span',record.status==='DRAFT'?'Черновик':record.status==='NEW'?'Новый':text(record.status),'badge'),summary([['animalName','Животное'],['ownerName','Владелец'],['diseaseName','Заболевание'],['vaccineName','Вакцина'],['vaccinationDate','Дата вакцинации']],record));
  if(record.data?.vaccination)card.append(summary(schemas.vaccination.map(([key,label])=>[key.endsWith('Id')?key.replace(/Id$/,'Name'):key,label]),{...record.data.vaccination,...record.vaccination}));
  if(record.status==='DRAFT'&&record.permissions?.edit)card.append(link('Продолжить черновик','/acts/new?draft='+id(record.id)));
  else if(record.permissions?.edit)card.append(button('Редактировать сведения',()=>editAct(record)));
  if(record.permissions?.delete)card.append(button('Удалить',()=>deleteEntity('acts',record,()=>location.assign(base+'/acts')),'danger'));card.append(documentActions(record));screen.append(card,link('← Все акты','/acts'));
 }catch(e){screen.append(errorBox(e),button('Повторить',()=>actPage(recordId)));}
}
async function editAct(record){const body=modal('Редактирование акта'),editor=buildForm('vaccination',record.data?.vaccination||record.vaccination||{}),state=el('div'),save=button('Сохранить изменения',null,'primary');body.append(editor.form,state,save);save.addEventListener('click',async()=>{if(save.disabled||!editor.form.reportValidity())return;save.disabled=true;try{entity(await api('/acts/'+id(record.id),{method:'PUT',body:{data:{...record.data,vaccination:editor.read()}},version:record.version}));closeModal();actPage(record.id);}catch(e){state.replaceChildren(errorBox(e));}finally{save.disabled=false;}});}
async function wizard(){
 screen.replaceChildren();const wrapper=el('div',undefined,'wizard'),head=heading('Новый акт вакцинации','Четыре шага — без бумажного дублирования'),saveState=el('p','Данные ещё не введены','save'),steps=el('div',undefined,'steps'),content=el('section',undefined,'card'),actions=el('div',undefined,'actions'),previous=button('← Назад'),next=button('Продолжить →',null,'primary'),save=button('Сохранить черновик'),exit=link('На главную','');saveState.setAttribute('role','status');saveState.setAttribute('aria-live','polite');wrapper.append(head,steps,saveState,content,actions);screen.append(wrapper);actions.append(previous,next,save,exit);
 draft=new Draft((message,error)=>{saveState.textContent=message;saveState.className=error?'vet-field-error':'vet-field-save';},record=>{history.replaceState(null,'',base+'/acts/new?draft='+id(record.id));});
 let step=0,animal=null,owner=null,vaccine=null,editor=null,stepForms=[];
 if(params.get('draft')){try{const record=entity(await api('/acts/'+id(params.get('draft'))));if(!record.permissions?.edit)throw new Error('Нет прав на изменение черновика.');draft.restore(record);if(draft.data.animalId)animal=entity(await api('/animals/'+id(draft.data.animalId)));if(draft.data.ownerId)owner=entity(await api('/owners/'+id(draft.data.ownerId)));}catch(e){content.replaceChildren(errorBox(e));actions.hidden=true;return;}}
 const selectedAnimal=el('div'),selectedOwner=el('div'),animalPanel=el('div'),ownerPanel=el('div'),vaccinationPanel=el('div'),confirmation=el('div');
 function selected(target,record,label){target.replaceChildren(record?summary([['name',label],['identifier','Идентификатор'],['phone','Телефон']],record):empty('Запись не выбрана.'));}
 function chooseAnimal(record){animal=record;draft.data.animalId=record?.id||null;selected(selectedAnimal,record,'Животное');draft.change();}
 function chooseOwner(record){owner=record;draft.data.ownerId=record?.id||null;selected(selectedOwner,record,'Владелец');draft.change();}
 const animalSearch=chooser('Поиск по идентификатору, кличке, виду или владельцу','/animals',chooseAnimal,{selected:animal,required:true}),ownerSearch=chooser('Поиск владельца','/owners',chooseOwner,{selected:owner,required:true});
 animalPanel.append(el('h2','1. Выберите животное'),animalSearch.wrap,selectedAnimal);ownerPanel.append(el('h2','2. Выберите владельца'),ownerSearch.wrap,selectedOwner);
 if(can('animals.create'))animalPanel.append(button('＋ Добавить животное',()=>editEntity('animals',{},record=>{chooseAnimal(record);animalSearch.set(record);})));
 if(can('owners.create'))ownerPanel.append(button('＋ Добавить владельца',()=>editEntity('owners',{},record=>{chooseOwner(record);ownerSearch.set(record);})));
 selected(selectedAnimal,animal,'Животное');selected(selectedOwner,owner,'Владелец');
 const now=new Date(),localDate=new Date(now.getTime()-now.getTimezoneOffset()*60000).toISOString();
 if(!draft.id)draft.data.vaccination={date:localDate.slice(0,10),time:localDate.slice(11,16),specialistId:context?.user?.specialistId||null,specialistName:context?.user?.name||'',departmentId:context?.user?.departmentId||null,departmentName:context?.user?.departmentName||''};
 const vaccineInfo=el('div');let vaccineSequence=0;
 async function showVaccine(recordId){const seq=++vaccineSequence;vaccineInfo.replaceChildren();if(!recordId){vaccine=null;return;}try{const record=entity(await api('/vaccines/'+id(recordId)));if(seq!==vaccineSequence)return;vaccine=record;vaccineInfo.append(summary([['manufacturerName','Производитель'],['expiryDate','Срок годности'],['batch','Серия / партия']],record));for(const certificate of record.certificates||[])vaccineInfo.append(busyAction(button('Просмотреть сертификат · '+text(certificate.name)),()=>showDocument('/certificates/'+id(certificate.id)+'/content','Сертификат')));}catch(e){if(seq===vaccineSequence)vaccineInfo.append(errorBox(e));}}
 editor=buildForm('vaccination',draft.data.vaccination,(key,value,item)=>{draft.data.vaccination[key]=value;if(item)draft.data.vaccination[key.endsWith('Id')?key.replace(/Id$/,'Name'):key+'Name']=item.name;if(key==='vaccineId')showVaccine(value);draft.change();});
 vaccinationPanel.append(el('h2','3. Сведения о вакцинации'),el('p','Вид мероприятия: вакцинация','muted'),editor.form,vaccineInfo);
 const geoState=el('p',draft.data.vaccination.location?'Геолокация добавлена':'Геолокация не добавлена','muted'),geo=button('Добавить геолокацию');geo.addEventListener('click',()=>{if(!navigator.geolocation){geoState.textContent='Геолокация недоступна в этом браузере.';return;}geo.disabled=true;navigator.geolocation.getCurrentPosition(position=>{draft.data.vaccination.location={latitude:position.coords.latitude,longitude:position.coords.longitude,accuracy:position.coords.accuracy};geoState.textContent='Геолокация добавлена';geo.disabled=false;draft.change();},()=>{geoState.textContent='Местоположение не получено. Можно продолжить без него.';geo.disabled=false;},{timeout:10000,maximumAge:60000});});vaccinationPanel.append(geo,button('Убрать геолокацию',()=>{delete draft.data.vaccination.location;geoState.textContent='Геолокация не добавлена';draft.change();}),geoState);
 if(draft.data.vaccination.vaccineId)showVaccine(draft.data.vaccination.vaccineId);
 const panels=[animalPanel,ownerPanel,vaccinationPanel,confirmation];content.append(...panels);
 function review(){confirmation.replaceChildren(el('h2','4. Проверьте и создайте акт'),summary([['animal','Животное'],['owner','Владелец'],['disease','Заболевание'],['vaccine','Вакцина'],['batch','Серия'],['dose','Доза'],['date','Дата'],['time','Время'],['specialist','Специалист']],{animal:animal?.name||animal?.identifier,owner:owner?.name,disease:editor.controls.diseaseId.input.value,vaccine:editor.controls.vaccineId.input.value,batch:editor.values.batch,dose:[editor.values.dose,editor.controls.unit.input.value].filter(Boolean).join(' '),date:editor.values.date,time:editor.values.time,specialist:editor.controls.specialistId.input.value}));}
 function show(){panels.forEach((panel,i)=>panel.hidden=i!==step);steps.replaceChildren();['Животное','Владелец','Вакцинация','Подтверждение'].forEach((name,i)=>{const b=button((i+1)+'. '+name,()=>{if(i<step){step=i;show();}});b.disabled=i>step;if(i===step)b.setAttribute('aria-current','step');steps.append(b);});previous.hidden=step===0;next.textContent=step===3?'Создать акт':'Продолжить →';if(step===3)review();}
 previous.addEventListener('click',()=>{if(step>0){step--;show();}});
 save.addEventListener('click',async()=>{save.disabled=true;try{if(!draft.id&&!draft.dirty)draft.change();await draft.flush();}catch(e){notice(e);}finally{save.disabled=false;}});
 next.addEventListener('click',async()=>{if(next.disabled)return;next.disabled=true;content.inert=true;steps.inert=true;previous.disabled=true;save.disabled=true;try{
  if(step===0&&!animal){animalSearch.input.reportValidity();throw new Error('Выберите животное.');}
  if(step===1){if(!owner){ownerSearch.input.reportValidity();throw new Error('Выберите владельца.');}
   if(animal.ownerId!==owner.id){const linked=entity(await api('/animals/'+id(animal.id)+'/owner',{method:'PUT',body:{ownerId:owner.id},version:animal.version}));animal=linked;}
  }
  if(step===2&&!editor.form.reportValidity())return;
  if(step<3){await draft.flush();step++;show();}
  else {const record=await draft.finalize();if(!record)return;actions.hidden=true;steps.hidden=true;content.replaceChildren(el('h2','Акт создан'),el('p','Документ '+record.number+' · Новый','success'),link('Открыть акт','/acts/'+id(record.id)),documentActions(record),link('На главную',''));history.replaceState(null,'',base+'/acts/'+id(record.id));}
 }catch(e){notice(e);}finally{next.disabled=false;content.inert=false;steps.inert=false;previous.disabled=false;save.disabled=false;}});
 editor.form.addEventListener('submit',event=>{event.preventDefault();next.click();});show();currentWizard={draft};
}
async function start(){
 try{context=await api('/context');if(!context||!Array.isArray(context.permissions)||!context.validation)throw new Error('Интегра не вернула контекст прав и правил валидации.');$('#vet-field-user').textContent=context.user?.name||'Ветеринарный специалист';}
 catch(e){notice(e);context=null;}
 if(route==='/')await home();else if(route==='/acts/new'){if(context&&(params.get('draft')||can('acts.create')))await wizard();else screen.replaceChildren(heading('Создание акта'),empty('Функция недоступна: необходим контекст Интегры и право создания актов.'),link('На главную',''));}
 else if(route.startsWith('/acts/'))await actPage(decodeURIComponent(route.slice(6)));
 else if(route==='/vaccination')await vaccination();else if(['/animals','/owners','/acts'].includes(route)){screen.replaceChildren();registry(route.slice(1));}
 else screen.replaceChildren(empty('Страница не найдена.'));
 screen.setAttribute('aria-busy','false');
}
start().catch(e=>{screen.replaceChildren(errorBox(e));screen.setAttribute('aria-busy','false');});
