import assert from 'node:assert/strict';
import {writeFile} from 'node:fs/promises';
const app=process.env.APP_URL||'http://127.0.0.1:8101';
const tabs=await (await fetch((process.env.CDP_URL||'http://127.0.0.1:9238')+'/json')).json();
const ws=new WebSocket(tabs.find(t=>t.type==='page').webSocketDebuggerUrl);
await new Promise(resolve=>ws.addEventListener('open',resolve,{once:true}));
let seq=0;const pending=new Map(),errors=[],requests=[];
ws.addEventListener('message',event=>{const m=JSON.parse(event.data);if(m.id){const p=pending.get(m.id);pending.delete(m.id);m.error?p.reject(m.error):p.resolve(m.result);}else if(m.method==='Runtime.exceptionThrown')errors.push(m.params);});
function cmd(method,params={}){return new Promise((resolve,reject)=>{const id=++seq;pending.set(id,{resolve,reject});ws.send(JSON.stringify({id,method,params}));});}
async function run(expression){const r=await cmd('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});if(r.exceptionDetails)throw Error(JSON.stringify(r.exceptionDetails));return r.result.value;}
async function wait(expression){for(let i=0;i<150;i++){if(await run(expression))return;await new Promise(r=>setTimeout(r,100));}throw Error('Timeout '+expression);}
// Fixtures exist only in this browser test, never in the application.
const product={productId:'10000000-0000-0000-0000-000000000001',name:'Бумага <b>А4</b>',article:'A4',code:'001',unit:'шт',unitCode:'796',unitFullName:'Штука',countryCode:'643',countryName:'Российская Федерация',countryIso2:'RU',countryIso3:'RUS',sourceDataVersion:'AAAA',version:2,changedAt:'2026-11-05T13:30:00Z',syncedAt:'2026-11-05 13:59:20.26622'};
let mode='two',failList=false,emptyList=false,failCard=false;
ws.addEventListener('message',async event=>{
    const m=JSON.parse(event.data);if(m.method!=='Fetch.requestPaused')return;
    const {requestId,request}=m.params,url=new URL(request.url);requests.push(url);
    let body,code=200;
    if(url.pathname.endsWith('/versions')){
        if(failCard){code=503;body={message:'Ошибка карточки'};failCard=false;}
        else body={items:mode==='empty'?[]:mode==='one'?[product]:[product,{...product,version:1,changedAt:'2026-11-04T13:30:00Z',syncedAt:null,countryName:mode==='same'?product.countryName:null}]};
    }else if(url.pathname==='/api/catalog/products'){
        if(failList){code=503;body={message:'Ошибка реестра'};failList=false;}
        else body=emptyList?[]:Array.from({length:21},(_,i)=>({...product,article:'A'+i,productId:'10000000-0000-0000-0000-'+String(i+1).padStart(12,'0')}));
    }else {code=500;body={message:'Unexpected endpoint'};}
    await cmd('Fetch.fulfillRequest',{requestId,responseCode:code,responseHeaders:[{name:'Content-Type',value:'application/json'}],body:Buffer.from(JSON.stringify(body)).toString('base64')});
});
try {
await cmd('Runtime.enable');await cmd('Page.enable');
await cmd('Fetch.enable',{patterns:[{urlPattern:'*/api/catalog/*',requestStage:'Request'}]});
await cmd('Emulation.setDeviceMetricsOverride',{width:1440,height:1000,deviceScaleFactor:1,mobile:false});
await cmd('Page.navigate',{url:app+'/section/catalog-pricing'});
await wait(`document.querySelectorAll('#cp-body tr').length===20`);
assert.equal(await run(`document.querySelector('#cp-body b')`),null,'JSON must be rendered as text');
assert.equal(await run(`Boolean(document.querySelector('#cp-publication'))`),false);
const open=async()=>{await run(`document.querySelector('#cp-body button').click()`);await wait(`document.querySelector('#cp-card-content dl')!==null`);};
const close=()=>run(`document.getElementById('cp-card-close').click()`);
await open();
assert.ok(requests.at(-1).pathname.includes(product.productId));
assert.match(await run(`document.querySelector('#cp-body tr td:nth-child(7)').textContent`), /05\.11\.(?:20)?26/);
assert.equal(await run(`document.querySelectorAll('.cp-history-icon').length`),1);
assert.match(await run(`document.querySelector('.cp-tooltip').textContent`),/Предыдущее значение—Текущее значениеРоссийская Федерация/);
await writeFile('/private/tmp/officemag-card.png',Buffer.from((await cmd('Page.captureScreenshot',{format:'png'})).data,'base64'));
await close();mode='same';await open();assert.equal(await run(`document.querySelectorAll('.cp-history-icon').length`),0,'Metadata must not highlight fields');
await close();mode='one';await open();assert.equal(await run(`document.getElementById('cp-card-content').textContent.includes('Сравнение')`),false);
await close();mode='empty';await run(`document.querySelector('#cp-body button').click()`);await wait(`document.getElementById('cp-card-state').textContent==='Запись не найдена.'`);
await close();mode='two';failCard=true;await run(`document.querySelector('#cp-body button').click()`);await wait(`!document.getElementById('cp-card-retry').hidden`);
await run(`document.getElementById('cp-card-retry').click()`);await wait(`document.querySelector('#cp-card-content dl')!==null`);
await close();const beforeSearch=requests.length;
await run(`document.getElementById('cp-query').value='missing';document.getElementById('cp-filter').requestSubmit()`);
assert.equal(await run(`document.querySelectorAll('#cp-body tr').length`),0);assert.equal(requests.length,beforeSearch);
await run(`document.getElementById('cp-query').value='A20';document.getElementById('cp-filter').requestSubmit()`);
assert.equal(await run(`document.querySelectorAll('#cp-body tr').length`),1);
assert.equal(requests.length,beforeSearch);
await run(`document.getElementById('cp-query').value='';document.getElementById('cp-filter').requestSubmit();document.getElementById('cp-next').click()`);
await wait(`document.querySelectorAll('#cp-body tr').length===1`);
assert.match(await run(`document.getElementById('cp-page').textContent`),/Страница 2/);
assert.equal(requests.length,beforeSearch);
await run(`document.getElementById('cp-prev').click()`);
assert.equal(await run(`document.querySelectorAll('#cp-body tr').length`),20);
await run(`document.getElementById('cp-size').value='50';document.getElementById('cp-size').dispatchEvent(new Event('change'))`);
assert.equal(await run(`document.querySelectorAll('#cp-body tr').length`),21);
assert.equal(requests.length,beforeSearch);
failList=true;await cmd('Page.reload');await wait(`!document.getElementById('cp-retry').hidden`);
assert.equal(await run(`document.querySelectorAll('#cp-body tr').length`),0);
await run(`document.getElementById('cp-retry').click()`);await wait(`document.querySelectorAll('#cp-body tr').length===20`);
await cmd('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});
assert.ok(await run(`document.documentElement.scrollWidth<=innerWidth`));
await open();assert.ok(await run(`document.getElementById('cp-card').scrollWidth<=document.getElementById('cp-card').clientWidth`));
await writeFile('/private/tmp/officemag-mobile.png',Buffer.from((await cmd('Page.captureScreenshot',{format:'png'})).data,'base64'));await close();
emptyList=true;await cmd('Page.reload');
await wait(`document.getElementById('cp-state').textContent==='Нет записей.'`);
assert.ok(requests.every(url=>url.pathname==='/api/catalog/products'||url.pathname.endsWith('/versions')));
assert.ok(requests.every(url=>url.search === ''));
assert.equal(errors.length,0);
console.log('PASS: flat registry, two/one/zero versions, null comparison, metadata excluded, safe text, local search, pagination, empty/error/retry, mobile, only two API routes');
} finally {await cmd('Fetch.disable');ws.close();}
