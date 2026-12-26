// Engine synthesis and the riding mix. StreetSingle runs on the audio thread.
import {rideSamples} from './rideSamples.js'
import {crewEngines} from './crewEngines.js'
import {sin,abs,min,max,clamp,mix} from './maths.js'
import {G,player,rpm} from './game.js'

export function createSound({V,random,land,canopy,nearShore,squad,hunting}){
class StreetSingle {
 constructor(sr){
  this.sr=sr;this.dt=1/sr;this.seed=772199;
  this.data={rpm:1360,gas:0,brake:0,gear:1,speed:0,cut:0,helmet:0};
  this.rpm=1640;this.gas=0;this.phase=.92;this.shaft=0;
  this.idle=0;this.hunt=0;this.jitter=0;this.lastGas=0;this.lift=0;
  this.shift=0;this.gear=1;this.strain=0;
  this.index=0;this.tail=0;this.rasp=0;
  this.pulse=0;this.flow=0;this.tick=0;
  this.air=0;this.helmet=0;
  this.residual=0;this.blip=0;this.bark=0;this.crackle=0;this.edgeBody=0;
  this.a=new Float32Array(Math.round(sr*.00328));
  this.b=new Float32Array(Math.round(sr*.00504));
  this.c=new Float32Array(Math.round(sr*.00184));
  this.i=0;this.j=0;this.k=0;
  let coeff=f=>1-Math.exp(-f/sr);
  this.rise=coeff(88);this.response=coeff(89);this.agc=coeff(22);
  this.lp=coeff(2*Math.PI*2550);this.edge=coeff(2*Math.PI*5100);
  this.hp=coeff(2*Math.PI*43);this.airLP=coeff(2*Math.PI*1440);

  this.noiseDecay=1-coeff(360);this.blow=1-coeff(136);
  this.barkDecay=1-coeff(11);this.lower=coeff(2*Math.PI*410);
  this.tickRelease=1-coeff(990);
  // Pressure at the collector after a single exhaust valve opens.
  let len=Math.ceil(.046*sr);
  this.ex=new Float32Array(len);this.inlet=new Float32Array(len);
  this.events=new Float32Array(2**Math.ceil(Math.log2(sr*.1)));
  this.induction=new Float32Array(this.events.length);
  this.mask=this.events.length-1;
  for(let i=0;i<len;i++){
   let t=i/sr,w=t*2*Math.PI;
   let edge=1-Math.exp(-t*8800),end=Math.min(1,(.046-t)*550);
   // Brief high pressure crack, falling pipe pitch, then a lower thump.
   let sweep=1-Math.exp(-t*1480);
   this.ex[i]=edge*end*(.94*Math.sin(w*114+.96*sweep)*Math.exp(-t*141)
    +.76*Math.sin(w*253+1.12*sweep)*Math.exp(-t*240)
    +.55*Math.sin(w*544+.63*sweep)*Math.exp(-t*355)
    +.34*Math.sin(w*914+.28)*Math.exp(-t*573)
    +.29*Math.sin(w*1660+.09)*Math.exp(-t*903)
    +.21*Math.sin(w*2790)*Math.exp(-t*1640));
   this.inlet[i]=edge*end*(Math.sin(w*172+.36)*Math.exp(-t*132)
      +.78*Math.sin(w*383)*Math.exp(-t*241)+.52*Math.sin(w*731)*Math.exp(-t*327));
  }
 }
 random(){
  let s=this.seed;s^=s<<13;s^=s>>>17;s^=s<<5;this.seed=s;return s/2147483648
 }
 controls(d){
  if(d.silent){this.data=d;return}
  if(this.gear!==d.gear){
   if(d.gear>this.gear)this.shift=.084;
   else this.blip=.133;
   this.gear=d.gear
  }
  if(d.gas>this.lastGas)this.bark=Math.min(1,this.bark+1.45*(d.gas-this.lastGas));
  if(this.lastGas>.56&&d.gas<.56&&d.rpm>3100){this.lift=.44;this.crackle=2}
  this.lastGas=d.gas;this.data=d
 }
 fire(){
  const n=this.random(),rev=this.rpm/9000,gas=this.gas;
  this.jitter=n*(.0028+.022*Math.max(0,1-rev*3.6));
  let energy=(1+n*(.087+.115*(1-gas)))*(1+.38*this.bark);
  // A few uneven, quieter pulses on engine braking, never a looping backfire.
  let burble=this.lift>0&&gas<.25&&this.crackle>0&&this.random()>.54;
  if(burble)this.crackle--;
  if(gas<.125&&rev>.37&&this.random()>.15)energy*=.63;
  if(this.rpm>8840&&this.random()>.18)energy*=.17;
  if(burble)energy*=2.26;
  let thrust=(.38+(.92+.19*this.strain)*gas+.10*rev)*energy/(1+.57*rev);
  let air=(.079+(.41+.084*this.strain)*gas+.059*rev)*energy/(1+.51*rev);
  let offset=this.index, intake=(offset+Math.floor(this.sr*24/this.rpm))&this.mask;
  // One exhaust event for each two revolutions.
  for(let n=0;n<this.ex.length;n++){
   this.events[(offset+n)&this.mask]+=this.ex[n]*thrust;
   this.induction[(intake+n)&this.mask]+=this.inlet[n]*air;
  }
  this.pulse=thrust*(.24+.6*gas+.34*this.bark+(burble?1.12:0));
  this.tick=(.1+.17*rev)*(.92+.17*this.random());this.flow=air*1.6;
 }
 render(L,R){
  if(this.data.silent){L.fill(0);R.fill(0);return}
  const d=this.data,sr=this.sr,tau=2*Math.PI,dt=this.dt;
  let hz=d.rpm,slow=Math.max(0,1-(hz-1300)/1200);
  const gearHz=(d.speed*16.5+hz*.071),speedGain=Math.min(1,d.speed/12);
  for(let q=0;q<L.length;q++){
   this.idle+=dt;this.hunt+=dt*1.64;
   this.lift-=dt;this.shift-=dt;this.blip-=dt;
   let cut=this.shift>0?Math.min(1,this.shift*68):0;
   let flare=this.blip>0?Math.sin(this.blip*23.62):0;
   this.strain+=((d.strain||0)-this.strain)*this.agc;
   this.gas+=((d.gas*(1-.91*cut)+.34*flare)-this.gas)*this.response;
   this.rpm+=(hz+flare*355-this.rpm)*(this.shift>0?this.rise:this.response);
   this.helmet+=(d.helmet-this.helmet)*this.agc;
   let inc=this.rpm*(1+this.jitter+(slow?slow*(.016*Math.sin(5.7*this.idle)+.009*Math.sin(9.47*this.hunt)):0))/(120*sr);
   this.phase+=inc;this.shaft+=gearHz*dt;
   if(this.shaft>1)this.shaft-=1;
   this.bark*=this.barkDecay;
   if(this.phase>=1){this.phase--;this.fire()}
   let j=this.index,pressure=this.events[j],suction=this.induction[j];
   this.events[j]=this.induction[j]=0;this.index=(j+1)&this.mask;
   let white=this.random(),turb=this.random(),rev=this.rpm/9000;
   this.rasp+=(white-this.rasp)*this.edge;
   this.pulse*=this.noiseDecay;this.flow*=this.blow;this.tick*=this.tickRelease;
   pressure+=this.rasp*this.pulse*1.03;
   // Two damped reflected waves, one at the collector, one at the silencer.
   let a=this.a[this.i],b=this.b[this.j],c=this.c[this.k];
   this.tail+=this.lp*(pressure-a*.41+b*.24-this.tail);
   this.a[this.i]=this.tail;this.b[this.j]=.56*this.tail+.44*a;
   this.air+=this.airLP*(suction+.33*c+this.flow*turb-this.air);
   this.c[this.k]=this.air;
   if(++this.i===this.a.length)this.i=0;if(++this.j===this.b.length)this.j=0;if(++this.k===this.c.length)this.k=0;
   let raw=.62*this.tail+.28*pressure+.24*a-.15*b;
   this.edgeBody+=this.lower*(raw-this.edgeBody);
   raw+=(raw-this.edgeBody)*(.41*this.gas+.74*this.bark);
   this.residual+=(raw-this.residual)*this.hp;
   let ex=(raw-this.residual)*(1.35+1.33*this.gas+.57*this.bark);
   ex=ex/(1+.76*Math.abs(ex));
   const crank=tau*this.phase,mesh=tau*this.shaft;
   let mech=(Math.sin(crank*4+.31)+.48*Math.sin(crank*8)+.22*Math.sin(crank*14))*(.012+.024*rev)
    +speedGain*(.004+.009*rev)*Math.sin(mesh+.42*Math.sin(crank*2))
    +this.tick*.34*(white-this.rasp);
   let breathe=(.72*this.air+.36*c+.21*suction+.28*this.flow*this.rasp);
   let mix=ex*(.68-.18*this.helmet)+breathe*(.52+.34*this.helmet)+mech*(.91+.52*this.helmet);
   let width=(.046*ex-.14*breathe+.14*mech);
   L[q]=mix+width;R[q]=mix-width
  }
 }
}
let motorNode,motorDriver,whiteNoise;
let soundProfile='balanced',audioSleep=0;
let birdTime=0,gritTime=0,rainTime=0,coastTime=0,coastPan=0,shockTime=0;
const sRand=random(413720);
function resumeSound(a){
 
 if(a&&(a.state==='suspended'||a.state==='interrupted'))a.resume().catch(()=>{})
}
function audioStart(){
 if(G.muted)return;
 if(G.audio){resumeSound(G.audio);return}
 if(!window.AudioContext)return;
 G.audio=new AudioContext({latencyHint:'interactive'});
 const a=G.audio,sr=a.sampleRate;
 function gain(out,vol=0){
  let g=a.createGain();g.gain.value=vol;g.connect(out);return g
 }
 function eq(out,type,hz,Q=.71){
  let f=a.createBiquadFilter();f.type=type;f.frequency.value=hz;f.Q.value=Q;f.connect(out);return f
 }
 const comp=a.createDynamicsCompressor();
 comp.threshold.value=-12;comp.knee.value=11;comp.ratio.value=4;comp.attack.value=.003;comp.release.value=.137;
 comp.connect(a.destination);G.master=gain(eq(comp,'highpass',32,.65));
 // Filter the outside world in helmet view. Keep the cues on a separate path.
 // Duck the entire riding mix from the audio clock so even a short
 // warning stays intelligible when the frame rate dips.
 const streetMix=gain(G.master,1)
 let environment=gain(streetMix,1),outside=eq(streetMix,'lowpass',16600,.22),block=eq(outside,'lowpass',9000,.12);
 let bass=eq(block,'lowshelf',174,.67);bass.gain.value=-1.3;
 let motor=gain(bass),road=gain(outside,1);
 const echo=gain(eq(outside,'lowpass',2350,.25));
 for(let side of [-1,1]){
  let pan=a.createStereoPanner(),d=a.createDelay(.1);pan.pan.value=side*.72;
  d.delayTime.value=side<0?.0347:.0573;
  d.connect(pan).connect(echo);block.connect(d);
  d.connect(gain(d,side<0?.18:.22))
 }
 whiteNoise=a.createBuffer(2,sr*4,sr);
 for(let j=0;j<2;j++){let b=whiteNoise.getChannelData(j);for(let i=0;i<b.length;i++)b[i]=sRand()*2-1}
 function bed(out,type,hz,Q=.7){
  let src=a.createBufferSource(),g=gain(out),f=eq(g,type,hz,Q);
  src.buffer=whiteNoise;src.loop=true;src.playbackRate.value=.84+sRand()*.28;
  src.connect(f);src.start(0,sRand()*3);
  return {src,freq:f.frequency,level:g.gain}
 }
 G.soundBus={motor,block,outside,echo,road,streetMix,finish:gain(comp,G.volumeLevel),
  environment,wind:bed(environment,'lowpass',480,.21),air:bed(environment,'bandpass',1760,.67),
  roll:bed(road,'bandpass',370,1.35),hiss:bed(road,'bandpass',3040,.84),
  spray:bed(road,'highpass',2800),gravel:bed(road,'bandpass',780,.77),
  skid:bed(road,'bandpass',1090,5),scrub:bed(road,'bandpass',430,1.87),
  metal:bed(road,'bandpass',2350,2.6),grind:bed(road,'bandpass',610,1.8),rush:bed(environment,'highpass',1500,.5),
  rain:bed(outside,'bandpass',3700,.6),wash:bed(outside,'lowpass',590,.33),
  leaves:bed(outside,'bandpass',1140,.66)};
 const sea=a.createStereoPanner();sea.connect(outside);G.soundBus.sea=sea;
 G.soundBus.samples=rideSamples(a,outside,G.master)
 G.soundBus.surf=bed(sea,'lowpass',930,.42);
 // Prefer the rendering thread. On local origins without worklets run the
 // identical motor at a larger buffer size in the compatibility callback.
 function compatibility(){
  if(motorDriver)return;
  let unit=new StreetSingle(sr),node=a.createScriptProcessor(2048,0,2);
  node.onaudioprocess=e=>unit.render(e.outputBuffer.getChannelData(0),e.outputBuffer.getChannelData(1));
  node.connect(motor);motorNode=node;motorDriver=d=>unit.controls(d);soundUpdate()
 }
 if(a.audioWorklet&&window.AudioWorkletNode){
  const code='const StreetSingle='+StreetSingle.toString()+';'+`
  class StreetProcessor extends AudioWorkletProcessor{
   constructor(){super();this.unit=new StreetSingle(sampleRate);this.port.onmessage=e=>this.unit.controls(e.data)}
   process(inputs,outputs){let o=outputs[0];this.unit.render(o[0],o[1]);return true}
  }
  registerProcessor('bay-single',StreetProcessor);`;
  let url='data:text/javascript;charset=utf-8,'+encodeURIComponent(code);
  a.audioWorklet.addModule(url).then(()=>{
   motorNode=new AudioWorkletNode(a,'bay-single',{numberOfInputs:0,numberOfOutputs:1,outputChannelCount:[2]});
   motorNode.onprocessorerror=e=>{console.warn("Audio processor failed",e.message);motorNode.disconnect();motorDriver=null;compatibility()};
   motorNode.connect(motor);motorDriver=d=>motorNode.port.postMessage(d);soundUpdate()
  }).catch(e=>{console.warn("Audio renderer fallback",String(e).slice(0,78));compatibility()})
 }else compatibility();
 soundUpdate()
}
function tap(hz,end,amp,len,pan=0,delay=0,Q=1,type='bandpass'){
 if(!G.audio||G.muted||amp<.00001)return;
 const a=G.audio,t=a.currentTime+delay,b=a.createBufferSource(),g=a.createGain(),f=a.createBiquadFilter(),s=a.createStereoPanner();
 b.buffer=whiteNoise;s.pan.value=pan;f.type=type;f.Q.value=Q;
 f.frequency.setValueAtTime(hz,t);f.frequency.exponentialRampToValueAtTime(end,t+len);
 g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(amp,t+.0018);g.gain.exponentialRampToValueAtTime(.00001,t+len);
 b.connect(f).connect(g).connect(s).connect(G.soundBus.outside);b.start(t,sRand()*3);b.stop(t+len+.008)
}
function tone(freq,duration,amp,delay=0,slide=1,pan=0,out=G.master){
 if(!G.audio||G.muted)return;
 let a=G.audio,t=a.currentTime+delay,o=a.createOscillator(),g=a.createGain(),s=a.createStereoPanner();s.pan.value=pan;
 o.frequency.setValueAtTime(freq,t);o.frequency.exponentialRampToValueAtTime(freq*slide,t+duration*.6);
 g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(amp,t+min(.01,duration*.07));g.gain.exponentialRampToValueAtTime(.00001,t+duration);
 o.connect(g).connect(s).connect(out);o.start(t);o.stop(t+duration+.01)
}
function changeGearSound(up){
 if(!G.audio||G.muted)return;
 if(G.soundBus.samples.play(up?'transmission_up':'transmission_down',up?.29:.24,-.12,.97+.06*sRand(),'shift',.095))return
 let a=up?1:.82;
 tap(2780,1220,.21*a,.038,-.22,0,2.1);
 tap(850,379,.44*a,.075,.1,.022,1.1);
 tone(up?184:158,.103,.138*a,.018,.51,0,G.soundBus.outside);
 tap(1550,780,.088,.054,-.11,up?.103:.086,1.5)
}
function hitSound(amp,kind='contact'){
 if(!G.audio||G.muted)return;
 let crash=amp>.7,q=min(1,amp*3.35);
 shockTime=G.audio.currentTime+.18;
 const id=kind==='landing'?(amp>.4?'jump_heavy':amp>.21?'jump_street':'jump_clean'):
  kind==='wheel'?(amp>.29?'wheel_drop':amp>.14?'wheel_plant':'wheel_soft'):
  kind==='vehicle'?'wreck_heavy':kind==='fall'?'bike_fall':
  amp>.42?'body_panel':'mirror_clip'
 const level=kind==='vehicle'?.54:kind==='fall'?.43:kind==='contact'?.32:.39
 if(G.soundBus.samples.play(id,q*level,0,.95+.10*sRand(),kind,kind==='contact'?.18:.10))return
 tone(crash?98:143,.23,.32*q,0,.42,0,G.soundBus.outside);
 tap(730,83,.82*q,.32,.01,0,.3,'lowpass');
 tap(1290,440,.29*q,.127,-.27,.019,1.2);
 tap(2680,1350,.12*q,.075,.12,.058,1.5);
 if(crash)tap(1450,270,.51,.49,.19,.078,.67)
}
function soundUpdate(){
 if(!G.audio)return;
 const t=G.audio.currentTime,s=G.soundBus,p=player,v=abs(p.v),F=p.frontTire,R=p.rearTire;
 const preview=G.mode==='tour'&&G.filmSound>0&&!document.hidden;
 const quiet=G.muted||!G.volumeLevel||(!preview&&(G.paused||G.mode!='ride'));
 function set(param,x,lag=.048){param.setTargetAtTime(x,t,lag)}
 set(s.finish.gain,G.muted?0:G.volumeLevel,.015);
 set(G.master.gain,quiet?0:G.volumeLevel*(preview?G.filmSound:1),quiet?(G.mode==='caught'?.18:.052):.059);
 const ridingWithCrew=!quiet&&(preview?G.film.shot===0:hunting()&&!G.pending)
 if(ridingWithCrew&&!s.crew)s.crew=crewEngines(G.audio,s.outside,StreetSingle)
 if(s.crew)s.crew.mix(squad,p,new V(1,0,0).applyQuaternion(G.camera.quaternion),
  ridingWithCrew?(soundProfile==='island'?.59:1):0)
 if(quiet){
  if(!audioSleep)audioSleep=setTimeout(()=>{motorDriver?.({silent:true})},180);
  return
 }
 if(audioSleep){clearTimeout(audioSleep);audioSleep=0}
 const motorTrim=soundProfile==='island'?.45:1;
 const worldTrim=soundProfile==='motor'?.54:soundProfile==='island'?1.21:1;
 const wet=G.weather==2?1:0,helmet=G.view==1?1:0,far=G.view==2?1:0,alive=!G.crashTimer;
 const slow=clamp(1-v/18,0,1),moving=min(1,v/10),speed=min(v/35,1.18);
 const loose=p.looseness||0,track=alive&&!p.air?moving:0;
 const forest=land(p.x,p.z)===2?canopy(p.x,p.z):.05;
 const torque=alive?G.load:0;
 let strain=clamp((p.ax||0)*.086+1.7*(p.slope||0)-(p.air?.6:0),-.65,1);
 if(motorDriver)motorDriver({strain,rpm:alive?rpm():1320,gas:torque,gear:G.gearNo,speed:v,helmet});
 set(s.motor.gain,motorTrim*(alive?(.69-.085*far+.14*slow+.026*loose):.055),.033);
 set(s.outside.frequency,helmet?4900:17500,.105);
 set(s.block.frequency,helmet?4450:far?7800:12500,.09);
 set(s.echo.gain,.063+forest*.146+.048*far,.32);
 // Airflow rises with speed and buffets in broad, aperiodic gusts.
 let gust=1+.091*sin(t*3.42)+.044*sin(t*10.65)+.026*sin(t*19.82);
 let airflow=alive?speed**1.35*gust:0;
 set(s.wind.level,airflow*(.39+.098*helmet-.091*far),.094);
 set(s.wind.freq,165+v*(helmet?8:14),.15);
 set(s.air.level,airflow*(.063+.022*helmet),.082);
 set(s.air.freq,750+v*26);
 const turn=min(1,abs(p.lean)*1.13);
 const slip=min(1,G.tyreSlip+max(0,abs(R.slip)-.093)*.93),bite=max(G.braking,p.lock||0)*(.24+.76*turn);
 let road=track*(.73+.27*min(1.5,p.support));
 set(s.road.gain,worldTrim*(1-.21*far),.14);set(s.environment.gain,preview?0:worldTrim,.11);
 const chatter=p.surface.road*min(1,abs(F.rate-R.rate)*5+.7*abs(p.surface.ripple));
 set(s.roll.level,road*(.098+.149*loose+.055*turn+.052*chatter),.031);
 set(s.roll.freq,155+v*(mix(12,8,loose))+64*turn+85*chatter);
 set(s.hiss.level,road*(.029+.032*speed+.015*turn)*(1-.58*loose));
 set(s.hiss.freq,1370+v*38);
 // The live friction model supplies the low end. Shape the sampled detail
 // with actual wheel slip, surface and speed rather than a fixed volume.
 const detail=s.samples.loaded
 if(detail){
  const drive=.82+.34*speed
  s.samples.surface('slick_loop',road*wet*.062,drive)
  s.samples.surface('pebbles_loop',track*loose*.14,drive)
  s.samples.surface('drift_loop',road*(1-loose)*min(1,max(0,slip-.12))*.19,drive)
  s.samples.surface('road_rash_loop',min(1,G.scraping||0)*.18,drive)
 }
 set(s.spray.level,(detail?.55:1)*road*wet*(.032+.038*speed)*(1-.35*loose),.086);
 set(s.gravel.level,(detail?.68:1)*track*(.114*F.loose+.153*R.loose)*(1+.66*slip+.54*abs(p.slip)),.028);
 set(s.gravel.freq,480+v*24+(p.wheelExcess||0)*51);
 set(s.skid.level,(detail?.42:1)*road*(1-loose)*max(0,slip-.08)*.56);
 set(s.skid.freq,1040+sin(t*26)*45+v*6-135*G.braking);
 set(s.scrub.level,road*(.17*turn**3+.125*bite+slip*.23+.11*p.surface.slide));
 set(s.scrub.freq,390+200*turn+v*6);
 // The bike on its side, and the air opening up under boost.
 const slide=G.scraping||0;
 set(s.metal.level,(detail?.52:1)*slide*(.34+.16*sin(t*31)),.03);set(s.metal.freq,1700+900*slide+240*sin(t*17));
 set(s.grind.level,slide*.62,.04);set(s.rush.level,(G.rush||0)*.16,.08);
 // Scatter individual grit and suspension transients on top of the tire bed.
 if(track>.12&&loose>.06&&t>gritTime){
  let front=sRand()<F.loose/(F.loose+R.loose+.0001);
  let pan=clamp((front?-.28:.26)+p.slip*.92+(sRand()-.5)*.68,-1,1),amount=track*(front?F.loose:R.loose*(1+abs(p.slip)));
  let hz=890+sRand()*2500;
  tap(hz,hz*.46,amount*(.122+sRand()*.305),.024+sRand()*.051,pan,0,1.28);
  gritTime=t+(.017+.069*sRand())/(.53+.052*v+slip)
 }
 if(track>.4&&t>shockTime){
  let force=max(F.rate,R.rate);
  if(force>.125){
   let amp=clamp((force-.075)*.275,0,.16);
   tap(380,96,amp,.109,0,0,.71,'lowpass');
   tone(117,.114,amp*.4,0,.6,.07,s.outside);
   shockTime=t+.14
  }
 }
 // The opening has its own soundtrack. Keep tyres and engines, but
 // no waterfront, vegetation, rain or one-shot bird calls until a ride.
 if(preview){
  for(const bed of [s.surf,s.leaves,s.rain,s.wash])set(bed.level,0,.02)
  return
 }
 if(t>=coastTime){coastTime=t+.28;nearShore(p)}
 let wave=.7+.19*sin(t*1.06)+.11*sin(t*2.38);
 set(s.sea.pan,coastPan,.28);
 set(s.surf.level,worldTrim*G.coastLevel*wave*(.081+.091*slow),.38);
 set(s.surf.freq,630+wave*620,.31);
 set(s.leaves.level,worldTrim*(1-wet)*forest*(.048+.016*sin(t*1.2))*(.38+.62*slow),.37);
 set(s.rain.level,worldTrim*wet*(.052+.011*sin(t*2.2)),.32);
 set(s.wash.level,worldTrim*wet*(.086+.017*gust),.33);
 if(wet&&t>rainTime){
  tap(1800+sRand()*3850,1450,.027+sRand()*.066,.041+sRand()*.042,sRand()*1.82-.91,.006,2.85);
  rainTime=t+.021+sRand()*.112
 }
 if(!wet&&t>birdTime&&v<6&&alive){
  birdTime=t+7+sRand()*13;let pan=sRand()*1.6-.8;
  if(t>2){
   let base=1590+620*sRand();
   tone(base,.17,.009,.02,1.14,pan,s.outside);
   tone(base*1.2,.24,.007,.22,.867,pan,s.outside)
  }
 }
}
return {resumeSound,audioStart,tap,tone,changeGearSound,hitSound,soundUpdate}
}
