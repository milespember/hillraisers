import {station} from './music.js'
// MP Games studio sequence, shared with Orcas Island TT.
const $=id=>document.getElementById(id)
const cue=(a,b,t)=>{const x=Math.min(1,Math.max(0,(t-a)/(b-a)));return x*x*(3-2*x)}
function reveal(t){
 const left=cue(.16,.51,t),right=cue(.92,1.25,t),games=cue(1.65,1.98,t),burst=cue(2.66,3.12,t),exit=cue(3.49,4.02,t);
 const punch=(beat)=>Math.exp(-Math.abs(t-beat)*13);
 const power=punch(.51)+punch(1.25)+punch(1.98)+punch(3.00);
 const reduce=reduced.matches;
 const size=reduce?1:(1.08-.10*cue(0,2.6,t)+.038*power+.14*exit);
 const art=$('mpArt');
 art.style.opacity=cue(.02,.45,t)*(1-exit);
 art.style.transform='scale('+size+')';
 const dial=$('mpDial');
 dial.style.opacity=.82-.35*games+.32*power;
 dial.setAttribute('transform','rotate('+(reduce?-42:-172+110*cue(0,.96,t)+37*t+80*burst)+')');
 const needle=$('mpNeedle'),span=cue(.03,1.98,t);
 needle.setAttribute('stroke-dasharray',(span*79)+' 100');
 needle.setAttribute('transform','rotate(130)');
 needle.style.opacity=.75-.57*games+.32*power;
 for(const [id,amount,dx,dy] of [['mpLeft',left,-385,0],['mpRight',right,385,0],['mpGames',games,0,30]]){
  const e=$(id);
  e.style.opacity=cue(.01,.7,amount);
  if(!reduce)e.style.translate=(dx*(1-amount))+'px '+(dy*(1-amount))+'px'
 }
 const presents=cue(2.12,2.7,t)
 $('mpPresents').style.opacity=presents*(1-exit)
 $('mpPresents').style.transform=reduce?'none':'translateY('+(12*(1-presents))+'px)'
 $('mpGlint').setAttribute('x',-370+620*burst);
 $('mpFlash').style.opacity=reduce?0:power*.61;
 $('mpFlash').style.transform='translateX('+(30-60*burst)+'%) scaleX('+(power+.14)+')';
 $('identFilm').firstElementChild.style.opacity=(.32+.48*games+.22*power)*(1-exit)
}
let phase='start',origin=0,holdAt=0,frameId=0,shortcut=null,hiddenAt=0
const schedule=()=>{frameId=requestAnimationFrame(step)}
const shortcuts=['KeyW','KeyT','KeyM','KeyG']
function visibility(){
 const away=document.hidden||$('gameShell').inert
 if(away&&!rev.paused){resumeRev=true;rev.pause()}
 if(!away&&resumeRev){resumeRev=false;rev.play().catch(()=>{})}
 if(phase!=='ident')return
 if(away){
  if(hiddenAt)return
  hiddenAt=performance.now();cancelAnimationFrame(frameId);sound.pause()
 }else if(hiddenAt){
  const skipped=performance.now()-hiddenAt
  origin+=skipped;if(holdAt)holdAt+=skipped
  hiddenAt=0
  if(!sound.ended)sound.play().catch(()=>{})
  schedule()
 }
}
document.addEventListener('visibilitychange',visibility)
window.addEventListener('playabilitychange',visibility)
const studio=$('studio'),sound=new Audio('bay/ident.wav'),rev=$('titleRev')
rev.src='bay/rev.wav'
rev.preload='auto'
// Start the engine pull with the game title.
let resumeRev=false
function throttle(from){
 rev.currentTime=from
 rev.volume=Math.min(1,sound.volume*2.1)
 rev.play().catch(()=>{})
}
// One logo, three cues. Use the flight's own clock for the aerial and
// closing cuts so a slower stream, hidden tab or replay can't desync them.
const reduced=matchMedia('(prefers-reduced-motion: reduce)')
const stage=$('titleStage'),logo=$('gameTitle')
const markParts=[$('markHill'),$('markRaisers'),$('markBridge'),$('markSF'),$('markDash'),$('titleCopy')]
function titlePose(seconds,exit=0){
 const motion=!reduced.matches,t=motion?seconds:2
 // Strike from opposite directions, then stamp the plate on the last beat.
 const a=cue(0,.43,t),b=cue(.14,.56,t),bridge=cue(.3,.8,t),stamp=cue(.59,.86,t)
 const dash=cue(.62,.97,t),caption=cue(.78,1.15,t),shine=cue(1.06,1.76,t)
 const poses=[
  [a,'translateX('+(-460*(1-a)+9*Math.sin(a*Math.PI)-200*exit)+'px)'],
  [b,'translateX('+(470*(1-b)-13*Math.sin(b*Math.PI)+320*exit)+'px)'],
  [bridge,'scaleY('+bridge+')'],
  [stamp,'scale('+(1+1.35*(1-stamp)-.11*Math.sin(Math.PI*stamp)+exit*.48)+')'],
  [dash,'scaleX('+dash+')'],
  [caption,'translateY('+(14*(1-caption)+14*exit)+'px)']
 ]
 for(let i=0;i<poses.length;i++){
  const node=markParts[i], [alpha,transform]=poses[i]
  node.style.opacity=alpha
  node.style.transform=motion?transform:'none'
 }
 $('markGlint').style.transform='translateX('+(900*shine)+'px)'
}
let startTime
function showCover(now){
 if(phase!=='start')return
 startTime??=now
 const t=(now-startTime)/1000
 titlePose(t)
 if(!reduced.matches&&t<1.8)frameId=requestAnimationFrame(showCover)
}
frameId=requestAnimationFrame(showCover)

