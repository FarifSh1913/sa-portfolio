import assert from 'node:assert/strict';
import {writeFile} from 'node:fs/promises';
const tabs=await(await fetch((process.env.CDP_URL||'http://127.0.0.1:9247')+'/json')).json();
const ws=new WebSocket(tabs.find(t=>t.type==='page').webSocketDebuggerUrl);await new Promise(r=>ws.addEventListener('open',r,{once:true}));
let seq=0;const pending=new Map(),errors=[],calls=[];let interceptError;
ws.addEventListener('message',event=>{const m=JSON.parse(event.data);if(m.id){const p=pending.get(m.id);pending.delete(m.id);m.error?p.reject(m.error):p.resolve(m.result);}else if(m.method==='Runtime.exceptionThrown'){errors.push(m.params);console.error(JSON.stringify(m.params));}});
function cmd(method,params={}){return new Promise((resolve,reject)=>{const id=++seq;pending.set(id,{resolve,reject});ws.send(JSON.stringify({id,method,params}));});}
async function run(expression){const r=await cmd('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});if(r.exceptionDetails)throw Error(JSON.stringify(r.exceptionDetails));return r.result.value;}
async function wait(expression){for(let i=0;i<120;i++){if(interceptError)throw interceptError;if(await run(expression))return;await new Promise(r=>setTimeout(r,100));}console.error({errors,calls,body:await run('document.body.innerText'),ready:await run('document.readyState')});throw Error('Timeout: '+expression);}
async function click(label,scope='#vet-field-root'){await run(`(()=>{const b=[...document.querySelectorAll(${JSON.stringify(scope+' button, '+scope+' a')})].find(b=>b.textContent===${JSON.stringify(label)}&&!b.disabled&&!b.closest('[hidden]'));if(!b)throw Error('Missing button: '+${JSON.stringify(label)});b.click();})()`);}
async function fill(name,value,scope='#vet-field-root'){await run(`(()=>{const e=document.querySelector(${JSON.stringify(scope+' [name="'+name+'"]')});e.value=${JSON.stringify(value)};e.dispatchEvent(new Event('input',{bubbles:true}));e.dispatchEvent(new Event('change',{bubbles:true}));})()`);}
const origin=process.env.APP_URL||'http://127.0.0.1:8113';
async function go(path){await run('window.__vetTestNavigation=true');await cmd('Page.navigate',{url:origin+'/section/vet-field'+path});await wait('!window.__vetTestNavigation && document.getElementById("vet-field-screen")?.getAttribute("aria-busy")==="false"');}
const permissions={edit:true,delete:true,print:true,email:true};
let animal={id:'a1',version:1,name:'Животное 1',identifier:'000123',speciesId:'species1',speciesName:'Вид 1',passportNumber:null,permissions,acts:[]};
let owner={id:'o1',version:1,type:'PERSON',typeName:'Физическое лицо',name:'Владелец 1',phone:'+70000000000',email:'owner@example.org',permissions,animals:[],acts:[]};
let vaccine={id:'v1',version:1,name:'Вакцина 1',manufacturerName:'Производитель 1',expiryDate:'2027-05-01',batch:'B1',certificates:[{id:'c1',name:'Сертификат'}],permissions};
let draftRecord,contextAvailable=true,duplicates=false,failSave=false;
const ctx={user:{name:'Специалист',specialistId:'s1',departmentId:'dep1',departmentName:'Группа'},permissions:['animals.create','owners.create','acts.create','vaccines.create','diseases.create','manufacturers.create'],capabilities:{passportOcr:true,print:true,email:true,recentAnimals:true},validation:{animals:{required:['speciesId']},owners:{required:['name']},vaccination:{required:['vaccineId','diseaseId','date','specialistId']}}};
const list=items=>({items,page:0,size:20,total:items.length});
ws.addEventListener('message',async event=>{const m=JSON.parse(event.data);if(m.method!=='Fetch.requestPaused')return;
 try{const {requestId,request}=m.params,url=new URL(request.url),path=url.pathname.replace('/api/vet-field','');const method=request.method;calls.push({path,method,query:url.search,body:request.postData,headers:request.headers});let data={},status=200,type='application/json';
 if(path==='/context'){if(!contextAvailable){status=503;data={message:'Функция недоступна'};}else data=ctx;}
 else if(path==='/home')data={recentActs:[],recentAnimals:[animal],draftCount:draftRecord?.status==='DRAFT'?1:0,resumeDraft:draftRecord};
 else if(path==='/lookups')data=list([{id:url.searchParams.get('type')==='species'?'species1':url.searchParams.get('type')==='specialists'?'s1':'lookup1',name:'Справочник 1'}]);
 else if(path==='/owners/duplicates')data=list(duplicates?[owner]:[]);
 else if(path==='/passport/recognize')data={fields:{speciesId:'species1',speciesName:'Вид 1',name:'Из паспорта',identifier:'000456',passportNumber:'VP-123'}};
 else if(path.endsWith('/viewed')){status=204;data=null;}
 else if(path==='/animals/a1/owner'){animal={...animal,ownerId:JSON.parse(request.postData).ownerId,ownerName:owner.name,version:animal.version+1};data=animal;}
 else if(path==='/acts/drafts'){if(failSave){status=503;data={message:'Не удалось сохранить'};}else{draftRecord={id:'d1',status:'DRAFT',version:1,...JSON.parse(request.postData),permissions};data=draftRecord;}}
 else if(path==='/acts/d1/draft'){draftRecord={...draftRecord,...JSON.parse(request.postData),version:draftRecord.version+1};data=draftRecord;}
 else if(path==='/acts/d1/finalize'){draftRecord={...draftRecord,version:draftRecord.version+1,status:'NEW',number:'АКТ-001',animalName:animal.name,ownerName:owner.name,ownerEmail:owner.email,diseaseName:'Заболевание 1',vaccineName:vaccine.name};data=draftRecord;}
 else if(path.endsWith('/email'))data={deliveryId:'mail1',status:'QUEUED'};
 else if(path.endsWith('/print')||path.endsWith('/content')){type='application/pdf';data='%PDF-1.4\n%%EOF';}
 else if(path==='/acts/d1')data=draftRecord;
 else if(path==='/acts')data={items:draftRecord?[draftRecord]:[],page:Number(url.searchParams.get('page')),size:20,total:draftRecord?1:0};
 else if(path==='/animals'&&method==='GET')data={...list([animal]),page:Number(url.searchParams.get('page')),total:21};
 else if(path==='/owners'&&method==='GET')data=list([owner]);
 else if(path==='/vaccines'&&method==='GET')data=list([vaccine]);
 else if(path==='/diseases'&&method==='GET')data=list([{id:'disease1',name:'Заболевание 1',permissions}]);
 else if(path==='/manufacturers'&&method==='GET')data=list([{id:'m1',name:'Производитель 1',permissions}]);
 else if(path==='/animals'&&method==='POST'){animal={...animal,...JSON.parse(request.postData)};data=animal;}
 else if(path==='/owners'&&method==='POST'){owner={...owner,...JSON.parse(request.postData)};data=owner;}
 else if(path==='/animals/a1'&&method==='PUT'){animal={...animal,...JSON.parse(request.postData),version:animal.version+1};data=animal;}
 else if(path==='/animals/a1'&&method==='DELETE'){status=409;data={message:'Есть связанные акты'};}
 else if(path==='/animals/a1')data=animal;
 else if(path==='/owners/o1')data=owner;
 else if(path==='/vaccines/v1')data=vaccine;
 else {status=404;data={message:'Нет API '+path};}
 await cmd('Fetch.fulfillRequest',{requestId,responseCode:status,responseHeaders:[{name:'Content-Type',value:type}],body:Buffer.from(data===null?'':type==='application/pdf'?data:JSON.stringify(data)).toString('base64')});
 }catch(e){interceptError=e;}
});
await cmd('Runtime.enable');errors.length=0;await cmd('Page.enable');await cmd('Fetch.enable',{patterns:[{urlPattern:'*/api/vet-field/*',requestStage:'Request'}]});
await cmd('Emulation.setDeviceMetricsOverride',{width:1280,height:900,deviceScaleFactor:1,mobile:false});
await go('');await wait('document.querySelector(".vet-field-quick")');
await writeFile('/private/tmp/vet-field-home.png',Buffer.from((await cmd('Page.captureScreenshot',{format:'png'})).data,'base64'));
await go('/acts/new');await click('＋ Добавить животное');
assert.equal(await run('document.querySelector("#vet-field-dialog [name=passportNumber]").required'),false);
await fill('name','Животное без паспорта','#vet-field-dialog');
await run('document.querySelector("#vet-field-dialog [name=speciesId]").dispatchEvent(new Event("focus"))');await wait('document.querySelector("#vet-field-dialog .vet-field-result button")');await click('Выбрать','#vet-field-dialog');await click('Сохранить','#vet-field-dialog');await wait('!document.getElementById("vet-field-dialog").open');
await wait('location.search.includes("draft=d1")');assert.equal(draftRecord.data.animalId,'a1');
await click('Продолжить →');await click('＋ Добавить владельца');await fill('name','Владелец новый','#vet-field-dialog');await fill('email','owner@example.org','#vet-field-dialog');duplicates=true;await click('Сохранить','#vet-field-dialog');await wait('document.getElementById("vet-field-dialog-body").textContent.includes("возможные дубли")');await click('Проверено: это другой владелец','#vet-field-dialog');await click('Сохранить','#vet-field-dialog');await wait('!document.getElementById("vet-field-dialog").open');
await click('Продолжить →');await wait('document.querySelector("[name=vaccineId]")?.closest("form").parentElement.hidden===false');
for(const name of ['diseaseId','vaccineId','unit']){await run(`document.querySelector('[name=${name}]').dispatchEvent(new Event("focus"))`);await wait(`document.querySelector('[name=${name}]').closest('label').parentElement.querySelector('.vet-field-result button')`);await run(`document.querySelector('[name=${name}]').closest('label').parentElement.querySelector('.vet-field-result button').click()`);}
await fill('dose','2.5000');await fill('batch','B1');await click('Сохранить черновик');await wait('document.querySelector(".vet-field-save")?.textContent.includes("сохранён")');
assert.equal(draftRecord.data.vaccination.unit,'lookup1');await click('☰');await click('☰');assert.equal(await run('document.querySelector("[name=dose]").value'),'2.5000');
await run('window.__vetTestNavigation=true');await cmd('Page.reload');await wait('!window.__vetTestNavigation && document.getElementById("vet-field-screen")?.getAttribute("aria-busy")==="false"');assert.equal(await run('document.querySelector("[name=dose]").value'),'2.5000');
await click('Продолжить →');await click('Продолжить →');await click('Продолжить →');await wait('document.getElementById("vet-field-screen").textContent.includes("Проверьте и создайте")');
await run(`(()=>{const b=[...document.querySelectorAll('button')].find(x=>x.textContent==='Создать акт');b.click();b.click();})()`);
await wait('document.getElementById("vet-field-screen").textContent.includes("Акт создан")');assert.equal(calls.filter(c=>c.path.endsWith('/finalize')).length,1);
await click('Отправить на e-mail владельца');await click('Отправить','#vet-field-dialog');await wait('document.getElementById("vet-field-dialog-body").textContent.includes("очередь")');await click('✕','#vet-field-dialog');
await click('Распечатать акт');await wait('document.querySelector(".vet-field-document")');assert.ok(calls.some(c=>c.path.endsWith('/print')));await click('✕','#vet-field-dialog');
await go('/animals');await wait('document.querySelector("tbody tr")');
const searchesBefore=calls.filter(c=>c.path==='/animals').length;
await run(`(()=>{const input=document.querySelector('.vet-field-search input');for(const value of ['Ж','Жи','Жив']){input.value=value;input.dispatchEvent(new Event('input',{bubbles:true}));}})()`);
await wait('document.querySelector("tbody tr") && document.querySelector(".vet-field-search input").value==="Жив"');await new Promise(r=>setTimeout(r,500));assert.equal(calls.filter(c=>c.path==='/animals').length,searchesBefore+1);assert.ok(calls.filter(c=>c.path==='/animals').at(-1).query.includes('q='));
await click('Далее →');await wait('document.querySelector(".vet-field-pagination span").textContent.startsWith("2 / ") && document.querySelector("tbody tr")');assert.ok(calls.some(c=>c.path==='/animals'&&c.query.includes('page=1')));
await click('Открыть');await wait('document.getElementById("vet-field-dialog-body").textContent.includes("История вакцинаций")');await click('Редактировать','#vet-field-dialog');await fill('name','Изменённое животное','#vet-field-dialog');await click('Сохранить','#vet-field-dialog');await wait('!document.getElementById("vet-field-dialog").open');assert.equal(animal.name,'Изменённое животное');
await wait('document.querySelector("tbody tr")');await click('Открыть');await wait('document.getElementById("vet-field-dialog-body").textContent.includes("Удалить")');await click('Удалить','#vet-field-dialog');await click('Удалить','#vet-field-dialog');await wait('document.getElementById("vet-field-dialog-body").textContent.includes("связанные акты")');await click('✕','#vet-field-dialog');
await go('/animals');await wait('document.querySelector("tbody tr")');await click('Открыть');await wait('document.getElementById("vet-field-dialog-body").textContent.includes("Сканировать паспорт")');await click('Сканировать паспорт','#vet-field-dialog');
await run(`(()=>{const input=document.querySelector('#vet-field-dialog input[type=file]'),dt=new DataTransfer();dt.items.add(new File(['test-image'],'passport.jpg',{type:'image/jpeg'}));input.files=dt.files;})()`);
await click('Распознать страницу','#vet-field-dialog');await wait('document.getElementById("vet-field-dialog-body").textContent.includes("Подтвердить и заполнить")');await click('Подтвердить и заполнить поля','#vet-field-dialog');assert.equal(await run('document.querySelector("#vet-field-dialog [name=passportNumber]").value'),'VP-123');await click('Сохранить','#vet-field-dialog');await wait('!document.getElementById("vet-field-dialog").open');assert.equal(animal.identifier,'000456');
await go('/vaccination');await wait('document.querySelector("tbody tr")');await click('Открыть');await wait('document.getElementById("vet-field-dialog-body").textContent.includes("Просмотреть сертификат")');await click('Просмотреть сертификат · Сертификат','#vet-field-dialog');await wait('document.querySelector(".vet-field-document")');assert.ok(calls.some(c=>c.path==='/certificates/c1/content'));await click('✕','#vet-field-dialog');
await cmd('Emulation.setDeviceMetricsOverride',{width:820,height:1180,deviceScaleFactor:1,mobile:false});await go('');assert.ok(await run('document.documentElement.scrollWidth<=innerWidth'));
await writeFile('/private/tmp/vet-field-portrait.png',Buffer.from((await cmd('Page.captureScreenshot',{format:'png'})).data,'base64'));
await go('/acts/new');assert.ok(await run('document.documentElement.scrollWidth<=innerWidth'));await writeFile('/private/tmp/vet-field-wizard.png',Buffer.from((await cmd('Page.captureScreenshot',{format:'png'})).data,'base64'));
contextAvailable=false;await go('/acts/new');assert.ok(await run('document.getElementById("vet-field-screen").textContent.includes("Функция недоступна")'));
assert.equal(errors.length,0,JSON.stringify(errors));assert.ok(calls.filter(c=>c.method!=='GET').every(c=>Object.keys(c.headers).some(k=>k.toLowerCase()==='idempotency-key')));
console.log('PASS: home, inline animal/owner, no passport, OCR confirmation, duplicates, linking, autosave, restore, sidebar state, finalize once, email, PDF, pagination, edit, delete conflict, certificate, tablet portrait, API unavailable');ws.close();
