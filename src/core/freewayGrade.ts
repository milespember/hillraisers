import grades from './freewayGrade.json'

// Sparse centimetre offsets from tools/freeway-fit.mjs. The worker and
// the main thread always build from the unchanged source tile.
const tiles:Record<number,number[]>=grades
export function gradeTile(i:number,j:number,h:Float32Array){
  const a=tiles[i+j*1024]
  if(a)for(let k=0;k<a.length;k+=2)h[a[k]]+=a[k+1]/100
}

// The traffic export has no tiles. Sample the same offsets at its actual
// lane positions once at load time, before the GPU and CPU paths diverge.
const offsets=new Map<number,Float32Array>()
export function gradeDelta(x:number,z:number){
  const i=Math.floor(x/256),j=Math.floor(z/256),key=i+j*1024
  if(!tiles[key])return 0
  let a=offsets.get(key)
  if(!a){a=new Float32Array(67*67);gradeTile(i,j,a);offsets.set(key,a)}
  const u=x/4-i*64+1,v=z/4-j*64+1,c=Math.floor(u),r=Math.floor(v),k=r*67+c
  const f=u-c,g=v-r
  return (a[k]*(1-f)+a[k+1]*f)*(1-g)+(a[k+67]*(1-f)+a[k+68]*f)*g
}
