// Orcas Island TT's two parabolic transitions blend into a constant-grade
// takeoff. Mirror the profile because city streets can be ridden both ways.
const smooth=t=>t<=0?0:t>=1?1:t*t*(3-2*t)
export function face(t){
 if(t<=0)return 0
 if(t>=1)return 1
 if(t<.43)return t*t/(.43*1.37)
 if(t>.8)return 1-(1-t)**2/(.2*1.37)
 return (2*t-.43)/1.37
}
export const halfDeck=1.5, run=9.5, halfWidth=1.48, skirt=1.62
export function table(r,x,z,apron){
 const a=x-r.x,b=z-r.z
 const along=Math.abs(a*r.dx+b*r.dz)-halfDeck
 const edge=Math.abs(a*r.dz-b*r.dx)-halfWidth
 if(apron)return smooth((run+6-along)/4)*smooth((skirt+.85-edge)/1.45)
 return r.rise*face(1-along/run)*smooth(1-edge/skirt)
}

// The trajectory is ballistic. Only the chassis can rotate under throttle,
// braking and rider weight shifts. Pitch and roll never steer the flight path.
export function attitude(p,dt,gas,brake,steer){
 const speed=Math.max(5,Math.abs(p.v))
 const path=Math.atan2(p.vy,speed)
 const bias=brake?-.19:gas?.092:-.02
 const aim=path*(p.jumpFlight?.86:.69)+bias
 const rate=Math.max(-1.14,Math.min(.77,(aim-p.pitch)*4.6))
 p.pitchRate+=(rate-p.pitchRate)*(1-Math.exp(-dt*8.5))
 p.pitch=Math.max(-.85,Math.min(.85,p.pitch+dt*p.pitchRate))
 const lean=-steer*.46
 p.rollRate+=((lean-p.lean)*27-8.6*p.rollRate)*dt
 p.lean+=p.rollRate*dt
}

// Compare the wheels against the landing grade, not the horizon. A flat
// touchdown can absorb more energy than arriving sideways or nose-first.
export function touchdown(p,grade,closing){
 const offset=p.pitch+p.wheel-grade
 const pitch=Math.abs(offset),roll=Math.abs(p.lean)
 const limit=11.6-3.1*smooth((pitch-.12)/.46)-2.3*smooth((roll-.15)/.46)
 const failed=p.airTime>.15&&(closing>limit||pitch>.68||roll>.66&&closing>4.5)
 const clean=closing<9.6&&pitch<.17&&roll<.21
 // Split the normal impulse toward the first wheel down. The remaining
 // tangential speed is lost to tire scrub on a crooked touchdown.
 const bias=-.55*Math.tanh(offset*5)
 const scrub=smooth((pitch-.11)/.44)+smooth((roll-.14)/.39)
 const loss=Math.min(.16,.013*Math.max(0,closing)*scrub)
 return {failed,clean,bias,loss,seconds:p.airTime,peak:p.peak,distance:p.trip-p.takeoff,closing}
}

