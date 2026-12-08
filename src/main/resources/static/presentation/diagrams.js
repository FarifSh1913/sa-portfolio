import {architectureLogos} from './architecture-logos.js';
import {scenarioAnimation,meshAnimation} from './scene-refinements.js';
const NS='http://www.w3.org/2000/svg';
const logo=document.getElementById('presentation').dataset.logo;
const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
function svg(tag,attrs={}){const n=document.createElementNS(NS,tag);for(const[k,v]of Object.entries(attrs))n.setAttribute(k,v);return n;}
function layer(root,w=1000,h=600){const s=svg('svg',{viewBox:`0 0 ${w} ${h}`,class:'p-diagram-svg','aria-hidden':'true',preserveAspectRatio:'none'});root.replaceChildren(s);return s;}
function node(root,label,ic,x,y,w=155,center=false){const n=document.createElement('div');n.className='p-node'+(center?' p-node-center':'');n.style.width=w/10+'%';position(n,x,y);if(center){const im=document.createElement('img');im.src=logo;im.alt='Интегра';n.append(im);}else{const i=document.createElement('i');i.className='bi bi-'+ic;i.setAttribute('aria-hidden','true');const t=document.createElement('span');t.textContent=label;n.append(i,t);}root.append(n);return n;}
function position(n,x,y){n.style.left=x/10+'%';n.style.top=y/6+'%';}
function line(s,a,b){const p=svg('path',{d:`M ${a[0]} ${a[1]} L ${b[0]} ${b[1]}`,class:'p-wire'});s.append(p);return p;}
function ball(s){const b=svg('circle',{r:6,class:'p-pulse'});s.append(b);return b;}
function move(b,a,c,t){b.setAttribute('cx',a[0]+(c[0]-a[0])*t);b.setAttribute('cy',a[1]+(c[1]-a[1])*t);}
function frame(fn){let handle,active=true,start=performance.now();function tick(now){if(!active)return;fn(Math.max(0,(now-start)/1000)*.8);if(!reduced&&active)handle=requestAnimationFrame(tick);}handle=requestAnimationFrame(tick);return()=>{active=false;cancelAnimationFrame(handle);};}
function pulses(s,edges){const dots=edges.map(()=>ball(s));return frame(t=>edges.forEach(([a,b],i)=>move(dots[i],a,b,((t*.16+i*.23)%1))));}
export function enterDiagram(slide){const clean=[];const root=slide.querySelector('[data-diagram]');if(root?.dataset.diagram==='mesh')clean.push(meshAnimation(root,{layer,svg,line,ball,move,frame}));
 if(root){switch(root.dataset.diagram){case'title':clean.push(title(root));break;case'esb':clean.push(esb(root));break;case'comparison':clean.push(comparison(root));break;case'architecture':clean.push(architecture(root));break;case'standard':clean.push(standard(root));break;}}
 slide.querySelectorAll('[data-scenario]').forEach(r=>clean.push(scenario(r)));
 if(slide.querySelector('.p-support'))clean.push(support(slide.querySelector('.p-support')));
 const counts=slide.querySelectorAll('[data-count]');if(counts.length){let stop=()=>{};stop=frame(t=>{counts.forEach(n=>n.textContent=String(Math.round(Number(n.dataset.count)*(reduced?1:Math.min(1,t/1.3)))));if(t>=1.3||reduced)stop();});clean.push(stop);}
 return()=>clean.forEach(fn=>fn());
}
function title(root){const s=layer(root),center=[500,300],data=[['Kafka','diagram-3',160,90],['PostgreSQL','database',430,55],['RabbitMQ','diagram-2',770,90],['Oracle','database-gear',850,300],['Telegram','telegram',790,505],['REST API','braces',500,550],['1С','building-gear',195,505],['ActiveMQ','hdd-network',130,300]];
 s.append(svg('ellipse',{cx:500,cy:300,rx:270,ry:220,class:'p-orbit'}),svg('ellipse',{cx:500,cy:300,rx:310,ry:245,class:'p-orbit'}));const edges=data.map((d,i)=>{const a=[d[2],d[3]];line(s,a,center);const n=node(root,d[0],d[1],...a,190);n.style.setProperty('--delay',i*.13+'s');return[a,center];});return pulses(s,edges);}
