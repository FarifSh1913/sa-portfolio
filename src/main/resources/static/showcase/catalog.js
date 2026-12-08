const root=document.getElementById('showcase-root');
const $=id=>document.getElementById(id),api=root.dataset.api,home=root.dataset.home,context=home.replace(/\/$/,''),industryId=root.dataset.industryId||'';
const allowed=new Set(root.dataset.routes.split(',')),pageKey=industryId?'industry:'+industryId:'root';
const storageKey='integra.catalog.state:'+home,lastKey='integra.catalog.last:'+home;
const defaults=()=>({q:'',industryIds:[],hasCases:'',sort:'name,asc',scroll:0});
let saved={};try{saved=JSON.parse(sessionStorage.getItem(storageKey)||'{}')||{};}catch(_){}
function normalize(input){const result=defaults();if(!input||typeof input!=='object')return result;result.q=typeof input.q==='string'?input.q.slice(0,1000):'';result.industryIds=Array.isArray(input.industryIds)?input.industryIds.filter(x=>/^\d{1,16}$/.test(String(x))).map(String).slice(0,100):[];result.hasCases=['true','false'].includes(input.hasCases)?input.hasCases:'';result.sort=input.sort==='name,desc'?'name,desc':'name,asc';result.scroll=Number.isFinite(input.scroll)?Math.max(0,input.scroll):0;return result;}
const old=saved[pageKey]||{},states={cases:normalize(old.cases),industries:normalize(old.industries)};
const requestedTab=new URLSearchParams(location.search).get('tab');
let tab=industryId?'cases':(['cases','industries'].includes(requestedTab)?requestedTab:old.tab==='industries'?'industries':'cases');
let version=0,controller,timer,filterVersion=0,restoreScroll=states[tab].scroll,scrollTimer;
const current=()=>states[tab];
const elem=(tag,text,cls)=>{const e=document.createElement(tag);if(text!==undefined)e.textContent=text;if(cls)e.className=cls;return e;};
function save(){try{saved[pageKey]={tab,...states};sessionStorage.setItem(storageKey,JSON.stringify(saved));sessionStorage.setItem(lastKey,JSON.stringify({url:location.pathname+location.search}));}catch(_){} }
function saveScroll(){current().scroll=window.scrollY;save();}
window.addEventListener('scroll',()=>{clearTimeout(scrollTimer);scrollTimer=setTimeout(saveScroll,100);},{passive:true});
window.addEventListener('pagehide',saveScroll);
root.addEventListener('click',event=>{if(event.target.closest('a'))saveScroll();});
async function request(path,signal){const response=await fetch(api+path,{signal,cache:'no-store',credentials:'same-origin'});if(!response.ok){let error={};try{error=await response.json();}catch(_){}throw new Error(error.message||'Не удалось загрузить каталог. Попробуйте ещё раз.');}return response.json();}
function error(message,retry){const box=elem('section',undefined,'showcase-empty');box.append(elem('h2','Пока не удалось загрузить данные'),elem('p','Попробуйте ещё раз немного позже.'));const button=elem('button','Повторить запрос','showcase-primary');button.type='button';button.addEventListener('click',retry);box.append(button);return box;}
function controls(){
 const state=current();$('showcase-search').value=state.q;
 $('showcase-search').placeholder=industryId?'Поиск кейсов в выбранной сфере...':tab==='cases'?'Поиск по названию или описанию кейса...':'Поиск по сферам деятельности...';
 for(const b of $('showcase-tabs').children){b.setAttribute('aria-selected',String(b.dataset.tab===tab));b.tabIndex=b.dataset.tab===tab?0:-1;}
 $('showcase-panel').setAttribute('aria-labelledby',industryId?'showcase-title':'showcase-tab-'+tab);
 const count=(tab==='cases'?state.industryIds.length:state.hasCases?1:0)+(state.sort==='name,desc'?1:0);
 $('showcase-filter-count').textContent=count;$('showcase-filter-count').hidden=count===0;
 $('showcase-reset').hidden=!count&&!state.q;
}
function parameters(){const state=current(),p=new URLSearchParams({sort:state.sort});if(state.q.trim())p.set('q',state.q.trim());if(tab==='cases'&&state.industryIds.length)p.set('industryIds',state.industryIds.join(','));if(tab==='industries'&&state.hasCases)p.set('hasCases',state.hasCases);return '?'+p;}
function card(item,isIndustry){
 if(!Number.isSafeInteger(item.id)||typeof item.name!=='string'||typeof item.description!=='string')throw new Error('Некорректные данные карточки.');
 if(!isIndustry&&!allowed.has(item.sectionPath))throw new Error('Интегра вернула недопустимый маршрут кейса.');
 const a=elem('a',undefined,'showcase-card');a.href=isIndustry?context+'/industries/'+item.id:context+item.sectionPath;
 if(isIndustry){if(typeof item.icon!=='string'||!/^bi-[a-z0-9-]{1,80}$/.test(item.icon))throw new Error('Некорректная иконка сферы деятельности.');const icon=elem('span',undefined,'showcase-card-icon'),i=elem('i',undefined,'bi '+item.icon);icon.setAttribute('aria-hidden','true');icon.append(i);a.append(icon);}
 else {const space=elem('div',undefined,'showcase-case-space');space.setAttribute('aria-hidden','true');a.append(space);}
 a.append(elem('h2',item.name),elem('p',item.description));return a;
}
async function load(){
 clearTimeout(timer);controller?.abort();controller=new AbortController();const seq=++version;
 $('showcase-grid').replaceChildren();$('showcase-grid').setAttribute('aria-busy','true');$('showcase-status').textContent='Загрузка…';$('showcase-count').textContent='';
 for(let i=0;i<6;i++){const skeleton=elem('div',undefined,'showcase-skeleton');skeleton.setAttribute('aria-hidden','true');$('showcase-grid').append(skeleton);}
 const path=industryId?'/industries/'+industryId:tab==='cases'?'/cases':'/industries';
 try{
  const data=await request(path+parameters(),controller.signal);if(seq!==version)return;
  const items=industryId?data.cases:data;if(!Array.isArray(items))throw new Error('Интегра вернула некорректный список.');
  if(industryId){if(!data.industry||String(data.industry.id)!==industryId)throw new Error('Интегра вернула другую сферу деятельности.');$('showcase-title').textContent=data.industry.name;$('showcase-description').textContent=data.industry.description;document.title=data.industry.name+' — Интегра';}
  const fragment=document.createDocumentFragment();for(const item of items)fragment.append(card(item,tab==='industries'));
  $('showcase-grid').replaceChildren(fragment);$('showcase-status').replaceChildren();$('showcase-count').textContent='Найдено: '+items.length;
  if(!items.length){const box=elem('section',undefined,'showcase-empty');box.append(elem('h2','Ничего не найдено'),elem('p','Измените поисковый запрос или сбросьте фильтры.'));$('showcase-status').append(box);}
  if(restoreScroll!==null){const y=restoreScroll;restoreScroll=null;requestAnimationFrame(()=>window.scrollTo(0,y));}
 }catch(e){if(e.name==='AbortError'||seq!==version)return;$('showcase-grid').replaceChildren();$('showcase-status').replaceChildren(error(e instanceof TypeError?'Нет связи с Интегрой. Проверьте подключение.':e.message,load));}
 finally{if(seq===version)$('showcase-grid').setAttribute('aria-busy','false');}
}
function changed(){restoreScroll=null;current().scroll=0;controls();save();load();}
$('showcase-search').addEventListener('input',event=>{current().q=event.target.value;current().scroll=0;restoreScroll=null;controller?.abort();version++;controls();save();clearTimeout(timer);timer=setTimeout(load,350);});
function switchTab(next){if(tab===next)return;saveScroll();tab=next;restoreScroll=current().scroll;history.replaceState(null,'',home+'?tab='+tab);controls();save();load();}
for(const b of $('showcase-tabs').children)b.addEventListener('click',()=>switchTab(b.dataset.tab));
$('showcase-tabs').addEventListener('keydown',event=>{if(!['ArrowLeft','ArrowRight','Home','End'].includes(event.key))return;event.preventDefault();const next=event.key==='Home'?'cases':event.key==='End'?'industries':tab==='cases'?'industries':'cases';switchTab(next);$('showcase-tab-'+next).focus();});
function reset(){const scroll=0;states[tab]={...defaults(),scroll};changed();}
$('showcase-reset').addEventListener('click',reset);
$('showcase-close').addEventListener('click',()=>$('showcase-dialog').close());
$('showcase-dialog').addEventListener('close',()=>filterVersion++);
async function options(selected,seq){const container=$('showcase-industry-options');container.replaceChildren(elem('p','Загрузка сфер…'));
 try{const rows=await request('/industries?sort=name,asc');if(seq!==filterVersion)return;if(!Array.isArray(rows))throw new Error('Некорректный список сфер.');container.replaceChildren();
  for(const item of rows){if(String(item.id)===industryId)continue;const label=elem('label',undefined,'showcase-checkbox'),input=elem('input');input.type='checkbox';input.name='industryIds';input.value=item.id;input.checked=selected.has(String(item.id));label.append(input,elem('span',item.name));container.append(label);}
  if(!container.children.length)container.append(elem('p','Других сфер пока нет.'));
  $('showcase-filters').querySelector('[type=submit]').disabled=false;
 }catch(e){if(seq!==filterVersion)return;container.replaceChildren(error(e.message,()=>options(selected,seq)));}
}
$('showcase-filter').addEventListener('click',()=>{
 const seq=++filterVersion,state=current(),form=$('showcase-filters');form.elements.sort.value=state.sort;form.elements.hasCases.value=state.hasCases;
 $('showcase-has-cases').hidden=tab!=='industries';$('showcase-industry-filter').hidden=tab==='industries';
 $('showcase-industry-hint').textContent=industryId?'Текущая сфера сохраняется. Дополнительные сферы объединяются условием «или».':'Можно выбрать несколько сфер.';
 form.querySelector('[type=submit]').disabled=tab==='cases';$('showcase-dialog').showModal();if(tab==='cases')options(new Set(state.industryIds),seq);
});
$('showcase-filters').addEventListener('submit',event=>{event.preventDefault();const data=new FormData(event.target);current().sort=data.get('sort');current().hasCases=tab==='industries'?data.get('hasCases'):'';current().industryIds=tab==='cases'?data.getAll('industryIds'):[];$('showcase-dialog').close();changed();});
$('showcase-dialog-reset').addEventListener('click',()=>{$('showcase-dialog').close();reset();});
if(industryId){$('showcase-tabs').hidden=true;$('showcase-back').hidden=false;$('showcase-title').textContent='Сфера деятельности';$('showcase-description').textContent='Кейсы выбранной сферы деятельности';}

controls();save();load();
