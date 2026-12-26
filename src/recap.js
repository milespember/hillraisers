import {scaleInterval,miles} from './units.js'
// Paint the actual ride over the same terrain raster and road graph as the atlas.
const $=id=>document.getElementById(id);
const time=s=>String(Math.floor(s/60)).padStart(2,'0')+':'+String(Math.floor(s)%60).padStart(2,'0');
const count=v=>Math.floor(v).toLocaleString('en-US');
const seconds=v=>v.toFixed(1)+' s';
const ink=['#ddfb3f','#ff684d','#73ecff'];
let active,stopPlayback;
export function recap({run,elapsed,rep,escapes,meetCount,runCount,busted,place,standings,champion,roads,terrain,hills,read,save}){
 stopPlayback?.();
 let records={};
 try{records=JSON.parse(read('records','{}'))||{}}catch{}
 records.time=Math.max(+read('longest',0)||0,+records.time||0);
 const rows=[
   ['time','Time free',elapsed,time],['score','Total rep',rep,count],
   ['wheel','Best wheelie',run.wheel,seconds],['air','Best airtime',run.air,seconds],
   ['pursuit','Longest chase',run.longest,time],['escaped','Escapes',escapes,count],
   ['chain','Style chain',run.bestChain,v=>'×'+count(v)],['crew','In formation',run.bestPack,seconds]
 ];
 let newBest=0;
 const best=(key,val)=>{
   const n=Number(records[key])||0;
   records[key]=Math.max(n,val);
   if(val>n){newBest++;return true}
   return false;
 };
 $('result').textContent='RIDE '+String(run.number).padStart(3,'0')+'   /   '+place;
 $('outcome').textContent=busted?'Busted':champion?'Crew champion':standings?.length&&champion===false?'Got away':'Ride logged';
 const table=$('crewTable');
 table.hidden=!standings?.length;
 table.replaceChildren(...(standings||[]).map((r,i)=>{
  const li=document.createElement('li'),n=document.createElement('b'),name=document.createElement('span'),v=document.createElement('strong');
  n.textContent=i+1;name.textContent=r.name;v.textContent=count(r.score);li.style.setProperty('--c',r.color);li.className=r.you?'you':'';
  li.append(n,name,v);return li;
 }));
 $('over').classList.toggle('caught',busted);
 $('figures').replaceChildren();
 for(const [key,label,val,format] of rows){
   const v=+(key==='time'||key==='pursuit'||key==='score'?Math.floor(val):val.toFixed(1)), improved=best(key,v);
   const cell=document.createElement('div');
   const name=document.createElement('small'),value=document.createElement('b'),badge=document.createElement('span');
   name.textContent=label;value.textContent=format(v);
   badge.textContent=improved?'★ NEW BEST':'BEST '+format(records[key]);
   if(improved)badge.classList.add('pb');
   cell.append(name,value,badge);$('figures').append(cell);
 }
 const distBest=best('distance',Math.round(run.distance));
 $('tripLength').textContent=miles(run.distance);
 $('distanceBest').textContent=distBest?'★ NEW BEST':'BEST '+miles(records.distance);
 $('distanceBest').classList.toggle('pb',distBest);
 $('marksTotal').textContent=newBest?newBest+' NEW BEST'+(newBest===1?'':'S'):'PERSONAL BESTS';
 $('rideFrom').textContent=run.start;
 $('rideTo').textContent=place;
 $('recapTags').textContent=[[run.completed,'challenge'],[meetCount,'meet'],[runCount,'gate'],[run.donuts,'donut'],[run.close,'close pass']].map(([n,name])=>n+' '+name+(n===1?'':name==='close pass'?'es':'s')).join('    /    ').toUpperCase();
 save('records',JSON.stringify(records));
 const seek=$('seekRide'),button=$('tracePlay'),dot=$('traceDot'),label=$('traceLabel');
 seek.max=String(elapsed);seek.value=String(elapsed);
 let project=null,playing=false,frame=0,updated=0;
 function move(t,show=true){
   seek.value=String(t);$('rideTime').textContent=time(t);
   label.hidden=dot.hidden=!show;
   if(!show||!project)return;
   const points=run.trace;
   let left=0,right=points.length-1;
   while(left<right){
     const mid=Math.ceil((left+right)/2);
     if(points[mid].t<=t)left=mid;else right=mid-1;
   }
   const a=points[left],b=points[left+1]||a;
   const f=b.cut?0:Math.max(0,Math.min(1,(t-a.until)/Math.max(.001,b.t-a.until)));
   const [x,y]=project({x:a.x+f*(b.x-a.x),z:a.z+f*(b.z-a.z)});
   dot.style.left=x+'px';dot.style.top=y+'px';
   label.style.color=dot.style.color=ink[a.phase];
   label.textContent=['Riding','In pursuit','Searching'][a.phase]+'  ·  '+time(t);
 }
 function stop(){
   playing=false;cancelAnimationFrame(frame);
   button.textContent='▶';button.setAttribute('aria-label','Replay route');
 }
 function tick(now){
   if(!playing||document.body.dataset.view!=='over'){stop();return}
   const t=Math.min(elapsed,+seek.value+(now-updated)*.001*Math.max(1,elapsed/14));
   updated=now;move(t);
   if(elapsed-t<.01)stop();else frame=requestAnimationFrame(tick)
 }
 button.onclick=()=>{
   button.blur();
   if(playing){stop();return}
   if(+seek.value>=elapsed-.02)move(0);
   button.textContent='Ⅱ';button.setAttribute('aria-label','Pause replay');
   updated=performance.now();playing=true;frame=requestAnimationFrame(tick)
 };
 seek.oninput=()=>{stop();move(+seek.value)};
 stopPlayback=stop;stop();move(elapsed,false);
 function draw(){
   const c=$('rideMap');
   if(!c.clientWidth||!c.clientHeight)return;
   const scale=Math.min(2,window.devicePixelRatio||1);
   c.width=c.clientWidth*scale;c.height=c.clientHeight*scale;
   const g=c.getContext('2d'),w=c.clientWidth,h=c.clientHeight;
   g.scale(scale,scale);
   let x0=Infinity,x1=-Infinity,z0=Infinity,z1=-Infinity;
   for(const p of run.trace){x0=Math.min(x0,p.x);x1=Math.max(x1,p.x);z0=Math.min(z0,p.z);z1=Math.max(z1,p.z)}
   const k=Math.min((w-76)/Math.max(50,x1-x0),(h-80)/Math.max(50,z1-z0));
   const cx=(x1+x0)/2,cz=(z1+z0)/2;
   const x=p=>w/2+(p.x-cx)*k,y=p=>h/2+(p.z-cz)*k;
   g.fillStyle='#0a2337';g.fillRect(0,0,w,h);
   g.drawImage(terrain,x(hills),y(hills),hills.w*hills.s*k,hills.h*hills.s*k);
   g.fillStyle='#071729b0';g.fillRect(0,0,w,h);
   g.lineCap='round';g.lineJoin='round';
   for(let band=0;band<3;band++){
     g.beginPath();
     for(const s of roads){
       if((s.fw||s.bridge?2:s.r>5?1:0)!==band || k<.09 && !band)continue;
       const a=x(s),b=y(s),d=x(s.b),e=y(s.b);
       if(Math.min(a,d)>w||Math.max(a,d)<0||Math.min(b,e)>h||Math.max(b,e)<0)continue;
       g.moveTo(a,b);g.lineTo(d,e);
     }
     g.lineWidth=Math.max([.7,1.1,2][band],Math.min(14,k*[4,7,9][band]));
     g.strokeStyle=['#35495a','#42596c','#5b7182'][band];g.stroke();
   }
   g.lineWidth=1;g.strokeStyle='#c8f4ff0b';
   for(let i=0;i<w+h;i+=32){g.beginPath();g.moveTo(i,0);g.lineTo(i,h);g.moveTo(0,i);g.lineTo(w,i);g.stroke()}
   // Keep a few real street labels clear of the player's trace.
   const labels=[],used=new Set();
   if(k>.16)for(const s of roads){
     if(used.has(s.n)||!s.e.name||s.l*k<88||s.r<4||s.n.length>25)continue;
     const u=(x(s)+x(s.b))*.5,v=(y(s)+y(s.b))*.5;
     if(u<61||v<42||u>w-61||v>h-42||labels.some(([a,b])=>Math.hypot(u-a,v-b)<108))continue;
     if(run.trace.some(p=>Math.hypot(x(p)-u,y(p)-v)<55))continue;
     g.save();g.translate(u,v);g.rotate(Math.atan2(s.dz,s.dx)+(s.dx<0?Math.PI:0));
     g.font='12px Cond';g.textAlign='center';g.fillStyle='#9db2c4';g.strokeStyle='#102234';g.lineWidth=3;
     g.strokeText(s.n.toUpperCase(),0,4);g.fillText(s.n.toUpperCase(),0,4);g.restore();
     labels.push([u,v]);used.add(s.n);if(labels.length>=6)break;
   }
   g.fillStyle='#c7d7e1';g.textAlign='center';g.font='12px Cond';g.fillText('N',w-18,19);
   g.beginPath();g.moveTo(w-18,23);g.lineTo(w-13,36);g.lineTo(w-18,33);g.lineTo(w-23,36);g.closePath();g.fill();
   const bar=scaleInterval(k,75);
   g.fillRect(12,h-12,bar.metres*k,2);g.textAlign='left';g.fillText(bar.label.toUpperCase(),12,h-17);
   project=p=>[x(p),y(p)];
   if(!dot.hidden)move(+seek.value);
   const points=run.trace;
   for(let layer=0;layer<2;layer++){
     let color=-1;
     for(let i=1;i<points.length;i++){
       const p=points[i],q=points[i-1];
       if(p.cut){if(color>=0)g.stroke();color=-1;continue}
       if(color!==p.phase){
         if(color>=0)g.stroke();
         color=p.phase;g.beginPath();g.moveTo(x(q),y(q));
         g.strokeStyle=layer?ink[color]:'#04111d';g.lineWidth=layer?4:8;
       }
       g.lineTo(x(p),y(p));
     }
     if(color>=0)g.stroke();
   }
   function dot(p,r,col){
     g.beginPath();g.arc(x(p),y(p),r,0,2*Math.PI);g.fillStyle=col;g.fill();
     g.strokeStyle='#061420';g.lineWidth=2;g.stroke();
   }
   for(const e of run.events)if(['challenge','meet','stunt'].includes(e.kind))dot(e,4,'#cba4ff');
   const first=points[0],last=points.at(-1);
   dot(first,7,'#dff82e');dot(last,9,'white');dot(last,4,busted?'#ff624e':'#07182a');
   g.font='14px Cond';g.textAlign='center';g.lineWidth=4;g.strokeStyle='#081828';g.fillStyle='#fff';
   function label(text,p,offset){
     g.strokeText(text,x(p),y(p)+offset);g.fillText(text,x(p),y(p)+offset)
   }
   label('START',first,24);label('FINISH',last,-16);
 }
 active=draw;draw();
}
window.addEventListener('resize',()=>{if(document.body.dataset.view==='over')active?.()});

