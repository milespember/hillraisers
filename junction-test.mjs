import assert from 'node:assert/strict'
import {stopLine} from './src/core/takeover.ts'

const area={x:0,z:0,y:10,node:77,radius:11.79}
for(const size of [128,256]){
 const px=new Float32Array(size),pz=new Float32Array(size),y=new Float32Array(size)
 const start=size-20, path={px,pz,head:start+60}
 function lane(x,h){
  for(let i=0;i<60;i++){
   const k=(start+i)%size
   px[k]=x;pz[k]=i-35;y[k]=h
  }
 }
 const stop=(n=0)=>stopLine(area,path,y,start+n,2,50)-start
 lane(0,10)
 const initial=stop()
 assert(initial>=19&&initial<22,'approaching')
 assert.equal(stop(12),initial,'same line on next tick')
 assert.equal(stop(30),Infinity,'already in the crossing')
 assert.equal(stop(48),Infinity,'leaving')
 lane(2,NaN)
 assert(stop()<22,'ground cyclist')
 lane(0,19)
 assert.equal(stop(),Infinity,'overpass')
 lane(16,10)
 assert.equal(stop(),Infinity,'separate lane')
 for(let i=10;i<40;i++)px[(start+i)%size]=Math.max(0,26-i)
 assert(stop()<24,'curve into the crossing')
}
console.log('Both lane planners passed the intersection geometry tests')

