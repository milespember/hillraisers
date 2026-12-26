const {chromium}=require('playwright');
(async()=>{
const b=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH,args:['--enable-gpu','--use-angle=metal','--ignore-gpu-blocklist']});
try{
const p=await b.newPage({viewport:{width:1280,height:800}}),errors=[],external=new Set();
p.on('pageerror',e=>errors.push(e.message));p.on('console',m=>{if(m.type()==='error'||m.text().includes('Audio processor failed'))errors.push(m.text().slice(0,160))});p.on('request',r=>{if(/^https?:/.test(r.url())&&!r.url().startsWith('http://127.0.0.1:8642/'))external.add(r.url().slice(0,100))});

p.on('pageerror',e=>console.log(e.stack.slice(0,400)));p.on('console',m=>{if(m.type()==='error')console.log('console',m.text().slice(0,180))});
const shot=async name=>{await p.waitForTimeout(300);await p.screenshot({path:name+'.jpg',quality:93,timeout:12000})};
const click=id=>p.click('#'+id),key=k=>p.keyboard.press(k);
const ready=()=>p.waitForFunction(()=>window.q&&!q.pending&&scoot.ready,null,{timeout:60000});
await p.goto('http://127.0.0.1:8642/#inspect');
await p.locator('#start:enabled').waitFor({timeout:55000})
await click("startGame");await click("skipFilm");await ready();await key("g");await key('Enter');await ready();await shot("lineup")
await p.keyboard.down("b");await shot("behind");await p.keyboard.up("b")
await p.evaluate(()=>{
 scoot.freeze=true;const {player:r,ctx}=q,c=ctx.camera,s=Math.sin(r.yaw),u=Math.cos(r.yaw)
 document.getElementById('hud').hidden=true;q.bike.visible=q.bikeShade.visible=false
 const unit=q.actor('cop',0)
 window.pose=(id,x,y,z,f=37,v=0)=>{
 q.squad.forEach(a=>a.root.visible=false);unit.root.visible=false;q.cops.length=0
 const a=id===4?unit:q.squad[id];if(a===unit)q.cops.push(a)
 Object.assign(a,{x:r.x,yaw:r.yaw,z:r.z,deck:r.deck,rate:0,v});a.root.visible=true;q.showActor(a)
 a.motor.update(a,.121,.025,ctx.night||0,0)
 c.position.set(a.x+u*x-s*z,r.y+y,a.z+s*x+u*z);c.lookAt(a.x,r.y+(id===4?1:.92),a.z);c.fov=f;c.updateProjectionMatrix()
 }
 pose(0,2.6,1.23,-2.6)
})
await shot('moto');for(const [name,...args] of [['racer',2,1.8,1.29,2.9],['quad',1,2.6,1.19,-2.5],['quadrear',3,-2.25,1.55,2.68],['squadcar',4,4,1.89,-5.95,36],['carback',4,-5.3,2,5.3,35],['side',4,7,1.45,0,33]]){
 await p.evaluate(a=>pose(...a),args);await shot(name)
}
await p.evaluate(()=>q.ctx.emit('daytime',22));await p.waitForTimeout(2200)
await p.evaluate(()=>pose(4,4,1.63,-6.2,36));await shot('copnight')
await p.evaluate(()=>pose(1,-2.8,1.63,-2.6));await shot('nightquad')
console.log('errors',errors.slice(0,5),'external',external);if(errors.length||external.size)process.exitCode=1
}finally{await b.close()}
})().catch(e=>{console.log(e.stack);process.exitCode=1})
