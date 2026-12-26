import type {Graph} from './graph'
import type {Packed} from './unpack'
const ease=(t:number)=>t<=0?0:t>=1?1:t*t*(3-2*t)
const shallow=new Set([42,5008,15636,5881,97,10338,19231])
const boxes=new Set([5545,18671,80,61,15978,1958,7065,5795,5712,6907,15979,15981,15935])
// Depth below the half-metre fascia. A full-depth box would cut into
// the lower carriageway at these overlapping spans.
export function stackDepth(id:number){
  return shallow.has(id) ? .28 : boxes.has(id) ? 1.03 : undefined
}
export function stackLift(id:number,s:number,len:number){
  switch(id){
    // Peralta interchange. Both flyovers start at the same fork.
    case 5882:return 3.75*ease(s/79)*ease((len-s)/59)
    case 5880:return 2.55*ease(s/54)*ease((len-s)/46)
    case 97:return 2.75*ease((len-s)/73)
    case 112:return 1.35*ease((len-s)/84)
    // Yerba Buena. First clear Treasure Island Road with the lower
    // deck, then give both decks headroom around the long curve.
    case 10338:return 2.35*ease(s/24)*ease((112-s)/75)
    // The merging on-ramp shares its final 65 metres with the westbound span.
    case 19041:return 2.4*ease(s/118)*ease((len-s)/103)
    case 19231:return 2.4*ease(s/150)*ease((len-s)/103)
    default:return 0
  }
}
// Continue the fork over the trench to the first real abutment. Both
// branches used to end directly in the travel lanes on the lower level.
export function finishStack(g:Graph){
  if(!g.edges[5881]||g.edges[5008]?.b!==g.edges[5881]?.a||g.edges[42]?.b!==g.edges[15636]?.a)return
  function profile(id:number,heights:number[],underpass:number){
    const e=g.edges[id]
    e.bridge=true
    e.ys=Float32Array.from(heights)
    e.ya=e.ys[0];e.yb=e.ys[e.ys.length-1]
    e.underpass=underpass
  }
  // Taper the two inner shoulders so the climbing branch does not
  // cantilever over the lane that turns down under the next bridge.
  g.edges[15636].wl=3.0
  g.edges[5881].wr=2.30
  profile(42,[6.32,6.49,6.65,6.80,6.91,6.94],1)
  profile(5008,[6.32,6.48,6.63,6.77,6.88,6.91],1)
  profile(15636,[6.94,7.51,8.00],4)
  profile(5881,[6.91,6.58,5.98,5.30,4.90,4.79,5.02,5.63,6.12,6.24,6.33],1)
}

export function rampBed(id:number,s:number,v:number,y:number){
  const blend=(grade:number,f:number)=>y+(grade-y)*f
  if(id===98){
    const grade=1.0+3.65*ease((-s-10)/33)+1.9*ease((s-8)/32)
    return blend(grade,ease((44-Math.abs(s))/11)*ease((10-Math.abs(v))/4.5))
  }
  // Keep the two Potrero approaches at similar elevations until
  // the outbound carriageway has cleared the central divider.
  const grade=id===97?8.83+2.25*ease((s+23)/21):9.71
  return blend(grade,ease((s+39)/36)*ease((9-s)/6)*ease((10-Math.abs(v))/5))
}

// Lower traffic runs on the ground raster. Reproject the upper loop's
// smoothed traffic path onto the flyover, keeping lights on the shoulder.
export function fitStackTraffic(g:Graph,a:Packed['a']){
  const loop=g.edges[5882]
  if(!loop?.bridge)return
  for(const [xs,ys,zs,scale] of [[a.x,a.y,a.z,4],[a.lx,a.ly,a.lz,10]] as const){
    for(let i=0;i<ys.length;i++){
      const x=xs[i]/scale,z=zs[i]/scale,y=ys[i]/100
      if(x<2810||x>2975||z<2228||z>2370)continue
      const branch=g.on(g.edges[5880],x,z),main=g.on(loop,x,z)
      const p=branch.dist<main.dist?branch:main,h=g.level(p.edge,p.s)
      const lift=p===main?stackLift(loop.id,p.s,loop.len):0
      if(p.dist<3.4&&Math.abs(h-lift-y)<1.3){
        if(scale===4){
          xs[i]=Math.round(p.x*scale)
          zs[i]=Math.round(p.z*scale)
        }else{
          const side=Math.sign(p.side)*2.42
          xs[i]=Math.round((p.x-p.dz*side)*scale)
          zs[i]=Math.round((p.z+p.dx*side)*scale)
        }
        ys[i]=Math.round(100*h)
      }else if(y<5&&g.on(g.edges[98],x,z).dist<4){
        const u=x-2879.44,w=z-2305.85,r=Math.hypot(1,.30)
        if(scale===4)a.dl[i]=a.dr[i]=0
        ys[i]=Math.round(100*rampBed(98,(u-.30*w)/r,(w+.30*u)/r,y))
      }else if(x<2841&&z<2300&&g.on(g.edges[22262],x,z).dist<4){
        const u=x-2840.8,w=z-2300.5,r=Math.hypot(1,2.26)
        ys[i]=Math.round(100*rampBed(112,(u+2.26*w)/r,(w-2.26*u)/r,y))
      }
    }
  }
}


// A narrow concrete median takes the place of a full sidewalk at these
// diverging carriageways. Both the barriers and wheel probes use this.
export function innerBarrier(id:number,side:number){
  return side<0 && (id===6243 || id===14791 || id===5881 || id===15636 || id===5008) || side>0 && id===5881
}
