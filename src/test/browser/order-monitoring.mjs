import assert from 'node:assert/strict';
import {writeFile} from 'node:fs/promises';
// Isolated UI contract check: all order API calls are intercepted; no Integra writes.
const tabs=await (await fetch((process.env.CDP_URL || 'http://127.0.0.1:9246') + '/json')).json();
const ws=new WebSocket(tabs.find(t=>t.type==='page').webSocketDebuggerUrl);
await new Promise(r=>ws.addEventListener('open',r,{once:true}));
let seq=0;const pending=new Map(),errors=[];
ws.addEventListener('message',e=>{const m=JSON.parse(e.data);if(m.id){const p=pending.get(m.id);pending.delete(m.id);m.error?p.reject(m.error):p.resolve(m.result);}else if(m.method==='Runtime.exceptionThrown')errors.push(m.params);});
function cmd(method,params={}){return new Promise((resolve,reject)=>{const id=++seq;pending.set(id,{resolve,reject});ws.send(JSON.stringify({id,method,params}));});}
async function run(expression){const r=await cmd('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});if(r.exceptionDetails)throw Error(JSON.stringify(r.exceptionDetails));return r.result.value;}
async function wait(expression){for(let i=0;i<100;i++){if(await run(expression))return;await new Promise(r=>setTimeout(r,100));}throw Error('Timeout '+expression);}
await cmd('Runtime.enable');await cmd('Page.enable');await cmd('Emulation.setDeviceMetricsOverride',{width:1440,height:1000,deviceScaleFactor:1,mobile:false});

const fixture={id:'order-1',orderNumber:'ORD-001',buyerIln:'0012345678901',isRead:false,isValid:false,validationError:'Ошибка <img src=x>',expectedDeliveryTime:'12:30:00.000Z',totalNetAmount:'12345678901234.1234',lines:Array.from({length:150},(_,i)=>({lineNumber:i+1,ean:'000123',orderedQuantity:'1.234',orderedUnitNetPrice:'2.3456'}))};
const calls=[]; let failRead=false;
ws.addEventListener('message',async event=>{
 const m=JSON.parse(event.data);if(m.method!=='Fetch.requestPaused')return;
 const {requestId,request}=m.params;const url=new URL(request.url);calls.push(request.method+' '+url.pathname+url.search);
 let body,code=200,headers=[{name:'Content-Type',value:'application/json'}];
 if(request.method==='PATCH'){assert.equal(request.postData,'{"isRead":true}');if(failRead){code=502;body={};}else{fixture.isRead=true;code=204;body='';}}
 else if(url.pathname.endsWith('/xml')){body='<?xml version="1.0"?>\r\n<Order>  original </Order>';headers=[{name:'Content-Type',value:'application/xml'},{name:'Content-Disposition',value:'attachment; filename=original.xml'}];}
 else if(url.pathname==='/api/order-monitoring')body={items:[fixture],page:Number(url.searchParams.get('page')),size:Number(url.searchParams.get('size')),total:26};
 else body=fixture;
 await cmd('Fetch.fulfillRequest',{requestId,responseCode:code,responseHeaders:headers,body:Buffer.from(typeof body==='string'?body:JSON.stringify(body)).toString('base64')});
});
await cmd('Fetch.enable',{patterns:[{urlPattern:'*/api/order-monitoring*',requestStage:'Request'}]});
await cmd('Page.navigate',{url:(process.env.APP_URL||'http://127.0.0.1:8112')+'/section/order-monitoring'});
await wait('document.querySelectorAll("#om-rows tr").length===1');
assert.ok(await run('document.querySelector("#om-rows tr").classList.contains("om-invalid")'));
assert.ok(await run('document.querySelector("#om-rows tr").classList.contains("om-unread")'));
await run('document.querySelector(".om-open").click()');
await wait('document.querySelectorAll("#om-detail tbody tr").length===150 && !document.querySelector("#om-rows .om-unread")');
assert.ok(await run('document.getElementById("om-detail").textContent.includes("12345678901234.1234")'));
assert.equal(await run('document.querySelectorAll("#om-detail img").length'),0);
assert.ok(calls.some(c=>c.startsWith('PATCH')));
assert.ok(await run('Array.from(document.querySelectorAll("#om-detail dd")).some(el=>el.textContent==="—")')); 
await run('document.querySelector("#om-detail .om-download").click()');
await wait('!document.querySelector("#om-detail .om-download").disabled');
assert.ok(calls.some(c=>c.endsWith('/xml')));
await writeFile('/private/tmp/order-monitoring-desktop.png',Buffer.from((await cmd('Page.captureScreenshot',{format:'png'})).data,'base64'));
await cmd('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});
assert.ok(await run('document.documentElement.scrollWidth<=innerWidth'));
assert.ok(await run('document.getElementById("om-dialog").scrollWidth<=document.getElementById("om-dialog").clientWidth'));
await run('document.getElementById("om-close").click();document.querySelector("[name=buyerIln]").value="0012345678901";document.querySelector("[name=isValid]").value="false";document.getElementById("om-filters").requestSubmit()');
await wait('document.querySelectorAll("#om-rows tr").length===1');
assert.ok(calls.some(c=>c.includes('buyerIln=0012345678901')&&c.includes('isValid=false')));
await run('document.getElementById("om-next").click()');await wait('document.getElementById("om-page").textContent.includes("Страница 2")');
await run('document.getElementById("om-filters").reset()');await wait('document.getElementById("om-page").textContent.includes("Страница 1") && document.querySelectorAll("#om-rows tr").length===1');
assert.ok(!calls.at(-1).includes('buyerIln'));
fixture.isRead=false;failRead=true;
await run('document.querySelector(".om-open").click()');await wait('document.getElementById("om-detail-state").textContent.includes("Не удалось отметить")');
assert.equal(errors.length,0,JSON.stringify(errors));
console.log('PASS: filters, pagination, reset, 150 lines, decimals, invalid XML, read success/failure, download, mobile, XSS');ws.close();
