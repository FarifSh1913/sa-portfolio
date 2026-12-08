(() => {
'use strict';
const $ = id => document.getElementById(id), root = $('om-root'), api = root.dataset.api;
const form = $('om-filters'), dialog = $('om-dialog');
let page = 0, total = 0, filters = new URLSearchParams(), listVersion = 0, detailVersion = 0;
const header = [['orderNumber','Номер заказа'],['orderDate','Дата заказа'],['expectedDeliveryDate','Дата поставки'],['expectedDeliveryTime','Время поставки'],['contractNumber','Номер договора'],['contractDate','Дата договора'],['currency','Валюта'],['documentFunctionCode','Тип документа'],['remarks','Примечание']];
const parties = [['buyerIln','GLN покупателя'],['sellerIln','GLN продавца'],['sellerCodeByBuyer','Код продавца у покупателя'],['deliveryPointIln','GLN места доставки'],['invoiceeIln','GLN плательщика']];
const lines = [['lineNumber','№'],['ean','EAN'],['buyerItemCode','Код покупателя'],['supplierItemCode','Код поставщика'],['itemDescription','Наименование'],['itemType','Тип'],['orderedQuantity','Количество'],['unitOfMeasure','Ед. изм.'],['orderedUnitNetPrice','Цена без НДС'],['orderedUnitGrossPrice','Цена с НДС'],['netAmount','Сумма без НДС'],['grossAmount','Сумма с НДС'],['taxRate','Ставка НДС'],['expectedDeliveryDate','Дата поставки']];
const summary = [['totalLines','Всего позиций'],['totalNetAmount','Сумма без НДС'],['totalGrossAmount','Сумма с НДС'],['totalTaxAmount','НДС']];
const technical = [['id','ID'],['fileName','Имя файла'],['fileSize','Размер файла, байт'],['receivedAt','Поступление'],['isRead','Прочитан'],['isValid','Валидация пройдена'],['validationError','Ошибка валидации']];
const value = v => v === null || v === undefined || v === '' ? '—' : typeof v === 'boolean' ? (v ? 'Да' : 'Нет') : String(v);
const node = (tag, text, cls) => { const el = document.createElement(tag); if (text !== undefined) el.textContent = value(text); if(cls) el.className = cls; return el; };
// Preserve decimal tokens before JSON.parse: no rounding through JavaScript Number.
function parse(text) {
 return JSON.parse(text.replace(/"(?:\\.|[^"\\])*"|(-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?)/g, (token, number) => number ? JSON.stringify(number) : token));
}
async function request(path, options = {}) {
 const response = await fetch(api + path, {cache:'no-store', ...options});
 if (!response.ok) throw new Error(response.status === 404 ? 'Заказ не найден.' : 'Не удалось выполнить запрос. Проверьте подключение к Интегре и повторите попытку.');
 return response.status === 204 ? null : parse(await response.text());
}
function download(id) {
 const button = node('button','Скачать XML','btn btn-sm btn-outline-secondary om-download'); button.type = 'button';
 button.addEventListener('click', async event => {
  event.stopPropagation(); button.disabled = true;
  try {
   const response = await fetch(`${api}/${encodeURIComponent(id)}/xml`, {cache:'no-store'});
   if (!response.ok) throw new Error('Не удалось скачать XML. Повторите попытку.');
   const disposition = response.headers.get('Content-Disposition') || '';
   const utf = disposition.match(/filename\*=UTF-8''([^;]+)/i), plain = disposition.match(/filename="([^"]+)"|filename=([^;]+)/i);
   let name = 'order.xml';
   if (utf) { try { name = decodeURIComponent(utf[1]); } catch (_) {} }
   else if (plain) name = plain[1] || plain[2];
   const url = URL.createObjectURL(await response.blob()), link = node('a');
   link.href = url; link.download = name; document.body.append(link); link.click(); link.remove(); setTimeout(() => URL.revokeObjectURL(url), 1000);
  } catch (e) { const state = dialog.open ? $('om-detail-state') : $('om-state'); state.textContent = e.message; state.className = 'om-error'; }
  finally { button.disabled = false; }
 }); return button;
}
function pagination(busy = false) {
 const size = Number($('om-size').value);
 $('om-prev').disabled = busy || page === 0; $('om-next').disabled = busy || (page + 1) * size >= total;
 $('om-page').textContent = total ? `Страница ${page + 1} из ${Math.ceil(total / size)} · Всего ${total}` : 'Нет записей';
}
async function load() {
 const version = ++listVersion; pagination(true); $('om-state').className = ''; $('om-state').textContent = 'Загрузка заказов…'; $('om-rows').replaceChildren();
 const query = new URLSearchParams(filters); query.set('page',page); query.set('size',$('om-size').value);
 try {
  const data = await request('?' + query);
  if (version !== listVersion) return;
  if (!data || !Array.isArray(data.items) || !Number.isSafeInteger(Number(data.total)) || Number(data.total) < 0 || Number(data.page) !== page || Number(data.size) !== Number($('om-size').value)) throw new Error('Интегра вернула некорректный реестр.');
  total = Number(data.total);
  if (page > 0 && page * Number($('om-size').value) >= total) { page = Math.max(0,Math.ceil(total / Number($('om-size').value))-1); return load(); }
  for (const item of data.items) {
   const tr = node('tr'); tr.dataset.id = item.id;
   tr.classList.toggle('om-unread', item.isRead === false); tr.classList.toggle('om-invalid', item.isValid === false);
   const read = node('td',item.isRead === false ? '●' : item.isRead === true ? '✓' : '—'); read.title = item.isRead === false ? 'Не прочитан' : item.isRead === true ? 'Прочитан' : 'Нет данных'; tr.append(read);
   if (item.isValid === false) { const warning = node('span','⚠','om-warning'); warning.title = item.validationError || 'Валидация не пройдена'; warning.tabIndex = 0; warning.setAttribute('aria-label',warning.title); read.append(warning); }
   for (const key of ['orderNumber','orderDate','buyerIln','sellerIln','contractNumber','expectedDeliveryDate','totalLines','totalNetAmount','currency','receivedAt']) {
    const td = node('td');
    if(key === 'orderNumber') { const button = node('button',value(item[key]),'om-open'); button.type='button'; button.addEventListener('click',e => {e.stopPropagation(); open(item.id);}); td.append(button); }
    else td.textContent = value(item[key]); tr.append(td);
   }
   const xml = node('td'); xml.append(download(item.id)); tr.append(xml); tr.addEventListener('click',() => open(item.id)); $('om-rows').append(tr);
  }
  $('om-state').textContent = data.items.length ? '' : 'Заказы не найдены. Измените фильтры или сбросьте их.'; pagination();
 } catch(e) { if(version !== listVersion) return; total=0; $('om-state').textContent=e.message; $('om-state').className='om-error'; pagination(); }
}
function section(title, fields, data) {
 const block = node('section'); block.append(node('h3',title)); const dl = node('dl',undefined,'om-detail-grid');
 for(const [key,label] of fields) { const div=node('div'); div.append(node('dt',label),node('dd',value(data[key]))); dl.append(div); } block.append(dl); return block;
}
function renderDetail(data) {
 const body=$('om-detail'); body.replaceChildren(); $('om-title').textContent=`Заказ ${value(data.orderNumber)}`;
 if(data.isValid === false) body.append(node('p',data.validationError || 'Валидация не пройдена','om-error om-validation'));
 body.append(download(data.id),section('Заголовок · Order-Header',header,data),section('Участники · Order-Parties',parties,data),node('h3','Товарные позиции · Order-Lines'));
 const wrap=node('div',undefined,'om-scroll'), table=node('table',undefined,'om-table'), thead=node('thead'), tr=node('tr');
 for(const [,label] of lines) { const th=node('th',label); th.scope='col'; tr.append(th); } thead.append(tr); table.append(thead);
 const tbody=node('tbody'); for(const line of data.lines || []) { const row=node('tr'); for(const [key] of lines) row.append(node('td',value(line[key]))); tbody.append(row); }
 table.append(tbody); wrap.append(table); body.append(wrap);
 if(!data.lines?.length) body.append(node('p','Товарные позиции отсутствуют.','text-secondary'));
 body.append(section('Итоги · Order-Summary',summary,data),section('Техническая информация',technical,data));
}
async function open(id) {
 const version=++detailVersion; $('om-detail').replaceChildren(); $('om-title').textContent='Заказ'; $('om-detail-state').textContent='Загрузка…'; $('om-detail-state').className=''; if(!dialog.open) dialog.showModal();
 try {
  const data=await request('/'+encodeURIComponent(id)); if(version !== detailVersion) return;
  if(!data || String(data.id)!==String(id) || (data.lines != null && !Array.isArray(data.lines))) throw new Error('Интегра вернула некорректную карточку.');
  renderDetail(data); $('om-detail-state').textContent='';
  if(data.isRead !== true) {
   try { await request('/'+encodeURIComponent(id)+'/read',{method:'PATCH',headers:{'Content-Type':'application/json'},body:JSON.stringify({isRead:true})});
    if(version !== detailVersion) { load(); return; } data.isRead=true; renderDetail(data); load();
   } catch(e) { if(version === detailVersion) { $('om-detail-state').textContent='Не удалось отметить заказ прочитанным. Откройте карточку повторно.'; $('om-detail-state').className='om-error'; } }
  }
 } catch(e) { if(version===detailVersion) { $('om-detail-state').textContent=e.message; $('om-detail-state').className='om-error'; } }
}
$('om-close').addEventListener('click',()=>dialog.close()); dialog.addEventListener('close',()=>++detailVersion);
form.addEventListener('submit',event=>{event.preventDefault(); const data=new FormData(form); const from=data.get('receivedFrom'),to=data.get('receivedTo'); if(from && to && from>to) { $('om-state').textContent='Начало периода должно быть не позже окончания.'; return; } filters=new URLSearchParams(); for(const [key,v] of data) if(v.trim()) filters.set(key,v.trim()); page=0; load(); });
form.addEventListener('reset',()=>{filters=new URLSearchParams(); page=0; load();});
$('om-prev').addEventListener('click',()=>{page--;load();}); $('om-next').addEventListener('click',()=>{page++;load();}); $('om-size').addEventListener('change',()=>{page=0;load();}); load();
})();
