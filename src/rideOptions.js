// Afternoon is the default. The picker shows the five bridge shots in
// chronological order.
export const lighting=[
 ['Afternoon',16.5],['Sunset',18.8],['Night',22],['Morning',7.5],['Noon',12]
]
const byTime=lighting.map((_,i)=>i).sort((a,b)=>lighting[a][1]-lighting[b][1])
const $=id=>document.getElementById(id)
const graphics=['','low','mid','high']
const options={
 sky:lighting.map(([label])=>label),
 fogMode:['Coastal','Clear','Foggy','Rain'],
 graphics:['Auto','Low','Medium','High'],
 cameraMode:['Chase','Helmet','Wide'],
 layout:['Full','Compact','Hidden'],
 balance:['Balanced','Bike','City']
}
function timeTile(button,i){
 const [name,hour]=lighting[i]
 const minutes=Math.round(60*hour)
 const clock=[Math.floor(minutes/60),minutes%60].map(n=>String(n).padStart(2,'0')).join(':')
 button.innerHTML='<img alt="" src="bay/light/'+hour+'.jpg"><time>'+clock+'</time><strong>'+name+'</strong><i aria-hidden="true"></i>'
 button.setAttribute('aria-label',name)
}

// Settings rows apply immediately. In the quick menu, arrows browse and
// Enter confirms, so Escape can always return to the map unchanged.
function makeRow(node,id,select,quick=false){
 const sky=id==='sky'
 const order=sky?byTime:options[id].map((_,i)=>i)
 const buttons=order.map((value,idx)=>{
  const button=document.createElement('button')
  button.type='button'
  button.dataset.index=value
  button.style.setProperty('--n',idx)
  if(!quick)button.setAttribute('role','radio')
  if(sky)timeTile(button,value)
  else button.textContent=options[id][value]
  button.onclick=()=>select(value)
  node.append(button)
  return button
 })
 node.onkeydown=e=>{
  if(e.metaKey||e.altKey||e.ctrlKey)return
  const pos=buttons.indexOf(e.target)
  const dir={ArrowRight:1,ArrowLeft:-1,Home:-pos,End:order.length-pos-1}[e.code]
  if(pos===-1||dir===undefined)return
  e.preventDefault();e.stopPropagation()
  const next=(pos+dir+order.length)%order.length
  buttons[next].focus()
  if(!quick)select(order[next])
 }
 return i=>buttons.forEach((button,j)=>{
  const active=order[j]===i
  button.setAttribute(quick?'aria-pressed':'aria-checked',String(active))
  if(!quick)button.tabIndex=active?0:-1
 })
}
// Time, weather, camera, HUD and mix are choices for this session. A reload
// starts from the defaults. Graphics quality belongs to the machine, so it stays.
const kept=new Set(['graphics'])
export function rideOptions(read,save,onChange){
 const selected={},draw={},picker=$('dayPicker')
 function choose(id,i){
  selected[id]=i
  draw[id](i)
  const value=id==='graphics'?graphics[i]:i
  if(kept.has(id))save(id,value)
  onChange[id](value)
 }
 for(const [id,labels] of Object.entries(options)){
  const fallback=id==='cameraMode'?1:0
  const stored=kept.has(id)?graphics.indexOf(read(id,'')):fallback
  selected[id]=labels[stored]?stored:fallback
  draw[id]=makeRow($(id),id,i=>choose(id,i))
  draw[id](selected[id])
 }
 const highlight=makeRow($('quickTime'),'sky',i=>{
  choose('sky',i)
  picker.close()
 },true)
 function show(){
  highlight(selected.sky)
  picker.showModal()
  picker.querySelector('[aria-pressed=true]').focus({preventScroll:true})
 }
 $('closeTime').onclick=()=>picker.close()
 window.addEventListener('playabilitychange',()=>{
  if($('gameShell').inert&&picker.open)picker.close()
 })
 picker.onclick=e=>{
  if(e.target!==picker)return
  const rect=picker.getBoundingClientRect()
  if(e.clientX<rect.left||e.clientX>rect.right||e.clientY<rect.top||e.clientY>rect.bottom)picker.close()
 }
 $('mapSky').onclick=show
 const step=dir=>choose('sky',byTime[(byTime.indexOf(selected.sky)+dir+byTime.length)%byTime.length])
 $('mapLight').firstElementChild.onclick=()=>step(-1)
 $('mapLight').lastElementChild.onclick=()=>step(1)
 // A temporary chase view from C should be reflected in pause settings
 // without changing the default camera for the next ride.
 return {selected,showCamera:draw.cameraMode}
}
