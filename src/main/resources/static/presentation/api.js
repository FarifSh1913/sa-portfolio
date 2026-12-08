const root=document.getElementById('presentation');
export const base=root.dataset.api;
const uploadTimeout=Number(root.dataset.uploadTimeout);
export const mediaUrl=key=>base+'/media?mediaKey='+encodeURIComponent(key);
export function element(tag,text,cls){const n=document.createElement(tag);if(text!==undefined)n.textContent=text;if(cls)n.className=cls;return n;}
export function errorMessage(error){return error.userMessage||'Сейчас не удалось выполнить действие. Попробуйте ещё раз.';}
export async function request(path,options={}){
 const timeout=AbortSignal.timeout(options.body instanceof FormData?uploadTimeout:40000),signal=options.signal?AbortSignal.any([options.signal,timeout]):timeout;
 const headers=new Headers(options.headers);const token=document.querySelector('meta[name="_csrf"]'),name=document.querySelector('meta[name="_csrf_header"]');if(token&&name)headers.set(name.content,token.content);
 let response;try{response=await fetch(base+path,{...options,headers,signal,credentials:'same-origin',cache:'no-store'});}catch(e){if(e.name==='AbortError'||e.name==='TimeoutError')throw e;throw Error('Нет соединения с сервером. Повторите запрос.');}
 if(!response.ok){const descriptions={400:'Проверьте поля формы.',401:'Войдите, чтобы продолжить.',403:'Действие недоступно.',409:'Обновите запись и повторите действие.',413:'Файл слишком большой для загрузки.',415:'Выберите файл поддерживаемого формата.',422:'Проверьте поля формы.',429:'Попробуйте немного позже.'};const error=new Error('Request failed');error.userMessage=descriptions[response.status]||'Сейчас не удалось выполнить действие. Попробуйте ещё раз.';throw error;}
 if(response.status===204)return null;return response.json();
}
function validation(message){const error=new Error(message);error.userMessage=message;return error;}
export async function validateFile(file,kind){
 const types=kind==='media'?['video/mp4','video/webm','image/gif']:['image/png','image/jpeg','image/webp'];
 if(!file||!file.size)throw validation('Выберите непустой файл.');if(!types.includes(file.type))throw validation('Выберите файл поддерживаемого формата.');
 const bytes=new Uint8Array(await file.slice(0,32).arrayBuffer()),ascii=String.fromCharCode(...bytes);
 const matches={'video/mp4':ascii.slice(4,8)==='ftyp','video/webm':bytes[0]===26&&bytes[1]===69&&bytes[2]===223&&bytes[3]===163,'image/gif':/^GIF8[79]a/.test(ascii),'image/png':bytes[0]===137&&ascii.slice(1,8)==='PNG\r\n\x1a\n','image/jpeg':bytes[0]===255&&bytes[1]===216&&bytes[2]===255,'image/webp':ascii.startsWith('RIFF')&&ascii.slice(8,12)==='WEBP'};
 if(!matches[file.type])throw validation('Содержимое файла не соответствует MIME-типу.');
}
export function feedback(container,error,retry){container.replaceChildren(element('span',errorMessage(error),'p-message-error'));if(retry){const b=element('button','Повторить','p-action');b.type='button';b.onclick=retry;container.append(b);}}
export function loading(container,message='Загрузка…'){container.replaceChildren(element('span',message,'p-loading'));}
