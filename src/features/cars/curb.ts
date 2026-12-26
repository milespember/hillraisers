import type { Ctx } from '../../core/types';
import type { Guest } from '../../core/guests';
import { WALK, PLAZA, PATH } from '../../core/tile';
import type { Car } from './traffic';

// Reject open intersections and avoid paths through parked cars.
// A delivery van can stand beside a row of cars without unloading there.
export function reachesWalk(ctx:Ctx,x:number,z:number,sy:number,cy:number,width:number,delivery=false){
  for(let d=width*.5+.54;d<5.75;d+=.36){
    const px=x-cy*d,pz=z+sy*d;
    if(!delivery && !ctx.world.free(px,pz,ctx.world.height(px,pz),.2))return 0;
    const cls=ctx.world.surface(px,pz);
    if(cls===WALK||cls===PLAZA||cls===PATH)return d;
  }
  return 0;
}

type Visitor={person:Guest;side:number;along:number;seen:boolean};
export class CurbPeople {
  active=new Map<number,Visitor>();
  // Find a real stretch of pavement and a gap between the parked cars.
  private find(ctx:Ctx,c:Car,delivery:boolean){
    const guests=ctx.guests!;
    for(const along of (delivery?[-c.len/2-.65,-c.len/2-1.4,-1.9]:[-.9,-1.25,-.55])){
      const x=c.x+c.sy*along,z=c.z+c.cy*along;
      for(let side=c.wide*.5+.55;side<6.8;side+=.42){
        const px=x-c.cy*side,pz=z+c.sy*side;
        if(!ctx.world.free(px,pz,c.y,.22))break;
        const g=ctx.world.ground(px,pz,c.y+.6);
        if(g.deck || Math.abs(g.y-c.y)>.9)break;
        if(g.cls!==WALK && g.cls!==PLAZA && g.cls!==PATH)continue;
        const person=guests.take({seed:c.id+497,role:delivery?'courier':'office',clip:delivery?'wbag':'text',
          x:px,y:g.y,z:pz,yaw:c.yaw+Math.PI*.5});
        if(person)return {person,side,along,seen:true};
        return;
      }
    }
  }
  frame(ctx:Ctx,cars:Car[]){
    const guests=ctx.guests;if(!guests?.ready || ctx.paused)return;
    for(const v of this.active.values())v.seen=false;
    for(const c of cars){
      if(!c.service || !c.stoppedFor || c.gone || Math.hypot(c.x-ctx.ride.x,c.z-ctx.ride.z)>120)continue;
      const delivery=c.service==='delivery',t=c.stoppedFor,remaining=c.stopSeconds-t;
      if(remaining<.4)continue;
      let v=this.active.get(c.id);
      if(!v && t<2.5 && this.active.size<10){
        v=this.find(ctx,c,delivery);
        if(v)this.active.set(c.id,v);
      }
      if(!v)continue;
      v.seen=true;
      const g=v.person, door=c.wide*.5+.34;
      const side=delivery?Math.min(v.side,door+Math.min(t,remaining)*1.2):
        Math.max(door,Math.min(v.side,door+(remaining-1)*1.25));
      const going=delivery&&remaining>t;
      g.x=c.x+c.sy*v.along-c.cy*side;g.z=c.z+c.cy*v.along+c.sy*side;
      g.y=ctx.world.ground(g.x,g.z,c.y+.6).y;g.yaw=c.yaw+(going?-.5:.5)*Math.PI;
      g.fade=Math.max(0,Math.min(1,t*3,(remaining-.4)*2));
      guests.play(g,side<v.side-.02 && side>door+.01?(delivery&&going?'wbag':'walk'):delivery?'look':t<1.1?'wave':'text');
    }
    for(const [id,v] of this.active)if(!v.seen){guests.drop(v.person);this.active.delete(id)}
  }
}
