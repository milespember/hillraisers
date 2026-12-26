import {playHeadset} from './headset.js'
import {feetText} from './units.js'
import {RADAR} from './heat.js'
import {callSheet,clipFor,bankFor} from './calls.js'

export const riders=[
 {name:'Jax',number:'24',color:'#ff884b',role:'Stunt lead',ride:'Supermoto',pace:1.04,space:1.3,rate:3.62,side:-1},
 {name:'Nova',number:'08',color:'#64f4dc',role:'Spotter',ride:'Trail quad',pace:.95,space:3.8,rate:2.55,side:1},
 {name:'Ace',number:'73',color:'#c7a3ff',role:'Challenger',ride:'Dirt bike',pace:1.09,space:1.7,rate:3.96,side:1},
 {name:'Marz',number:'51',color:'#ffd157',role:'Meet host',ride:'Sport quad',pace:.99,space:2.65,rate:2.98,side:-1}
]
export const voices=[...riders,{name:'Dispatch',number:'PD',color:'#75dbff'}]
// Only mark controls in instructions. "A tie" and "one wheel" are dialogue.
export function caption(node,text,call){
 node.replaceChildren()
 if(!call.name?.endsWith('Keys')&&call.name!=='guide'){
  node.textContent=text
  return
 }
 const directions={up:'↑',down:'↓',left:'←',right:'→'}
 const keys=/[↑↓←→]|\b(?:[Uu]p|[Dd]own|[Ll]eft|[Rr]ight)\b|\b(?:[XBM12]|Shift|[Ss]pace(?: bar)?)\b/g
 let start=0
 for(const match of text.matchAll(keys)){
  const arrow=directions[match[0].toLowerCase()]
  if(arrow&&call.name!=='guide'&&!text.slice(match.index+match[0].length).startsWith(' arrow'))continue
  node.append(text.slice(start,match.index))
  const key=document.createElement('kbd')
  if(arrow)key.dataset.arrow=arrow
  key.textContent=match[0]
  node.append(key)
  start=match.index+match[0].length
 }
 node.append(text.slice(start))
}
const $=id=>document.getElementById(id)
export function channel({sound,tone,tap,read,save}){
 const banks={},playing=new Set(),take=callSheet()
 const dots=[...$('packDots').children],link=$('crewKey'),label=$('linkLabel')
 const card=$('comms'),speaker=$('caller'),detail=$('airDetail'),progress=$('airTime')
 const reduced=matchMedia('(prefers-reduced-motion: reduce)')
 let drawn=null,resumeAt=null,phrase=-1
 let played=0,generation=0
 const history=[],pad=$('crewPad'),captions=$('crewCaptions')
 let current=null,t=0,next=[],volume=Number(read('crewVoice',75))/100
 function duck(busy){
  const {audio,streetMix}=sound()
  if(!audio||!streetMix)return
  const level=current?.lesson ? .26 : .37
  streetMix.gain.setTargetAtTime(busy?level:1,audio.currentTime,busy?.023:.22)
 }
 function stop(){
  generation++;resumeAt=null
  if(current)current.loading=false
  for(const src of playing){
   const at=src.context.currentTime
   src.trim.gain.setTargetAtTime(0,at,.007)
   src.stop(at+.035)
  }
  if(playing.size)duck(false)
  playing.clear()
 }
 function load(){
  const {audio}=sound()
  if(!audio)return
  for(const key of ['coach','live1','live0','live2','live3','live4',0,1,2,3]){
   if(!banks[key])banks[key]=fetch('bay/crew/'+key+'.wav',{cache:'no-cache'}).then(r=>r.arrayBuffer())
    .then(buf=>audio.decodeAudioData(buf)).catch(()=>{banks[key]=null;return null})
  }
 }
 function reset(active){
  stop();dismiss();history.length=0;t=0;drawn=null;close();$('patrolStreet').hidden=true
  if(active)load()
 }
 function voice(c,offset=0){
  const {audio,master,muted}=sound()
  if(!audio||!master||muted||!volume)return
  const scan=c.id===4,pan=c.name==='left'?-.58:c.name==='right'?.58:[-.19,.12,.19,-.12,0][c.id]
  const clip=clipFor(c)
  if(!clip)return
  const bank=bankFor(c)
  if(!banks[bank])load()
  const version=generation
  c.loading=true
  banks[bank].then(buffer=>{
   if(version!==generation||c!==current)return
   c.loading=false
   if(!buffer||sound().muted||!sound().live||sound().paused||!volume)return
   // Key the mic only when the voice is ready. Keep the lesson channel clean.
   const fx=sound().samples
   if(!offset&&!c.lesson&&!fx?.radio(scan,true,volume,pan)){
    tap(3000,900,(scan?.18:.10)*volume,.10,pan)
    if(scan){
     tone(1760,.045,.033*volume,.012,.98,pan)
     tone(1180,.048,.033*volume,.066,1,pan)
    }
   }
   const start=audio.currentTime+(scan?.14:.064)
   const src=playHeadset(audio,buffer,master,{
    volume,scan,lesson:c.lesson,pan:c.lesson?0:pan,
    when:start,from:clip[0]+offset,duration:clip[1]-offset
   })
   // Start the caption and reply clocks when this clip actually starts.
   // A cold bank or a resume can otherwise chop the last words off.
   c.start=t-offset
   c.end=c.start+clip[1]+.2
   c.until=Math.max(c.until,c.end+.48)
   c.onAir=start-offset;c.offAir=c.onAir+clip[1]
   src.onended=()=>{
    if(playing.delete(src)){
     if(!playing.size)duck(false)
     if(current===c)c.finished=t
     const state=sound()
     if(!c.lesson&&state.live&&!state.muted&&!state.paused){
      const closed=fx?.radio(scan,false,volume,pan)
      if(scan&&!closed)tap(2050,680,.13*volume,.1,pan,0,.6)
     }
    }
   }
   playing.add(src);duck(true);played++

  })
 }
 // Pause the clip along with the ride. Don't replay a finished line, or
 // fire its connection sound a second time when the rider closes a menu.
 function pause(){
  if(!current||resumeAt!==null)return
  const now=sound().audio?.currentTime||0
  const offset=current.loading?0:Math.max(0,now-(current.onAir||0))
  const resume=current.loading||playing.size&&current.offAir>now
  stop()
  if(resume)resumeAt=offset
 }
 function resume(){
  if(resumeAt!==null&&current){
   const saved=resumeAt;resumeAt=null;voice(current,saved)
  }
 }
 function show(c,answer){
  history.unshift(c)
  if(history.length>8)history.pop()
  const duration=(clipFor(c)?.[1]||0)+.2
  const hold=Math.max(duration+.42,2.45,Math.min(5,c.text.length*.057+(c.detail?.length||0)*.022))
  const lesson=['guide','introLiftKeys'].includes(c.name)
  // Time the short lesson captions to the recording.
  // Keep the entire transcript in the crew log.
  const times=clipFor(c)?.[3]
  current={...c,start:t,until:t+hold,end:t+duration,lesson,
   phrases:lesson&&Array.isArray(times)?c.text.split(/(?<=\.) /):null,times}
  voice(current)
  // Select the reply only once the original line has actually ended.
  current.answer=answer??c.follow
 }
 function award(text){
  if(!current||current.id===4||current.detail)return
  current.detail=text
  current.until=Math.max(current.until,t+1.45)
  if(history[0])history[0].detail=text
  drawn=null
 }
 // Dispatch, coaching and the crew share one channel. The audio clock can
 // drift from the simulation while frames or voice clips are loading.
 // Never hand over a live source based on the estimated caption length.
 const speaking=()=>current?.loading||playing.size>0||resumeAt!==null
 const urgent=new Set(['left','right','ahead','behind','boxed','cut','roadblock','crossing','passLeft','passRight'])
 const reports=new Set(['sent','cops','chase','clear','lost','found','units','backup','chopper','third','oneWheel'])
 function play(c,force=false,answer=null){
  if(!force&&(next.length||current))return false
  if(!current&&!next.length){show(c,answer);return true}
  const priority=urgent.has(c.name)?3:c.id===4||reports.has(c.name)?2:1
  // Coalesce repeated reports and discard warnings that have gone stale.
  // Only the active line and transmitted messages belong in the history.
  if(current?.name===c.name&&speaking())return false
  if(current)current.answer=null
  next=next.filter(n=>n.priority!==priority)
  // Allow dispatch to follow even the longest lesson. Directional
  // warnings still expire quickly as vehicles move past.
  const ttl=priority===3?1.7:priority===2?Math.max(8,(current?.end??t)-t+1.2):6
  next.push({c,answer,priority,until:t+ttl})
  next.sort((a,b)=>b.priority-a.priority)
  return true
 }
 function cue(name,detail='',answer=null,force=true){
  if(!force&&(current||next.length))return false
  return play(take(name,detail),force,answer)
 }
 function tick(dt){
  t+=dt
  if(speaking()){
   if(current)current.until=Math.max(current.until,t+.3)
   return
  }
  while(next.length&&next[0].until<t)next.shift()
  if(current){
   const done=current.finished==null?current.end:current.finished
   if(t<done+.10)return
   if(current.answer&&!next.length){
    if(t<current.start+1.92)return
    const a=current.answer
    show(typeof a==='string'?take(a):a)
    return
   }
   if(t>=current.until)current=null
  }
  if(next.length){
   const {c,answer}=next.shift()
   show(c,answer)
  }
 }
 // A phase change invalidates pending reports, never a sentence on air.
 function dismiss(names){
  const stale=name=>!names||names.includes(name)
  next=next.filter(n=>!stale(n.c.name))
  if(current?.answer&&stale(current.answer.name||current.answer))current.answer=null
  if(current&&stale(current.name)){
   current.answer=null
   if(!speaking())current=null
   else if(current.detail){current.detail='';drawn=null}
  }
 }
 function setup(call){
  captions.checked=read('crewCaptions','1')==='1'
  captions.onchange=()=>save('crewCaptions',+captions.checked)
  $('crewVolume').value=Math.round(volume*100)
  $('crewPct').textContent=$('crewVolume').value+'%'
  $('crewVolume').oninput=()=>{
   volume=Number($('crewVolume').value)/100;save('crewVoice',Math.round(volume*100))
   $('crewPct').textContent=$('crewVolume').value+'%';if(!volume)stop()
  }
  $('crewKey').onclick=$('crewBar').onclick=e=>{e.currentTarget.blur();call(0)}
  $('crewDetails').ontoggle=()=>{if($('crewDetails').open)$('crewDetails').scrollIntoView({block:'nearest'})}
  pad.oncancel=e=>{e.preventDefault();call(0)}
  pad.onclick=e=>{
   if(e.target!==pad)return
   const r=pad.getBoundingClientRect()
   if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)call(0)
  }
  $('calls').onclick=e=>{
   const button=e.target.closest('button');if(!button||button.disabled||!sound().live)return
   button.blur();call(+button.value)
  }
 }
 function close(){
  if(pad.open)pad.close()
 }
 function open(squad,p,ride,memory,s){
  const busy=s.dispatch||s.cops.length?'Lose the police first.':s.crash?'Wait until you’re back on the bike.':''
  const hot=s.dispatch||s.cops.length
  $('crewNote').classList.toggle('onCall',!!hot||s.heat>=RADAR)
  $('channelState').textContent=hot?(s.searching?'Search':s.cops.length&&!s.responding?'Pursuit':'Dispatch'):s.heat>=RADAR?'Heat rising':'Channel 07'
  $('channelDetail').textContent=hot||s.heat>=RADAR?s.summary:
    ride.away?'Ease off to regroup':
    ride.near===4?'All five together':(ride.near??4)+' of 4 riders nearby'
  const options=[
   ['Regroup','Bring the crew in close.'],null,
   ['Call a sideshow','Spin a full donut in a marked zone.'+(s.pin?' Replaces your pin.':''),busy||(p.deck||s.road.fw?'Available on city streets.':'')],
   ['Send a scout','A rider takes a detour and returns.',busy]
  ]
  for(const button of $('calls').children){
   const [title,task,reason]=options[button.value-1]
   button.disabled=!!reason
   button.hidden=!!reason&&!!hot
   button.querySelector('b').textContent=title
   button.querySelector('small').textContent=reason||task
  }
  $('crewRecord').textContent='Sideshows   '+memory.shows
  for(const a of squad){
   const row=$('member'+a.id),who=riders[a.id]
   row.style.color=who.color
   row.firstElementChild.textContent=who.number+'  '+who.name
   row.children[1].textContent=a.state||who.role
   row.lastElementChild.textContent=feetText(Math.hypot(a.x-p.x,a.z-p.z))
  }
  $('transcript').replaceChildren(...history.map(c=>{
   const row=document.createElement('p'),name=document.createElement('b')
   name.textContent=voices[c.id].name+'  '
   name.style.color=voices[c.id].color
   const words=document.createElement('span')
   caption(words,c.text,c)
   row.append(name,words)
   if(c.detail){
    const note=document.createElement('small')
    caption(note,c.detail,c)
    row.append(note)
   }
   return row
  }))
  $('crewDetails').open=false
  pad.showModal()
  pad.scrollTop=0
 }
 function status(s){
  const road=$('patrolStreet')
  const active=s.cops.length&&!s.detained
  road.hidden=!active
  if(!active)return
  const text=(s.searching?'Last seen':s.cops.length<s.level?s.cops.length+' of '+s.level+' units':s.cops.length===1?'1 unit':s.cops.length+' units')+'  ·  '+s.location
  if(road.textContent!==text)road.textContent=text
 }
 function draw(ride,elapsed,police,down=false){
  // End a driving lesson on impact. Leave pursuit calls on air.
  if(down&&(current?.lesson||current?.name==='startKeys')){
   stop();current=null
  }
  const crew=sound().squad
  for(const a of crew){
   const dot=dots[a.id]
   if(!dot.style.color)dot.style.color=riders[a.id].color
   dot.classList.toggle('far',!a.root.visible||a.nearby===false)
   dot.classList.toggle('speaking',!!current&&current.id===a.id&&playing.size>0)
  }
  link.classList.toggle('scattered',!!ride.away)
  const connected=current&&playing.size?voices[current.id]:null
  if(link.classList.toggle('connected',!!connected)){
   link.style.setProperty('--voice',connected.color)
  }else if(link.style.getPropertyValue('--voice'))link.style.removeProperty('--voice')
  const who=connected&&!captions.checked?(current.id===4?'PD':connected.name):'Crew'
  if(label.textContent!==who)label.textContent=who
  card.hidden=!captions.checked||!current
  if(!card.hidden){
   if(drawn!==current){
    drawn=current
    const r=voices[current.id],scanner=current.id===4
    card.style.setProperty('--voice',r.color)
    card.classList.toggle('policeRadio',scanner)
    $('airNumber').textContent=r.number
    $('airBand').textContent=scanner?'Police scanner':'Crew · 07'
    speaker.textContent=r.name.toUpperCase()
    phrase=-1
    // The central pursuit display already tracks the live street and range.
    // Keep the original reading in history without freezing it on the HUD.
    detail.hidden=!current.detail||police&&current.name!=='backup';caption(detail,current.detail||'',current)
    if(!reduced.matches)card.animate([{opacity:.16,transform:'translate(18px,0)'},{opacity:1,transform:'translate(0,0)'}],{duration:225,easing:'ease-out'})
   }
   const a=sound().audio,now=a?.currentTime
   const position=current.loading?0:current.onAir!=null?now-current.onAir:t-current.start
   let part=0
   if(current.phrases)while(position>=current.times[part])part++
   if(part!==phrase){
    phrase=part
    caption($('words'),current.phrases?.[part]??current.text,current)
   }
   const live=playing.size&&now>=current.onAir&&now<=current.offAir
   card.classList.toggle('transmitting',!!live)
   progress.style.transform='scaleX('+Math.max(0,(current.until-t)/(current.until-current.start))+')'
   card.classList.toggle('leaving',current.until-t<.19&&!next.length)
  }

 }
 return {cue,take,play,award,tick,setup,reset,stop,pause,resume,status,draw,open,close,dismiss,get talking(){return playing.size>0},get recent(){return history.slice()},get played(){return played},get active(){return !!current||next.length>0},get last(){return current},get menu(){return pad.open}}
}
