import {api,uid,entity,id} from './api.js';
/** No browser storage: only the last confirmed server revision is recoverable. */
export class Draft {
 constructor(onState,onSaved){this.data={animalId:null,ownerId:null,vaccination:{}};this.id=null;this.version=null;this.revision=0;this.saved=0;this.key=uid();this.onState=onState;this.onSaved=onSaved;this.timer=null;this.flight=null;this.finished=false;this.finalKey=uid();this.finalizing=false;this.pending=null;}
 restore(record){entity(record);if(record.status!=='DRAFT')throw new Error('Этот акт уже завершён. Откройте его карточку.');this.id=record.id;this.version=record.version;this.data=structuredClone(record.data);this.onState('Черновик восстановлен');}
 change(){if(this.finished)return;this.revision++;this.onState('Есть несохранённые изменения');clearTimeout(this.timer);this.timer=setTimeout(()=>this.flush().catch(()=>{}),800);}
 get dirty(){return this.revision!==this.saved;}
 async flush(){
  clearTimeout(this.timer);if(this.finished)return;
  if(this.flight){await this.flight;if(this.dirty)return this.flush();return;}
  if(!this.dirty)return;
  const attempt=this.pending||{revision:this.revision,body:structuredClone(this.data),key:this.id?uid():this.key,version:this.version};this.pending=attempt;
  const {revision,body}=attempt;this.onState('Сохранение черновика…');
  this.flight=(async()=>{
   try {
    const record=entity(await api(this.id?'/acts/'+id(this.id)+'/draft':'/acts/drafts',{method:this.id?'PUT':'POST',body:{data:body},key:attempt.key,version:attempt.version}));
    if(record.status!=='DRAFT'||record.version===undefined)throw new Error('Интегра не подтвердила черновик и его версию.');
    this.id=record.id;this.version=record.version;this.saved=revision;this.pending=null;this.onSaved(record);this.onState(this.dirty?'Есть несохранённые изменения':'Черновик сохранён в Интегре');
   }catch(e){if(e.status>=400&&e.status<500){this.pending=null;if(!this.id)this.key=uid();}this.onState('Черновик не сохранён: '+e.message,true);throw e;}
   finally{this.flight=null;}
  })();
  await this.flight;if(this.dirty)return this.flush();
 }
 async finalize(){
  if(this.finalizing||this.finished)return null;this.finalizing=true;
  try {await this.flush();if(!this.id)throw new Error('Сначала заполните данные акта.');
   const record=entity(await api('/acts/'+id(this.id)+'/finalize',{method:'POST',body:{},key:this.finalKey,version:this.version}));
   if(record.status!=='NEW'||!record.number)throw new Error('Интегра не подтвердила номер и статус нового акта.');
   this.finished=true;clearTimeout(this.timer);this.onState('Акт создан');return record;
  }catch(e){if(e.status===400||e.status===422)this.finalKey=uid();throw e;}finally{this.finalizing=false;}
 }
}
