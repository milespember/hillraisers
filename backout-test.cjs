const {chromium}=require('playwright');
const gameURL=process.env.GAME_URL||'http://127.0.0.1:8642/';
(async()=>{
const b=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH,args:['--enable-gpu','--use-angle=metal','--ignore-gpu-blocklist']});
try{
const p=await b.newPage({viewport:{width:1280,height:800}}),errors=[],external=new Set();
p.on('pageerror',e=>errors.push(e.message));p.on('console',m=>{if(m.type()==='error'||m.text().includes('Audio processor failed'))errors.push(m.text().slice(0,160))});p.on('request',r=>{if(/^https?:/.test(r.url())&&!r.url().startsWith(gameURL))external.add(r.url().slice(0,100))});

p.on('pageerror',e=>console.log(e.stack.slice(0,400)));p.on('console',m=>{if(m.type()==='error')console.log('console',m.text().slice(0,180))});
const shot=async name=>{await p.waitForTimeout(300);await p.screenshot({path:name+'.jpg',quality:93,timeout:12000})};
const click=id=>p.click('#'+id),key=k=>p.keyboard.press(k);
const ready=()=>p.waitForFunction(()=>window.q&&!q.pending&&scoot.ready,null,{timeout:60000});
await p.goto(gameURL+'#inspect');
const assert=require('node:assert/strict');
await ready();await click('startGame');await key('Escape');await ready()
await key('g');await key('Enter');await ready()
const results=await p.evaluate(()=>{
 scoot.freeze=true
 const {world}=q.ctx,old=world.moving,out=[]
 try{
  const player=q.player,dir=player.yaw,fx=Math.sin(dir),fz=-Math.cos(dir)
  const spot=(d,l=0)=>({x:player.x+fx*d-fz*l,z:player.z+fz*d+fx*l,yaw:dir,deck:null})
  for(const id of [0,1,2,3])for(const scene of ['stalled','pedestrian','bicycle','scooter','traffic','no room','crew behind','new obstacle']){
   world.moving=new Set()
   q.resetActors()
   for(const a of q.squad)a.root.visible=false
   const a=q.squad[id],start=spot(11),goal=spot(27)
   Object.assign(a,start,{v:0,accel:0,loft:0,repath:0,path:[],circle:false,peel:null})
   a.root.visible=true
   const obstacle={...spot(12.68),kind:scene==='pedestrian'?'person':['bicycle','scooter'].includes(scene)?scene:'car',r:.57,ref:{speed:scene==='traffic'?3:0}}
   world.moving.add(obstacle)
   const rear={...spot(8.8),kind:'walker',r:.72}
   if(scene==='no room')world.moving.add(rear)
   if(scene==='crew behind'){
    const buddy=q.squad[(id+1)%4]
    Object.assign(buddy,spot(8.1),{v:0})
    buddy.root.visible=true
    buddy.root.position.y=q.paintHeight(buddy)
   }
   let backward=0,furthest=0,velocity=0,after=null,overlap=0,step=0
   const pos=()=>(a.x-start.x)*fx+(a.z-start.z)*fz
   for(let j=0;j<330;j++){
    const x=a.x,z=a.z
    if(j%3===0)q.scanCrew(a)
    q.rideWithCrew(a,1/30,goal,9,true)
    if(a.v<0)backward++
    furthest=Math.min(furthest,pos());velocity=Math.min(velocity,a.v)
    step=Math.max(step,Math.hypot(a.x-x,a.z-z))
    if(scene==='new obstacle'&&pos()<-.45&&!after){
     after=pos()
     world.moving.add({...spot(11+after-1.62),kind:'walker',r:.5})
    }
    if(scene==='new obstacle'&&after&&pos()<after-.085)overlap++
   }
   out.push({id,scene,backward,furthest:+furthest.toFixed(2),velocity:+velocity.toFixed(2),end:+pos().toFixed(2),overlap,step:+step.toFixed(2)})
  }
 }finally{world.moving=old;q.resetActors()}
 return out
})
console.table(results)
for(const r of results){
 assert(r.velocity>=-2.1&&r.step<=.32&&r.overlap===0)
 if(r.scene==='stalled')assert(r.furthest< -1&&r.end>4,'Failed to clear car '+r.id)
 else if(r.scene==='new obstacle')assert(r.furthest<-.4,'Rear obstacle case was not exercised')
 else assert.equal(r.backward,0,'Unsafe reverse '+r.scene)
}
assert.deepEqual(errors,[])
assert.equal(external.size,0)
}finally{await b.close()}
})().catch(e=>{console.log(e.stack);process.exitCode=1})
