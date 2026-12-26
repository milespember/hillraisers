const {chromium}=require('playwright');
const gameURL=process.env.GAME_URL||'http://127.0.0.1:8642/'
;(async()=>{
const b=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH,args:['--enable-gpu','--use-angle=metal','--ignore-gpu-blocklist']});
try{
const p=await b.newPage({viewport:{width:1280,height:800}}),errors=[],external=new Set();
p.on('pageerror',e=>errors.push(e.message));p.on('console',m=>{if(m.type()==='error'||m.text().includes('Audio processor failed'))errors.push(m.text().slice(0,160))});p.on('request',r=>{if(/^https?:/.test(r.url())&&!r.url().startsWith(gameURL))external.add(r.url().slice(0,100))});

p.on('pageerror',e=>console.log(e.stack.slice(0,400)));p.on('console',m=>{if(m.type()==='error')console.log('console',m.text().slice(0,180))});
const shot=async name=>{await p.waitForTimeout(300);await p.screenshot({path:name+'.jpg',quality:93,timeout:12000})};
const click=id=>p.click('#'+id),key=k=>p.keyboard.press(k);
const ready=()=>p.waitForFunction(()=>window.q&&!q.pending&&scoot.ready,null,{timeout:60000});
await p.goto(gameURL+'#inspect');
const assert=require('node:assert/strict')
await ready();await click('startGame');await key('Escape');await key('g');await key('Enter');await ready()
await p.evaluate(()=>{
 scoot.freeze=true
 q.keys.KeyW=true
 const {sin,cos,abs,hypot}=Math
 window.drive=(steps)=>{
  const a=q.player,summary=[]
  for(let i=0;i<steps;i++){
   q.frame(1/30,()=>{},true)
   const fx=sin(a.yaw),fz=-cos(a.yaw)
   summary.push(q.squad.map(b=>{
    const x=b.x-a.x,z=b.z-a.z,along=x*fx+z*fz,side=z*fx-x*fz
    const ndc=b.root.position.clone();ndc.y+=1;ndc.project(q.ctx.camera)
    const visible=b.root.visible&&abs(ndc.x)<.95&&ndc.z<1&&ndc.y>-.45&&ndc.y<.92&&along<27&&along>2
    return {visible,along,side,gap:hypot(x,z),v:b.v,cap:b.speedCap,yaw:b.yaw,state:b.state}
   }))
  }
  return {summary,v:a.v,crash:q.state.crashTimer,street:q.nearest(a).s.e.name}
 }
})
let visible=[],rough=0,prev=null
for(let i=1;i<=9;i++){
 const {summary,v,crash,street}=await p.evaluate(()=>drive(30))
 for(const frame of summary){
  visible.push(frame.filter(b=>b.visible).length)
  if(prev)for(let j=0;j<4;j++)rough+=Math.abs(Math.atan2(Math.sin(frame[j].yaw-prev[j].yaw),Math.cos(frame[j].yaw-prev[j].yaw)))>.08||Math.abs(frame[j].v-prev[j].v)>2?1:0
  prev=frame
 }
 console.log(i,street,v.toFixed(1),crash.toFixed(2),prev.map(a=>[a.along,a.side,a.v,a.cap].map(Math.round).join('/')+' '+a.state).join('  '))
 if([2,4,6,8].includes(i))await shot('street'+i)
 if(crash)break
}
console.log('samples',visible.length,'visible %', (100*visible.filter(Boolean).length/visible.length).toFixed(1),'two %',(100*visible.filter(x=>x>=2).length/visible.length).toFixed(1),'sharp turns/stops',rough)
console.log('errors',errors.slice(0,5),'external',external);if(errors.length||external.size)process.exitCode=1
}finally{await b.close()}
})().catch(e=>{console.log(e.stack);process.exitCode=1})
