const root=document.getElementById('vet-field-root');
export class ApiError extends Error { constructor(message,status,fields={}){super(message);this.status=status;this.fields=fields;} }
export const uid=()=>crypto.randomUUID();
export const pendingKeys=new Map();
export async function api(path,{method='GET',body,key,version,signal,binary=false}={}) {
 const signature=method+' '+path+' '+(body instanceof FormData?'upload':JSON.stringify(body));
 if(method!=='GET'&&!key){key=pendingKeys.get(signature)||uid();pendingKeys.set(signature,key);}
 const headers={'X-Correlation-ID':uid()};
 if(key)headers['Idempotency-Key']=key;
 if(version!==undefined&&version!==null)headers['If-Match']=String(version);
 if(body && !(body instanceof FormData))headers['Content-Type']='application/json';
 const csrf=document.querySelector('meta[name="_csrf"]'),csrfHeader=document.querySelector('meta[name="_csrf_header"]');
 if(csrf&&csrfHeader)headers[csrfHeader.content]=csrf.content;
 for(let attempt=0;;attempt++) {
  let response;
  try {response=await fetch(root.dataset.api+path,{method,headers,body:body instanceof FormData?body:body?JSON.stringify(body):undefined,signal,cache:'no-store',credentials:'same-origin'});}
  catch(e){if(e.name==='AbortError')throw e;if(method==='GET'&&attempt===0){await new Promise(r=>setTimeout(r,400));continue;}throw new ApiError('Нет связи с Интегрой. Сохранение не подтверждено. Повторите попытку с теми же данными.',0);}
  if(method==='GET'&&attempt===0&&[502,503,504].includes(response.status)){await new Promise(r=>setTimeout(r,400));continue;}
  if(!response.ok){let error={};try{error=await response.json();}catch(_){} throw new ApiError(error.message||'Операция недоступна. HTTP '+response.status,response.status,error.fieldErrors);}
  pendingKeys.delete(signature);
  if(binary)return response;
  if(response.status===204)return null;
  try{return await response.json();}catch(_){throw new ApiError('Интегра вернула некорректный ответ. Результат операции не подтверждён.',502);}
 }
}
export const query=data=>'?'+new URLSearchParams(Object.entries(data).filter(([,v])=>v!==''&&v!==null&&v!==undefined));
export const id=value=>encodeURIComponent(String(value));
export function pageData(data){if(!data||!Array.isArray(data.items)||!Number.isInteger(data.total)||data.total<0)throw new ApiError('Некорректный ответ реестра Интегры.',502);return data;}
export function entity(data){if(!data||typeof data.id!=='string'||!data.id)throw new ApiError('Интегра не подтвердила сохранение записи.',502);return data;}
export async function documentView(path,title){
 const response=await api(path,{binary:true});
 if(!(response.headers.get('Content-Type')||'').toLowerCase().includes('application/pdf'))throw new ApiError('API должен вернуть документ в формате PDF.',502);
 const url=URL.createObjectURL(await response.blob());
 const tab=window.open(url,'_blank','noopener');
 // A visible link works when the browser blocks the asynchronous popup.
 return {url,title,tab};
}
