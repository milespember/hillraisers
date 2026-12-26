// A close helmet mic, a clearer coaching feed, and a narrower police scanner.
// Soft limiting before the receiver filters keeps loud shouts gritty without
// turning the new harmonics into high-frequency fizz.
function receiver(high,low,focus,boost,drive,level,hiss){
 const curve=new Float32Array(4097)
 for(let i=0;i<curve.length;i++)curve[i]=Math.tanh((i/2048-1)*drive)/drive
 return {high,low,focus,boost,curve,level,hiss}
}
const helmet=receiver(335,3320,1770,3.6,3.6,1.48,.008)
const scanner=receiver(460,2660,1510,5.4,5.3,1.93,.014)
const coach=receiver(260,3990,1940,2.5,2.4,1.28,.004)

const noise=new WeakMap()
function carrier(audio){
 if(!noise.has(audio)){
  const buffer=audio.createBuffer(1,22050,22050),pcm=buffer.getChannelData(0)
  for(let i=0;i<pcm.length;i++)pcm[i]=Math.random()*2-1
  noise.set(audio,buffer)
 }
 return noise.get(audio)
}

export function playHeadset(audio,buffer,master,{volume,pan,scan,lesson,from,duration,when=audio.currentTime}){
 const radio=scan?scanner:lesson?coach:helmet
 const src=audio.createBufferSource(),staticSrc=audio.createBufferSource()
 src.buffer=buffer
 staticSrc.buffer=carrier(audio);staticSrc.loop=true
 const hiss=audio.createGain(),out=audio.createGain(),stereo=audio.createStereoPanner()
 const edge=Math.min(.012,duration/2)
 hiss.gain.setValueAtTime(0,when)
 hiss.gain.linearRampToValueAtTime(radio.hiss,when+edge)
 hiss.gain.setValueAtTime(radio.hiss,when+duration-edge)
 hiss.gain.linearRampToValueAtTime(0,when+duration)
 const mic=audio.createBiquadFilter(),drive=audio.createWaveShaper()
 mic.type='highpass';mic.frequency.value=radio.high;mic.Q.value=0
 drive.curve=radio.curve
 const speaker=audio.createBiquadFilter()
 speaker.type='peaking';speaker.frequency.value=radio.focus;speaker.gain.value=radio.boost;speaker.Q.value=1.35
 // Four-pole low pass. Web Audio expresses low-pass Q in dB.
 const low=audio.createBiquadFilter(),rolloff=audio.createBiquadFilter()
 low.frequency.value=rolloff.frequency.value=radio.low
 low.Q.value=-5.33;rolloff.Q.value=2.32
 src.trim=out;out.gain.value=volume*radio.level;stereo.pan.value=pan
 src.connect(mic).connect(drive).connect(speaker)
 staticSrc.connect(hiss).connect(mic)
 speaker.connect(low).connect(rolloff).connect(out).connect(stereo).connect(master)
 // Both paths follow the same fade on pause, skip or a higher-priority call.
 src.addEventListener('ended',()=>{
  staticSrc.stop();staticSrc.disconnect();src.disconnect();stereo.disconnect()
 },{once:true})
 src.start(when,from,duration)
 staticSrc.start(when,from%1,duration)
 return src
}
