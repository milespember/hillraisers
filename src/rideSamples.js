// The cut list is in mono 22,050 Hz PCM frames. Web Audio decodes at the
// device rate. Copy once so even a short loop never plays the next cut.
import cuts from './rideSounds.json' with {type:'json'}

export function rideSamples(audio,outside,master){
 const clips=new Map(),beds=new Map(),last=new Map()
 const ready=fetch('bay/ride.wav',{cache:'no-cache'}).then(response=>{
  if(!response.ok)throw Error('Ride audio unavailable')
  return response.arrayBuffer()
 }).then(bytes=>audio.decodeAudioData(bytes)).then(bank=>{
  const rate=bank.sampleRate,mono=bank.getChannelData(0)
  for(const [id,[first,length]] of Object.entries(cuts)){
   const start=Math.round(first*rate/22050),n=Math.round(length*rate/22050)
   if(start+n>mono.length)throw Error('Incomplete ride audio')
   const buffer=audio.createBuffer(1,n,rate)
   buffer.copyToChannel(mono.subarray(start,start+n),0)
   clips.set(id,buffer)
  }
  return true
 }).catch(()=>{clips.clear();return false})

 // Never queue an effect that missed its frame. Callers keep the old
 // synthesized sound while loading, or if the optional file is missing.
 function play(id,level,pan=0,rate=1,group=id,gap=.06,bus=outside){
  const buffer=clips.get(id)
  if(!buffer)return false
  const t=audio.currentTime
  if(level<=0||t-(last.get(group)??-Infinity)<gap)return true
  last.set(group,t)
  const src=audio.createBufferSource(),amp=audio.createGain(),pos=audio.createStereoPanner()
  src.buffer=buffer;src.playbackRate.value=rate
  amp.gain.value=level;pos.pan.value=pan
  src.connect(amp).connect(pos).connect(bus)
  src.start()
  return true
 }
 function radio(scan,opening,volume,pan){
  const id=(scan?'pd':'crew')+(opening?'_open':'_close')
  return play(id,volume*(scan?.083:opening?.11:.067),pan,1,id,.08,master)
 }
 function loop(id,bus,phase=0){
  const buffer=clips.get(id)
  if(!buffer)return null
  const src=audio.createBufferSource(),amp=audio.createGain()
  src.buffer=buffer;src.loop=true; amp.gain.value=0
  src.connect(amp).connect(bus)
  src.start(0,buffer.duration*phase)
  return {level:amp.gain,rate:src.playbackRate}
 }
 function surface(id,level,rate){
  let bed=beds.get(id)
  if(!bed&&level>.0001){
   bed=loop(id,outside)
   if(bed)beds.set(id,bed)
  }
  if(!bed)return
  bed.level.setTargetAtTime(level,audio.currentTime,.045)
  bed.rate.setTargetAtTime(rate,audio.currentTime,.075)
 }
 return {ready,play,radio,loop,surface,get loaded(){return clips.size>0}}
}
