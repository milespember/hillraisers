import * as THREE from 'three/webgpu';
import type { Car } from './traffic';

// One texture and one draw call for the local parcel fleet.
export function parcelLivery(){
  const canvas=document.createElement('canvas');
  canvas.width=512; canvas.height=144;
  const g=canvas.getContext('2d')!;
  g.fillStyle='#123350'; g.fillRect(0,0,512,144);
  g.fillStyle='#ffb235'; g.fillRect(0,132,512,12);
  g.save();g.transform(1,0,-.24,1,31,0);
  for(let i=0;i<3;i++)g.fillRect(15+i*22,34,14,61);
  g.restore();
  g.fillStyle='#fff'; g.font='italic 900 64px Helvetica, Arial';
  g.fillText('BAY PARCEL',103,87,382);
  g.font='bold 19px Helvetica, Arial';g.fillStyle='#ffbd3a';
  g.fillText('S A N   F R A N C I S C O     /     E X P R E S S',109,115,360);
  const texture=new THREE.CanvasTexture(canvas);texture.colorSpace=THREE.SRGBColorSpace;
  const mesh=new THREE.InstancedMesh(new THREE.PlaneGeometry(),new THREE.MeshLambertMaterial({map:texture}),64);
  mesh.count=0;mesh.frustumCulled=false;mesh.receiveShadow=true;
  const mat=new THREE.Matrix4(), offset=new THREE.Matrix4(), scale=new THREE.Vector3(1,1,1), pos=new THREE.Vector3(),rot=new THREE.Quaternion();
  return {mesh,frame(cars:Car[],x:number,z:number){
    mesh.count=0;
    for(const c of cars){
      if(!c.parcel || c.here<.75 || mesh.count>=64 || Math.hypot(c.x-x,c.z-z)>95)continue;
      const truck=c.kind==='truck';
      for(const side of [-1,1]){
        mat.compose(pos.set(c.x,c.y,c.z),rot.fromArray(c.q),scale);
        offset.makeRotationY(side*Math.PI/2);
        offset.scale(pos.set(truck?2.8:2.02,truck?.79:.57,1));
        offset.setPosition(side*(c.wide/2+.012),truck?1.87:1.42,truck?-1:-1.14);
        mesh.setMatrixAt(mesh.count++,mat.multiply(offset));
      }
    }
    mesh.visible=mesh.count>0;mesh.instanceMatrix.needsUpdate=true;
  }};
}
