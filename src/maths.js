export const pi=Math.PI,tau=pi*2
export const {sin,cos,sqrt,abs,min,max,floor,hypot,atan2}=Math
export const clamp=(x,a,b)=>max(a,min(b,x)),mix=(a,b,t)=>a+(b-a)*t,sm=x=>x*x*(3-2*x)
// Frame-rate independent approach of a towards b.
export const damp=(a,b,k,dt)=>mix(a,b,1-Math.exp(-k*dt))
export const sq=(a,b)=>(a.x-b.x)**2+(a.z-b.z)**2,dist=(a,b)=>sqrt(sq(a,b))
// Headings: zero looks along -Z, positive turns right.
export const angle=(a,b)=>atan2(b.x-a.x,a.z-b.z),wrap=a=>atan2(sin(a),cos(a))
