import * as THREE from 'three/webgpu';
import type { Car } from './traffic';
import type { Fleet } from './fleet';
import { BUS, KINDS } from './kinds';

// All three axles follow the bus's own lane samples. The two halves share
// the same pivot, even on steep hills and the inside of tight turns.
function sample(c:Car, offset:number, out:THREE.Vector3) {
  const s=c.s+offset, i=Math.floor(s), k=i & (c.px.length-1), j=(i+1)&(c.px.length-1), t=s-i;
  return out.set(c.px[k]+t*(c.px[j]-c.px[k]), c.py[k]+t*(c.py[j]-c.py[k]), c.pz[k]+t*(c.pz[j]-c.pz[k]));
}
const pivot=new THREE.Vector3(), fore=new THREE.Vector3(), aft=new THREE.Vector3();
const left=new THREE.Vector3(), up=new THREE.Vector3(), basis=new THREE.Matrix4();
function orient(dir:THREE.Vector3,roll:number,q:THREE.Quaternion){
  left.set(dir.z,roll,-dir.x).normalize();
  up.crossVectors(dir,left).normalize();
  left.crossVectors(up,dir);
  return q.setFromRotationMatrix(basis.makeBasis(left,up,dir));
}
const front=new THREE.Quaternion(), rear=new THREE.Quaternion(), rot=new THREE.Quaternion();
const matrix=new THREE.Matrix4(), position=new THREE.Vector3(), scale=new THREE.Vector3(), array=new Float32Array(4);

export class Hinges {
  mesh=new THREE.InstancedMesh(new THREE.BoxGeometry(),new THREE.MeshStandardMaterial({roughness:.9}), 256);
  constructor(){ this.mesh.frustumCulled=false; this.mesh.count=0; this.mesh.receiveShadow=true;
    for(let i=0;i<256;i++)this.mesh.setColorAt(i,new THREE.Color(i%2?0x313236:0x797977));
  }
  begin(){this.mesh.count=0}
  end(){this.mesh.visible=this.mesh.count>0; this.mesh.instanceMatrix.needsUpdate=true}
  draw(c:Car,fleet:Fleet,lit:number){
    const k=KINDS[BUS], gap=.55, a=k.len*.5+gap, b=c.flex*2-a, joint=c.flex-a;
    sample(c,joint,pivot);
    sample(c,c.flex+k.front,fore).sub(pivot).normalize();
    sample(c,-c.flex+k.rear,aft).sub(pivot).normalize().negate();
    orient(fore,c.roll,front); orient(aft,c.roll,rear);
    position.copy(pivot).addScaledVector(fore,a);
    fleet.add(BUS,position.x,position.y,position.z,front.toArray(array),0,c.look,c.steer,c.spin,c.lamps|lit,c.here,false,c.doors);
    position.copy(pivot).addScaledVector(aft,-b);
    fleet.add(KINDS.length,position.x,position.y,position.z,rear.toArray(array),0,c.look,0,c.spin,c.lamps|lit,c.here,false,c.doors);
    // Fourteen rubber folds fan out from the centre of the turn.
    if(c.here<.32 || this.mesh.count+14>256)return;
    for(let i=0;i<14;i++){
      const f=i/13, rib=i%2===0;
      rot.slerpQuaternions(rear,front,f);
      position.set(0,1.61,(f-.5)*1.18).applyQuaternion(rot).add(pivot);
      scale.set(rib?2.44:2.33,rib?2.52:2.41,rib?.047:.3);
      this.mesh.setMatrixAt(this.mesh.count++,matrix.compose(position,rot,scale));
    }
  }
}
