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
await ready();await click('startGame');await key('Escape');await key('w');await key('Enter');await ready()
await p.evaluate(()=>q.place(q.library[0].at(620)));await ready()
await p.waitForTimeout(700)
// Freeze gameplay at the bridge. The light uniforms still update on a
// daytime event, so there is no vehicle or camera motion between captures.
await p.evaluate(()=>scoot.freeze=true)
const {lighting}=await import('./src/rideOptions.js')
await p.addStyleTag({content:'#gameShell > :not(#view),#hud,.tools,#home,#overlay,#loading,#studio{visibility:hidden!important} #view{visibility:visible!important;filter:none!important}'})
for(const [name,h] of lighting){
 await p.evaluate(h=>{
  const {ctx}=q,c=ctx.camera
  ctx.emit('fogMode',0);ctx.emit('daytime',{hour:h,now:true})
  c.position.set(-3860,131,-4570);c.fov=46;c.lookAt(-3310,80,-5650);c.updateProjectionMatrix()
 },h)
 await p.waitForTimeout(540)
 await p.screenshot({type:'jpeg',quality:93,path:'sky-'+h+'.jpg'})
 console.log(name,h)
}
require('node:assert/strict').deepEqual(errors,[])
}finally{await b.close()}
})().catch(e=>{console.log(e.stack);process.exitCode=1})
