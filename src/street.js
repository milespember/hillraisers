import {feetText} from './units.js'
import {ordinal,STAGES} from './race.js'
// Race and pursuit readouts for Hooligan Mode. Big when something is
// happening, gone when it isn't.
const get=id=>document.getElementById(id)
const copy=(el,t)=>{if(el.textContent!==t)el.textContent=t}
const reduced=matchMedia('(prefers-reduced-motion: reduce)')
const pop=(el,frames,duration=420)=>{if(!reduced.matches)el.animate(frames,{duration,easing:'cubic-bezier(.2,.9,.3,1)'})}
export function streetHud(){
 const tower=get('tower'),boost=get('boost'),bar=get('boostBar'),ram=get('ram'),big=get('call')
 const place=get('placeNow'),rows=[]
 for(let i=0;i<5;i++){
  const row=document.createElement('li')
  row.innerHTML='<b></b><span></span><small></small>';get('orderList').append(row);rows.push(row)
 }
 let last={},until=0,queue=[],shown=0
 function reset(){last={};until=0;queue=[];big.hidden=ram.hidden=true;delete ram.dataset.kind}
 // One announcement at a time, newest last. Nothing stacks on the road.
 function announce(title,detail='',tone='',seconds=1.9,urgent=false){
  if(urgent){queue=[];until=0}
  if(queue.length>2)queue.shift()
  queue.push({title,detail,tone,seconds})
 }
 function calls(t){
  if(t<until||!queue.length){if(t>=until&&!big.hidden)big.hidden=true;return}
  const c=queue.shift();until=t+c.seconds
  copy(big.firstElementChild,c.title);copy(big.lastElementChild,c.detail)
  big.dataset.tone=c.tone;big.hidden=false
  pop(big,[{opacity:0,transform:'translate(-50%,0) skewX(-6deg) scale(1.5)'},{opacity:1,transform:'translate(-50%,0) skewX(-6deg) scale(.97)',offset:.6},{opacity:1,transform:'translate(-50%,0) skewX(-6deg) scale(1)'}],330)
 }
 const text={ram:['Ram!','Brake or swerve'],bump:['Behind you!','Swerve'],block:['Cutting you off!','Pick a gap']}
 function threat(now,t){
  const live=now&&t-now.at<1.25
  ram.hidden=!live
  if(!live){delete ram.dataset.kind;return}
  const key=now.kind+now.side+now.at
  if(last.threat===key)return
  last.threat=key
  ram.dataset.kind=now.kind;ram.dataset.side=now.side<0?'left':now.side>0?'right':'mid'
  const [title,tip]=text[now.kind];copy(ram.children[1],title);copy(ram.children[2],tip)
  pop(ram,[{opacity:0},{opacity:1}],90)
 }
 function draw(s){
  calls(s.t);threat(s.threat,s.t)
  // Position and the riders around you.
  const show=s.leg&&!s.over
  tower.hidden=!show
  if(show){
   const n=s.position
   copy(place.firstElementChild,ordinal(n))
   copy(get('stageNow'),s.finale?'Getaway':'Stage '+s.stage+' / '+STAGES)
   if(last.place!==undefined&&last.place!==n)pop(place,[{transform:'scale(1.55)',color:n<last.place?'#ddff30':'#ff6b56'},{transform:'scale(1)'}],480)
   last.place=n
   tower.classList.toggle('leading',n===1)
   s.order.forEach((r,i)=>{
    const li=rows[i];li.className=r.you?'you':'';li.style.setProperty('--c',r.color)
    copy(li.children[1],r.name)
    copy(li.children[0],String(i+1))
    copy(li.children[2],r.you?'':r.gap===null?'Done':Math.abs(r.gap)<.6?'Even':(r.gap<0?'+':'−')+feetText(Math.abs(r.gap)))
   })
  }

 }
 function drawBoost(s){
  boost.classList.toggle('ready',s.boost>.12);boost.classList.toggle('live',s.boosting);boost.classList.toggle('full',s.boost>.98)
  const earned=s.chargeUntil>s.elapsed
  copy(get('boostPct'),Math.round(s.boost*100)+'%')
  const label=s.crashTimer?'Paused':s.boosting?'Boost active':s.boost>=1?'Full charge':earned?'+ '+s.chargeSource:
   s.refilling?'+ Riding':''
  copy(get('boostSource'),label)
  boost.classList.toggle('filling',!s.crashTimer&&!s.boosting&&(earned||s.refilling))
  bar.style.transform='scaleX('+s.boost.toFixed(3)+')'
 }
 return {draw,drawBoost,announce,reset}
}
