import{base,mediaUrl,request,validateFile,feedback,loading,element}from'./api.js';
class MediaArea{
 constructor(root,auto=false){this.root=root;this.auto=auto;this.screen=root.querySelector('.p-media-screen');this.status=root.querySelector('.p-media-status');this.upload=root.querySelector('[data-upload]');this.generation=0;this.key=null;this.upload.onclick=()=>this.pick();}
 clear(){this.controller?.abort();this.controller=new AbortController();this.generation++;this.screen.querySelectorAll('video').forEach(v=>{v.pause();v.removeAttribute('src');v.load();});this.screen.replaceChildren();this.status.replaceChildren();this.upload.disabled=false;return this.generation;}
 dispose(){this.clear();this.key=null;}
 async open(key){this.key=key;const version=this.clear();loading(this.status);const signal=this.controller.signal;try{
  const response=await fetch(mediaUrl(key),{headers:{Range:'bytes=0-0'},credentials:'same-origin',cache:'no-store',signal:AbortSignal.any([signal,AbortSignal.timeout(40000)])});
  const type=(response.headers.get('Content-Type')||'').split(';')[0];await response.body?.cancel();if(version!==this.generation)return;
  this.status.replaceChildren();if(response.status===404)return;if(!response.ok)throw Error(response.status===403?'Недостаточно прав для просмотра медиа.':'Не удалось получить медиа из Интегры.');
  if(!['video/mp4','video/webm','image/gif'].includes(type))throw Error('Получен неподдерживаемый тип медиа.');
  const video=type.startsWith('video/'),media=element(video?'video':'img');if(video){media.controls=!this.auto;media.autoplay=this.auto;media.muted=this.auto;media.loop=this.auto;media.playsInline=true;media.preload='metadata';}else media.alt=this.key;
  media.onerror=()=>{if(version===this.generation){this.screen.replaceChildren();this.status.replaceChildren();}};media.src=mediaUrl(key);this.screen.append(media);
  if(video&&this.auto)media.play().catch(()=>{});
  if(!video&&!this.auto){const expand=element('button',undefined,'p-icon p-expand-gif');expand.type='button';expand.title='Развернуть изображение';expand.setAttribute('aria-label','Развернуть изображение');const ic=element('i',undefined,'bi bi-arrows-fullscreen');expand.append(ic);expand.onclick=()=>this.screen.requestFullscreen?.().catch(()=>{});this.screen.append(expand);}
 }catch(error){if(version===this.generation&&error.name!=='AbortError'){this.screen.replaceChildren();this.status.replaceChildren();}}}
 pick(){if(!this.key||this.upload.disabled)return;const key=this.key,version=this.generation;const input=element('input');input.type='file';input.accept='video/mp4,video/webm,image/gif';input.onchange=async()=>{const file=input.files[0];if(!file||version!==this.generation)return;try{await validateFile(file,'media');if(version!==this.generation)return;this.upload.disabled=true;loading(this.status,'Загрузка файла…');const data=new FormData();data.append('mediaKey',key);data.append('file',file);await request('/media',{method:'POST',body:data,signal:this.controller.signal});if(version!==this.generation)return;await this.open(key);if(this.key===key&&!this.status.textContent)this.status.textContent='Файл обновлён.';}catch(error){if(version===this.generation&&error.name!=='AbortError')feedback(this.status,error);}finally{if(version===this.generation)this.upload.disabled=false;}};input.click();}
}
export function createMedia(){const dialog=document.getElementById('p-media-dialog'),modal=new MediaArea(dialog),autos=new Map();document.querySelectorAll('.p-auto').forEach(n=>autos.set(n,new MediaArea(n,true)));
 dialog.addEventListener('close',()=>{if(!dialog.open)modal.dispose();});
 document.getElementById('p-stage').addEventListener('click',event=>{const button=event.target.closest('[data-media-key]');if(!button)return;document.getElementById('p-media-title').textContent=button.dataset.title;dialog.showModal();modal.open(button.dataset.mediaKey);});
 return{enter(slide){const areas=[...slide.querySelectorAll('.p-auto')];areas.forEach(n=>autos.get(n).open(n.dataset.autoKey));return()=>areas.forEach(n=>autos.get(n).dispose());},close(){if(dialog.open)dialog.close();modal.dispose();}};
}
