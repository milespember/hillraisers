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
await ready();await click('startGame');await key('Escape');await key('g');await key('Enter');await ready()
await p.waitForFunction(()=>q.radio.played>0)
// Check a restart, a sustained wheelie and a failed lift without tutorial chatter.
await key('Escape');await click('reset');await ready()
await p.evaluate(()=>{
 scoot.freeze=true;q.radio.stop();q.radio.dismiss()
 window.advance=(n,key=0,arrows=false)=>{
  const a=q.player,k=q.keys
  k.KeyW=true
  for(let j=0;j<n;j++){
   if(!j||j%4===0)k.Space=a.wheel<.628&&!a.balance?.lost
   let dir=key
   if(key==='auto'){
    const b=a.balance,value=b?b.side+.155*b.rate:0
    dir=value>.14?-1:value<-.14?1:0
    if(j%3)dir=Number(k.KeyD||k.ArrowRight)-Number(k.KeyA||k.ArrowLeft)
   }
   k.KeyA=dir===-1&&!arrows;k.KeyD=dir===1&&!arrows
   k.ArrowLeft=dir===-1&&arrows;k.ArrowRight=dir===1&&arrows
   q.frame(1/30,()=>{},true)
  }
  return info()
 }
 window.info=()=>{
  const a=q.player,b=a.balance
  return {t:+q.state.elapsed.toFixed(2),notice:b?.notice,angle:Math.round(a.wheel*57.3),
   lean:+(b?.side||0).toFixed(2),stage:b?.stage,points:b?.points,hud:balanceMeter.innerText,
   voice:q.radio.last?.name,played:q.radio.played,stunt:q.state.stunt,crash:q.state.crashTimer}
 }
 window.swing=(dir,stop,arrow=false)=>{
  let r
  for(let n=0;n<34;n++){
   r=advance(1,dir,arrow)
   if(dir*r.lean>=stop)break
  }
  return r
 }
})
const restart=async()=>{
 await key('Escape');await p.evaluate(()=>scoot.freeze=false);await click('reset');await ready()
 await p.evaluate(()=>{scoot.freeze=true;q.radio.stop();q.radio.dismiss();advance(37,'auto')})
}
const step=async(fn,name)=>{
 const t=await p.evaluate(fn)
 console.log(name,JSON.stringify(t))
 if(name)await shot(name)
 return t
}
const idle=await step(()=>advance(72,'auto'),'center')
const left=await step(()=>swing(-1,.49),'left')
const right=await step(()=>swing(1,.49,true),'right')
const slalom=await step(()=>advance(25,'auto'),'slalom')
const voice=await step(()=>advance(25,'auto'),'instruction')
console.log('voice and position',await p.evaluate(()=>{
 const box=id=>{
  const a=document.querySelector(id),r=a.getBoundingClientRect()
  return [id,...[r.left,r.top,r.right,r.bottom].map(x=>Math.round(x))]
 }
 return [q.radio.recent.map(a=>a.name),q.log.chain,info(),['#goal','#balanceMeter','.leanDial svg','#trickPop','#comms'].map(box)]
}))
assert(await p.evaluate(()=>q.log.chain.includes('slalom')))
const checkQuiet=async()=>assert(await p.evaluate(()=>q.radio.recent.every(c=>
 !/lean|slalom|amber|balance|tap x|tap space|meters green|release space/i.test(c.text+' '+(c.detail||'')))))
await checkQuiet()
for(const [width,height] of [[1024,640],[1024,576],[1152,768],[1536,640]]){
 await p.setViewportSize({width,height})
 await shot('width-'+width)
 const geometry=await p.evaluate(()=>{
  const rect=id=>document.querySelector(id).getBoundingClientRect()
  const m=rect('#balanceMeter'),g=rect('#goal'),v=rect('#comms'),arc=rect('.leanDial svg')
  return {wide:m.width,x:m.x,arc:arc.height,margin:m.top-g.bottom,radio:v.left-m.right}
 })
 console.log('Layout',width,geometry)
 assert(geometry.arc>55&&geometry.margin>=0&&geometry.radio>=0)
}
await p.setViewportSize({width:1280,height:800})
await restart()
const danger=await step(()=>swing(1,.79),'edge')
const caught=await step(()=>advance(32,'auto'),'caught')
await restart()
const lost=await step(()=>advance(36,-1),'over')
const down=await step(()=>{for(let i=0;i<30&&q.player.wheel>0;i++)advance(1);return info()},'setdown')
const retry=await step(()=>{
 q.keys.KeyA=q.keys.KeyD=q.keys.KeyW=q.keys.Space=false
 // Come to a controlled stop in this lane while the intro call finishes.
 for(let i=0;i<99;i++){q.keys.KeyS=q.player.v>3.5;q.frame(1/30,()=>{},true)}
 q.keys.KeyS=false
 return info()
},'retry')
await checkQuiet()
assert(retry.voice!=='leanRetry'&&await p.isHidden('#balanceMeter'))
console.log('errors',errors,external)
assert(left.lean<0&&right.lean>0)
for(const step of [left,right,slalom,voice,lost])assert.doesNotMatch(step.hud,/tap|slalom|amber|center it|space|left|right/i)
assert(slalom.notice==='Side to side'&&slalom.points>=225)
assert(caught.notice==='Clutch save'&&caught.points>=125)
assert(down.angle===0&&!down.crash&&down.stunt.includes('Off balance'))
assert.notEqual(voice.voice,'leanKeys')
assert.deepEqual(errors,[])
assert.equal(external.size,0)
}finally{await b.close()}
})().catch(e=>{console.log(e.stack);process.exitCode=1})
