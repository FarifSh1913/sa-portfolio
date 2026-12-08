import assert from 'node:assert/strict';
import {writeFile} from 'node:fs/promises';
// Isolated UI contract check: all order API calls are intercepted; no Integra writes.
const tabs=await (await fetch((process.env.CDP_URL || 'http://127.0.0.1:9241') + '/json')).json();
const ws=new WebSocket(tabs.find(t=>t.type==='page').webSocketDebuggerUrl);
await new Promise(r=>ws.addEventListener('open',r,{once:true}));
let seq=0;const pending=new Map(),errors=[];
ws.addEventListener('message',e=>{const m=JSON.parse(e.data);if(m.id){const p=pending.get(m.id);pending.delete(m.id);m.error?p.reject(m.error):p.resolve(m.result);}else if(m.method==='Runtime.exceptionThrown')errors.push(m.params);});
function cmd(method,params={}){return new Promise((resolve,reject)=>{const id=++seq;pending.set(id,{resolve,reject});ws.send(JSON.stringify({id,method,params}));});}
async function run(expression){const r=await cmd('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});if(r.exceptionDetails)throw Error(JSON.stringify(r.exceptionDetails));return r.result.value;}
async function wait(expression){for(let i=0;i<100;i++){if(await run(expression))return;await new Promise(r=>setTimeout(r,100));}throw Error('Timeout '+expression);}
await cmd('Runtime.enable');await cmd('Page.enable');await cmd('Emulation.setDeviceMetricsOverride',{width:1440,height:1000,deviceScaleFactor:1,mobile:false});
const fixture={id:'962b642d-d20b-11f1-9252-0050568bd9f2',number:'МЗ-42',orderDate:'2026-10-27T15:07:00',customer:{inn:'7707083893',name:'ООО Металл'},products:[{article:'CU-001',name:'Лист <img src=x onerror=alert(1)>',quantity:8,price:90}],comment:'<script>unsafe</script>',total:720,status:'NEW'};
let shipmentMode='success';
let orders=[fixture], failWrites=false; const calls=[], createdPayloads=[];
ws.addEventListener('message',async event=>{
    const m=JSON.parse(event.data); if(m.method!=='Fetch.requestPaused')return;
    const {requestId,request}=m.params; const url=new URL(request.url);calls.push(request.method+' '+url.pathname+url.search);
    let body,code=200;
    if(url.pathname.endsWith('/approve-shipment')) {
        assert.equal(request.method,'POST'); assert.ok(!request.postData);
        await new Promise(resolve=>setTimeout(resolve,250));
        if(shipmentMode==='error'){code=503;body={message:'Сервис уведомлений недоступен'};}
        else if(shipmentMode==='unconfirmed'){body={orderId:fixture.id,status:'COMPLETED',emailSent:false};}
        else {orders=[{...orders[0],status:'COMPLETED'}];body={orderId:fixture.id,status:'COMPLETED',emailSent:true};}
    }else if(request.method!=='GET'){
        assert.equal(request.method,'POST');
        if(failWrites){code=502;body={message:'Integra HTTP 503'};}
        else {const data=JSON.parse(request.postData);createdPayloads.push(data);assert.equal(data.status,'PROCESSING');assert.ok(!Object.hasOwn(data,'actualQuantity'));body={...data,id:'962b642d-d20b-11f1-9252-0050568bd9f2',number:'МЗ-42',total:720,status:'PRODUCTION_CREATED'};orders=[body];code=201;}
    }else if(url.pathname==='/api/orders/search')body=url.searchParams.get('companyName')==='Нет такой компании'?[]:orders;
    else if(url.pathname==='/api/orders')body=orders;
    else body=orders[0];
    await cmd('Fetch.fulfillRequest',{requestId,responseCode:code,responseHeaders:[{name:'Content-Type',value:'application/json'}],body:Buffer.from(JSON.stringify(body)).toString('base64')});
});
await cmd('Fetch.enable',{patterns:[{urlPattern:'*/api/orders*',requestStage:'Request'}]});
await cmd('Page.navigate',{url:(process.env.APP_URL || 'http://127.0.0.1:8101')+'/section/metallurgy'});
await wait('document.getElementById("registry-caption")?.textContent.includes("Найдено")');
const codes=['NEW','APPROVED','PRODUCTION_CREATED','IN_PRODUCTION','PRODUCTION_COMPLETED','COMPLETED','PROCESSING','REJECTED','ERROR','FUTURE_STAGE'];
for(const [index,code] of codes.entries()){
    orders=[{...fixture,status:code}];
    await run(`document.querySelector('#orders-body button').click()`);
    await wait(`document.getElementById('order-dialog').open`);
    assert.equal(await run(`document.querySelectorAll('#order-steps .done').length`),index<5?index:index===5?6:0,code);
    assert.equal(await run(`document.querySelectorAll('#order-steps .current').length`),index<5?1:0,code);
    assert.equal(await run(`document.querySelectorAll('#order-view input,#order-view select,#order-view textarea,#order-view button[type=submit],#order-view img,#order-view script').length`),0);
    assert.equal(await run(`document.getElementById('order-editor').hidden`),true);
    assert.equal(await run(`document.getElementById('approve-shipment').hidden`),code!=='PRODUCTION_COMPLETED');
    const before=calls.length;
    await run(`document.getElementById('order-editor').dispatchEvent(new Event('submit',{cancelable:true,bubbles:true}))`);
    assert.equal(calls.length,before,'read-only submit must not send requests');
    if(code==='PRODUCTION_CREATED'){
        await writeFile('/private/tmp/metallurgy-desktop.png',Buffer.from((await cmd('Page.captureScreenshot',{format:'png'})).data,'base64'));
        await cmd('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});
        assert.ok(await run(`document.documentElement.scrollWidth<=innerWidth`));
        assert.ok(await run(`document.getElementById('order-dialog').scrollWidth<=document.getElementById('order-dialog').clientWidth`));
        await writeFile('/private/tmp/metallurgy-mobile.png',Buffer.from((await cmd('Page.captureScreenshot',{format:'png'})).data,'base64'));
        await cmd('Emulation.setDeviceMetricsOverride',{width:1440,height:1000,deviceScaleFactor:1,mobile:false});
    }
    await run(`document.getElementById('close-view').click()`);
}
for (const [value, expected] of [[167,'167 шт.'],[0,'0 шт.'],[210.125,'210,125 шт.'],[null,'Не указано'],[undefined,'Не указано']]) {
    orders=[{...fixture,status:'IN_PRODUCTION',products:[{...fixture.products[0],quantity:144,actualQuantity:value}]}];
    await run(`document.querySelector('#orders-body button').click()`);
    await wait(`document.getElementById('order-dialog').open`);
    assert.equal(await run(`document.getElementById('planned-quantity').textContent`),'144 шт.');
    assert.equal(await run(`document.getElementById('actual-quantity').textContent`),expected);
    await run(`document.getElementById('close-view').click()`);
}
orders=[{...fixture,status:'PRODUCTION_COMPLETED'}];
await run(`document.querySelector('#orders-body button').click()`);
await wait(`document.getElementById('order-dialog').open`);
await run(`document.getElementById('approve-shipment').click()`);
assert.ok(await run(`document.getElementById('shipment-confirm').open`));
await writeFile('/private/tmp/metallurgy-shipment-desktop.png',Buffer.from((await cmd('Page.captureScreenshot',{format:'png'})).data,'base64'));
await cmd('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});
assert.ok(await run(`document.documentElement.scrollWidth<=innerWidth`));
assert.ok(await run(`document.getElementById('shipment-confirm').scrollWidth<=document.getElementById('shipment-confirm').clientWidth`));
await writeFile('/private/tmp/metallurgy-shipment-mobile.png',Buffer.from((await cmd('Page.captureScreenshot',{format:'png'})).data,'base64'));
await cmd('Emulation.setDeviceMetricsOverride',{width:1440,height:1000,deviceScaleFactor:1,mobile:false});
await run(`document.getElementById('cancel-shipment').click()`);
assert.equal(calls.filter(x=>x.endsWith('/approve-shipment')).length,0);
for (const mode of ['error','unconfirmed','success']) {
    shipmentMode=mode;
    const before=calls.filter(x=>x.endsWith('/approve-shipment')).length;
    await run(`document.getElementById('approve-shipment').click();document.getElementById('confirm-shipment').click();document.getElementById('confirm-shipment').click()`);
    assert.ok(await run(`document.getElementById('confirm-shipment').disabled`));
    await wait(`!document.getElementById('shipment-confirm').open`);
    assert.equal(calls.filter(x=>x.endsWith('/approve-shipment')).length,before+1);
    assert.ok(await run(`document.getElementById('order-dialog').open`));
    assert.equal(await run(`document.getElementById('shipment-message').textContent.includes('Уведомление отправлено.')`),mode==='success');
}
assert.ok(await run(`document.getElementById('approve-shipment').hidden`));
assert.equal(await run(`document.querySelectorAll('#order-steps .done').length`),6);
assert.match(await run(`document.getElementById('order-details').textContent`),/Передано на отгрузку/);
assert.match(await run(`document.getElementById('orders-body').textContent`),/Передано на отгрузку/);
const shipmentCount=calls.length;
await run(`document.getElementById('approve-shipment').click();document.getElementById('confirm-shipment').click()`);
assert.equal(calls.length,shipmentCount);
await run(`document.getElementById('close-view').click()`);
await run(`document.getElementById('order-filters').elements.status.value='PRODUCTION_CREATED';document.getElementById('order-filters').requestSubmit()`);
await wait(`document.getElementById('registry-message').textContent===''`);
assert.ok(calls.includes('GET /api/orders/search?status=PRODUCTION_CREATED'));
await run(`document.getElementById('order-filters').reset()`);
await wait(`document.getElementById('registry-message').textContent===''`);
await run(`document.getElementById('create-order').click()`);
await wait(`document.getElementById('order-dialog').open`);
assert.equal(await run(`document.getElementById('order-editor').hidden`),false);
await run(`(()=>{const f=document.getElementById('order-editor');f.elements.inn.value='7707083893';f.elements.companyName.value='ООО МеталлПром';const r=document.querySelector('#product-rows tr');for(const [key,value] of Object.entries({article:'CU-001',name:'Лист медный М1',quantity:'8',price:'90'})){const input=r.querySelector('[data-field='+key+']');input.value=value;input.dispatchEvent(new Event('input',{bubbles:true}));}})()`);
assert.match(await run(`document.getElementById('order-total').textContent`),/720/);
failWrites=true;
await run(`document.getElementById('order-editor').requestSubmit(document.querySelector('button[value="send"]'))`);
await wait(`document.getElementById('editor-error').textContent.includes('503')`);
assert.ok(await run(`document.getElementById('order-dialog').open`));
assert.equal(calls.filter(x=>x==='POST /api/orders').length,1);
failWrites=false;
await run(`document.getElementById('order-editor').requestSubmit(document.querySelector('button[value="send"]'))`);
await wait(`!document.getElementById('order-dialog').open && document.getElementById('orders-body').textContent.includes('План сформирован')`);
assert.equal(calls.filter(x=>x==='POST /api/orders').length,2);
assert.ok(!calls.some(x=>/^(PUT|PATCH|DELETE)/.test(x)));
// Presets use the same editable form and POST handler as manual creation.
await run(`document.getElementById('create-order').click()`);
await wait(`document.getElementById('order-dialog').open`);
const beforeTemplate=calls.length;
await run(`window.originalConfirm=window.confirm;window.confirm=()=>{throw Error('Unexpected confirmation on clean form')};const select=document.getElementById('order-template');select.value='kzocm-copper-slabs-m1';select.dispatchEvent(new Event('input',{bubbles:true}));select.dispatchEvent(new Event('change',{bubbles:true}));`);
assert.equal(calls.length,beforeTemplate);
const values=await run(`(()=>{const f=document.getElementById('order-editor');return {inn:f.elements.inn.value,name:f.elements.companyName.value,status:f.elements.status.value,date:f.elements.orderDate.value,article:document.querySelector('[data-field=article]').value,total:document.getElementById('order-total').textContent.replace(/\\s/g,'')}})()`);
assert.equal(values.inn,'7704123450');assert.equal(values.name,'ООО ПромЭнергоКомплект');assert.equal(values.status,'NEW');
assert.equal(values.article,'KZOCM-SLAB-M1-150-600-300');assert.equal(values.total,'2500000,00₽');
assert.ok(Math.abs(Date.now()-new Date(values.date).getTime())<120000);
await run(`const q=document.querySelector('[data-field=quantity]');q.value=12;q.dispatchEvent(new Event('input',{bubbles:true}));const p=document.querySelector('[data-field=price]');p.value=200000;p.dispatchEvent(new Event('input',{bubbles:true}));`);
assert.equal(await run(`document.getElementById('order-total').textContent.replace(/\\s/g,'')`),'2400000,00₽');
await run(`window.confirm=()=>false;document.getElementById('order-template').value='';document.getElementById('order-template').dispatchEvent(new Event('change',{bubbles:true}));`);
assert.equal(await run(`document.getElementById('order-template').value`),'kzocm-copper-slabs-m1');
assert.equal(await run(`document.querySelector('[data-field=quantity]').value`),'12');
await run(`window.confirm=()=>true;document.getElementById('order-template').value='';document.getElementById('order-template').dispatchEvent(new Event('change',{bubbles:true}));`);
assert.equal(await run(`document.getElementById('order-editor').elements.inn.value`),'');
assert.equal(await run(`document.querySelector('[data-field=article]').value`),'');
// A second application must regenerate the date, not keep a manually changed one.
await run(`document.getElementById('order-editor').elements.orderDate.value='2000-01-01T00:00';document.getElementById('order-template').value='kzocm-copper-slabs-m1';document.getElementById('order-template').dispatchEvent(new Event('change',{bubbles:true}));window.confirm=window.originalConfirm;delete window.originalConfirm;`);
assert.ok(await run(`document.getElementById('order-editor').elements.orderDate.value!=='2000-01-01T00:00'`));
assert.equal(calls.length,beforeTemplate);
await run(`document.getElementById('order-editor').requestSubmit(document.querySelector('button[value="send"]'))`);
await wait(`!document.getElementById('order-dialog').open`);
const presetPayload=createdPayloads.at(-1);
assert.deepEqual(Object.keys(presetPayload).sort(),['comment','customer','orderDate','products','status']);
assert.deepEqual(presetPayload.customer,{inn:'7704123450',name:'ООО ПромЭнергоКомплект'});
assert.deepEqual(presetPayload.products,[{article:'KZOCM-SLAB-M1-150-600-300',name:'Сляб медный М1 150×600×3000 мм',quantity:10,price:250000}]);
assert.equal(presetPayload.comment,'Производство и поставка медных слябов М1 по договору МИ-ПЭК-2026/01 от 29.10.2026. Покупатель — ООО «ПромЭнергоКомплект». Производитель — ООО «Металл Инвест»');
assert.equal(presetPayload.status,'PROCESSING');
assert.ok(!Object.hasOwn(presetPayload,'requestId'));
assert.equal(errors.length,0);
console.log('PASS: template fill/edit/reset/cancel/date/unchanged POST contract, shipment confirmation/cancel/single POST/error/unconfirmed/success, mobile confirmation, lifecycle stages, neutral unknown/technical statuses, read-only guard, escaped text, filter, creation and failed POST, desktop/mobile overflow, no JS errors (isolated API responses)');
await cmd('Fetch.disable');ws.close();