function filmTitle({time,s,title,opacity}){
 const close=title===2&&time>s.out+.32
 const show=title<0||close
 stage.hidden=!show
 if(!show)return
 const elapsed=close?(time-s.out-.32)*2.4:time-.45
 const leave=close?0:1-opacity
 const t=close?'Choose your ride':'San Francisco  ·  1:1 scale replica'
 if($('titleCopy').textContent!==t)$('titleCopy').textContent=t
 stage.style.opacity=close?cue(0,.53,elapsed):opacity
 const scale=close ? .79+.025*cue(0,4,elapsed) : .9+.115*cue(0,6.8,elapsed)
 logo.style.transform=reduced.matches?'none':'scale('+scale+')'
 titlePose(elapsed,elapsed>3?leave:0)
}

function modeTitle({time,s,title,opacity}){
 const el=$('filmTitle')
 el.hidden=title<0||!opacity
 if(el.hidden)return
 if(el.dataset.pass!==String(title)){
  el.dataset.pass=title
  el.style.setProperty('--shot',s.color)
  $('introTitle').textContent=s.mode
 }
 const t=time-s.in,leave=t>.5?1-opacity:0
 el.style.opacity=opacity
 const reducedMotion=reduced.matches
 for(const [id,delay,dx] of [['introTitle',-.09,-105],['introLine',.14,-58]]){
  const entry=reducedMotion?1:cue(delay,delay+.5,t)
  $(id).style.opacity=entry
  $(id).style.transform=reducedMotion?'none':'translateX('+(dx*(1-entry)-dx*.54*leave)+'px)'
 }
 const progress=Math.min(1,Math.max(0,t/(s.out-s.in)))
 $('introRun').firstElementChild.style.transform='scaleX('+(reducedMotion?1:progress)+')'
}

