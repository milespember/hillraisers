// Motion follows game events. Fast updates (timer, speed, GPS distance)
// don't schedule animations and no transition holds up game input.
const $=id=>document.getElementById(id)
const reduced=matchMedia('(prefers-reduced-motion: reduce)')
const current=new WeakMap()
function play(el,frames,duration=275){
 current.get(el)?.cancel()
 if(reduced.matches||document.hidden||el.hidden)return
 const a=el.animate(frames,{duration,easing:'cubic-bezier(.18,.8,.23,1)'})
 current.set(el,a)
}
const slide=(el,x)=>play(el,[{opacity:.24,translate:x+'px 0'},{opacity:1,translate:'0 0'}])
export function textChange(id,node,old,value){
 switch(id){
  case 'spotName':
   slide($('pickText'),-18)
   if(!$('profile').hidden)play($('grade'),[{clipPath:'inset(0 95% 0 0)'},{clipPath:'inset(0 0% 0 0)'}],445)
   break
  case 'streetName':slide($('street'),-13);break
  case 'target':slide(node.parentElement,-10);break
  case 'timeSaved':if(old)play(node,[{scale:1.19,color:'#fff'},{scale:1}],340);break
  case 'alarm':case 'points':{
   // Group live captions such as "Air 1.42 s" by event, not by frame.
   const kind=value.replace(/[\d.,]+/g,'#')
   if(node.dataset.event===kind&&old)return
   node.dataset.event=kind
   play(node,[{opacity:.15,scale:.78,translate:'0 10px'},{opacity:1,scale:1.08,offset:.48},{scale:1,translate:'0 0'}],320)
   break
  }
 }
}
export function startLights(remaining,elapsed){
 const box=$('countdown'),num=$('startNumber')
 box.hidden=elapsed>.75
 if(box.hidden)return
 const tick=Math.ceil(remaining),text=tick?String(tick):'GO'
 if(num.textContent!==text){
  num.textContent=text
  box.dataset.tick=tick
  play(num,[{opacity:0,scale:1.65},{opacity:1,scale:.89,offset:.48},{opacity:1,scale:1}],tick?305:370)
 }
 // Sample the race clock so pause, retry and recovery stay in sync.
 box.style.setProperty('--arc',remaining?((tick-remaining)*360)+'deg':'360deg')
 box.style.opacity=remaining?1:Math.min(1,Math.max(0,(.75-elapsed)*4))
}
export function pauseReadout(rows){
 $('rideStats').replaceChildren(...rows.map(([name,value])=>{
  const cell=document.createElement('div'),label=document.createElement('small'),data=document.createElement('b')
  label.textContent=name
  data.textContent=value
  cell.append(label,data)
  return cell
 }))
}
export function navigatePanel(mode,code){
 const root=$(mode)
 if(!root||!['pausepanel','results','instructions','settings','over'].includes(mode))return
 const focus=document.activeElement
 if(!['ArrowUp','ArrowDown'].includes(code))return
 const rows=[...root.querySelectorAll('button:not(:disabled):not([tabindex="-1"]),input')].filter(n=>n.getClientRects().length&&!n.closest('.deck'))
 const i=rows.indexOf(focus),delta=code==='ArrowUp'?-1:1
 if(rows.length)rows[(i<0?delta<0?rows.length-1:0:(i+delta+rows.length)%rows.length)].focus()
}
