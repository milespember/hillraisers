import {playHeadset} from './headset.js'
import {caption,voices} from './channel.js'
import lines from './introLines.json'

const $=id=>document.getElementById(id)
const reduced=matchMedia('(prefers-reduced-motion: reduce)')
function reveal(el,x){
 if(reduced.matches)return
 el.animate([{opacity:0,translate:x+'px 4px'},{opacity:1,translate:'0 0'}],
  {duration:280,easing:'cubic-bezier(.18,.8,.17,1)'})
}

// Independent of live calls, challenge timers, scores and pursuit state.
// The film clock starts a line. The audio clock lets the last word finish
// even if a street takes longer to stream or the player changes tabs.
export function demo({audio,output,station,read,calls,tips}){
 const voice=$('demoVoice'),score=$('demoScore'),line=$('introLine')
 const volume=Number(read('crewVoice',75))/100,captions=read('crewCaptions','1')==='1'
 const controller=new AbortController()
 const state={played:[],hold:0,pair:0,speaking:false,update,dispose}
 let bank,src,call,next=0,beat='',resume=0
 const introLift=tips.available('wheelie')
 if(audio&&volume){
  fetch('bay/crew/intro.wav',{signal:controller.signal,cache:'no-cache'}).then(res=>res.arrayBuffer())
   .then(wav=>audio.decodeAudioData(wav)).then(buf=>{bank=buf}).catch(()=>{}) // captions still work offline
 }
 function start(offset){
  const [id,from,duration]=lines[call.name]
  if(!bank||duration<=offset)return
  src=playHeadset(audio,bank,output,{
   volume,pan:id===0?.12:-.12,from:from+offset,duration:duration-offset
  })
  const active=src
  src.onended=()=>{if(active===src)src=null}
  call.origin=audio.currentTime-offset
  if(!offset)state.played.push(call.name)
 }
 function stop(){
  if(!src)return
  src.trim.gain.setTargetAtTime(0,audio.currentTime,.006)
  src.stop(audio.currentTime+.03);src=null
 }
 document.addEventListener('visibilitychange',()=>{
  if(document.hidden&&src){
   resume=Math.max(.001,audio.currentTime-call.origin)
   stop()
  }else if(!document.hidden&&resume){
   start(resume);resume=0
  }
 },{signal:controller.signal})
 function speak(time){
  if(next<calls.length&&time>=calls[next][1]&&!src){
   const [name,at]=calls[next++]
   const [id,,duration,text]=lines[name],who=voices[id]
   call={name,until:at+duration+.28}
   start(0)
   if(captions){
    voice.hidden=false;voice.dataset.cue=name
    voice.style.setProperty('--caller',who.color)
    $('demoNumber').textContent=who.number
    $('demoName').textContent=who.name
    caption($('demoWords'),text,{name})
    reveal(voice,-36)
   }
  }
  if(call&&!src&&time>call.until){voice.hidden=true;call=null}
  state.speaking=!!src
  station.duck(false,state.speaking||!$('titleRev').paused)
 }
 function label(key,instruction,stat='',value=''){
  if(beat!==key){
   if(beat!=='wheel'||key!=='tandem'){
    caption(line,instruction,{name:'demoKeys'})
    reveal(line,-18)
   }
   score.dataset.beat=beat=key
   score.hidden=!stat
   if(stat){
    $('demoStat').textContent=stat
    reveal(score,46)
   }
  }
  if(value&&$('demoValue').textContent!==value)$('demoValue').textContent=value
 }
 function update({shot,local:t,time,opacity,title,pursuit},p){
  // Never let a stalled or resumed headset carry into the solo shots.
  if(shot===0)speak(time)
  else if(call||src||resume){
   stop();resume=0;call=null;voice.hidden=true;state.speaking=false
   station.duck(false,false)
  }
  if(title<0||(!opacity&&!(shot===1&&p.touch?.clean&&t<5.3))){
   score.hidden=true;beat=score.dataset.beat=''
   return
  }
  score.style.opacity=shot===1&&p.touch?.clean?Math.min(1,(5.3-t)*3):opacity
  if(shot===0){
   if(t<.6)label('rally','Follow the green line to the crew meetup.','Ride together','5 riders')
   else if(!pursuit){
    const bonus=state.pair>.82
    label(bonus?'tandem':'wheel',introLift?'Hold Space to wheelie.':'Ride with the crew.',
     bonus?'Tandem wheelie':'Wheelie','+'+(Math.floor(55*state.hold)+(bonus?175:0))+' rep')
   }else if(t<7.4)label('chase','Break line of sight to shake the cops.','Police pursuit','2 units')
   else label('escape','Stay hidden until your heat drops.','Escape plan','Lose the tail')
  }else if(shot===1){
   if(p.touch?.clean)label('land','Land clean to take time off your run.','Clean landing','−2.50 s')
   else if(p.air)label('air','Level out before you land.','Air time',p.airTime.toFixed(2)+' s')
   else label('trial','Clear every gate. Beat the clock.','Sunset Air','Hit the ramp')
  }else if(t<3.6)label('roam','No clock. No cops. The city is yours.')
  else if(t<6.6)label('map','Pick any street on the map.')
  else label('explore','Ride anywhere. Take every wrong turn.')
 }
 function dispose(){
  controller.abort();stop();state.speaking=false
  voice.hidden=score.hidden=true;score.dataset.beat=''
 }
 return state
}
