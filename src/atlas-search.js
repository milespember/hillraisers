import {Search,norm} from './features/journey/search'
import {neighborhoods} from './features/journey/carto'

// A result is a preview until the rider picks it. Keep the previous camera
// and selection intact even if an address lookup finishes after Escape.
export function atlasSearch({ctx,starts,meets,atlas,project,choose,paint,zoomFor,resetPointer}){
 const $=id=>document.getElementById(id)
 const input=$('find'),list=$('matches'),panel=$('mapPanel')
 let search,loading,requested=false,results=[],index=0,previous=null
 function load(){
  search??=new Search(ctx,{hoods:neighborhoods(ctx.graph)},()=>starts.map(([n,p])=>({n,x:p.x,z:p.z})))
  if(search.full||loading)return
  loading=search.load().then(()=>{
   loading=null
   if(!panel.hidden&&!$('places').hidden&&input.value.trim())render()
  })
 }
 function clear(restore=false){
  const view=previous
  previous=null;requested=false;results=[];index=0
  input.value='';list.replaceChildren()
  input.removeAttribute('aria-activedescendant')
  input.setAttribute('aria-expanded','false')
  panel.classList.remove('searching')
  if(view&&restore)atlas.to(view.x,view.z,view.zoom,190)
 }
 function focus(i,scroll=true){
  if(!results.length)return
  resetPointer()
  index=(i+results.length)%results.length
  const rows=list.querySelectorAll('[role=option]'),row=rows[index],hit=results[index]
  for(const b of rows)b.setAttribute('aria-selected',String(b===row))
  input.setAttribute('aria-activedescendant',row.id)
  if(scroll){
   if(!index)list.scrollTop=0
   else row.scrollIntoView({block:'nearest'})
  }
  atlas.to(hit.p.x,hit.p.z,zoomFor(hit.kind),210)
 }
 function accept(i){
  const hit=results[i]
  if(!hit)return
  input.blur();clear();choose(hit)
 }
 function choices(text){
  const key=norm(text),out=[],seen=new Set()
  if(!key)return out
  function add(kind,name,line,p,i){
   if(!p||out.length>=8)return
   const id=norm(name)
   if(seen.has(id)&&kind!=='shop'&&kind!=='corner')return
   seen.add(id);out.push({kind,name,line,p,i})
  }
  // Keep curated starts and their exact direction, including the crew and
  // Ocean Beach actions. Other results are projected onto rideable roads.
  for(const [i,[name,p]] of starts.entries())if(norm(name)===key)add('place',name,'Saved start',p,i)
  const hits=search.find(text,12)
  // At divided intersections the two street names may not share a node.
  // Use a known junction before suggesting nearby landmarks or shops.
  if(!hits.some(h=>h.kind==='corner')){
   const bare=s=>norm(s).replace(/ (street|avenue|boulevard|road|drive)$/,'')
   const corner=s=>s.split(/\s*(?:&|\/|\+|@|\band\b|\bat\b)\s*/i).map(bare).sort().join('&')
   for(const m of meets)if(m.name.includes('&')&&corner(m.name)===corner(text))add('place',m.name,'Intersection',m)
  }
  for(const h of hits){
   if(out.length>=8)break
   if(h.kind==='place'){
    const i=starts.findIndex(([name])=>name===h.title)
    if(i>=0)add(h.kind,h.title,'Saved start',starts[i][1],i)
   }else{
    add(h.kind,h.kind==='corner'?h.title.replace(' and ',' & '):h.title,h.line,project(h))
   }
  }
  for(const m of meets)if(norm(m.name).includes(key))add('place',m.name,'Meetup',m)
  return out
 }
 function render(){
  const text=input.value.trim()
  if(!text){clear(true);return}
  resetPointer()
  previous??=atlas.view
  panel.classList.add('searching')
  list.replaceChildren();list.scrollTop=0
  input.removeAttribute('aria-activedescendant')
  input.setAttribute('aria-expanded','true')
  results=loading?[]:choices(text)
  if(!results.length){
   list.textContent=loading?'Loading city addresses…':search.failed?'Addresses unavailable. Try a street or intersection.':
    /^\d+$/.test(text)?'Add a street name to find the nearest address.':'No match. Try 710 Ashbury St or Powell & Market.'
   paint()
   return
  }
  if(requested){accept(0);return}
  // A short number can name both a road and a building. Group labels
  // are announced by the listbox but never consume an arrow-key stop.
  const numeric=/^\d+$/.test(text)
  let group=list
  for(const [i,h] of results.entries()){
   if(numeric&&h.kind!==results[i-1]?.kind){
    group=document.createElement('div')
    const heading=document.createElement('div')
    heading.className='matchHeading'
    heading.id='matchHeading'+i
    heading.textContent=h.kind==='street'?'Numbered streets':h.kind==='address'?'House number '+text:'Places'
    group.setAttribute('role','group')
    group.setAttribute('aria-labelledby',heading.id)
    group.append(heading);list.append(group)
   }
   const row=document.createElement('button'),name=document.createElement('span'),line=document.createElement('small')
   row.id='streetMatch'+(i+1);row.type='button';row.tabIndex=-1
   row.setAttribute('role','option')
   name.textContent=h.name;line.textContent=h.line||'San Francisco'
   row.append(name,line);group.append(row)
   row.onmousedown=e=>e.preventDefault()
   row.onpointermove=e=>{if(e.pointerType==='mouse'&&i!==index)focus(i,false)}
   row.onclick=()=>accept(i)
  }
  focus(0)
 }
 input.onfocus=load
 input.oninput=()=>{requested=false;render()}
 input.onkeydown=e=>{
  e.stopPropagation()
  if(e.isComposing)return
  if(e.key==='ArrowUp'||e.key==='ArrowDown'){
   e.preventDefault();focus(index+(e.key==='ArrowDown'?1:-1))
  }
  if(e.key==='Enter'){
   e.preventDefault()
   if(e.repeat)return
   if(loading&&input.value.trim())requested=true
   else accept(index)
  }
  if(e.key==='Tab'&&previous)clear(true)
  if(e.key==='Escape'){e.preventDefault();clear(true);input.blur()}
 }
 function typeDigit(digit){
  input.focus();input.value=digit;requested=false;render()
 }
 return {load,clear,typeDigit,get preview(){return results[index]}}
}
