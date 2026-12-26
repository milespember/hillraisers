// Share the player's cylinder/exhaust model. Render a short steady run once
// per engine family and crossfade at an integral number of ignition cycles.
// Web Audio can then run four independent transmissions off the main thread.
function engineLoop(audio,Single,quad){
 const sr=24000,rpm=quad?3600:4800,cycles=quad?24:32,n=cycles*120*sr/rpm
 const unit=new Single(sr),blend=2400,start=6000
 unit.seed=quad?986723:32069
 unit.controls({rpm,gas:quad?.59:.71,gear:1,speed:12,strain:.26,helmet:0})
 const data=new Float32Array(start+n+blend)
 unit.render(data,new Float32Array(data.length))
 const buffer=audio.createBuffer(1,n,sr),wave=buffer.getChannelData(0)
 for(let i=0;i<n;i++){
  const w=Math.min(1,i/blend)
  wave[i]=i<blend?data[start+i]*w+data[start+i+n]*(1-w):data[start+i]
 }
 return {buffer,rpm}
}

const clamp=(n,l,h)=>Math.max(l,Math.min(n,h))
export function crewEngines(audio,bus,Single){
 const loops=[engineLoop(audio,Single,false),engineLoop(audio,Single,true)]
 const voices=[0,1,2,3].map(id=>{
  const src=audio.createBufferSource(),gain=audio.createGain(),filter=audio.createBiquadFilter()
  const pan=audio.createStereoPanner(),loop=loops[id%2]
  gain.gain.value=0;filter.Q.value=.58
  src.buffer=loop.buffer;src.loop=true
  src.connect(filter).connect(gain).connect(pan).connect(bus)
  src.start(0,id*.139)
  return {src,gain,pan,filter,base:loop.rpm,gear:0}
 })
 function mix(squad,listener,right,volume){
  const time=audio.currentTime
  const set=(p,v,lag=.07)=>p.setTargetAtTime(v,time,lag)
  for(const a of squad){
   const {id}=a,v=Math.abs(a.v),m=voices[id]
   const dx=a.x-listener.x,dz=a.z-listener.z
   const d=Math.max(1,Math.hypot(dx,dz,a.root.position.y-listener.y))
   if(!volume||!a.root.visible||d>58){
    set(m.gain.gain,0,.048);m.gear=0;continue
   }
   const quad=id%2,step=quad?9.3:8.1
   // Hysteresis keeps riders from hunting for a gear in slow traffic.
   while(m.gear<4&&v>(m.gear+1)*step+.65)m.gear++
   while(m.gear&&v<m.gear*step-1.25)m.gear--
   const load=clamp(.24+v*.009+(a.accel||0)*.055+(a.loft>.1?.22:0),0,1)
   const revs=(quad?1340:1630)+Math.min(v,6)*(quad?335:465)+
     clamp(v/step-m.gear,0,1.14)*(quad?1900:2900)+load*570+55*Math.sin(time*5.3+id*1.85)
   const closing=((listener.v*Math.sin(listener.yaw)-a.v*Math.sin(a.yaw))*dx-
     (listener.v*Math.cos(listener.yaw)-a.v*Math.cos(a.yaw))*dz)/d
   const proximity=1/(1+(d/8.5)**1.65)
   const behind=(dx*Math.sin(listener.yaw)-dz*Math.cos(listener.yaw))<0
   set(m.src.playbackRate,clamp(revs/m.base*[1,.95,1.115,1.045][id]*(1+clamp(closing/343,-.11,.11)),.29,2.12),.085)
   set(m.filter.frequency,(quad?820:1450)*(behind?.79:1)*(1+.64*load)*(.58+proximity))
   set(m.pan.pan,clamp((dx*right.x+dz*right.z)/d*1.65,-.96,.96))
   set(m.gain.gain,volume*(.15+load*.31)*proximity*(quad?1.11:1),.058)
  }
 }
 return {mix,voices}
}
