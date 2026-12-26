// The motorcycle: tyres, suspension, engine and the rider's weight, stepped at
// 120 Hz. It moves the bike and reports contacts. It draws nothing.
import {beachWidth,scrub} from './dunes.js'
import * as Handling from './handling.js'
import * as Tricks from './tricks.js'
import * as Roll from './wheelie.js'
import * as Flight from './flight.js'
import {pi,sin,cos,sqrt,abs,min,max,floor,hypot,clamp,mix,sm,damp} from './maths.js'
import {G,player,gearScale,speedLimit,wheelbase} from './game.js'

export function createPhysics({grid,cell,empty,nearest,ground,paved,mxHeight,tone,changeGearSound,hitSound,spin,
 approachTexture,bridgeRise,sand,wanted,score,stunts,fall,hunting,cityMove,balance}){
// Handlebar shake left over from a knock, in the range -1 to 1.
let shake=0
// Taller final drive on the sprint bike, including the rev limiter.
const ratioForGear=()=>G.tt?.course.dunes&&G.gearNo===5?177:gearScale[G.gearNo]
function grade(p){
 let a=sin(p.yaw)*.91,b=-cos(p.yaw)*.91;
 return Math.atan((ground(p.x+a,p.z+b)-ground(p.x-a,p.z-b))/1.82)
}
function resetMotion(){
 let p=player;
 shake=p.draft=p.scrapeAt=G.jolt=0
 Object.assign(p,{surface:surfaceState(),jumpFlight:false,peak:0,takeoff:0,touch:null,headDip:0,headRate:0,trailView:0,pedal:0,lock:0,skid:0,lookAhead:0,slipRate:0,rebound:0,wheelExcess:0,overrun:0,air:false,airTime:0,vy:0,travel:0,frontTire:tireState(),rearTire:tireState(),heave:0,looseness:null,roadPitch:p.pitch,support:1,prevTangent:0,ax:0,slope:0,rollRate:0,bank:0,frontLoad:.502,pitchRate:0,camPitch:0,slip:0,spinOut:0,brushTime:0,lastTrunk:null,lift:0,dive:0});
 G.revTime=G.trappedFor=G.tyreSlip=G.load=G.braking=G.landing=G.shiftTime=0;G.gearNo=1;G.engineRPM=1640;
 Tricks.reset(p);
 G.wheelTime=0;G.activeRun=null
}
const cg=.596, mass=196, gravity=9.81;
const rollBase=[.07,.11,.32,.42,.58,1.08],rollSpeed=[0,.00022,.00070,.00104,.00166,.0039];
function grainAt(i,j,seed){
 let h=Math.imul(i,1597334677)^Math.imul(j,3812015801)^seed;
 h=Math.imul(h^(h>>>16),0x7feb352d);
 h=Math.imul(h^(h>>>15),0x846ca68b);
 return (h^(h>>>16))/2147483648
}
function rutNoise(x,z,scale,seed){
 const a=(.786*x+.618*z)*scale,b=(.786*z-.618*x)*scale;
 const i=floor(a),j=floor(b),u=sm(a-i),v=sm(b-j);
 return mix(mix(grainAt(i,j,seed),grainAt(i+1,j,seed),u),
            mix(grainAt(i,j+1,seed),grainAt(i+1,j+1,seed),u),v)
}
function surfaceState(){
 return {mound:0,vision:0,rough:0,road:0,slide:0,side:0,tail:0,front:0,rear:0,ripple:0,shake:0,unload:0,settling:0,
         bumpF:{y:0,dy:0,ddy:0},bumpR:{y:0,dy:0,ddy:0}}
}
function roughLine(p,F,R,speed,fx,fz,dt){
 const s=p.surface;
 const loose=.5*(F.loose+R.loose);
 const rough=.5*(F.rough+R.rough);
 // The 71 mph bike spends most of its fast riding between 18 and
 // 32 m/s. Start gently, so the same controls work through city traffic.
 const fast=sm(clamp((speed-16)/15,0,1));
 const dirt=sm(clamp((speed-4)/14,0,1));
 const ramp=1-min(1,p.deck?bridgeRise(p.x,p.z,true):mxHeight(p.x,p.z,true));
 s.rough=damp(s.rough,rough*ramp*sm(clamp((speed-3)/9,0,1)),11,dt);
 // Road texture acts on the wheels only. Neither the collision surface
 // nor the camera path acquires artificial height or a takeoff impulse.
 const pavement=G.mode==='ride'&&!p.air&&fast>0?(1-loose)*fast*ramp*approachTexture(p):0;
 s.road=damp(s.road,pavement,s.road>pavement?24:9,dt);
 s.settling=max(0,s.settling-dt);
 const bite=rough*dirt*(.22+.78*ramp),sweep=s.road*(p.deck?.62:.72);
 if(p.air)return;
 const x=p.x,z=p.z;
 const ripple=bite+sweep;
 if(ripple<.0001&&s.rough<.001){
  s.front=s.rear=s.tail=s.side=s.ripple=s.shake=s.unload=0;return
 }
 // A slow pull through patches of camber, faster seams and tyre buzz.
 // Both contact patches cross the same features a wheelbase apart.
 const track=rutNoise(x,z,.128,912);
 const seam=sweep>.001?rutNoise(x,z,.044,810):0;
 const fork=rutNoise(x+fx,z+fz,.33,641);
 const axle=rutNoise(x-fx,z-fz,.33,641);
 const gritF=rutNoise(x+fx,z+fz,.79,315);
 const gritR=rutNoise(x-fx,z-fz,.79,315);
 // Off-axis tire impacts move the contact patch, steering stem and rear
 // independently. Retain roll inertia and let a steering input oppose them.
 const light=clamp(1-p.support,0,1);
 s.unload=damp(s.unload,light,light>s.unload?27:6,dt);
 const kick=1+.7*s.unload+1.1*s.settling;
 const pace=sm(clamp((speed-11)/16,0,1));
 const wet=G.weather===2?1.12:1;
 const road=sweep*wet*min(1.28,kick);
 const roughness=bite*(.74+.54*pace)*kick+road;
 s.side=damp(s.side,clamp(roughness*(track*.92+fork*.73+.34*gritF)+road*.39*seam,-1.55,1.55),17,dt);
 s.tail=damp(s.tail,roughness*(.72*track+.68*axle-.44*fork+.28*gritR),16,dt);
 s.shake=damp(s.shake,ripple*(.039*gritF+.040*fork)+road*.016*(fork-axle),35,dt);
 s.ripple=damp(s.ripple,ripple*gritR,24,dt);
 const chatter=(6.1+1.8*pace)*bite+4.5*s.road;
 s.front=chatter*(.5*fork+.98*gritF);
 s.rear=chatter*(.5*axle+.98*gritR)
}
function wheelRise(out,x,z,dx,dz,weight){
 out.y=out.dy=out.ddy=0;
 if(weight<.002)return;
 const pitch=11.8,i=floor(x/pitch),j=floor(z/pitch);
 const u=x-(i+.5)*pitch-1.94*grainAt(i,j,3592);
 const v=z-(j+.5)*pitch-1.94*grainAt(i,j,727);
 const r=3.57+.44*grainAt(i,j,813),inv=1/(r*r),h=1-(u*u+v*v)*inv;
 if(h<=0)return;
 const amplitude=weight*(.182+.068*grainAt(i,j,8529));
 const slope=-2*(u*dx+v*dz)*inv;
 out.y=amplitude*h*h*h;
 out.dy=3*amplitude*h*h*slope;
 out.ddy=6*amplitude*h*(slope*slope-h*inv)
}
function tireState(){
 return {mu:0,drag:0,loose:0,rough:0,comp:0,rate:0,normal:1,slip:0,spin:0}
}
const edges=new Float64Array(5);
function tirePatch(t,x,z,v,dt){
 // Overlay the road materials from trail to asphalt, as in the ground renderer.
 edges.fill(2);
 for(const s of grid.get(cell(x,z))||empty){
  let dx=x-s.x,dz=z-s.z,f=clamp((dx*s.u+dz*s.v)/(s.l*s.l),0,1);
  dx-=f*s.u;dz-=f*s.v;
  let d=dx*dx+dz*dz;
  if(d<(s.r+1.3)**2)edges[s.k]=min(edges[s.k],sqrt(d)-s.r)
 }
 let low=.12+.88*sm(min(1,v/9)),vv=v*v;
 let rough=1,loose=1,mu=traction(5),drag=low*rollBase[5]+vv*rollSpeed[5];
 for(let i=4;i>=0;i--){
  let d=edges[i];if(d>1.26)continue;
  let cover=sm(clamp((1.26-d)/1.27,0,1));
  if(i<2){
   // Packed shoulder falls away into the verge outside the paint.
   mu=mix(mu,traction(2),cover);drag=mix(drag,low*rollBase[2]+vv*rollSpeed[2],cover);
   cover=sm(clamp((.27-d)/.5,0,1));loose*=1-cover;
  }
  rough=mix(rough,i<2?0:i==2?.62:i==3?.94:1,cover);mu=mix(mu,traction(i),cover);drag=mix(drag,low*rollBase[i]+vv*rollSpeed[i],cover)
 }
 if(paved(x,z)){rough=0;loose=0;mu=traction(0);drag=low*rollBase[0]}
 else if(beachWidth(x,z)<13){
  // Wind-packed run-up with a softer, rougher shoulder.
  const pack=sm(clamp((13-beachWidth(x,z))/5,0,1))
  rough=mix(rough,.38,pack);loose=mix(loose,.62,pack)
  mu=mix(mu,traction(1)*.79,pack);drag=mix(drag,.41*low+.00048*vv,pack)
 }
 if(x< -6150&&scrub(x,z)&&sand(x,z)){
  drag+=min(8,v*.38);rough=1;loose=1
 }
 // Finite contact patch relaxation on entering or leaving a mixed surface.
 let w=t.mu?1-Math.exp(-dt*(18+v/.34)):1;
 t.mu=mix(t.mu,mu,w);t.drag=mix(t.drag,drag,w);t.loose=mix(t.loose,loose,w);t.rough=mix(t.rough,rough,w)
}
function spring(t,accel,omega,dt,air,impact){
 let k=omega*omega,c=1.53*omega;
 if(impact>0)t.rate+=min(2.45,impact*.27);
 t.rate+=dt*((air?-gravity:clamp(accel,-15,26))-k*t.comp-c*t.rate);
 t.comp+=dt*t.rate;
 if(t.comp<-.055){t.comp=-.055;t.rate=max(t.rate,0)}
 if(t.comp> .086){t.comp= .086;t.rate=min(t.rate,0)}
 t.normal=damp(t.normal,air?0:clamp(1+(k*t.comp+c*t.rate)/gravity,0,2.6),35,dt);
}
function rideForces(p,dt,k,speed,dir,gas,stop,reverse,rearKey){
 const g=gravity,F=p.frontTire,R=p.rearTire;
 let half=wheelbase*.5*cos(p.slope),fx=sin(p.yaw)*half,fz=-cos(p.yaw)*half;
 if(!p.air){
  tirePatch(F,p.x+fx,p.z+fz,speed,dt);tirePatch(R,p.x-fx,p.z-fz,speed,dt)
 }
 roughLine(p,F,R,speed,fx,fz,dt);
 const roadBed=p.surface;
 const muF=F.mu,muR=R.mu,share=p.frontLoad*(1-sm(min(1,p.wheel/.33)));
 const loose=p.looseness=F.loose*share+R.loose*(1-share);
 let mu=muF*share+muR*(1-share);
 let cross=clamp((ground(p.x-fz,p.z+fx)-ground(p.x+fz,p.z-fx))/(2*half),-.27,.27);
 p.bank=damp(p.bank,mix(cross,clamp(cross*.43,-.09,.09),loose),9,dt);
 // Rate-limited roll response. Low speed steering is limited by the steering lock.
 p.turn=damp(p.turn,dir,dir?19-6*sm(clamp((speed-9)/17,0,1)):24,dt);
 const steer=Handling.steering(p.turn,speed);
 const steerFactor=min(1,speed/7);
 const deflect=(.159*roadBed.side+.56*roadBed.shake)*(1-.68*abs(steer))+shake*.44;
 if(p.air){
  p.ax=damp(p.ax,0,11,dt);
  p.lookAhead=damp(p.lookAhead,0,6,dt);
  Flight.attitude(p,dt,gas,stop||rearKey,steer);
  if(p.airTime>.1&&dir&&p.lean*dir<0)p.airLean=max(p.airLean,abs(p.lean))
  F.spin=damp(F.spin,0,stop?6:.09,dt);
  p.wheelExcess=damp(p.wheelExcess,gas&&!stop&&!rearKey?max(0,7760/ratioForGear()-speed):0,6,dt);
  R.spin=damp(R.spin,stop||rearKey?0:p.v+p.wheelExcess,stop||rearKey?6:12,dt);
  return
 }
 const wasLost=p.balance?.lost
 Roll.shift(p,dt,dir,roadBed)
 if(!wasLost&&p.balance?.lost){
  p.releaseLift=true;p.turn*=.25;p.wheelRate=min(p.wheelRate,-.42)
 }
 Handling.roll(p,dt,speed,dir,steer,mu,g,deflect);
 // A weight shift moves the frame more than the centre of mass.
 // Keep small corrections inside the lane while preserving deliberate turns.
 const weightShift=sm(min(1,p.wheel/.39));
 const pathLean=p.lean*(1-weightShift*(.77-.43*abs(p.balance?.side||0)));
 const latWanted=mix(steer*speed*speed/3.5,-Math.tan(pathLean)*g,max(sm(steerFactor),weightShift));
 const bend=clamp(abs(latWanted)/(mu*g),0,1);
 // Load on each wheel moves with longitudinal force and road grade. Each tyre
 // spends the remaining part of its friction circle on throttle or braking.
 const grade=p.slope, supported=g*cos(grade)*p.support;
 const rush=sm(clamp((speed-16)/15,0,1))*(1-loose);
 const pull=Handling.thrust(G.gearNo,G.engineRPM,G.shiftTime);
 const drive=reverse?(G.revTime>.28&&p.v>-4?-4.2:0):p.v>=0&&G.load>.003?pull*G.load:0;
 const brakeLimit=min(10.4,.477*wheelbase*supported/cg,.86*mu*supported);
 // Trail off the service brake through corner entry. Disengage completely
 // before reversing or opening the throttle.
 const service=(stop||!gas&&!reverse&&p.v>.1)?-brakeLimit*G.braking*Math.sign(p.v):0;
 // Slip the clutch as the pedal goes down so throttle can't cancel the skid.
 const motor=stop?0:drive*(1-p.pedal)-(reverse?0:p.overrun);
 const cmd=service+motor-p.pedal*9.4*Math.sign(p.v);
 const front=muF*supported*share,rear=muR*supported*(1-share);
 // Tread blocks can dig in under power even while shearing sideways.
 // Braking still uses the unassisted rear contact patch.
 const bite=1+R.loose*(gas&&!stop&&p.v>=0&&!rearKey?.183:0);

 const coastReserve=mix(.9-.17*rush*G.load,.775,loose);
 const reserve=mix(coastReserve,.94-.34*G.braking**2,sm(min(1,abs(service)/2)));
 const bankForce=p.bank*g*steerFactor;
 // At speed a sloped rut can steer the tire even with the bars neutral.
 const trailSpeed=sm(clamp((speed-11)/15,0,1));
 const rippleForce=roadBed.side*(.38+1.42*trailSpeed)*(.62+.38*loose)*(1-.85*abs(steer))*steerFactor;
 const request=latWanted+bankForce+rippleForce;
 // Allocate a separate friction circle to each axle. Modulate brake bias
 // when the leading tire crosses onto a different material from the rear.
 let demandF=request*share,demandR=request*(1-share);
 let capF=sqrt(max(0,front*front-reserve*min(front*front,demandF*demandF)));
 let capR=bite*sqrt(max(0,rear*rear-reserve*min(rear*rear,demandR*demandR)));
 let bias=capF/(capF+capR+.0001);
 let f=clamp(service*bias,-capF,capF);
 // The slipper clutch releases back torque when the rear is light.
 const backLimit=!stop&&cmd<0&&p.v>0?min(.84*capR,.74*rear):capR;
 const pedal=p.v>0?p.pedal:0;
 const rearLimit=mix(backLimit,rear*.96,pedal);
 let r=clamp(cmd-f,-rearLimit,capR),force=f+r;
 // The independent pedal bypasses the slipper clutch. Slow the wheel
 // when brake torque exceeds the contact patch's braking capacity.
 const locking=clamp((f-cmd-rearLimit)/max(.5,rear),0,1);
 p.lock=damp(p.lock,pedal*locking*sm(min(1,speed/3)),pedal>.1?16:10,dt);
 let fSide=sqrt(max(0,front*front-f*f)),rSide=sqrt(max(0,rear*rear-(r>0?r*r/(bite*bite):r*r)));
 let lateralF=clamp(demandF,-fSide,fSide),lateralR=clamp(demandR,-rSide,rSide);
 let side=lateralF+lateralR-bankForce;
 const push=abs(demandF-lateralF)/(mu*g),over=abs(demandR-lateralR)/(mu*g);
 const rearSlip=stop||p.v<0?0:max(0,cmd-r)/(mu*g);
 const speedFactor=sm(clamp((p.v-2)/5.5,0,1));
 const driveBend=sm(clamp((bend-.085)/.76,0,1))*speedFactor;
 // Integrate excess tread speed. Torque left over after ground reaction
 // accelerates the wheel. Loose aggregate yields for longer than pavement.
 const ratio=ratioForGear(),limit=max(0,(8730-1180)/ratio-speed);
 const surplus=max(0,cmd-r),opening=gas&&!stop&&p.v>=0&&cmd>0;
 const burst=clamp(roadBed.unload*1.7+roadBed.settling,0,1);
 const spinGain=.46+.24*sm(clamp((speed-9)/13,0,1))+.22*abs(roadBed.tail);
 const freeSpin=surplus*mix(.27,spinGain+1.42*driveBend+1.18*burst,R.loose)
          +R.loose*(1.78*burst+abs(roadBed.ripple)*1.4)*G.load;
 const excessTarget=opening?limit*(1-Math.exp(-(freeSpin+max(0,r)*.083)/max(.3,limit))):0;
 p.wheelExcess=damp(p.wheelExcess,excessTarget,excessTarget>p.wheelExcess?9:mix(20,9,R.loose),dt);
 const spinLoss=min(.98,p.wheelExcess/max(8,speed));
 const rearScrub=max(0,-r)/max(.25,rear);
 const dragSlip=p.v>0?mix(rearScrub*(.064+.18*R.loose),1,p.lock):0;
 F.slip=damp(F.slip,.067*f/max(.1,front),27,dt);
 R.slip=damp(R.slip,spinLoss-dragSlip,24,dt);
 // A lifted tire coasts on its bearings until it touches down.
 F.spin=p.wheel>.045?F.spin*Math.exp(-(stop?6:.11)*dt):p.v+speed*F.slip;
 R.spin=p.v+p.wheelExcess-speed*dragSlip;
 // Spinning knobs dig into soil, reducing lateral bite and dissipating
 // power in the rut. The front still guides the bike into the corner.
 const churn=sm(clamp(spinLoss*2.05,0,1));
 const shear=R.loose*(.105+.18*churn+.18*burst+.065*abs(roadBed.tail))*sm(min(1,2.65*rearSlip+.52*G.load))*speedFactor;
 const broken=sm(clamp((bend-.56)/.42,0,1))*rush;
 const deficit=clamp((rearSlip+.34*rearScrub)*2.55+max(0,1-p.support),0,1);
 const saturated=broken*clamp(deficit+.88*G.load*sm(clamp((abs(r)/max(.25,rear)-.18)/.34,0,1)),0,1);
 // A loaded rear tyre can walk outward well before a full skid.
 // Sustained lean under power uses up the margin left for a seam or a
 // gear change. A lifted throttle or countersteer lets the tyre hook up.
 const edge=sm(clamp((bend-.37)/.55,0,1));
 const driveSlip=rush*edge*G.load*(1-p.pedal)*(gas&&!stop?1:0);
 const disturbance=min(1,.53*roadBed.unload+abs(roadBed.tail)*.9);
 const slideTarget=driveSlip*(1+.44*disturbance)*(G.weather===2?1.26:1);
 roadBed.slide=damp(roadBed.slide,slideTarget,slideTarget>roadBed.slide?6:10,dt);
 const rearWalk=roadBed.slide*edge;
 const lost=clamp(shear+.135*saturated+.18*rearScrub*R.loose+.094*rearWalk,0,.46);
 lateralR*=(1-lost)*Handling.rearGrip(p,dt,speed);
 // A sliding tire drives where the bike points. Project that thrust onto
 // the actual path rather than rotating the path with the frame.
 const angle=-p.slip;
 side=lateralF+lateralR-bankForce+max(0,r)*sin(angle)*.92;
 force=f+r*cos(angle)-abs(lateralR*sin(angle))*.69-max(0,r)*R.loose*spinLoss*(.02+.71*driveBend);
 // A locked rear plows loose dirt as it moves across the direction of travel.
 force-=R.loose*p.lock*abs(sin(angle))*min(1,speed/5)*2.3*Math.sign(p.v);
 const drift=clamp(push+over+.38*lost+mix(.115,.32,loose)*rearSlip*bend,0,1);

 // Only sustained loss of front cornering force can wash out the front.
 // A brief unloading on a crest or transition does not count.
 const frontLoss=abs(demandF-lateralF)/max(.4,abs(demandF));
 const correcting=dir===0||dir*p.lean>0;
 const washing=!p.brushTime&&!correcting&&speed>11&&abs(p.lean)>.39&&share>.28&&p.support>.60&&frontLoss>.41;
 p.spinOut=max(0,p.spinOut+dt*(washing?min(1.45,.77+1.7*(frontLoss-.41)):-3.45));
 if(p.spinOut>1.23){fall('Front tire washed out');return}
 // Yaw relative to the path has inertia. When grip returns, the rear
 // swings back through neutral. Countersteering damps that movement.
 const oldSlip=p.slip,sign=Math.sign(request);
 const catching=dir*oldSlip>.01;
 const powerSlide=driveBend*G.load*sm(clamp((rearSlip-.015)/.32,0,1));
 const gravel=R.loose;
 const tail=powerSlide*mix(G.weather==2?.104:.061,.30,gravel);
 const loadShift=clamp((share-.50)*5,-.7,1);
 const underBraking=driveBend*rearScrub*(.052+.19*gravel)*max(.4,loadShift);
 const kick=p.skid*((.24+.085*loadShift)*driveBend+.09*gravel*max(driveBend,bend*speedFactor));
 const breakaway=kick+tail+.112*rearWalk+underBraking+driveBend*(.155*lost+.071*churn*gravel+.152*saturated);
 const scrub=(push-over)*mix(.18,.26,loose);
 const wander=roadBed.tail*(.088+.088*G.load)*speedFactor*(1-.32*abs(steer));
 const target=clamp(sign*clamp(scrub-breakaway,-.51,.09)*steerFactor*(catching?.18:1)+wander*(catching?.55:1),-.52,.52);
 const settle=catching||!dir&&abs(p.turn)<.12;
 const freq=catching?15:mix(12.6-3.1*p.skid,settle?8.1:9.5,gravel)+2.5*p.lock*gravel;
 const damping=catching?1.04:mix(.86-.46*max(broken,p.rebound),.73,gravel);
 p.rebound=max(broken*max(.35,deficit),min(1,rearWalk),p.rebound*Math.exp(-dt*4));
 p.slipRate=clamp(p.slipRate+dt*(freq*freq*(target-oldSlip)-2*freq*damping*p.slipRate),-2.05,2.05);
 p.slip=clamp(oldSlip+p.slipRate*dt,-.535,.535);
 // Change the velocity heading only by the lateral impulse. Slip rotates
 // the frame relative to that heading, even when the rear hooks up again.
 const yawRate=speed>.24?clamp(side/p.v,-speed/3.4,speed/3.4)*(1-.48*p.wheel):0;
 p.yaw+=yawRate*dt+oldSlip-p.slip;
 const look=clamp(yawRate*.17,-.18,.18)*sm(clamp((p.v-3)/6,0,1))*(1-p.donut);
 p.lookAhead=damp(p.lookAhead,look,10,dt);

 G.tyreSlip=damp(G.tyreSlip,clamp(1.42*drift+spinLoss+abs(p.slip)*.97,0,1),9,dt);
 p.ax=damp(p.ax,force,17,dt);
 let airDrag=.5*1.225*.584*speed*speed/mass*(1-.55*(p.draft||0));
 let rollingF=F.drag*(1-.8*max(0,-f*Math.sign(p.v))/max(front,.01));
 let rollingR=R.drag*(1-.8*max(0,-r*Math.sign(p.v))/max(rear,.01));
 let resist=(gas?.12:.34*(1-G.braking))+share*rollingF+(1-share)*rollingR+airDrag+abs(side)*.037;
 let hill=g*sin(grade);
 if(gas&&!stop&&speed<4&&hill>0&&grade<.46)hill=min(hill,force*(.71+.28*speed/4));
 // Boost is extra thrust at the tyre. It fades towards its own top speed.
 const sprint=G.tt?.course.dunes, top=sprint?41:speedLimit
 const lift=gas&&!stop&&!rearKey?(sprint?3.8*sm(clamp((43-p.v)/6,0,1)):
  G.boosting?6.6*sm(clamp((41-p.v)/12,0,1)):0):0;
 let next=p.v+(force+lift-hill-resist*Math.sign(p.v))*dt;
 if((stop||rearKey||!drive)&&next*p.v<0)next=0;
 if((stop||rearKey)&&speed<.08||!drive&&speed<.055)next=0;
 p.v=clamp(next,-4.2,G.boosting||p.v>top?max(top,min(42,next)):top)
}
function contact(p,dt,k){
 const g=gravity,x=p.x,z=p.z,ax=sin(p.yaw),az=-cos(p.yaw);
 const speed=abs(p.v),half=.746*cos(p.slope);
 const s=p.surface;
 const ux=sin(p.yaw+p.slip),uz=-cos(p.yaw+p.slip);
 wheelRise(s.bumpF,x+ax*half,z+az*half,ux,uz,s.rough);
 wheelRise(s.bumpR,x-ax*half,z-az*half,ux,uz,s.rough);
 const front=ground(x+ax*half,z+az*half)+s.bumpF.y,rear=ground(x-ax*half,z-az*half)+s.bumpR.y;
 const F=p.frontTire,R=p.rearTire;
 const y=.5*(front+rear),pitch=p.roadPitch=Math.atan((front-rear)/(2*half));
 // Estimate the direction of travel over a tyre-to-tyre baseline and a
 // speed-dependent support span. No difference quotient of per-frame heights.
 const shaped=(p.deck?bridgeRise(x,z,true):mxHeight(x,z,true))>.85;
 const q=G.currentQ
 const freeway=!shaped&&(p.deck?p.deck.fw:q?.s?.fw&&q.d<.25)
 const reach=shaped?max(half,speed*.045):max(half,speed*mix(.132,.093,p.looseness??(k>=2?1:0))),sx=sin(p.yaw+p.slip)*reach,sz=-cos(p.yaw+p.slip)*reach;
 // At a fork the long probe may see the road below a neighbouring
 // ramp. Bound its influence by the actual axle grade.
 const span=Math.atan((ground(x+sx,z+sz)-ground(x-sx,z-sz))/(2*reach))
 const grade=freeway?clamp(span,pitch-.085,pitch+.085):span
 const mound=s.mound=.5*(s.bumpF.y+s.bumpR.y);
 const crestVel=clamp(.5*(s.bumpF.dy+s.bumpR.dy)*p.v,-1.61,1.37);
 // Long support spans anticipate intersections. Use the actual axle
 // slope for launch timing so the bike does not detach before the crest.
 const street=!shaped&&k<2&&!p.deck&&abs(p.slip)<.18;
 const tangent=sin(street&&!freeway?pitch:grade)*p.v+crestVel;
 p.slope=grade;
 // Road-normal acceleration from spatial curvature at each contact patch.
 // Constant grade under throttle must not be interpreted as a bump.
 const scale=speed*speed*cos(grade)**3/(reach*reach);
 let df=0,dr=0,impact=0,bias=0;
 if(!p.air){
  let a=ax*half,b=az*half;
  df=(ground(x+a+sx,z+b+sz)+ground(x+a-sx,z+b-sz)-2*(front-s.bumpF.y))*scale;
  dr=(ground(x-a+sx,z-b+sz)+ground(x-a-sx,z-b-sz)-2*(rear-s.bumpR.y))*scale
 }
 if(!p.air){
  const naturalDemand=(df+dr)*.5;
  df+=clamp(s.bumpF.ddy*speed*speed,-22,23)+s.front;
  dr+=clamp(s.bumpR.ddy*speed*speed,-22,23)+s.rear;
  const demand=(df+dr)*.5;
  // A steep bank can bottom the fork out. Dissipate energy on compression
  // rather than pivoting the whole velocity vector straight up the slope.
  if((F.mu?F.loose>.5:k>=2)&&speed>5&&grade*Math.sign(p.v)>.29){
   let shock=max(0,naturalDemand-1.28*g);
   if(grade*Math.sign(p.v)>.675||(tangent-p.vy>6.2&&grade*Math.sign(p.v)>.42)){fall('Steep bank');return}
   p.v*=Math.exp(-dt*min(5,shock*.036+max(0,abs(grade)-.36)*3.2))
  }

  // Suspension can extend before both wheels leave the road. Unload only
  // when the crest falls away faster than gravity for sustained travel.
  p.vy=max(p.vy-g*dt,min(tangent,p.vy+g*2.75*dt));
  let separation=p.vy-tangent;
  if(speed<6||separation<.002){p.travel=0;if(speed<6)p.vy=tangent}
  else p.travel+=separation*dt;
  p.y=y;
  let before=p.pitch;
  // Treat small pavement crests as suspension travel on a continuous
  // freeway. Blend into the longer grade estimate at speed. Deliberate
  // ramps, off-road hops and already airborne bikes keep their physics.
  if(freeway){p.travel=0;p.vy=tangent}
  const target=freeway?mix(pitch,grade,.82*sm(clamp((speed-6)/16,0,1))):pitch
  p.pitch=damp(p.pitch,target,32,dt);
  p.pitchRate=clamp((p.pitch-before)/dt,-.64,.53);
  const hop=mound>.032&&s.rough>.55&&speed>10.5&&p.travel>.012&&separation>.34&&demand<-.45*g&&
   (p.support<.65||demand<-1.23*g&&crestVel<-.21&&p.travel>.019);
  const lip=shaped&&p.travel>.023&&separation>.33&&p.support<.74&&naturalDemand<-.75*g;
  // A paved summit often crosses an intersection. Require both a
  // falling surface and sustained loss of wheel load to reject curb seams.
  let crest=false;
  if(street&&speed>11&&p.travel>.032&&separation>.53&&p.support<.81){
   const ahead=p.v*.11*cos(grade);
   const gap=y+.11*(p.vy-.055*g)-ground(x+ux*ahead,z+uz*ahead);
   crest=gap>.054&&min(naturalDemand,df,dr)<-.35*g
  }else if(!shaped&&!street){
   crest=p.travel>.125&&separation>.44&&p.support<.62&&naturalDemand<-.55*g
  }
  if(lip||hop||crest){
   p.jumpFlight=shaped&&(p.deck?bridgeRise(x,z):mxHeight(x,z))>.18;
   p.air=true;p.airTime=0;p.airLean=0;p.peak=0;p.lift=0;p.takeoff=p.trip;
   p.rollRate=clamp(p.rollRate,-.76,.76);
   p.v=Math.sign(p.v)*sqrt(max(0,p.v*p.v-p.vy*p.vy));
   p.pitchRate=clamp(p.pitchRate*.4,-.37,.23)
  }
 }else{
  p.airTime+=dt;
  p.y+=dt*(p.vy-.5*g*dt);p.vy-=g*dt;
  p.lift=max(0,p.y-y);p.peak=max(p.peak,p.lift);G.airRecord=max(G.airRecord,p.lift);
  if(p.y<=y){
   let closing=p.v*sin(grade)-p.vy*cos(grade);
   const result=Flight.touchdown(p,pitch,closing);
   if(result.failed){fall('Hard landing');return}
   if(result.seconds>.24){
    p.touch={...result,styled:result.clean&&p.airLean>=20*pi/180,until:G.elapsed+2.7};
    p.headRate-=clamp(closing*.16,0,1.44)
   }
   p.v=(p.v*cos(grade)+p.vy*sin(grade))*(1-result.loss);
   bias=result.bias;
   impact=max(0,closing+crestVel);s.settling=min(.35,impact*.106);
   if(p.airTime>.075){G.landing=min(.106,max(0,closing)*.017);hitSound(min(.56,abs(closing)*.071),'landing')}
   p.jumpFlight=false;
   p.y=y;p.air=false;p.travel=0;p.lift=0;p.vy=p.prevTangent=p.v*sin(grade);p.support=1;p.airTime=0;
  }
 }
 // Opposite pitch moments from longitudinal load transfer. The springs
 // set tire loads for the next 120 Hz step, including compression on landing.
 const transfer=2*p.ax*cg/wheelbase;
 spring(F,df-transfer,17,dt,p.air,impact*(1+bias));
 spring(R,dr+transfer,19,dt,p.air,impact*(1-bias));
 p.heave=-.5*(F.comp+R.comp);
 p.dive=Math.atan((R.comp-F.comp)/wheelbase);
 if(!p.air){
  const weight=F.normal+R.normal;
  p.support=clamp(.5*weight,.34-.16*s.rough,1.34);
  p.frontLoad=clamp((.502*F.normal+.03)/(max(.01,.502*F.normal+.498*R.normal)+.06),.085,.94)
 }
 // Keep helmet compression independent of the render frame rate.
 p.headRate+=(-215*p.headDip-19*p.headRate)*dt;
 p.headDip+=p.headRate*dt;
 G.landing=damp(G.landing,0,10,dt)
}
function barAngle(p){
 return -p.turn*.29/(1+abs(p.v)*.23)+p.rollRate*.015-p.slip*.74+p.surface.shake+shake*.36
}
function physics(dt){
 let p=player,q=nearest(p),k=paved(p.x,p.z)?0:q.d<.1?q.s.k:5,speed=abs(p.v),
 gas=!!(G.keys.KeyW||G.keys.ArrowUp),brake=!!(G.keys.KeyS||G.keys.ArrowDown),
 dir=Number(!!(G.keys.KeyD||G.keys.ArrowRight))-Number(!!(G.keys.KeyA||G.keys.ArrowLeft));
 // A held weight shift must not become a full steering command as the
 // front comes down after a missed save. Opposite input stays available.
 if(p.balance?.lost&&dir===Math.sign(p.balance.side))dir=0
 G.currentQ=q;G.terrainType=k;
 const oldX=p.x,oldZ=p.z,oldYaw=p.yaw,oldPath=p.yaw+p.slip,wasAir=p.air;
 p.brushTime=max(0,p.brushTime-dt);
 if(!p.brushTime)p.lastTrunk=null;
 if(gas||brake)G.driveT+=dt;
 
 const rearKey=!!G.keys.KeyX;
 p.pedal=damp(p.pedal,rearKey?1:0,rearKey?21:29,dt);
 let reverse=brake&&!gas&&!rearKey&&p.v<=.01;
 G.revTime=reverse?G.revTime+dt:0;
 let stop=brake&&(gas||p.v>.01)||gas&&p.v<-.01;
 G.load=damp(G.load,gas&&!stop?1:0,gas?16:20,dt);
 G.braking=damp(G.braking,stop?1:0,stop?11:gas?30:16,dt);G.brakeLight.material.emissiveIntensity=stop||rearKey?3:.26;
 G.shiftTime=max(0,G.shiftTime-dt);
 // The automatic box holds a gear while spinning the tire. Base shift points
 // on ground speed so wheelspin can't cause a cascade of up/down shifts.
 const ratio=ratioForGear(),roadRev=1180+ratio*speed;
 const dirt=p.rearTire.loose;
 const redline=8240-415*dirt;
 const down=gas?5430:5130;
 if(!p.air&&G.shiftTime==0&&((roadRev>redline&&G.gearNo<gearScale.length-1)||(roadRev<down&&G.gearNo>1))){
  const up=roadRev>redline;G.gearNo+=up?1:-1;G.shiftTime=up?.116:.145;
  changeGearSound(up)
 }
 // Open the clutch progressively near walking speed. Slip at the rear wheel
 // raises engine speed before bike speed catches up.
 const locked=1180+ratio*max(0,speed*(1-.91*p.lock)+(p.v>0?p.wheelExcess:0));
 const clutch=1640+G.load*(2380+1850*dirt)*clamp(1-speed/8,0,1);
 // Slip the clutch with the rear brake held at rest for throttle blips.
 const freeRev=rearKey&&speed<.8&&!brake;
 if(freeRev){p.v=0;p.wheelExcess=0}
 const targetRev=freeRev?1640+G.load*7350:p.air?(gas?9040:max(1640,locked-500)):max(clutch,locked+G.load*160);
 G.engineRPM=damp(G.engineRPM,clamp(targetRev,1640,9060),freeRev?(gas?7.4:5.9):p.air?6.6:gas?21:13,dt);
 // Compression torque is transmitted through the rear contact patch. Ease
 // it across a downshift and disengage at low speed to avoid a stopped wheel.
 const closed=!gas&&!stop&&!reverse&&p.v>0;
 const clutchBite=sm(clamp((speed-1.3)/4.4,0,1));
 const compression=(.38+2.16*(G.engineRPM/8500)**1.62)*Math.pow(ratio/382,.48);
 p.overrun=damp(p.overrun,closed?compression*clutchBite*(G.shiftTime>.107?.34:1):0,closed?10:23,dt);

 rideForces(p,dt,k,speed,dir,gas,stop||p.air&&brake,reverse,rearKey);
 if(freeRev)p.v=0;
 if(G.crashTimer)return;
 shake=balance(dt,gas);if(G.crashTimer)return;
 stunts(p,dt,dir,gas,brake,oldYaw);if(G.crashTimer)return;
 const closure=G.blocks.approach(p);
 if(closure&&!p.air&&p.v>0&&cos(p.yaw-closure.gate.yaw)>.33){
  const maxSpeed=sqrt(14*max(0,closure.d-4.8));
  if(p.v>maxSpeed){p.v=maxSpeed;G.braking=1}
 }
 const a=p.yaw+p.slip,dist=p.v*dt*(p.air?1:cos(p.slope)),push=(p.shove||0)*dt;
 const dx=sin(a)*dist+cos(p.yaw)*push,dz=-cos(a)*dist+sin(p.yaw)*push,x=p.x+dx,z=p.z+dz;

 if(G.mode==='tour'){p.x=x;p.z=z}
 else if(!cityMove(p,x,z,speed,dt,oldYaw)){
  p.slide=null;
  if(!G.crashTimer)contact(p,dt,k);
  return
 }
 p.trip+=hypot(p.x-oldX,p.z-oldZ);
 contact(p,dt,k);if(G.crashTimer)return;
 if(G.mode==='ride'&&!wasAir){
  const sustained=p.slide&&p.slide.time-p.slide.exit>.55
  const bonus=Tricks.slideExit(p,dt,a-oldPath,gas,brake,rearKey);
  if(bonus){
   score('Clean slide',hunting()?bonus:0);
   if(hunting()){
    G.rideLog.trick('slide',G.elapsed,p);wanted.add(3)
    if(sustained)G.life.stunt('clean',G.elapsed,'Slide   +'+bonus+' rep')
   }
   tone(920,.11,.04)
  }
 }
 spin.forEach((w,i)=>w.rotation.x-=(i?p.rearTire:p.frontTire).spin*dt/.354);
}
function traction(k){return [1.395,1.31,.86,.78,.704,.56][k]*(G.weather==2?(k<2?.76:.72):1)}
return {grade,resetMotion,barAngle,physics}
}
