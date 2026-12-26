// Choose a meetup by riding distance. A nearby point on a hill may be
// several switchbacks away or only reachable by turning around.
export function meetRoute(start,yaw,eligible,random=Math.random,least=195){
 const {s}=start
 const ahead=Math.cos(yaw-s.yaw)>=0?s.b:s.a
 const behind=ahead===s.b?s.a:s.b
 const dist=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z)
 const run=dist(ahead,start)
 const queue=[{node:ahead,cost:run,run,heading:yaw}]
 const visited=new Set([behind])
 const choices=[]
 let limit=5000
 // Only the first few usable junctions matter. Keep the frontier ordered
 // with the cheapest at the end, avoiding a city-wide set of route calls.
 while(queue.length&&visited.size<1500&&choices.length<14){
  const entry=queue.pop(),{node,cost,run,heading}=entry
  if(cost>limit)break
  if(visited.has(node))continue
  visited.add(node)
  if(run>=least&&dist(start,node)>least*.77&&node.links.length>=3){
   const name=eligible(node,entry.edge)
   if(name){
    choices.push({entry,name,rank:cost+random()*650})
    limit=Math.min(limit,cost+580)
   }
  }
  for(const edge of node.links){
   if(!edge.main||edge.closed||edge.e.tunnel||edge===s)continue
   const reverse=edge.b===node,next=reverse?edge.a:edge.b
   if(visited.has(next))continue
   const direction=edge.yaw+(reverse?Math.PI:0)
   const dot=Math.cos(direction-heading)
   if(dot<-.8||run<12&&dot<.15)continue
   const weight=reverse&&edge.flow?3.1:edge.r<2.7?1.7:1
   const score=cost+edge.l*weight+15*(1-dot)
   if(score>limit)continue
   let i=queue.length
   while(i>0&&queue[i-1].cost<score){queue[i]=queue[i-1];i--}
   queue[i]={node:next,run:run+edge.l,cost:score,heading:direction,prev:entry,edge}
  }
 }
 if(!choices.length)return
 const {entry,name}=choices.sort((a,b)=>a.rank-b.rank)[0]
 const path=[]
 for(let q=entry;q;q=q.prev)path.push(q.node)
 return {...entry.node,name,incoming:entry.edge,approach:{start,path:path.reverse()}}
}