function esb(root){const s=layer(root);const names=['ERP','CRM','MDM','СУБД','1С','СКУД'],icons=['building','people','diagram-3','database','building-gear','shield-lock'];
 const chaos=[[160,100],[720,70],[400,270],[840,410],[160,480],[550,530]],hub=[[200,120],[500,65],[800,120],[800,480],[500,550],[200,480]],center=[500,300];
 const pairs=[[0,3],[1,4],[2,5],[0,4],[1,3],[2,4],[0,5],[1,2],[3,5]];
 const lines=pairs.map(([a,b])=>line(s,chaos[a],chaos[b])),spokes=names.map((_,i)=>line(s,hub[i],center));
 const dot=ball(s),nodes=names.map((name,i)=>node(root,name,icons[i],...chaos[i],185)),central=node(root,'','',...center,145,true);
 const cloud=document.createElement('div');cloud.className='p-error-cloud';cloud.hidden=true;root.append(cloud);
 const panel=root.closest('.p-slide'),back=panel.querySelector('[data-esb=back]'),next=panel.querySelector('[data-esb=next]'),caption=panel.querySelector('.p-scheme-caption');
 let target=0,blend=0,previous=0,phaseStart=0;const errors=['Ошибка','Сервис недоступен','Потеря данных','Ошибка формата данных','Тайм-аут','Дублирование данных'];
 function change(value){target=value;back.disabled=!value;next.disabled=!!value;caption.textContent=value?'Централизованный обмен':'Прямые связи между системами';cloud.hidden=true;phaseStart=previous;}
 back.onclick=()=>change(0);next.onclick=()=>change(1);change(0);
 const stop=frame(t=>{const dt=t-previous;previous=t;blend=reduced?target:blend+Math.sign(target-blend)*Math.min(Math.abs(target-blend),dt*1.2);
  const pos=chaos.map((p,i)=>p.map((v,j)=>v+(hub[i][j]-v)*blend));nodes.forEach((n,i)=>position(n,...pos[i]));central.style.opacity=blend;central.style.visibility=blend>.01?'visible':'hidden';
  lines.forEach((p,i)=>{const[a,b]=pairs[i];p.setAttribute('d',`M ${pos[a]} L ${pos[b]}`);p.style.opacity=(1-blend)*.38;p.style.stroke='';});
  spokes.forEach((p,i)=>{p.setAttribute('d',`M ${pos[i]} L ${center}`);p.style.opacity=blend*.65;});
  if(Math.abs(target-blend)>.01){dot.style.opacity=0;cloud.hidden=true;return;}dot.style.opacity=1;
  const local=t-phaseStart,cycle=Math.floor(local/1.25),u=(local%1.25)/1.25;
  if(target){cloud.hidden=true;dot.style.fill='';const a=cycle%6,b=(a+3)%6;u<.5?move(dot,pos[a],center,u*2):move(dot,center,pos[b],(u-.5)*2);}
  else{const k=cycle%pairs.length,[a,b]=pairs[k],bad=true;lines[k].style.opacity=1;lines[k].style.stroke=bad?'#ed6b86':'#58b9ff';dot.style.fill=bad&&u>.35?'#ed6b86':'';move(dot,pos[a],pos[b],Math.min(1,u/.7));cloud.hidden=!(bad&&u>.35);if(!cloud.hidden){cloud.style.opacity=String(Math.min(1,(u-.35)*8,(1-u)*8));cloud.textContent=errors[cycle%errors.length];position(cloud,(pos[a][0]+pos[b][0])/2,(pos[a][1]+pos[b][1])/2);}}
 });return()=>{stop();back.onclick=next.onclick=null;};}