function play(){
 if(phase==='ident'||phase==='tour')return
 cancelAnimationFrame(frameId);shortcut=null;hiddenAt=0
 $('loading').hidden=true
 $('skipFilm').firstElementChild.textContent='Skip intro '
 phase='ident'
 station.start()
 logo.prepend($('gameMark'))
 holdAt=0
 origin=performance.now()
 studio.hidden=$('skipFilm').hidden=$('identFilm').hidden=false
 $('home').inert=$('startGame').hidden=true
 stage.hidden=true
 studio.classList.remove('splash','flight')
 reveal(0)
 sound.currentTime=0
 try{
  sound.volume=localStorage.bay7_muted==='1'?0:.43*Number(localStorage.bay7_master??100)/100
 }catch{}
 sound.play().catch(()=>{})
 schedule()
}
function arrive(){
 // Only paint the handoff after a full screening. No input delay on skip.
 if(reduced.matches)return
 const ease='cubic-bezier(.18,.77,.17,1)'
 $('art').animate([{opacity:.4,scale:1.04},{opacity:1,scale:1}],{duration:680,easing:ease})
 const rows=[$('menuTitle'),...$('rideModes').children]
 rows.forEach((node,i)=>node.animate([{opacity:.22,translate:'-26px 0'},{opacity:1,translate:'0 0'}],
   {duration:340,delay:i*55,fill:'backwards',easing:ease}))
}
function stop(completed=false){
 if(phase==='done')return
 cancelAnimationFrame(frameId)
 phase='done'
 resumeRev=false;rev.pause()
 sound.pause()
 $('skipFilm').blur()
 stage.hidden=true
 studio.classList.remove('splash','flight')
 studio.hidden=$('filmTitle').hidden=$('dissolve').hidden=true
 // The title has one SVG, including its paints and clip paths. Return it
 // fully assembled even on a first-frame shortcut or a mid-stamp skip.
 titlePose(2)
 $('menuTitle').append($('gameMark'))
 $('home').inert=$('start').disabled
 if($('start').disabled)$('loading').hidden=false
 window.dispatchEvent(new Event('studioEnd'))
 if(completed===true)arrive()
}
function step(now){
 if(phase!=='ident')return
 // Don't fade the ident to a black frame while the city is still loading.
 // Hold the finished logo, then play the tail of the dissolve exactly once.
 if($('start').disabled&&now-origin>=3490){
  holdAt=origin+3490
  reveal(3.49)
  $('skipFilm').firstElementChild.textContent='Loading SF  ·  Skip '
  schedule()
  return
 }
 if(holdAt){origin+=now-holdAt;holdAt=0}
 const t=(now-origin)/1000
 reveal(t)
 if(t>=4.08){
  $('skipFilm').firstElementChild.textContent='Skip intro '
  phase='tour'
  throttle(1.35)
  $('identFilm').hidden=true
  $('dissolve').style.opacity='1'
  $('dissolve').hidden=false
  studio.classList.add('flight')
  window.dispatchEvent(new Event('studioTour'))
  return
 }
 schedule()
}
window.studioTour={stop,play,takeShortcut(){
 const pending=shortcut;shortcut=null;return pending
},caption(pass){
 const {fade}=pass
 filmTitle(pass)
 modeTitle(pass)
 $('dissolve').style.opacity=fade
}}
$('startGame').onclick=play
$('skipFilm').onclick=()=>stop()
window.addEventListener('keydown',e=>{
 if(e.altKey||e.ctrlKey||e.metaKey||e.code==='Tab')return
 // Queue the chosen mode while the streets finish loading.
 if(!e.repeat&&shortcuts.includes(e.code)&&(phase!=='done'||$('start').disabled)){
  if($('start').disabled){
   shortcut={code:e.code}
   e.preventDefault();e.stopImmediatePropagation()
  }
  stop();return
 }
 if(phase==='done'){
  if(e.code==='Escape')shortcut=null
  return
 }
 // The wheelie lesson invites a Space press. Keep it from skipping the
 // demonstration mid-sentence. Esc, Enter and the ride shortcuts stay live.
 if(phase==='tour'&&e.code==='Space'&&['wheel','tandem'].includes($('demoScore').dataset.beat)&&e.target!==$('trackPlay')){
  e.preventDefault();e.stopImmediatePropagation();return
 }
 if(e.target===$('trackPlay')&&['Space','Enter'].includes(e.code))return
 e.stopImmediatePropagation()
 if(!e.repeat&&['KeyP','KeyV'].includes(e.code)){$('trackPlay').click();return}
 if(e.repeat||!['Enter','Space','Escape'].includes(e.code))return
 e.preventDefault()
 if(phase==='start'&&e.code!=='Escape')play();else stop()
},true)

