import {readFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
import {test} from 'node:test';

globalThis.document = {getElementById:()=>({dataset:{api:'/api/presentation',uploadTimeout:'123456'}}),querySelector:()=>null};
const source = await readFile(new URL('../../main/resources/static/presentation/api.js',import.meta.url),'utf8');
const api = await import('data:text/javascript;base64,'+Buffer.from(source).toString('base64'));

test('large files retain type/signature checks without former business caps',async()=>{
  const mp4=new File([new Uint8Array([0,0,0,24,102,116,121,112,105,115,111,109]),new Uint8Array(11*1024*1024)],'демо.mp4',{type:'video/mp4'});
  const png=new File([new Uint8Array([137,80,78,71,13,10,26,10]),new Uint8Array(6*1024*1024)],'демо.png',{type:'image/png'});
  await api.validateFile(mp4,'media');await api.validateFile(png,'image');
  await assert.rejects(api.validateFile(new File(['bad'],'bad.mp4',{type:'video/mp4'}),'media'),/MIME/);
  await assert.rejects(api.validateFile(new File(['GIF89a'],'bad.gif',{type:'image/gif'}),'image'),/формата/);
});

test('multipart passes untouched with browser boundary and configured upload timeout',async()=>{
  const timeouts=[],original=AbortSignal.timeout;
  AbortSignal.timeout=ms=>{timeouts.push(ms);return new AbortController().signal;};
  const body=new FormData();body.append('mediaKey','slide.advantages');
  body.append('file',new File(['GIF89a'],'демо.gif',{type:'image/gif'}));
  globalThis.fetch=async(url,options)=>{
    assert.equal(url,'/api/presentation/media');assert.equal(options.body,body);
    assert.equal(options.headers.has('Content-Type'),false);
    assert.equal(options.body.get('file').name,'демо.gif');
    return new Response('{"fileId":"test"}',{headers:{'Content-Type':'application/json'}});
  };
  try {await api.request('/media',{method:'POST',body});assert.deepEqual(timeouts,[123456]);}
  finally {AbortSignal.timeout=original;}
});

 test('backend error details never become user feedback',async()=>{
  globalThis.fetch=async()=>new Response(JSON.stringify({message:'RAW_BACKEND_SECRET: stack trace'}),{status:503});
  await assert.rejects(api.request('/projects'),error=>{
    assert.equal(api.errorMessage(error),'Сейчас не удалось выполнить действие. Попробуйте ещё раз.');
    assert.equal(api.errorMessage(error).includes('RAW_BACKEND_SECRET'),false);return true;
  });
 });
