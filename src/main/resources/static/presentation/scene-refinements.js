// Independent scenes share the existing SVG primitives and lifecycle cleanup.
export function scenarioAnimation(root,{layer,svg,line,ball,move,frame}) {
 const s=layer(root,400,270),mode=root.dataset.scenario,left=[40,135],mid=[200,135],right=[360,135],ends=[[350,50],[350,135],[350,220]],starts=[[50,50],[50,135],[50,220]];
 const edges=mode==='point'?[[left,right]]:mode==='fanout'?[[left,mid],...ends.map(p=>[mid,p])]:[...starts.map(p=>[p,mid]),[mid,right]];
 edges.forEach(([a,b])=>line(s,a,b));(mode==='point'?[left,right]:mode==='fanout'?[left,mid,...ends]:[...starts,mid,right]).forEach(p=>s.append(svg('circle',{cx:p[0],cy:p[1],r:13,fill:'#493860',stroke:'#b8a3e5'})));
 const dots=Array.from({length:3},()=>ball(s)),bubble=document.createElement('span');bubble.className='p-scenario-bubble';root.append(bubble);
 return frame(t=>{dots.forEach(b=>{b.style.opacity=0;b.style.fill='#58b9ff';});bubble.style.opacity=0;
 if(mode==='point'){dots[0].style.opacity=1;const u=t%6/6;move(dots[0],left,right,u<.5?u*2:2-u*2);return;}
 const u=t%5.4,variant=Math.floor(t/5.4)%3,paused=mode==='fanin'||variant>0,depart=paused?2.8:1.6;
 if(paused&&u>1.5&&u<2.9){bubble.textContent=mode==='fanin'?'Объединение и обогащение данных':variant===1?'Проверка условия':'Обогащение данных';bubble.style.opacity=String(Math.min(1,(u-1.5)*3,(2.9-u)*3));}
 if(mode==='fanout'){
 if(u<depart){dots[0].style.opacity=1;dots[0].style.fill=variant===1?'#eab96f':'#58b9ff';move(dots[0],left,mid,Math.min(1,u/1.5));}
 else if(u<depart+1.8){dots.forEach((b,i)=>{if(variant===1&&i===1)return;b.style.opacity=1;b.style.fill=variant===2?['#58b9ff','#67dfcb','#c2a0ff'][i]:variant===1?'#eab96f':'#58b9ff';move(b,mid,ends[i],Math.min(1,(u-depart)/1.7));});}
 }else if(u<1.5){dots.forEach((b,i)=>{b.style.opacity=1;move(b,starts[i],mid,u/1.5);});}
 else if(u<4.6){dots[0].style.opacity=1;dots[0].style.fill='#67dfcb';move(dots[0],mid,right,Math.max(0,Math.min(1,(u-depart)/1.7)));}
 });
}
export function meshAnimation(root,{layer,svg,ball,frame}){
 const s=layer(root,640,700),defs=svg('defs'),gradient=svg('linearGradient',{id:'p-chip-gradient',x1:0,y1:0,x2:1,y2:1});
 gradient.append(svg('stop',{offset:'0%', 'stop-color':'#a98aff'}),svg('stop',{offset:'55%','stop-color':'#51358a'}),svg('stop',{offset:'100%','stop-color':'#1b1636'}));defs.append(gradient);s.append(defs);
 s.append(svg('circle',{cx:340,cy:345,r:255,class:'p-hero-halo'}),svg('circle',{cx:340,cy:345,r:205,class:'p-hero-orbit'}));
 const paths=[];
 for(let i=0;i<6;i++){
  const y=240+i*42,outerY=65+i*110;
  for(const side of [-1,1]){
   const x=340+side*125,mid=340+side*(165+(i%3)*22),end=340+side*290;
   const path=svg('path',{d:`M ${x} ${y} H ${mid} V ${outerY} H ${end}`,class:'p-hero-trace'});s.append(path);paths.push(path);
   s.append(svg('circle',{cx:end,cy:outerY,r:6,class:'p-hero-node'}),svg('circle',{cx:mid,cy:outerY,r:3,fill:'#c2a6ff'}));
  }
 }
 s.append(svg('rect',{x:215,y:220,width:250,height:250,rx:38,fill:'url(#p-chip-gradient)',class:'p-hero-chip'}),svg('rect',{x:232,y:237,width:216,height:216,rx:27,class:'p-hero-core'}));
 for(let i=0;i<8;i++){const x=255+i*24;s.append(svg('path',{d:`M ${x} 205 V 220 M ${x} 470 V 485`,class:'p-hero-pin'}));}
 const icon=svg('image',{href:document.getElementById('presentation').dataset.logo,x:285,y:290,width:110,height:110});s.append(icon);
 const dots=paths.map(()=>ball(s));
 return frame(t=>{paths.forEach((path,i)=>{const phase=(t*.22+i*.13)%1,point=path.getPointAtLength(path.getTotalLength()*(i%2?phase:1-phase));dots[i].setAttribute('cx',point.x);dots[i].setAttribute('cy',point.y);dots[i].style.opacity=String(Math.min(1,phase*8,(1-phase)*8));});});
}
