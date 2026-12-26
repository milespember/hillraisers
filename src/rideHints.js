import {abs,clamp,dist,pi,wrap} from './maths.js'

// Require a road into the corner and an exit on the side the rider chose.
// Look one segment past short connectors on divided streets.
function atCorner(p,road,approach,heading){
 if(!road||road.fw||p.deck)return false
 const reach=clamp(p.v*1.1,12,22)
 const side=Math.sign(wrap(heading-approach))
 function fits(node,follow){
  if(dist(p,node)>reach)return false
  let entry=false,exit=false
  for(const link of node.links){
   if(link.closed||link.fw||link.plaza||!link.main||link.bridge)continue
   const out=link.yaw+(link.a===node?0:pi)
   if(abs(wrap(out+pi-approach))<.3)entry=true
   const bend=side*wrap(out-approach)
   if(bend>.55&&bend<2.55&&side*wrap(out-heading)>.09)exit=true
   if(entry&&exit)return true
   if(follow&&link!==road&&link.l<reach&&fits(link.a===node?link.b:link.a,false))return true
  }
  return false
 }
 return fits(road.a,true)||fits(road.b,true)
}

// Only doing a move retires its prompt. Older "tips" saves just recorded views.
export function rideHints(read,save){
 const known=new Set(read('moves','').split(' ').filter(Boolean))
 let approach,active,previous,remaining,ready,straightAt,quiet,opening
 function reset(hooligan=false){
  approach=active=previous=straightAt=null
  remaining={wheelie:8,boost:8,slide:8}
  ready={wheelie:0,boost:0,slide:0}
  quiet=0;opening=hooligan
 }
 reset()
 function hide(){
  active=previous=approach=straightAt=null
 }
 const available=move=>!known.has(move)
 function learn(move){
  if(!available(move))return
  known.add(move)
  save('moves',[...known].join(' '))
 }
 function observe(p,boosting){
  if(p.wheel>=.39&&!p.air)learn('wheelie')
  if(p.twist>=Math.PI*2)learn('donut')
  if(p.slide)learn('slide')
  if(boosting)learn('boost')
 }
 function hint(t,p,{busy,steering,straight,boostReady,road}){
  // Charge the preceding frame only to the prompt that was actually visible.
  // A hazard or a turn suspends that prompt without starting its cooldown.
  if(active){
   remaining[active]-=Math.max(0,t-previous)
   if(remaining[active]<=1e-6||!available(active)){
    ready[active]=t+(active==='slide'?8:16)
    remaining[active]=8
    quiet=t+1.5
    active=null
   }
  }
  previous=t
  const show=move=>active=move
  if(busy){hide();return null}
  const heading=p.yaw+p.slip
  if(!steering||busy||p.v<=8)approach=null
  else if(approach===null)approach=heading
  const turn=approach===null?0:wrap(heading-approach)
  const turning=abs(turn)>.14&&abs(p.lean)>.16&&Math.sign(turn)*p.lookAhead>.03&&
   atCorner(p,road,approach,heading)
  if(!straight||turning||p.v<4)straightAt=null
  else if(straightAt===null)straightAt=t
  const due=move=>available(move)&&t>=ready[move]
  if(turning)return show(due('slide')?'slide':null)
  if(straightAt===null||t<quiet)return show(null)
  const first=opening&&due('wheelie')
  if((!active||active==='slide')&&t-straightAt<(first?.18:.45))return show(null)
  if(first){opening=false;return show('wheelie')}
  const boost=boostReady&&p.v>15&&due('boost')
  if(active==='boost'&&boost)return active
  if(due('wheelie')&&(remaining.wheelie<8||!boost||remaining.boost===8))return show('wheelie')
  return show(boost?'boost':null)
 }
 return {reset,hide,observe,hint,known,available}
}
