import {test} from 'node:test';
import assert from 'node:assert/strict';
globalThis.document={getElementById:()=>({dataset:{api:'/api/vet-field'}}),querySelector:()=>null};
const {Draft}=await import('../../main/resources/static/vet-field/draft.js');
const response=data=>new Response(JSON.stringify(data),{status:200,headers:{'Content-Type':'application/json'}});
test('serializes autosave, keeps edits made during request, finalizes once',async()=>{
 const calls=[];let release;globalThis.fetch=async(path,options)=>{calls.push({path,options,body:JSON.parse(options.body)});if(calls.length===1)await new Promise(r=>release=r);return response(path.endsWith('finalize')?{id:'d1',status:'NEW',number:'ACT-1'}:{id:'d1',status:'DRAFT',version:calls.length});};
 const draft=new Draft(()=>{},()=>{});draft.data.animalId='a1';draft.change();const saved=draft.flush();
 await new Promise(r=>setTimeout(r,0));draft.data.ownerId='o1';draft.change();release();await saved;
 assert.equal(calls.length,2);assert.equal(calls[0].path,'/api/vet-field/acts/drafts');assert.equal(calls[1].path,'/api/vet-field/acts/d1/draft');assert.equal(calls[1].body.data.ownerId,'o1');assert.equal(draft.dirty,false);
 await Promise.all([draft.finalize(),draft.finalize()]);assert.equal(calls.filter(c=>c.path.endsWith('/finalize')).length,1);assert.equal(draft.finished,true);
});
test('unknown POST outcome retains payload and key, then saves later changes',async()=>{
 const calls=[];globalThis.fetch=async(path,options)=>{calls.push({path,options});if(calls.length===1)throw Error('network');return response({id:'d2',status:'DRAFT',version:calls.length});};
 const draft=new Draft(()=>{},()=>{});draft.data.animalId='a1';draft.change();await assert.rejects(draft.flush());assert.equal(draft.dirty,true);
 draft.data.ownerId='o2';draft.change();await draft.flush();assert.equal(calls[0].options.headers['Idempotency-Key'],calls[1].options.headers['Idempotency-Key']);assert.equal(calls[0].options.body,calls[1].options.body);assert.equal(JSON.parse(calls[2].options.body).data.ownerId,'o2');assert.equal(draft.dirty,false);
});
test('conflict does not invent successful save or clear dirty state',async()=>{
 globalThis.fetch=async()=>new Response(JSON.stringify({message:'Конфликт'}),{status:409});const draft=new Draft(()=>{},()=>{});draft.restore({id:'d3',status:'DRAFT',version:2,data:{animalId:'a1',vaccination:{}}});draft.change();await assert.rejects(draft.flush());assert.equal(draft.dirty,true);assert.equal(draft.version,2);clearTimeout(draft.timer);
});

test('validation rejection allows corrected draft instead of replaying invalid payload forever',async()=>{
 const calls=[];globalThis.fetch=async(path,options)=>{calls.push(options);if(calls.length===1)return new Response(JSON.stringify({message:'Некорректное поле'}),{status:422});return response({id:'d4',status:'DRAFT',version:1});};
 const draft=new Draft(()=>{},()=>{});draft.data.vaccination.dose='bad';draft.change();await assert.rejects(draft.flush());
 draft.data.vaccination.dose='2.5';draft.change();await draft.flush();assert.equal(JSON.parse(calls[1].body).data.vaccination.dose,'2.5');assert.notEqual(calls[0].headers['Idempotency-Key'],calls[1].headers['Idempotency-Key']);assert.equal(draft.dirty,false);
});
