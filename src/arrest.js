// Progress belongs to the chase. A missed sight sample or a cruiser
// changing position pauses the clock briefly, without awarding an escape.
const warning=.4, fill=2.6, release=2.6
export class Arrest {
 constructor(){this.reset()}
 reset(){
  this.held=this.progress=this.near=this.relief=this.gap=0
  this.paused=false
 }
 get remaining(){return (this.progress?0:Math.max(0,warning-this.held))+(1-this.progress)*fill}
 step(dt,eligible,approaching,pause=false){
  this.near=approaching ? .55 : Math.max(0,this.near-dt)
  this.relief=Math.max(0,this.relief-dt)
  this.paused=!eligible&&pause&&this.held>0
  if(this.paused)return
  if(!eligible){
   this.gap+=dt
   if(this.held&&this.gap<=(approaching?.42:.18))return
   if(this.held>warning)this.relief=1.1
   this.held=0
   this.progress=Math.max(0,this.progress-dt/release)
   return
  }
  this.gap=this.relief=0
  // Do not grant another warning on top of a partially filled meter.
  if(this.progress>0)this.held=Math.max(warning,this.held)
  const grace=Math.max(0,warning-this.held)
  this.held+=dt
  this.progress=Math.min(1,this.progress+Math.max(0,dt-grace)/fill)
  if(this.remaining<1e-8)this.progress=1
 }
 get phase(){
  if(this.held>=warning-1e-8)return this.remaining<=2+1e-8?'urgent':'arrest'
  if(this.held)return 'warning'
  if(this.progress||this.relief)return 'release'
  return this.near?'warning':''
 }
}

// The police can be searching while an old arrest is draining. Show the
// search clock immediately and never display the old fill as search progress.
export function chaseDisplay(){
 const get=id=>document.getElementById(id)
 const pressure=get('pressure'),risk=get('risk'),meter=get('riskMeter'),fillBar=get('riskFill')
 const title=get('riskTitle'),time=get('riskTime'),action=get('riskAction')
 const copy=(el,t)=>{if(el.textContent!==t)el.textContent=t}
 const seconds=t=>(Math.ceil(t*10-1e-8)/10).toFixed(1)+' s'
 const near=get('patrolInfo'),gas=get('gasKey')
 return (arrest,hidden,duration,searching,state,dispatchIn,threat,noisy,level,units,cooling,airborne,down)=>{
  const phase=searching?'search':state==='chase'?arrest.phase||state:state
  if(risk.dataset.phase!==phase){
   risk.dataset.phase=phase
   risk.setAttribute('aria-hidden',String(!phase))
  }
  pressure.style.opacity=state==='chase'&&!searching?arrest.progress**2*.8:0
  risk.toggleAttribute('data-cut',!!threat&&phase==='chase')
  if(!phase)return
  const countdown=phase==='arrest'||phase==='urgent'
  const drive=countdown||phase==='warning'
  const approaching=phase==='approach',dispatch=phase==='dispatch',freeing=phase==='release'
  near.hidden=phase!=='chase'&&!approaching&&!freeing&&phase!=='warning'
  gas.hidden=!drive||!!down
  copy(title,searching?noisy?'Search paused':'Out of sight':approaching?'Patrol inbound':dispatch?'Police en route':countdown?arrest.paused?'Arrest paused':'Arrest in':
   freeing?(down?'Out of reach':'Pulling away'):drive?'Police close':'Police chase')
  copy(time,searching?seconds(duration-hidden):countdown?seconds(arrest.remaining):
   dispatch&&dispatchIn>0?Math.ceil(dispatchIn)+' s':'')
  copy(action,searching?noisy?'Ride clean to restart the timer':'Stay hidden until the timer ends':
   drive&&down?'Hold ↑ to accelerate on recovery':drive?'Hold to pull away':
   dispatch?'Units alerted. Keep moving.':approaching?'Watch the PD arrow. Keep moving.':freeing?'Keep riding. Lose them around a corner.':
   threat==='ramLeft'?'Ramming from the left! Brake or swerve':
   threat==='ramRight'?'Ramming from the right! Brake or swerve':
   threat==='bump'?'He is going to hit you from behind':
   threat==='cut'?'Cutting you off! Pick a gap':
   threat==='passLeft'?'On your left  ·  Bait him into something solid':
   threat==='passRight'?'On your right  ·  Bait him into something solid':
   threat==='crossing'?'Patrol crossing! Brake or turn away':
   cooling?'Heat falling  ·  Turn to lose them':
   airborne?'Get clear of patrols or ride under cover':
   units<Math.min(4,level)?'Backup inbound  ·  Break sight':
   level>1?'Pull 180 ft ahead to lower heat':'Turn corners to break sight')
  meter.hidden=!countdown&&!searching&&!(freeing&&arrest.progress>0)
  const progress=searching?Math.min(1,hidden/duration):arrest.progress
  meter.setAttribute('aria-label',searching?'Time hidden':'Arrest risk')
  meter.setAttribute('aria-valuenow',Math.round(progress*100))
  fillBar.style.transform='scaleX('+progress+')'
 }
}
