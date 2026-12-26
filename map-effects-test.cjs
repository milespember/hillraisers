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
await ready();await click('startGame');await key('Escape');await key('m');
await shot('newMap');
await p.fill('#find','powell');await key('ArrowDown');await shot('newSearch');
assert.equal(await p.getAttribute('#find','aria-activedescendant'),'streetMatch2');
await key('Escape');await p.fill('#find','Fishermans Wharf');await key('Enter');
assert.match(await p.textContent('#spotName'),/Wharf/);
await p.waitForFunction(()=>!q.atlas.moving);
const map=await p.locator('#map').boundingBox();
await p.mouse.move(map.x+map.width/2,map.y+await p.evaluate(()=>q.projection.yy/1.5));
assert(await p.isVisible('#hoverRoad'));
await click('cityInset');assert.match(await p.textContent('#spotName'),/Wharf/);
await click('all');await p.waitForTimeout(330);await p.mouse.click(map.x+36,map.y+map.height*.72);
assert.match(await p.textContent('#spotName'),/Wharf/);
await p.setViewportSize({width:960,height:600});await shot('mapSmall');
await p.setViewportSize({width:1280,height:800});
await p.click('#startList button:first-child');await click('rideHere');await ready();
await key('m');await p.fill('#find','California & Powell');await key('Enter');
assert(await p.evaluate(()=>!q.pin));await shot('newRoute');await click('clear');assert(await p.evaluate(()=>!q.pin));
await key('Escape');assert(await p.evaluate(()=>q.state.mode==='ride'&&!q.pin));
await key('m');await p.fill('#find','California & Powell');await key('Enter');await click('rideHere');
assert(await p.evaluate(()=>q.pin&&q.path.length>0&&q.state.mode==='ride'));
await key('m');await p.click('#startList button:nth-child(7)');await click('locate');await click('fitRoute');await key('Escape');
assert.match(await p.evaluate(()=>q.pin.name),/California/);
await key('m');await click('clear');await key('Escape');
assert(await p.evaluate(()=>!q.pin));
await p.evaluate(()=>{
 scoot.freeze=true;
 window.runFrames=n=>{for(let i=0;i<n;i++)q.frame(1/60,()=>{},true)};
 q.keys.ShiftLeft=q.keys.KeyD=true;runFrames(110)
});
const dry=await p.evaluate(()=>q.effects.stats);console.log('donut',dry);await shot('newSmoke');
assert(dry.marks>0&&dry.puffs>0&&!dry.rain);
await key('Escape');await click('rideSettings');await p.click('#fogMode [data-index="3"]');
await click('done');await click('resume');
// Isolate rain spray from any fall during the preceding donut and
// from cars driving across the test location.
await p.evaluate(()=>{
 q.crash.reset();q.place(q.starts[0][1],false);q.effects.clear()
 const a=q.player
 Object.assign(a,{air:false,v:10,slip:0,wheelExcess:0})
 Object.assign(a.rearTire,{normal:1,loose:0})
 for(let i=0;i<18;i++){a.x+=.1;q.effects.roost(1/60,q.G.weather===2,0,0,0,0)}
});
const wet=await p.evaluate(()=>q.effects.stats);console.log('rain',wet);await shot('newRain');
assert(wet.rain&&wet.puffs>0);
await key('Escape');await click('rideSettings');await p.click('#fogMode [data-index="0"]');
await click('done');await click('resume');
const dirt=await p.evaluate(()=>{
 q.effects.clear();
 const a=q.player;
 Object.assign(a,{air:false,v:10,wheelExcess:3,slip:.2});Object.assign(a.rearTire,{normal:1,loose:1});
 for(let i=0;i<18;i++){a.x+=.1;q.effects.roost(1/60,false,0,0,0,0)}
 const loose=q.effects.stats;
 a.air=true;
 for(let i=0;i<700;i++)q.effects.roost(1/60,false,0,0,0,0);
 return [loose,q.effects.stats]
});console.log('dirt and fade',dirt);assert(dirt[0].chips>0&&dirt[0].marks>0&&dirt[1].chips===0&&dirt[1].marks===0&&!dirt[1].rain);
console.log('errors',errors.slice(0,5),'external',external);if(errors.length||external.size)process.exitCode=1
}finally{await b.close()}
})().catch(e=>{console.log(e.stack);process.exitCode=1})

