import {cuts,lincoln} from '../../core/cuts'
import {PAINT, type P3, type Shape} from './shape'

// Concrete panels hide the stretched asphalt of the bank. The toe and
// coping follow the two road grades independently. Leave the crossing
// open on the bridge above, protecting only the face beneath its beams.
export function retaining(cell:(x:number,z:number)=>{con:Shape},rails:number[]){
  function line(x:number,z:number,dx:number,dz:number,side:number,start:number,end:number,
    floor:(s:number)=>number,top:(s:number)=>number,span:number){
    const hand=Math.sign(side)
    function p(s:number,y:number,out=0):P3{
      const v=side+hand*out
      return [x+s*dx-v*dz,y,z+s*dz+v*dx]
    }
    const c=cell(x,z).con
    for(let a=start;a<end;a+=3){
      const b=Math.min(a+3,end),crossing=Math.abs((a+b)/2)<span
      const ha=top(a)-(crossing?.8:0),hb=top(b)-(crossing?.8:0),la=floor(a)-.45,lb=floor(b)-.45
      const A=p(a,la),B=p(b,lb),C=p(b,hb),D=p(a,ha)
      c.tint(PAINT.concrete,.87)
      if(hand>0)c.quad(A,D,C,B)
      else c.quad(A,B,C,D)
      c.tint(PAINT.old,.84).beam(p(a,la,-.015),p(a,ha,-.015),.075,.08)
      if(!crossing)c.tint(PAINT.pale,.94).beam(p(a,ha+.07,.25),p(b,hb+.07,.25),.91,.62,[0,1,0],true)
      c.tint(PAINT.old,.83).beam(p(a,la+.68,-.06),p(b,lb+.68,-.06),.34,.57,[0,1,0],true)
      const high=crossing?.75:-.38
      rails.push(A[0],A[2],B[0],B[2],ha-high,hb-high,Math.max(ha-la,hb-lb)+.6)
    }
  }
  for(const c of cuts)for(const sign of [-1,1]){
    const edge=sign<0?-c.left:c.right, geary=c.left>10
    if(c===lincoln){
      line(c.x,c.z,c.dx,c.dz,edge-sign*.26,-36,36,c.floor,s=>c.bank(s,edge),22)
      continue
    }
    const from=geary?-78:sign<0?-45:-33,to=geary?78:42
    line(c.x,c.z,c.dx,c.dz,edge-sign*.26,from,to,c.floor,s=>{
      const shade=Math.min(1,(s-from)/9,(to-s)/9)
      return c.floor(s)+shade*(c.bank(s,edge)-c.floor(s)+.23)
    },10)
  }
}
