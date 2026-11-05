(() => {
'use strict';
const $ = id => document.getElementById('cp-' + id);
const value = v => v === null || v === undefined || v === '' ? '—' : String(v);
const date = v => {
    if (!v) return '—';
    const d = new Date(String(v).replace(' ', 'T').replace(/(\.\d{3})\d+/, '$1'));
    return Number.isNaN(d.getTime()) ? '—' : new Intl.DateTimeFormat('ru-RU', {dateStyle:'short', timeStyle:'short'}).format(d);
};
const labels = {name:'Наименование',article:'Артикул',code:'Код',unit:'Единица измерения',unitCode:'Код единицы',unitFullName:'Полное название единицы',countryName:'Страна происхождения',countryCode:'Код страны',countryIso2:'ISO Alpha-2',countryIso3:'ISO Alpha-3',sourceDataVersion:'Версия источника',version:'Версия',changedAt:'Дата изменения',syncedAt:'Дата синхронизации',amount:'Цена',currencyId:'Идентификатор валюты',priceTypeName:'Тип цены',priceTypeCode:'Код типа цены',vatIncluded:'НДС',documentNumber:'Документ',documentDate:'Дата документа',posted:'Проведение',responsibleName:'Ответственный',documentId:'Идентификатор документа',productId:'Идентификатор товара',priceTypeId:'Идентификатор типа цены',responsibleId:'Идентификатор ответственного',productName:'Товар'};
const technical = new Set(['version','changedAt','syncedAt','sourceDataVersion','documentId','productId','priceTypeId','responsibleId']);
const config = {
    products: {title:'Товары',placeholder:'Поиск по названию, артикулу или коду товара',search:['name','article','code'],columns:['name','article','code','unit','countryName','version','syncedAt'],card:'card',groups:[['Основные сведения',['name','article','code','unit','unitCode','unitFullName']],['Происхождение',['countryName','countryCode','countryIso2','countryIso3']],['Служебная информация',['sourceDataVersion','version','changedAt','syncedAt']]]},
    prices: {title:'Цены',placeholder:'Поиск по товару, типу цены или номеру документа',search:['productName','priceTypeName','documentNumber','priceTypeCode'],columns:['productName','priceTypeName','amount','documentNumber','documentDate','responsibleName','version'],card:'price-card',groups:[['Цена и тип',['amount','currencyId','priceTypeName','priceTypeCode','vatIncluded']],['Документ установки',['documentNumber','documentDate','posted']],['Ответственный',['responsibleName']],['Техническая информация',['documentId','productId','priceTypeId','responsibleId','sourceDataVersion','version','changedAt','syncedAt']]]}
};
const states = Object.fromEntries(Object.keys(config).map(k => [k,{items:[],query:'',draft:'',page:0,size:20,total:0,loading:false,loaded:false,error:'',request:0}]));
let active = 'products', cardToken = 0, selection = null, tipSequence = 0;
function el(tag, text, cls) { const n=document.createElement(tag); if(text!==undefined)n.textContent=text; if(cls)n.className=cls; return n; }
function productName(item) { return item.productName || states.products.items.find(p=>p.productId===item.productId)?.name || (item.productId ? String(item.productId).slice(0,8)+'…' : '—'); }
function format(key, v) {
    if(v===null || v===undefined)return '—';
    if(['changedAt','syncedAt','documentDate'].includes(key))return date(v);
    if(key==='posted')return v===true?'Проведён':v===false?'Не проведён':'—';
    if(key==='vatIncluded')return v===true?'Включён':v===false?'Не включён':'—';
    if(key==='amount')return new Intl.NumberFormat('ru-RU',{maximumFractionDigits:20}).format(v);
    return value(v);
}
async function api(path, history=false) {
    const controller=new AbortController(), timer=setTimeout(()=>controller.abort(),45000);
    try {
        const response=await fetch('/api/catalog/'+path,{signal:controller.signal,cache:'no-store',headers:{Accept:'application/json'}});
        if(!response.ok)throw Error(response.status===404?'Данные пока недоступны: метод Интегра не настроен.':response.status===403?'Нет доступа к данным каталога.':'Не удалось получить данные из Интегра. HTTP '+response.status+'.');
        let body; try { body=await response.json(); } catch { throw Error('Интегра вернула некорректный ответ.'); }
        const items=history?body?.items:body;
        if(!Array.isArray(items) || (history && items.length>2) || items.some(x=>!x || typeof x!=='object' || Array.isArray(x)))throw Error('Интегра вернула некорректный формат данных.');
        return items;
    } catch(e) {
        if(e.name==='AbortError'||e instanceof TypeError)throw Error('Интегра недоступна. Повторите загрузку.');
        throw e;
    } finally {clearTimeout(timer);}
}
function render() {
    const s=states[active], c=config[active];
    $('body').replaceChildren(); $('columns').replaceChildren();
    for(const key of c.columns){const th=el('th',labels[key]);th.scope='col';$('columns').append(th);}
    const actionHead=el('th','Действие');actionHead.scope='col';$('columns').append(actionHead);
    $('caption').textContent=c.title;
    $('panel').setAttribute('aria-busy',String(s.loading));$('retry').hidden=!s.error;
    const needle=s.query.toLocaleLowerCase('ru');
    const filtered=s.items.filter(item=>c.search.some(key=>String(key==='productName'?productName(item):item[key]??'').toLocaleLowerCase('ru').includes(needle)));
    s.total=filtered.length;
    const visible=filtered.slice(s.page*s.size,(s.page+1)*s.size);
    for(const item of visible){
        const row=el('tr');
        for(const key of c.columns){const td=el('td',key==='productName'?productName(item):format(key,item[key]));if(key==='productName')td.title=value(item.productId);if(key==='version'){td.replaceChildren(el('span',value(item[key]),'cp-badge'));}row.append(td);}
        const td=el('td'), button=el('button','Подробнее','cp-detail');button.type='button';button.addEventListener('click',()=>openCard(active,item));td.append(button);row.append(td);$('body').append(row);
    }
    $('state').textContent=s.loading?'Загрузка '+(active==='products'?'товаров':'цен')+'…':s.error||(!visible.length?(s.query?'Нет результатов поиска.':'Нет записей.'):'');
    $('count').textContent=s.loading||s.error?'':'Всего: '+s.items.length+' · Найдено: '+s.total;
    $('page').textContent='Страница '+(s.page+1)+' из '+Math.max(1,Math.ceil(s.total/s.size));
    $('prev').disabled=s.loading||!!s.error||s.page===0;
    $('next').disabled=s.loading||!!s.error||(s.page+1)*s.size>=s.total;
    $('size').disabled=s.loading||!!s.error;
}
async function load(kind) {
    const s=states[kind], token=++s.request;
    s.loading=true;s.error='';s.items=[];
    if(active===kind)render();
    try {const items=await api(kind);if(token!==s.request)return;s.items=items;s.loaded=true;s.page=0;}
    catch(e){if(token===s.request)s.error=e.message;}
    finally{if(token===s.request){s.loading=false;if(active===kind || kind==='products'&&active==='prices')render();}}
}
function activate(kind) {
    states[active].draft=$('query').value;active=kind;
    for(const key of Object.keys(config)){const tab=$(key+'-tab');tab.setAttribute('aria-selected',String(key===kind));tab.tabIndex=key===kind?0:-1;}
    $('panel').setAttribute('aria-labelledby','cp-'+kind+'-tab');
    $('query').placeholder=config[kind].placeholder;$('query').value=states[kind].draft;$('size').value=states[kind].size;
    render();if(!states[kind].loaded&&!states[kind].loading&&!states[kind].error)load(kind);
}
// Shared comparison: raw values, preserving the distinction between null and an empty string.
function historyIndicator(key, current, previous) {
    if(!previous || technical.has(key) || current[key]===previous[key])return null;
    const wrap=el('span',undefined,'cp-history'), button=el('button','↶','cp-history-icon'), tip=el('span',undefined,'cp-tooltip');
    button.type='button';button.setAttribute('aria-label','История: '+labels[key]);button.setAttribute('aria-expanded','false');
    tip.id='cp-tip-'+(++tipSequence);tip.setAttribute('role','tooltip');tip.hidden=true;button.setAttribute('aria-controls',tip.id);
    tip.append(el('strong','Предыдущее значение'),el('span',previous[key]===''?'Пустая строка':format(key,previous[key])),el('strong','Текущее значение'),el('span',current[key]===''?'Пустая строка':format(key,current[key])));
    const show=()=>{tip.hidden=false;button.setAttribute('aria-expanded','true');button.setAttribute('aria-describedby',tip.id);};
    const hide=()=>{tip.hidden=true;button.setAttribute('aria-expanded','false');button.removeAttribute('aria-describedby');};
    let pinned=false;
    wrap.addEventListener('mouseenter',show);wrap.addEventListener('mouseleave',()=>{if(!pinned)hide();});
    button.addEventListener('focus',show);button.addEventListener('blur',()=>{pinned=false;hide();});
    button.addEventListener('click',()=>{pinned=!pinned;pinned?show():hide();});
    button.addEventListener('keydown',e=>{if(e.key==='Escape'&&!tip.hidden){e.preventDefault();e.stopPropagation();pinned=false;hide();}});
    wrap.append(button,tip);return wrap;
}
function renderCard(kind, current, previous) {
    const c=config[kind], prefix=c.card, content=$(prefix+'-content');
    $(prefix+'-title').textContent=kind==='products'?value(current.name):productName(current);
    $(prefix+'-subtitle').textContent=kind==='products'?'Артикул: '+value(current.article)+' · Код: '+value(current.code):value(current.priceTypeName)+' · Документ: '+value(current.documentNumber);
    content.append(el('span','Версия '+value(current.version),'cp-badge'));
    if(!previous)content.append(el('p','Предыдущая версия отсутствует.','cp-card-note'));
    for(const [title,keys] of c.groups){
        const group=el('section',undefined,'cp-card-group');group.append(el('h3',title));const dl=el('dl');
        for(const key of keys){if(key==='syncedAt'&&current[key]==null)continue;
            const row=el('div',undefined,'cp-field'),dd=el('dd');dd.append(el('span',format(key,current[key])));
            const indicator=historyIndicator(key,current,previous);if(indicator)dd.append(indicator);
            row.append(el('dt',labels[key]),dd);dl.append(row);
        }group.append(dl);content.append(group);
    }
}
async function openCard(kind,item) {
    const prefix=config[kind].card, token=++cardToken;selection={kind,item};
    $(prefix+'-content').replaceChildren();$(prefix+'-title').textContent=kind==='products'?value(item.name):productName(item);$(prefix+'-subtitle').textContent='';
    $(prefix+'-state').textContent='Загрузка карточки…';$(prefix+'-retry').hidden=true;
    if(!$(prefix).open)$(prefix).showModal();
    try{
        const path=kind+'/'+encodeURIComponent(item.productId)+(kind==='prices'?'/'+encodeURIComponent(item.priceTypeId):'')+'/versions';
        const items=await api(path,true);if(token!==cardToken)return;
        if(!items.length){$(prefix+'-state').textContent='Запись не найдена.';return;}
        renderCard(kind,items[0],items[1]);$(prefix+'-state').textContent='';
    }catch(e){if(token!==cardToken)return;$(prefix+'-state').textContent=e.message;$(prefix+'-retry').hidden=false;}
}
for(const [kind,c] of Object.entries(config)){
    $(kind+'-tab').addEventListener('click',()=>activate(kind));
    $(kind+'-tab').addEventListener('keydown',e=>{if(['ArrowLeft','ArrowRight','Home','End'].includes(e.key)){e.preventDefault();const next=e.key==='Home'?'products':e.key==='End'?'prices':kind==='products'?'prices':'products';activate(next);$(next+'-tab').focus();}});
    $(c.card+'-close').addEventListener('click',()=>$(c.card).close());
    $(c.card+'-retry').addEventListener('click',()=>{if(selection)openCard(selection.kind,selection.item);});
    $(c.card).addEventListener('close',()=>{cardToken++;selection=null;$(c.card+'-content').replaceChildren();$(c.card+'-subtitle').textContent='';$(c.card+'-state').textContent='';$(c.card+'-retry').hidden=true;});
}
$('filter').addEventListener('submit',e=>{e.preventDefault();const s=states[active];s.draft=$('query').value;s.query=s.draft.trim();s.page=0;render();});
$('size').addEventListener('change',()=>{states[active].size=Number($('size').value);states[active].page=0;render();});
$('prev').addEventListener('click',()=>{if(states[active].page>0){states[active].page--;render();}});
$('next').addEventListener('click',()=>{const s=states[active];if((s.page+1)*s.size<s.total){s.page++;render();}});
$('retry').addEventListener('click',()=>load(active));
activate('products');
})();
