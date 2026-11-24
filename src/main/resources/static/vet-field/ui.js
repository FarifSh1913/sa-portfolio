import {api,query,pageData,id} from './api.js';
export const $=selector=>document.querySelector(selector);
export const root=$('#vet-field-root'),base=root.dataset.base,screen=$('#vet-field-screen');
export const text=v=>v===null||v===undefined||v===''?'—':typeof v==='boolean'?(v?'Да':'Нет'):String(v);
export function el(tag,content,cls){const e=document.createElement(tag);if(content!==undefined)e.textContent=text(content);if(cls)e.className='vet-field-'+cls;return e;}
export function button(label,action,cls){const e=el('button',label,cls);e.type='button';if(action)e.addEventListener('click',action);return e;}
export function link(label,path,cls='button'){const e=el('a',label,cls);e.href=base+path;return e;}
export function heading(title,subtitle){const wrap=el('div',undefined,'heading'),texts=el('div');texts.append(el('h1',title));if(subtitle)texts.append(el('p',subtitle,'muted'));wrap.append(texts);return wrap;}
export function errorBox(e){const box=el('div',e.message||String(e),'error');box.setAttribute('role','alert');for(const [key,message]of Object.entries(e.fields||{}))box.append(el('div',key+': '+(Array.isArray(message)?message.join(', '):message)));return box;}
export function notice(e,success=false){const target=$('#vet-field-notice');target.replaceChildren(success?el('p',e,'success'):errorBox(e));}
export function empty(message='Записей пока нет'){return el('p',message,'empty');}
export function summary(fields,data){const dl=el('dl',undefined,'summary');for(const [key,label]of fields){const wrap=el('div');wrap.append(el('dt',label),el('dd',text(data[key])));dl.append(wrap);}return dl;}
export function modal(title){$('#vet-field-dialog-title').textContent=title;const body=$('#vet-field-dialog-body');body.replaceChildren();if(!$('#vet-field-dialog').open)$('#vet-field-dialog').showModal();return body;}
export function busyAction(control,fn){control.addEventListener('click',async()=>{if(control.disabled)return;control.disabled=true;try{await fn();}catch(e){notice(e);}finally{control.disabled=false;}});return control;}
export function selectField(label,options,value=''){const wrap=el('label',label),input=el('select');for(const [v,name]of options){const option=el('option',name);option.value=v;input.append(option);}input.value=value;wrap.append(input);return {wrap,input};}
export function inputField(label,type='text',value=''){const wrap=el('label',label),input=el(type==='textarea'?'textarea':'input');if(type!=='textarea')input.type=type;input.value=value??'';wrap.append(input);return {wrap,input};}
export function pager(state,load){const bar=el('div',undefined,'pagination'),info=el('span'),prev=button('← Назад',()=>{state.page--;load();}),next=button('Далее →',()=>{state.page++;load();});info.textContent=state.total?`${state.page+1} / ${Math.ceil(state.total/state.size)} · Всего ${state.total}`:'Нет записей';prev.disabled=state.busy||state.page===0;next.disabled=state.busy||(state.page+1)*state.size>=state.total;bar.append(info,prev,next);return bar;}
export function chooser(label,path,onSelect,{selected,required=false,params={}}={}){
 const wrap=el('div'),field=inputField(label,'search',selected?.name||selected?.number||''),results=el('div'),status=el('p','Введите текст для поиска','muted');
 field.input.autocomplete='off';field.input.required=required;field.input.setAttribute('aria-label',label);results.setAttribute('aria-live','polite');
 let timer,controller,chosen=selected?.id||'',current=0;
 const valid=()=>field.input.setCustomValidity(required&&!chosen?'Выберите запись из результатов поиска.':'');valid();
 async function search(){const seq=++current;controller?.abort();controller=new AbortController();status.textContent='Поиск…';results.replaceChildren();
  try{const data=pageData(await api(path+query({...params,q:field.input.value,page:0,size:10}),{signal:controller.signal}));if(seq!==current)return;status.textContent=data.items.length?'Выберите запись':'Ничего не найдено';
   for(const item of data.items){const row=el('div',undefined,'result'),label=el('div',item.name||item.number||item.identifier||item.id);if(item.description||item.ownerName)label.append(el('small',item.description||item.ownerName));const choose=button('Выбрать',()=>{chosen=item.id;field.input.value=item.name||item.number||item.identifier||item.id;valid();results.replaceChildren();status.textContent='Выбрано: '+field.input.value;onSelect(item);});row.append(label,choose);results.append(row);}
  }catch(e){if(e.name!=='AbortError'&&seq===current){status.textContent='';results.replaceChildren(errorBox(e));}}
 }
 field.input.addEventListener('input',()=>{chosen='';valid();onSelect(null);clearTimeout(timer);timer=setTimeout(search,350);});field.input.addEventListener('focus',()=>{if(!results.children.length)search();});
 wrap.append(field.wrap,status,results);return {wrap,input:field.input,set(item){chosen=item?.id||'';field.input.value=item?.name||item?.number||'';valid();status.textContent=item?'Выбрано: '+field.input.value:'Введите текст для поиска';},get value(){return chosen;}};
}
export function table(columns,items,onOpen){const wrap=el('div',undefined,'scroll'),table=el('table'),head=el('thead'),tr=el('tr');for(const [,label]of columns){const th=el('th',label);th.scope='col';tr.append(th);}tr.append(el('th',''));head.append(tr);table.append(head);const body=el('tbody');for(const item of items){const row=el('tr');for(const [key]of columns){const cell=el('td',text(item[key]));if(key==='status'){cell.replaceChildren(el('span',item[key]==='DRAFT'?'Черновик':item[key]==='NEW'?'Новый':text(item[key]),'badge'));}row.append(cell);}const actions=el('td');actions.append(button('Открыть',()=>onOpen(item)));row.append(actions);body.append(row);}table.append(body);wrap.append(table);return wrap;}
