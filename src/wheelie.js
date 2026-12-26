// Positive offset is a lean to the rider's right. A/D and the arrow keys
// shift weight on the rear contact patch while the front is unloaded.
const {abs,max,min,sin,sign}=Math
const clamp=(x,limit=1)=>max(-limit,min(limit,x))
export const green=.29,amber=.36,red=.77,hold=1.25
export function start(p){
 return {side:0,rate:0,age:0,phase:(p.trip||0)*.29,edge:0,lost:false,
  time:0,streak:0,center:0,both:0,off:0,stage:0,first:0,until:0,push:0,pushUntil:0,
  danger:0,caught:false,saveUntil:0,flash:0,points:0,notice:'',move:null}
}
export function direction(b){
 // Anticipate the end of a tap. Don't call for another one if the bike
 // is already rolling into the middle under its own momentum.
 const next=clamp(b.side+b.rate*.145)
 return b.lost||abs(next)<green*.91?0:-sign(next)
}
export function shift(p,dt,dir,bed){
 const b=p.balance
 if(!b||b.lost)return
 b.move=null;b.flash=max(0,b.flash-dt)
 if(p.wheel<.39||p.v<2)return
 b.age+=dt
 const v=min(1,p.v/30),load=min(1,b.age/1.5),height=clamp((p.wheel-.39)/.5)
 // Slightly unstable upright equilibrium. Engine pulses and camber can
 // roll the bike either way. A long or fast wheelie amplifies the motion.
 const t=b.age,phase=b.phase
 const roll=sin(phase+t*2.55)+.52*sin(phase*.6+t*4.3)
 const weight=(sin(phase+1.27)<0?-1:1)*(.85+.58*v)*Math.cos(t*.49-.64)
 const ground=clamp(bed.side*.72+bed.tail*.30-p.bank*5,1.3)
 const torque=dir*12.8+load*((weight+roll*1.78)*(1+.23*height+min(.7,t*.07))+ground)
 // Countersteering arrests outward roll quickly. If the rider catches
 // the stop, shed momentum there instead of storing it at the limit.
 const damping=dir*b.rate<0?9:5.35
 b.rate=clamp(b.rate+dt*(torque+b.side*(1.55+v)-damping*b.rate),3.15)
 b.side=clamp(b.side+b.rate*dt)
 const lean=abs(b.side)
 b.edge=max(0,b.edge+dt*(lean>.966?1:-3))
 if(lean===1&&b.rate*b.side>0)b.rate=0
 if(b.edge>=.265){b.lost=true;b.rate=0;return}
 if(lean>=red){
  if(b.danger!==sign(b.side))b.caught=false
  b.danger=sign(b.side);b.saveUntil=t+1.65;b.stage=0
 }
 if(b.danger&&dir===-b.danger)b.caught=true
 if(t>b.saveUntil){b.danger=0;b.caught=false}
 // Require intentional excursions, in either order. A passive wobble
 // or a tap that never reaches amber cannot complete the slalom.
 if(t>b.until)b.stage=0
 if(dir){b.push=dir;b.pushUntil=t+.17}
 if(!b.danger&&t<b.pushUntil&&lean>=amber&&lean<red&&sign(b.side)===b.push){
  if(!b.stage){b.first=b.push;b.stage=1;b.until=t+3.2}
  else if(b.push!==b.first)b.stage=2
 }
}
export function reward(b,pitchGreen,dt){
 if(!b||b.lost)return
 const centered=abs(b.side)<=green
 b.center=centered?b.center+dt:0
 b.inGreen=centered&&pitchGreen
 if(b.inGreen){
  b.time+=dt;b.both+=dt;b.off=0
 }else{
  b.off+=dt
  if(b.off>.14){b.time=0;b.streak=0}
 }
 function earn(name,value,call){
  b.flash=1.15;b.last=value;b.points+=value;b.notice=name;b.move={name,value,call}
 }
 if(b.center>=.115&&b.danger&&b.caught){
  b.danger=0;b.caught=false
  earn('Clutch save',125,'saveLean')
 }else if(b.center>=.115&&b.stage===2){
  b.stage=0
  earn('Side to side',225,b.first<0?'slalomLR':'slalomRL')
 }else if(b.time>=hold){
  b.time-=hold;b.streak=min(3,b.streak+1)
  earn('Locked in ×'+b.streak,75*b.streak,'locked')
 }
}
