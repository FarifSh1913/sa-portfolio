(() => {
'use strict';
const $ = id => document.getElementById(id);
// One UI dictionary: ordered business stages, then non-stage/legacy statuses.
const statusConfig = [
    {code:'NEW', label:'Новый', stage:true},
    {code:'APPROVED', label:'Согласован', stage:true},
    {code:'PRODUCTION_CREATED', label:'План сформирован', stage:true},
    {code:'IN_PRODUCTION', label:'В производстве', stage:true},
    {code:'PRODUCTION_COMPLETED', label:'Производство завершено', stage:true},
    {code:'COMPLETED', label:'Передано на отгрузку', stage:true},
    {code:'PROCESSING', label:'Обработка регистрации', note:'Заказ обрабатывается. Текущий этап производства пока не определён.'},
    {code:'REJECTED', label:'Заказ отклонён', warning:true, note:'Заказ отклонён. Этап отклонения не передан.'},
    {code:'ERROR', label:'Ошибка обработки', warning:true, note:'Ошибка обработки заказа. Текущий этап не определён.'},
    {code:'PRODUCTION', label:'Передан в производство'},
    {code:'CANCELLED', label:'Отменен', warning:true}
];
// Form presets contain only editable source data, never integration IDs or dates.
const orderTemplates = [
    {
        id:'kzocm-copper-slabs-m1', label:'Производство медных слябов М1',
        customer:{inn:'7704123450', name:'ООО ПромЭнергоКомплект'},
        comment:'Производство и поставка медных слябов М1 по договору МИ-ПЭК-2026/01 от 29.10.2026. Покупатель — ООО «ПромЭнергоКомплект». Производитель — ООО «Металл Инвест»',
        products:[{article:'KZOCM-SLAB-M1-150-600-300', name:'Сляб медный М1 150×600×3000 мм', quantity:10, price:250000}],
        status:'NEW'
    }
];
const stages = statusConfig.filter(item => item.stage);
const statusInfo = code => statusConfig.find(item => item.code === code);
const statusLabel = code => statusInfo(code)?.label || String(code || 'Статус не указан');
function statusBadge(code) {
    const badge = document.createElement('span');
    badge.className = 'metal-badge' + (statusInfo(code) ? ' ' + code : '');
    badge.textContent = statusLabel(code);
    return badge;
}
const money = n => new Intl.NumberFormat('ru-RU', {minimumFractionDigits:2, maximumFractionDigits:2}).format(n);
const editor = $('order-editor'), filters = $('order-filters'), dialog = $('order-dialog');
let shipmentPending = false;
const confirmedShipments = new Set();
const shipmentDialog = $('shipment-confirm');
const shipmentSuccess = 'Заказ передан на отгрузку. Уведомление отправлено.';
let current = null, dirty = false, saving = false, request = 0, opening = false;
for (const {code:value, label} of statusConfig) {
    $('filter-status').add(new Option(label, value));
    $('editor-status').add(new Option(label, value));
}
const templateSelect = $('order-template');
let selectedTemplate = '';
for (const template of orderTemplates) templateSelect.add(new Option(template.label, template.id));
function fillNewOrder(template) {
    editor.reset();
    templateSelect.value = selectedTemplate;
    $('product-rows').replaceChildren();
    $('editor-error').textContent = '';
    const now = new Date(); now.setMinutes(now.getMinutes() - now.getTimezoneOffset());
    editor.elements.orderDate.value = now.toISOString().slice(0,16);
    editor.elements.inn.value = template?.customer.inn || '';
    editor.elements.companyName.value = template?.customer.name || '';
    editor.elements.comment.value = template?.comment || '';
    editor.elements.status.value = template?.status || 'NEW';
    (template?.products || [{}]).forEach(addProduct);
}
templateSelect.addEventListener('change', () => {
    if (current || saving) { templateSelect.value = selectedTemplate; return; }
    const next = templateSelect.value;
    if (dirty && !window.confirm('Заменить несохранённые данные заказа? Текущие изменения будут потеряны.')) {
        templateSelect.value = selectedTemplate;
        return;
    }
    selectedTemplate = next;
    const template = orderTemplates.find(item => item.id === next);
    fillNewOrder(template);
    dirty = Boolean(template);
});
async function api(path, options = {}) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 45000);
    try {
        const response = await fetch('/api/orders' + path, {...options, signal:controller.signal,
            cache:'no-store', headers:{Accept:'application/json', ...options.headers}});
        const body = await response.json().catch(() => { throw new Error('Сервер вернул некорректный ответ. Операция не подтверждена.'); });
        if (!response.ok) throw new Error(body?.message || 'Не удалось выполнить запрос к Integra.');
        if (body === null) throw new Error('Сервер вернул пустой ответ. Операция не подтверждена.');
        return body;
    } catch (error) {
        if (error.name === 'AbortError' || error instanceof TypeError)
            throw new Error('Нет ответа от сервера. Результат операции неизвестен; проверьте реестр перед повторной отправкой.');
        throw error;
    } finally { clearTimeout(timer); }
}
function cell(row, text, className) {
    const td = row.insertCell(); td.textContent = text; if (className) td.className = className; return td;
}
async function load() {
    const token = ++request;
    $('registry-message').textContent = 'Загрузка…';
    $('orders-body').closest('section').setAttribute('aria-busy', 'true');
    try {
        const query = new URLSearchParams();
        for (const [key, value] of new FormData(filters)) if (value.trim()) query.set(key, value.trim());
        const orders = await api(query.size ? '/search?' + query : '');
        if (token !== request) return;
        $('orders-body').replaceChildren();
        for (const order of orders) {
            const row = document.createElement('tr');
            const link = document.createElement('button'); link.type='button'; link.className='metal-link'; link.textContent=order.number;
            link.addEventListener('click', () => openOrder(order.id)); cell(row, '').append(link);
            cell(row, new Intl.DateTimeFormat('ru-RU').format(new Date(order.orderDate)));
            cell(row, order.customer.name, 'metal-company'); cell(row, order.customer.inn);
            cell(row, order.products.length); cell(row, money(order.total) + ' ₽', 'metal-numeric');
            cell(row, '').append(statusBadge(order.status));
            const comment=cell(row, order.comment || '—', 'metal-comment'); comment.title=order.comment;
            const edit=document.createElement('button'); edit.type='button'; edit.className='metal-link'; edit.textContent='Открыть'; edit.setAttribute('aria-label','Открыть заказ ' + order.number); edit.addEventListener('click', () => openOrder(order.id)); cell(row,'').append(edit);
            $('orders-body').append(row);
        }
        $('order-count').textContent=orders.length;
        $('empty-orders').hidden=orders.length > 0;
        $('empty-orders').querySelector('h3').textContent=query.size ? 'Заказы не найдены' : 'Заказов пока нет';
        $('empty-orders').querySelector('p').textContent=query.size ? 'Измените условия поиска или сбросьте фильтры.' : 'Создайте первый заказ — он появится в реестре.';
        $('registry-caption').textContent='Найдено заказов: ' + orders.length;
        $('registry-message').textContent='';
    } catch (error) { if (token === request) { $('orders-body').replaceChildren(); $('order-count').textContent='—'; $('empty-orders').hidden=true; $('registry-message').textContent=error.message; $('registry-caption').textContent='Не удалось обновить реестр'; } }
    finally { if (token === request) $('orders-body').closest('section').setAttribute('aria-busy','false'); }
}
function scaled(value, decimals) {
    const [whole, fraction=''] = String(value || '0').split('.');
    if (!/^\d+$/.test(whole) || !/^\d*$/.test(fraction)) return 0n;
    return BigInt(whole) * 10n ** BigInt(decimals) + BigInt((fraction+'0'.repeat(decimals)).slice(0,decimals));
}
function totals() {
    let total=0n;
    for (const row of $('product-rows').rows) {
        const q=row.querySelector('[data-field="quantity"]').value, p=row.querySelector('[data-field="price"]').value;
        const cents=(scaled(q,3)*scaled(p,2)+500n)/1000n;
        row.querySelector('.line-total').textContent=money(Number(cents)/100); total+=cents;
    }
    $('order-total').textContent=money(Number(total)/100)+' ₽';
}
function addProduct(product={}) {
    if (current || $('product-rows').rows.length >= 200) return;
    const row=document.createElement('tr');
    for (const [field,label] of [['article','Артикул'],['name','Наименование'],['quantity','Количество'],['price','Цена']]) {
        const input=document.createElement('input'); input.dataset.field=field; input.setAttribute('aria-label',label); input.required=true;
        if (field==='quantity' || field==='price') {input.type='number'; input.min=field==='quantity'?'0.001':'0'; input.step=field==='quantity'?'0.001':'0.01'; input.max='1000000000';}
        else input.maxLength=field==='article'?80:300;
        input.value=product[field] ?? (field==='quantity'?1:field==='price'?0:'');
        input.addEventListener('input',totals); cell(row,'').append(input);
    }
    cell(row,'','line-total metal-numeric');
    const remove=document.createElement('button'); remove.type='button'; remove.textContent='×'; remove.setAttribute('aria-label','Удалить позицию');
    remove.addEventListener('click', () => { row.remove(); dirty=true; totals(); }); cell(row,'').append(remove);
    $('product-rows').append(row); totals();
}
function renderOrder(order) {
    $('approve-shipment').hidden = order.status !== 'PRODUCTION_COMPLETED' || confirmedShipments.has(order.id);
    $('approve-shipment').disabled = shipmentPending;
    const index = stages.findIndex(item => item.code === order.status);
    const complete = index === stages.length - 1;
    $('order-steps').replaceChildren();
    stages.forEach((stage, i) => {
        const state = index < 0 ? 'pending' : complete || i < index ? 'done' : i === index ? 'current' : 'pending';
        const item = document.createElement('li');
        item.className = 'metal-step ' + state;
        if (state === 'current') item.setAttribute('aria-current', 'step');
        const marker = document.createElement('span'); marker.className = 'metal-step-marker';
        marker.textContent = state === 'done' ? '✓' : String(i + 1); marker.setAttribute('aria-hidden', 'true');
        const label = document.createElement('span'); label.textContent = stage.label;
        item.setAttribute('aria-label', stage.label + ': ' + (state === 'done' ? 'завершён' : state === 'current' ? 'текущий этап' : index < 0 ? 'состояние не определено' : 'ожидает'));
        item.append(marker, label); $('order-steps').append(item);
    });
    const info = statusInfo(order.status);
    $('process-note').textContent = index < 0 ? statusLabel(order.status) + '. ' + (info?.note || 'Текущий этап не определён.') : 'Этапы показаны по текущему статусу заказа.';
    $('process-note').classList.toggle('warning', Boolean(info?.warning));
    $('order-details').replaceChildren();
    for (const [label, value] of [
        ['Дата заказа', new Intl.DateTimeFormat('ru-RU', {dateStyle:'short', timeStyle:'short'}).format(new Date(order.orderDate))],
        ['Статус', statusBadge(order.status)], ['ИНН компании', order.customer.inn],
        ['Наименование компании', order.customer.name], ['Комментарий', order.comment || '—']
    ]) {
        const field = document.createElement('div');
        if (label === 'Комментарий') field.className = 'metal-wide';
        const dt = document.createElement('dt'); dt.textContent = label;
        const dd = document.createElement('dd');
        if (value instanceof Node) dd.append(value); else dd.textContent = value;
        field.append(dt, dd); $('order-details').append(field);
    }
    const quantity = value => typeof value === 'number' && Number.isFinite(value)
        ? new Intl.NumberFormat('ru-RU', {maximumFractionDigits:3}).format(value) + ' шт.' : 'Не указано';
    $('planned-quantity').textContent = quantity(order.products[0]?.quantity);
    $('actual-quantity').textContent = quantity(order.products[0]?.actualQuantity);
    $('view-products').replaceChildren();
    for (const product of order.products) {
        const row = document.createElement('tr');
        cell(row, product.article); cell(row, product.name);
        cell(row, new Intl.NumberFormat('ru-RU', {maximumFractionDigits:3}).format(product.quantity));
        cell(row, money(product.price), 'metal-numeric');
        const total = product.total ?? Number((scaled(product.quantity,3)*scaled(product.price,2)+500n)/1000n)/100;
        cell(row, money(total), 'metal-numeric'); $('view-products').append(row);
    }
    $('view-total').textContent = money(order.total) + ' ₽';
}
async function openOrder(id) {
    if (opening || shipmentPending) return;
    opening=true;
    try {
        $('shipment-message').textContent = '';
        current=id ? await api('/'+encodeURIComponent(id)) : null;
        editor.reset(); $('product-rows').replaceChildren(); $('editor-error').textContent='';
        $('editor-title').textContent=current ? 'Заказ '+current.number : 'Новый заказ';
        editor.hidden = Boolean(current); $('order-view').hidden = !current;
        if (current) { renderOrder(current); dirty=false; dialog.showModal(); return; }
        selectedTemplate = ''; fillNewOrder(); dirty=false; dialog.showModal();
    } catch(error) { $('registry-message').textContent=error.message; }
    finally { opening=false; }
}
function close() { if (!saving && !shipmentPending && (!dirty || window.confirm('Закрыть карточку без сохранения изменений?'))) dialog.close(); }
dialog.addEventListener('cancel', event => {event.preventDefault(); close();});
function cancelShipment() { if (!shipmentPending) shipmentDialog.close(); }
shipmentDialog.addEventListener('cancel', event => {event.preventDefault(); cancelShipment();});
$('cancel-shipment').addEventListener('click', cancelShipment);
$('approve-shipment').addEventListener('click', () => {
    if (shipmentPending || !current || current.status !== 'PRODUCTION_COMPLETED' || confirmedShipments.has(current.id)) return;
    $('shipment-question').textContent = 'Подтвердить передачу заказа №' + current.number + ' на отгрузку? В отдел отгрузки будет отправлено email-уведомление с фактическим количеством продукции';
    shipmentDialog.showModal();
    $('cancel-shipment').focus();
});
$('confirm-shipment').addEventListener('click', async () => {
    if (!shipmentDialog.open || shipmentPending || !current || current.status !== 'PRODUCTION_COMPLETED' || confirmedShipments.has(current.id)) return;
    const orderId = current.id;
    shipmentPending = true;
    const controls = ['approve-shipment', 'confirm-shipment', 'cancel-shipment', 'close-view', 'close-editor'].map($);
    controls.forEach(button => button.disabled = true);
    $('confirm-shipment').textContent = 'Отправка…';
    shipmentDialog.setAttribute('aria-busy', 'true');
    $('shipment-message').textContent = '';
    let confirmed = false, message = '';
    try {
        const result = await api('/' + encodeURIComponent(orderId) + '/approve-shipment', {method:'POST'});
        if (typeof result.orderId !== 'string' || result.orderId.toLowerCase() !== orderId.toLowerCase() || result.status !== 'COMPLETED' || result.emailSent !== true)
            throw new Error('Передача на отгрузку и отправка уведомления не подтверждены. Проверьте статус заказа.');
        confirmed = true;
        confirmedShipments.add(orderId);
        message = shipmentSuccess;
    } catch (error) { message = error.message; }
    // Refresh on both success and error: a timeout can hide an already committed operation.
    try {
        current = await api('/' + encodeURIComponent(orderId));
        renderOrder(current);
        if (confirmed && current.status !== 'COMPLETED') message += ' Текущий статус карточки ещё не обновлён; откройте её позднее.';
    } catch (error) { message += ' Не удалось обновить карточку: ' + error.message; }
    await load();
    $('shipment-message').textContent = message;
    shipmentPending = false;
    controls.forEach(button => button.disabled = false);
    $('approve-shipment').hidden = current.status !== 'PRODUCTION_COMPLETED' || confirmedShipments.has(orderId);
    $('confirm-shipment').textContent = 'Подтвердить и отправить';
    shipmentDialog.removeAttribute('aria-busy');
    shipmentDialog.close();
});
$('close-view').addEventListener('click',close);
$('close-editor').addEventListener('click',close); $('cancel-editor').addEventListener('click',close);
$('create-order').addEventListener('click',()=>openOrder());
$('add-product').addEventListener('click',()=>{addProduct();dirty=true;});
const markDirty = event => { if (event.target !== templateSelect) dirty=true; };
editor.addEventListener('input',markDirty); editor.addEventListener('change',markDirty);
window.addEventListener('beforeunload',event=>{if(dirty && dialog.open){event.preventDefault();event.returnValue='';}});
filters.addEventListener('submit',event=>{event.preventDefault();load();});
filters.addEventListener('reset',()=>setTimeout(load,0));
editor.addEventListener('submit',async event=>{
    event.preventDefault(); if(saving || current) return;
    const products=Array.from($('product-rows').rows).map(row=>Object.fromEntries(Array.from(row.querySelectorAll('input')).map(input=>[input.dataset.field, ['quantity','price'].includes(input.dataset.field)?Number(input.value):input.value.trim()])));
    if(!products.length){$('editor-error').textContent='Добавьте хотя бы одну позицию.';return;}
    const payload={orderDate:editor.elements.orderDate.value+':00',customer:{inn:editor.elements.inn.value.trim(),name:editor.elements.companyName.value.trim()},comment:editor.elements.comment.value,products,status:event.submitter?.value==='send'?'PROCESSING':editor.elements.status.value,version:current?.version};
    saving=true; $('editor-error').textContent='';
    const controls=Array.from(editor.querySelectorAll('button,input,select,textarea')); controls.forEach(el=>el.disabled=true);
    try {
        const saved=await api('',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)});
        dirty=false; dialog.close(); await load();
        $('registry-message').textContent += ( $('registry-message').textContent ? ' ' : '') + 'Заказ '+saved.number+' сохранён. Статус: '+statusLabel(saved.status)+'.';
    } catch(error){$('editor-error').textContent=error.message;}
    finally{saving=false;controls.forEach(el=>el.disabled=false);}
});
load();
})();