function comparison(root){
 const s=layer(root),edges=[],center=[500,100];
 s.append(svg('rect',{x:15,y:5,width:970,height:260,rx:35,class:'p-comparison-plate'}),svg('rect',{x:15,y:360,width:970,height:235,rx:35,class:'p-comparison-plate p-manual-plate'}));
 // A single ordered hub above, independent manual connections below.
 [[130,65],[130,215],[870,65],[870,215]].forEach(([x,y])=>{node(root,'','display',x,y,105);const target=[x<500?430:570,100];line(s,[x+(x<500?55:-55),y],target);edges.push([[x+(x<500?55:-55),y],target]);});
 node(root,'','',...center,180,true);node(root,'','person',500,225,85);line(s,[500,160],[500,195]);edges.push([[500,160],[500,195]]);
 const vs=document.createElement('span');vs.className='p-vs';vs.textContent='VS';root.append(vs);
 const systems=[[140,390],[500,420],[860,380]],people=[[200,555],[500,550],[840,550]];
 systems.forEach(([x,y])=>node(root,'','display',x,y,105));people.forEach(([x,y])=>node(root,'','people',x,y,105));
 systems.forEach(([x,y],i)=>{for(const j of [i,(i+1)%3]){const to=people[j],edge=[[x,y+35],[to[0],to[1]-35]];const wire=line(s,...edge);wire.style.stroke='#b27894';edges.push(edge);}});
 const hint=document.createElement('span');hint.className='p-comparison-hint';root.append(hint);const stop=pulses(s,edges),stopHint=frame(t=>{hint.textContent=['Ручная обработка','Ошибка в данных','Ожидание'][Math.floor(t/3)%3];hint.style.opacity=String(Math.min(1,(t%3)*2,(3-t%3)*2));});return()=>{stop();stopHint();};
}
function scenario(root){return scenarioAnimation(root,{layer,svg,line,ball,move,frame});}
function group(root,title,items,x,y,w,h,cls='',delay=0){const el=document.createElement('div');el.className='p-arch-group '+cls;Object.assign(el.style,{left:x/10+'%',top:y/6+'%',width:w/10+'%',height:h/6+'%'});el.style.setProperty('--delay',delay+'s');if(title){const h=document.createElement('h3');h.textContent=title;el.append(h);}const box=document.createElement('div');box.className='p-arch-items';for(const[label,ic]of items){const t=document.createElement('div');t.className='p-technology';const source=architectureLogos[label];const i=document.createElement(source?'img':'span');if(source){i.src=new URL(source,import.meta.url).href;i.alt='';}const span=document.createElement('span');span.textContent=label;t.append(i,span);box.append(t);}el.append(box);root.append(el);return el;}
function architecture(root){const s=layer(root),edges=[[[180,80],[310,80],[310,170]],[[160,360],[200,360]],[[280,520],[330,520]],[[845,80],[660,80],[660,170]],[[865,400],[820,400]],[[765,520],[705,520]]];
 const paths=edges.map(points=>{const p=svg('path',{d:points.map((p,i)=>(i?'L':'M')+p.join(' ')).join(' '),class:'p-wire'});s.append(p);return p;});
 const shell=svg('path',{d:'M 230 170 Q 200 170 200 205 L 200 400 Q 200 430 230 430 L 310 430 Q 330 430 330 450 L 330 540 Q 330 575 365 575 L 670 575 Q 705 575 705 540 L 705 450 Q 705 430 730 430 L 785 430 Q 820 430 820 395 L 820 205 Q 820 170 785 170 Z',class:'p-architecture-shell'});s.prepend(shell);
 group(root,'Элементы инфраструктуры',[['Keycloak','key'],['Prometheus','activity'],['Kibana','bar-chart'],['Grafana','speedometer2'],['OpenSearch','search']],0,10,180,280,'p-arch-infra',1);
 group(root,'Объектные хранилища',[['S3','device-hdd']],0,300,160,125,'p-arch-storage',1.1);
 group(root,'Брокеры сообщений',[['RabbitMQ','diagram-3'],['ActiveMQ','diagram-2'],['Kafka','hdd-network'],['IBM WebSphere','boxes']],0,435,280,165,'p-arch-brokers',1.2);
 group(root,'Бизнес-системы и сервисы',[['CRM','people'],['ERP','building'],['1С','building-gear'],['Active Directory','person-lock'],['СКУД','shield-lock'],['Oracle','database']],845,10,155,330,'p-arch-business',1.3);
 group(root,'Базы данных',[['SQL','database']],865,360,135,90,'p-arch-database',1.4);
 group(root,'Внешние сервисы',[['HTTP','globe'],['SOAP','code-square'],['OpenAPI','braces']],765,475,235,120,'p-arch-services',1.5);
 group(root,'Low Code интерфейс',[['React','window']],220,205,95,205,'p-arch-core p-arch-react',.3);
 const cores=group(root,'Центральные ядра интеграционной платформы',[['Spring WebFlux','cpu'],['Spring WebFlux','cpu'],['Spring WebFlux','cpu']],355,220,290,190,'p-arch-core p-arch-engines',.5);
 group(root,'Executor',[['Python','code-slash']],690,230,110,180,'p-arch-core p-arch-executor',.7);
 group(root,'',[['MongoDB','database'],['MongoDB','database'],['PostgreSQL','database']],355,450,290,95,'p-arch-core p-arch-mongo',.9);
 const note=document.createElement('span');note.className='p-arch-note';note.style.left='34%';note.style.top='93%';note.textContent='*БД может быть заменена';root.append(note);
 for(const [a,b] of [[[315,320],[355,320]],[[645,320],[690,320]],[[400,410],[400,450]],[[500,410],[500,450]],[[600,410],[600,450]]]){paths.push(line(s,a,b));}const brand=document.createElement('img');brand.src=logo;brand.alt='Интегра';brand.className='p-arch-logo';root.append(brand);const dots=paths.map(()=>ball(s));return frame(t=>{paths.forEach((p,i)=>{const length=p.getTotalLength(),u=((Math.max(0,t-1.8)*.17+i*.14)%1),point=p.getPointAtLength(length*u);dots[i].setAttribute('cx',point.x);dots[i].setAttribute('cy',point.y);dots[i].style.opacity=t>1.8?1:0;});cores.querySelectorAll('.p-technology').forEach((n,i)=>{n.style.boxShadow=Math.floor(t)%3===i?'0 0 20px #58b9ff45':'';});});}
