import {ringEdge} from './rings.js'
import {feetText,distanceText} from './units.js'
import {RADAR,WARNING,RESPONSE} from './heat.js'
// Bearing is relative to the view, zero straight ahead. Keep riders in their
// own colours, and resolve clusters in screen space without changing arrows.
const {sin,cos,hypot,atan2,round,min,max,abs}=Math
const sectors=['ahead','ahead right','right','behind right','behind','behind left','left','ahead left']
const get=id=>document.getElementById(id)
const copy=(el,t)=>{if(el.textContent!==t)el.textContent=t}
const reduced=matchMedia('(prefers-reduced-motion: reduce)')
function marker(parent){
 const tag=document.createElement('div')
 tag.className='rearTag'
 tag.setAttribute('role','img')
 tag.innerHTML='<svg viewBox="0 0 24 24"><path fill="currentColor" d="M12 1 23 22 12 17 1 22 12 1Z"/></svg><b></b><small></small>'
 tag.hidden=true
 parent.append(tag)
 return {tag,arrow:tag.firstChild,name:tag.children[1],range:tag.lastChild}
}
// Pack each edge independently. Cap the number of tags to the available
// space, keeping a nearby patrol and a rider when bearings bunch up.
function pack(list,start,end,step,t){
 const n=max(1,Math.floor((end-start)/step))
 if(list.length>n){
  const cost=m=>m.d-(m.tag.hidden?0:2)
  list.sort((a,b)=>cost(a)-cost(b))
  const keep=new Set(list.filter(m=>m.pd&&m.d<18))
  for(const pd of [true,false]){
   const m=list.find(m=>m.pd===pd)
   if(m)keep.add(m)
  }
  for(const m of list)keep.add(m)
  list.splice(0,list.length,...[...keep].slice(0,n))
 }
 const low=start+step/2,high=max(low,end-step/2)
 const center=(low+high)/2,span=(high-low)/2
 // Centre a cluster on its bearing, then ease without crossing neighbours.
 list.sort((a,b)=>a.order-b.order)
 let left=low,right=high
 for(let i=0;i<list.length;i++){
  const a=list[i],b=list[list.length-1-i]
  a.lo=max(left,center+a.order*span);left=a.lo+step
  b.hi=min(right,center+b.order*span);right=b.hi-step
 }
 for(const [i,m] of list.entries()){
  const target=(m.lo+m.hi)*.5
  const snap=m.tag.hidden||m.edge!==m.tag.dataset.edge||reduced.matches||t<=m.at
  const value=snap?target:target+(m.offset-target)*Math.exp(-16*(t-m.at))
  m.offset=max(i?list[i-1].offset+step:low,min(high-(list.length-1-i)*step,value))
  m.at=t
 }
}
export function helmet(clearInView){
 const rear=get('rear'),tags=new Map(),score=get('heatValue'),panel=get('heatPanel')
 const tiers=get('tiers'),meter=get('bars'),bar=meter.firstElementChild,trace=meter.lastElementChild
 const sign=get('heatChange'),note=get('heatHint'),label=get('wanted'),task=get('goalTask')
 let previous,baseline,trend,hold,band,at,lastTask,pulse,burst
 function reset(){
  for(const m of tags.values())m.tag.remove()
  tags.clear();rear.hidden=true
  previous=baseline=hold=band=at=trend=0;lastTask=null
  pulse?.cancel();burst?.cancel()
  panel.dataset.trend='';panel.dataset.band='0'
  trace.style.width=bar.style.width='0%'
 }
 // The standings, captions and instruments change size during a ride.
 // Measure on resize only, avoiding a forced layout every simulation tick.
 const limits={}
 const observer=new ResizeObserver(entries=>{
  for(const {target} of entries){
   if(target.getClientRects().length)limits[target.id]=target.getBoundingClientRect()
   else delete limits[target.id]
  }
 })
 for(const id of ['tower','mini','radio','driveReadout'])observer.observe(get(id))
 function bearings(p,squad,cops,lookingBack,t,heading){
  const edges={top:[],bottom:[],left:[],right:[]},f=sin(heading),g=-cos(heading)
  for(const group of [cops,squad])for(const a of group){
   const pd=group===cops,x=a.x-p.x,z=a.z-p.z,d=hypot(x,z)
   const fore=(x*f+z*g)/max(.01,d),side=(z*f-x*g)/max(.01,d)
   let m=tags.get(a)
   if(!a.root.visible||lookingBack||d<.5||fore<=0&&d>(pd?120:78)){
    if(m){m.tracked=m.far=false;m.clearAt=null}
    continue
   }
   // Beyond 100 ft the model is small even on an open straight. Keep its
   // marker down to 85 ft on approach. A brief glimpse through traffic
   // or at the edge of the screen shouldn't blink a marker off and on.
   const far=d>=(m?.far ? 25.91 : 30.48)
   const clear=fore>0&&!far&&clearInView(a,m?.tracked)
   if(clear){
    if(!m?.tracked)continue
    m.clearAt??=t+.16
    if(!t||t>=m.clearAt){m.tracked=m.far=false;m.clearAt=null;continue}
   }
   if(!m){
    tags.set(a,m=marker(rear))
    m.tag.classList.toggle('unit',pd)
    m.tag.style.setProperty('--accent',pd?'#ff806d':a.who.color)
    m.name.textContent=pd?'PD':a.who.name
   }
   if(!clear)m.clearAt=null
   m.far=far;m.tracked=true
   // Hysteresis at diagonals prevents a noisy bearing from hopping edges.
   const previous=m.tag.hidden?null:m.edge
   const vertical=previous==='left'||previous==='right'
   const lateral=abs(side)>abs(fore)*(previous?(vertical?.9:1.1):1)
   m.edge=lateral?(side<0?'left':'right'):(fore>0?'top':'bottom')
   const order=lateral?-fore/abs(side):side/abs(fore)
   m.order=previous!==m.edge?order:max(order-.035,min(order+.035,m.order))
   m.fore=fore;m.d=d;m.pd=pd;m.alpha=atan2(side,fore)
   edges[m.edge].push(m)
  }
  const w=innerWidth,h=innerHeight,topWidth=min(w*.54,max(325,w-690))
  const width=min(960,w*.59,w-400)
  pack(edges.top,(w-topWidth)/2,(w+topWidth)/2,107,t)
  pack(edges.bottom,(w-width)/2,(w+width)/2,107,t)
  pack(edges.left,max(h*.34,(limits.tower?.bottom||h*.45)+6),min(h*.68,(limits.mini?.top||h*.7)-8),36,t)
  pack(edges.right,max(h*.33,(limits.radio?.bottom||0)+6),min(h*.68,(limits.driveReadout?.top||h*.7)-8),36,t)
  const rows=[...edges.top,...edges.bottom,...edges.left,...edges.right]
  for(const [a,m] of tags){
   if(!rows.includes(m))m.tag.hidden=true
   if(m.pd&&!cops.includes(a)){m.tag.remove();tags.delete(a)}
  }
  rear.hidden=!rows.length
  rear.classList.toggle('has-left',edges.left.length>0)
  for(const m of rows){
   const {tag,edge,offset}=m
   const x=edge==='left'?60:edge==='right'?w-60:offset
   const y=edge==='top'?20:edge==='bottom'?h-max(18,min(42,h*.032))-15:offset
   if(tag.hidden)tag.hidden=false
   if(tag.dataset.edge!==edge)tag.dataset.edge=edge
   tag.style.transform='translate3d('+round(x)+'px,'+round(y)+'px,0)'
   m.arrow.style.transform='rotate('+m.alpha+'rad)'
   tag.classList.toggle('closing',m.pd&&m.d<18)
   tag.classList.toggle('ahead',m.fore>0)
   const range=distanceText(m.d)
   copy(m.range,range)
   const dir=sectors[(round(m.alpha*4/Math.PI)+8)%8]
   const text=(m.pd?'Police':m.name.textContent)+' '+dir+', '+range
   if(m.label!==text){m.label=text;tag.setAttribute('aria-label',text)}
  }
 }
 function heat(n,t,wanted,units){
  n=max(0,min(100,n))
  const value=n<100?Math.floor(n):100,delta=n-previous,dir=Math.sign(delta)
  const {level,searching,layLow}=wanted
  const phase=level?level+2:n>=WARNING?2:n>=RADAR?1:0
  const change=phase!==band
  if(dir&&dir!==trend){
   trend=dir;baseline=previous;at=t-.8
  }
  if(dir)hold=t+.88
  if(t>hold)trend=0
  const arrow=trend>0?'▲':trend<0?'▼':''
  copy(score,value+'%');copy(sign,arrow)
  copy(label,level?'Heat '+level:layLow&&n<WARNING&&trend<=0?'Laying low':phase===2?'High heat':phase===1?'On radar':'Police heat')
  tiers.hidden=!level
  for(let i=0;i<5;i++){
   const mark=i>=level?'':'live'
   if(tiers.children[i].className!==mark)tiers.children[i].className=mark
  }
  panel.classList.toggle('tracking',level>0)
  panel.classList.toggle('searching',searching)
  panel.dataset.trend=trend>0?'up':trend<0?'down':''
  panel.dataset.band=String(phase)
  meter.setAttribute('aria-valuenow',value)
  meter.setAttribute('aria-valuetext',value+'%'+(level?', level '+level+', '+units+' units deployed':''))
  bar.style.width=n+'%'
  trace.style.width=max(n,baseline)+'%'
  if(change||trend&&t-at>=.78&&abs(n-baseline)>=.75){
   if(!reduced.matches){
    pulse?.cancel()
    pulse=score.animate([{transform:'translateY(0) scale(1)'},{transform:'translateY('+(-trend*2)+'px) scale(1.18)',offset:.25},{transform:'translateY(0) scale(1)'}],{duration:410})
    if(change){
     burst?.cancel()
     burst=panel.animate([{background:trend<0?'#42e7ca59':'#ff694e66'},{background:'transparent'}],{duration:870})
    }
   }
   baseline=n;at=t
  }
  if(!trend)baseline=n
  note.hidden=!!level||n===0&&t>7
  copy(note,level?'':trend<0?'Cooling  ·  Ride clean':
   n>=WARNING?'Patrol at 50%  ·  Ride clean':layLow?'Escaped  ·  Ride clean':
   n>0?'Ride clean to lose heat':'Police respond at '+RESPONSE+'%')
  previous=n;band=phase
 }
 function keys(el,line){
  el.replaceChildren(...line.split(/([↑↓←→]|\b(?:Space|Shift|X)\b)/).map((word,i)=>{
   if(!(i%2))return word
   const key=document.createElement('kbd')
   key.textContent=word;return key
  }))
 }
 function objective(meet,p,back,ride,started){
  const line=back?'Turn back':ride.away?'Crew catching up':'Follow the green line'
  copy(get('meetProgress'),'+'+meet.brief.reward+' rep')
  if(line!==lastTask){
   keys(get('nextAction'),line)
   if(!reduced.matches)task.animate([{opacity:.4,marginTop:'-5px'},{opacity:1,marginTop:'0'}],{duration:230})
   lastTask=line
  }
 }
 function ring(m,p,down,bearing,danger){
  const card=get('ringTask'),d=m?hypot(m.x-p.x,m.z-p.z):Infinity
  card.hidden=!m||down||danger||d>max(115,p.v*6)&&!m.inside&&!m.missed
  if(card.hidden)return
  const relative=atan2(m.x-p.x,p.z-m.z)-p.yaw
  const away=!m.inside&&cos(relative)<-.25&&(m.missed||d<35)
  const entry=max(0,d-(m.gate?0:ringEdge))
  let title=m.brief.name,line=''
  if(away){
   title='Turn back'
   line=m.gate?'Wheelie through the gate':'Return to the donut zone'
  }else if(m.gate){
   if(d<max(35,p.v*2.6)||m.misses>=2){
    title='Wheelie through the gate'
    if(p.wheel<.39){
     // A full pull too early can tip the bike before it reaches the gate.
     line=d<=max(9,p.v*1.25)?'Hold Space':m.misses>=2?'Lift with Space just before the posts':'Space to lift'
    }
   }
  }else if(m.inside){
   if(m.progress>0)title='Complete one full turn'
   else{
    if(p.v>=20)title='Slow down'
    line='Hold Shift + ← or → to donut'
   }
  }else{
   line=m.misses>=2?'Slow down and stay inside the circle':'Slow down and enter the circle'
  }
  const state=away?'miss':m.inside?'inside':'near'
  if(card.dataset.state!==state)card.dataset.state=state
  const dir=get('ringDir')
  dir.style.transform='rotate('+((away||d<35?relative:bearing)-Math.PI/2)+'rad)'
  copy(get('ringTitle'),title)
  copy(get('ringValue'),m.inside||entry<1?'':feetText(entry))
  get('ringMove').hidden=!line
  if(get('ringMove').textContent!==line)keys(get('ringMove'),line)
  const track=get('ringTrack')
  track.hidden=!m.progress
  track.setAttribute('aria-valuenow',Math.floor(m.progress*100))
  track.firstElementChild.style.transform='scaleX('+m.progress+')'
 }
 function donut(p,meet,blocked){
  const dial=get('donutMeter')
  dial.hidden=!!blocked||!p.twist||p.donut<.08
  if(dial.hidden)return
  const turns=p.twist/(Math.PI*2)
  const inRing=meet?.inside&&!meet.gate
  const fraction=inRing?meet.progress:turns%1
  get('donutArc').setAttribute('stroke-dashoffset',1-fraction)
  dial.setAttribute('aria-valuenow',Math.floor(fraction*100))
  copy(get('donutCount'),inRing?Math.floor(fraction*100)+'%':turns>=1?'×'+Math.floor(turns):'Donut')
 }
 return {heat,bearings,objective,ring,donut,reset}
}
