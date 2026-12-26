import fs from 'node:fs'
import assert from 'node:assert/strict'
const voices=JSON.parse(fs.readFileSync('src/airwaves.json','utf8'))
const originals=JSON.parse(fs.readFileSync('src/crewLines.json','utf8'))
const coach=JSON.parse(fs.readFileSync('src/coachLines.json','utf8'))
const script=fs.readFileSync('src/calls.js','utf8')
// Old takes remain in the original banks, outside the active call sheet.
// Keep former wheelie takes available for editing, outside the live rotation.
const unused=new Set(['3,40','0,40','0,21','2,21','2,12','2,24','2,23','2,22','2,33','2,34','2,39','0,58',
 '1,80','1,82','1,85','0,24','0,30','1,41','1,42','1,81','1,83','1,84','1,87','1,88','0,25','0,26','0,36','0,39','0,41','0,66','1,40','1,49','1,50','1,53','3,47','0,27','0,28','0,34','0,35','1,22','1,36','1,37','1,39','1,48','1,69','4,26','4,27','4,29'])
assert.doesNotMatch(JSON.stringify(voices),/twenty.two|22 mph/i)
assert.match(voices[1][46][2],/keep this up.*we'll have cops/i)
assert.doesNotMatch(JSON.stringify([voices,originals,coach]),/eighteen|\bmph\b|miles (?:per|an) hour|cops are watching|slow (?:down )?to \d/i)
assert(!script.includes('reports:'))
assert.match(voices[1][73][2],/get us busted/i)
assert.match(coach[83][2],/keep your speed up.*wheelie through the ring/i)
assert.match(coach[82][2],/slow down.*shift.*right arrow/i)
assert.match(coach[80][2],/up arrow to accelerate.*down arrow to brake.*left and right arrows to steer/i)
assert(coach[80][3].length===2&&coach[80][3][0]>0&&coach[80][3][1]<coach[80][1])
assert.match(coach[87][2],/hold Space to lift.*let go at green/i)
assert.match(coach[88][2],/tap the lit arrow to balance.*too high.*tap X/i)
assert.equal(coach[81][2],'Leaning left? Tap right. Leaning right? Tap left.')

for(const line of [80,87,88]){
 const [,duration,words,breaks]=coach[line]
 assert.equal(breaks.length,words.split(/(?<=\.) /).length-1)
 assert(breaks.every((t,i)=>t>(breaks[i-1]||0)&&t<duration))
}
let count=0
for(const [id,bank] of [...voices.entries(),[1,coach]]){
 const file=fs.readFileSync('public/bay/crew/'+(bank===coach?'coach':'live'+id)+'.wav')
 assert.equal(file.toString('ascii',0,4),'RIFF')
 assert.equal(file.readUInt32LE(24),22050)
 assert.equal(file.readUInt16LE(22),1)
 let end=0
 for(const [line,[from,duration,text]] of Object.entries(bank)){
  assert(!text.includes(','),text)
  assert(from>=end&&duration>0&&from+duration<=(file.length-44)/44100)
  const samples=new Int16Array(file.buffer,file.byteOffset+44+Math.round(from*22050)*2,Math.round(duration*22050))
  let peak=0,rms=0
  for(const n of samples){peak=Math.max(peak,Math.abs(n));rms+=n*n}
  assert(peak<32000&&Math.sqrt(rms/samples.length)>650,text)
  assert(text.length>0&&script.includes('['+id+','+line+']')!==unused.has(id+','+line),text)
  end=from+duration;count++
 }
}
assert.doesNotMatch(JSON.stringify(voices),/\bSeven\b/i)
assert.equal(voices[0][24][2],'Hold Space to lift the front wheel!')
assert.doesNotMatch(script,/introLiftKeys|spinKeys|takeKeys|missRing|guide:/)
assert(JSON.stringify(voices).match(/\bRider\b/g).length>=18)
const used=new Set()
for(const [,id,line] of script.matchAll(/\[(\d),(\d+)\]/g)){
 const clip=line>=80?coach[line]:(line<12?originals:voices)[id][line]
 assert(clip?.[2], 'Missing recorded caption '+id+'/'+line)
 assert.doesNotMatch(clip[2],/watch the arc|opposite arrow|feather space|too high|lit arrow|slalom|amber|meters green|tap x|let go at green|hold shift|up arrow|right arrow/i)
 assert.doesNotMatch(clip[2],/\b(?:W|S|D|WASD)\b|Tap A\b|Shift and A\b/,clip[2])
 if(line>=12)continue
 const file=fs.readFileSync('public/bay/crew/'+id+'.wav')
 assert(clip[0]>=0&&clip[1]>0&&Math.round((clip[0]+clip[1])*44100)<=file.length-44)
 used.add(id+','+line)
}
assert.match(voices[1][41][2],/Hit 1 to call the crew back/)
assert.equal(originals[1][9][2],'Road’s closed up ahead.')
assert.equal(originals[1][8][2],'Hold up. You okay?')
console.log(used.size+' original clips matched to recorded captions')
for(const [id,line] of [[0,37],[0,38],[1,51],[1,52]])
 assert(script.includes('['+id+','+line+']')&&voices[id][line], 'Missing wheelie reaction '+id+'/'+line)
console.log(count+' cue ranges verified across '+(voices.length+1)+' local voice banks')

// The intro plays automatically. Leave a beat between the last word of
// one line and the next. The intro exchange is separate from live calls.
const {calls,parts}=await import('./src/opening.js')
const demo=JSON.parse(fs.readFileSync('src/introLines.json','utf8'))
const reel=fs.readFileSync('public/bay/crew/intro.wav')
assert.deepEqual(parts.map(s=>s.mode),['Hooligan Mode','Time Trials','Free Roam'])
assert.deepEqual(Object.keys(demo),['challenge','wager','lights','jail'])
assert.deepEqual(Object.values(demo).map(([id,,,words])=>[id,words]),[
 [0,'Ace! You hear me back there?'],[2,'Yeah! So does all of San Francisco!'],
 [1,'Oh you’ve gotta be kidding me.'],[2,'I am NOT going to jail tonight!']
])
assert.doesNotMatch(JSON.stringify([demo,voices,originals])+fs.readFileSync('index.html','utf8'),/\b(?:damn|hell|shit|ass|dumbasses|bastard|fuck|crap|bitch|god)\b/i)
assert.doesNotMatch(JSON.stringify(voices[4]),/brunch|cheering|them again|mic is|captain|race|excuse|try to keep|shortcut/i)
assert.equal(reel.readUInt32LE(24),22050)
assert.equal(reel.readUInt16LE(22),1)
assert.equal(reel.readUInt16LE(34),16)
assert.deepEqual(calls.map(row=>row[0]),Object.keys(demo))
let offAir=0,last=0
for(const [key,at] of calls){
 const [id,from,duration,text]=demo[key]
 assert(at>=offAir+.15&&from>=last&&text&&voices[id],key)
 const a=44+Math.round(from*22050)*2,b=a+Math.round(duration*22050)*2
 assert(b<=reel.length&&b>a)
 let peak=0,sum=0
 for(let i=a;i<b;i+=2){
  const sample=reel.readInt16LE(i)
  peak=Math.max(peak,Math.abs(sample));sum+=sample*sample
 }
 assert(peak<32000&&Math.sqrt(2*sum/(b-a))>1000,key)
 last=from+duration;offAir=at+duration
}
assert(offAir<parts[0].out)
console.log(calls.length+' intro calls verified in playback order')

// The tandem shot needs a clear view of both riders after the bet.
// demo.js holds its last subtitle for another 280 ms.
assert(calls[1][1]+demo.wager[2]+.28<11.78,'Wager caption covers the tandem shot')
assert.equal(voices[3][32][2],"Three cars? Who'd you cut off?")

// Validate the sampled one-shots and loops in their original PCM frame domain.
const ride=fs.readFileSync('public/bay/ride.wav')
const cuts=JSON.parse(fs.readFileSync('src/rideSounds.json','utf8'))
assert.equal(ride.toString('ascii',0,4),'RIFF')
assert.deepEqual([ride.readUInt16LE(22),ride.readUInt32LE(24),ride.readUInt16LE(34)],[1,22050,16])
const frames=new Int16Array(ride.buffer,ride.byteOffset+44,(ride.length-44)/2)
let end=0
for(const [name,[start,length]] of Object.entries(cuts)){
 assert(start>=end&&length>0&&start+length<=frames.length,name)
 const samples=frames.subarray(start,start+length)
 let peak=0
 for(const n of samples)peak=Math.max(peak,Math.abs(n))
 assert(peak>1000&&peak<30000,'Check sample level for '+name)
 if(name.endsWith('_loop'))assert(Math.abs(samples.at(-1)-samples[0])<5500,'Check loop seam for '+name)
 end=start+length
}
console.log(Object.keys(cuts).length+' riding sounds verified')