function standard(root){const s=layer(root),center=[490,320],data=[['Система электронного документооборота','file-earmark-text',490,40,345,'Контрагенты, контракты, тендеры, заявки и т. д.',490,155],['1С:Бухгалтерия','calculator',155,145,240,'Акты',300,210],['ClickHouse','database',800,145,220,'Реклама',685,210],['1C:ЗУП','people',115,285,205,'Данные сотрудников',295,285],['Naumen Service Desk Pro','gear',830,285,295,'Заявка на пропуск',650,240],['Axapta','building-gear',115,390,200,'',0,0],['СКУД Parsec','shield-lock',850,390,240,'',0,0],['Видеохостинги','play-btn',170,515,270,'Заявки на выплаты',300,450],['Государственная система','bank',800,515,310,'Агентства, плательщики, бренды, рекламодатели',685,455],['Почтовый сервер','envelope',490,575,300,'',0,0]];
 const edges=data.map(d=>{line(s,center,[d[2],d[3]]);return[center,[d[2],d[3]]];});data.forEach(d=>{node(root,d[0],d[1],d[2],d[3],d[4]);if(d[5]){const l=document.createElement('span');l.className='p-edge-label';l.textContent=d[5];position(l,d[6],d[7]);root.append(l);}});node(root,'','',...center,145,true);
 const dots=edges.map(()=>ball(s));return frame(t=>edges.forEach(([a,b],i)=>{const u=(t*.15+i*.1)%2;move(dots[i],a,b,u<1?u:2-u);}));}
