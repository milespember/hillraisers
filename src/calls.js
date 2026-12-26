import coaching from './coachLines.json'
import lines from './airwaves.json'
import originals from './crewLines.json'

export const bankFor=({id,line})=>line>=80?'coach':(line>=12?'live':'')+id
export const clipFor=({id,line})=>line>=80?coaching[line]:line>=12?lines[id][line]:originals[id][line]

// Speaker, take. Keep late-game reactions in the rotation across restarts.
// The voice clip and caption are exported from the same cut list.
const calls={
 carHit:[[0,60],[0,61],[0,62],[1,70],[1,71],[1,72],[2,40],[3,48],[3,49],[3,50]],
 scoutAce:[[2,8]],scoutMarz:[[3,4]],sweep:[[1,7]],turnTogether:[[1,10]],
 backInPack:[[3,5]],checkIn:[[1,8]],closed:[[1,9]],horn:[[3,8]],traffic:[[1,5]],
 ringWon:[[1,86]],startKeys:[[0,31]],
 saveLean:[[0,37],[1,51]],bothSides:[[0,38]],locked:[[1,52]],
 nextRing:[[0,32],[1,47]],
 roadblock:[[0,65],[1,75]],chopper:[[1,74]],
 cut:[[0,33]],crossing:[[1,43]],passLeft:[[1,44]],passRight:[[1,45]],coolKeys:[[1,46],[1,73],[0,63],[0,64]],
 roll:[[0,12],[1,12],[3,12]],
 party:[[3,21]],circle:[[3,20],[3,23]],
 wheel:[[0,13],[1,13],[3,13]],longWheel:[[2,14],[0,14]],
 spin:[[3,15],[0,16]],circleDone:[[3,16],[0,13]],
 landing:[[2,15],[0,15],[3,14]],clean:[[0,23],[1,14],[0,13]],
 close:[[1,14],[0,13]],bus:[[1,23]],crash:[[1,21]],gap:[[0,18],[1,18],[2,18],[3,18]],
 group:[[1,20],[0,20]],together:[[3,19],[0,19]],catching:[[1,34]],allHere:[[1,35],[1,19],[3,19]],
 welcome:[[2,19]],score:[[3,19],[0,23]],
 cops:[[0,17],[1,15],[2,17]],backup:[[1,16]],quiet:[[1,31],[1,17]],
 free:[[0,22],[1,33]],cool:[[1,33]],slow:[[1,32],[0,68]],
 left:[[1,24]],right:[[1,25]],ahead:[[1,26]],behind:[[1,27]],
 boxed:[[1,28]],corner:[[1,29]],opening:[[1,30]],
 sent:[[4,15],[4,14]],chase:[[4,16],[4,17]],
 units:[[4,18],[4,19]],lost:[[4,20],[4,21]],found:[[4,23]],
 clear:[[4,24],[4,25]]
}
// Give the riders a good chance of saying something personal on a short
// ride. After the opener, exhaust every variation before reshuffling.
const banter={
 startKeys:[[3,41],[3,46]],bus:[[3,42]],
 wheel:[[2,35],[1,66]],longWheel:[[0,50]],tandem:[[0,54],[0,13]],
 saveLean:[[0,56],[3,34]],landing:[[0,51],[3,35]],clean:[[0,52],[0,57]],
 spin:[[0,55]],circleDone:[[3,36]],close:[[1,63],[1,64]],
 crash:[[3,39],[1,65]],gap:[[3,33],[2,37]],allHere:[[3,37],[1,67],[0,59],[3,45]],
 cops:[[3,31],[2,36],[1,60],[3,44]],backup:[[1,61],[3,43]],third:[[3,32],[4,33]],
 chase:[[4,32],[4,39]],units:[[4,38]],
 lost:[[4,34]],quiet:[[1,68],[3,38]],found:[[4,37]],oneWheel:[[4,36]],
 clear:[[4,35]],free:[[3,22],[3,30],[0,53],[1,62]],
 innocent:[[2,30]],lastYear:[[2,31]]
}
for(const [key,extra] of Object.entries(banter))calls[key]=[...(calls[key]||[]),...extra]
// Replies belong to specific performances, not to every line for that event.
const replies={'3,38':'innocent','3,22':'lastYear'}
export function callSheet(){
 const queue={}
 return function take(name,detail=''){
  const list=calls[name]
  let bag=queue[name]
  if(!bag?.length){
   const last=bag?.last
   bag=queue[name]=list.slice()
   for(let i=bag.length-1;i>0;i--){
    const j=Math.floor(Math.random()*(i+1))
    ;[bag[i],bag[j]]=[bag[j],bag[i]]
   }
   if(bag.length>1&&bag.at(-1)===last)bag.unshift(bag.pop())
   const extra=banter[name]
   if(!last&&extra&&extra.length<list.length&&Math.random()<.58){
    const index=bag.findIndex(clip=>extra.includes(clip))
    bag.push(bag.splice(index,1)[0])
   }
  }
  const [id,line]=bag.last=bag.pop()
  return {name,id,line,text:clipFor({id,line})[2],detail,follow:replies[id+','+line]}
 }
}