function support(root){
 const s=root.querySelector('svg');s.setAttribute('preserveAspectRatio','none');s.replaceChildren();
 const items=[...root.querySelectorAll('.p-support-item')].sort((a,b)=>Number(a.dataset.support)-Number(b.dataset.support)),center=root.querySelector('.p-support-center');
 let handle=0,started=false;
 items.forEach(n=>n.hidden=true);center.classList.remove('is-pressed');center.setAttribute('aria-expanded','false');
 center.onclick=()=>{
  if(started)return;started=true;
  center.classList.add('is-pressed');center.setAttribute('aria-expanded','true');
  const width=root.clientWidth,height=root.clientHeight;
  s.setAttribute('viewBox',`0 0 ${width} ${height}`);
  const cx=center.offsetLeft,cy=center.offsetTop,radius=center.offsetWidth/2+58;
  const polar=degrees=>({x:cx+radius*Math.cos(degrees*Math.PI/180),y:cy+radius*Math.sin(degrees*Math.PI/180)});
  const begin=polar(-65),end=polar(65);
  const arc=svg('path',{d:`M ${begin.x} ${begin.y} A ${radius} ${radius} 0 0 1 ${end.x} ${end.y}`,class:'p-wire p-support-flow'});
  s.append(arc);const length=arc.getTotalLength();
  arc.style.strokeDasharray=length;arc.style.strokeDashoffset=length;
  const tracks=items.map((item,i)=>{
   // Use layout coordinates so fullscreen scaling does not affect connections.
   item.hidden=false;
   const x=item.offsetLeft-item.offsetWidth/2-12,y=item.offsetTop;
   item.hidden=true;
   const distance=length*(25+i*20)/130,point=arc.getPointAtLength(distance);
   const path=svg('path',{d:`M ${point.x} ${point.y} Q ${(point.x+x)/2} ${y} ${x} ${y}`,class:'p-wire p-support-flow'});
   const junction=svg('circle',{cx:point.x,cy:point.y,r:4,class:'p-support-junction'}),tip=svg('circle',{cx:x,cy:y,r:4,class:'p-support-junction'});
   junction.style.opacity=0;tip.style.opacity=0;s.append(junction,tip);
   s.append(path);const size=path.getTotalLength();path.style.strokeDasharray=size;path.style.strokeDashoffset=size;
   return{item,path,size,distance,junction,tip};
  });
  const dot=svg('circle',{r:4,class:'p-support-dot'});s.append(dot);
  const start=performance.now(),arrivals=tracks.map((_,i)=>450+i*400),duration=arrivals.at(-1)+650;
  function tick(now){
   const elapsed=reduced?duration:now-start;
   if(elapsed>=650)center.classList.remove('is-pressed');
   let distance=0,previousTime=0,previousDistance=0;
   for(let i=0;i<tracks.length;i++){
    const end=arrivals[i];
    if(elapsed<=end){distance=previousDistance+(tracks[i].distance-previousDistance)*Math.max(0,(elapsed-previousTime)/(end-previousTime));break;}
    distance=tracks[i].distance;previousDistance=distance;previousTime=end;
   }
   if(elapsed>arrivals.at(-1))distance=tracks.at(-1).distance+(length-tracks.at(-1).distance)*Math.min(1,(elapsed-arrivals.at(-1))/300);
   arc.style.strokeDashoffset=Math.max(0,length-distance);
   const point=arc.getPointAtLength(distance);dot.setAttribute('cx',point.x);dot.setAttribute('cy',point.y);
   dot.style.opacity=elapsed>=arrivals.at(-1)+300?'0':'1';
   tracks.forEach(({item,path,size,junction,tip},i)=>{if(elapsed>=arrivals[i]){item.hidden=false;const progress=Math.min(1,(elapsed-arrivals[i])/300);path.style.strokeDashoffset=size*(1-progress);junction.style.opacity=1;tip.style.opacity=progress;}});
   if(elapsed<duration)handle=requestAnimationFrame(tick);
   else{arc.style.strokeDashoffset=0;dot.remove();center.classList.remove('is-pressed');}
  }
  handle=requestAnimationFrame(tick);
 };
 return()=>{cancelAnimationFrame(handle);center.onclick=null;center.classList.remove('is-pressed');items.forEach(n=>n.hidden=true);s.replaceChildren();};
}
