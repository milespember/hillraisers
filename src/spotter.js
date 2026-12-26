import {RADAR,WARNING} from './heat.js'
// One listener for the whole pursuit. Sample the completed simulation frame,
// including patrol movement, before deciding whether there is news to speak.
export function spotter(radio){
 let lastMove,moveAt,wheelReported
 let phase,since,contact,range,units,band,notice,crewAt,nextSide,seenSide,sideAt,saidSide
 let closing,opened,corner,arrested,lastSight,heldAt,notifiedUnits,peak
 function reset(){
  lastMove=null;moveAt=0;wheelReported=false
  phase='idle';since=range=units=band=peak=0
  notice=contact=saidSide=seenSide=null
  sideAt=crewAt=nextSide=heldAt=0;lastSight=-20
  closing=opened=corner=arrested=false;notifiedUnits=1
 }
 reset()
 function escape(t,reward,heat){
  reset()
  // The next run may begin with residual heat. Don't announce it as a new offence.
  band=heat>=RADAR?1:0
  radio.dismiss()
  radio.cue('clear','Pursuit over   +'+reward+' rep','free')
  crewAt=t+6
 }
 function update(s){
  const {t,heat,searching,side,gap,visible,summary}=s
  const count=s.cops.length
  const now=s.responding?'dispatch':count?searching?'search':'pursuit':s.dispatch?'dispatch':'idle'
  const changed=phase!==now
  if(changed){
   // Drop superseded reports even if they are still waiting behind a voice.
   if(phase==='search')radio.dismiss(['lost','quiet','innocent'])
   if(searching)radio.dismiss(['oneWheel','found','boxed','corner','left','right','ahead','behind','passLeft','passRight','cut','roadblock','chopper','crossing','cops','chase','sent','backup','units','third'])
   if(now!=='idle')radio.dismiss(['slow','coolKeys','cool'])
   if(now==='pursuit')radio.dismiss(['sent'])
   phase=now;since=t;notice=null
  }
  if(now==='idle'){
   // Separate thresholds in each direction keep borderline speeds quiet.
   if(heat>=WARNING&&band<2){
    notice={name:'coolKeys',until:t+5};band=2
   }else if(heat>=RADAR&&!band){
    notice={name:'slow',until:t+5};band=1
   }else if(heat<RADAR-7&&band){
    notice=peak>=WARNING?{name:'cool',until:t+4}:null
    band=peak=0
   }else if(heat<WARNING-5&&band===2){
    band=1;notice=null
   }
   peak=Math.max(peak,heat)
   if(notice&&(t>notice.until||notice.name==='slow'&&heat<RADAR||notice.name==='coolKeys'&&heat<WARNING-3))notice=null
   if(notice&&t>=crewAt&&!radio.active){
    radio.cue(notice.name,notice.name==='cool'?'Heat dropping':summary)
    crewAt=t+4;notice=null
   }
   return
  }
  if(now==='dispatch'){
   if(changed)radio.cue('sent',summary)
   return
  }
  if(!units&&!searching){
   radio.cue('cops',summary,'chase')
   contact='pursuit';crewAt=t+5.2
   range=gap
  }
  if(!searching&&count>units&&count>1&&count>notifiedUnits)notice={name:'units',until:t+8}
  units=count
 // Rams, bumps and blocks are called the instant they start. See streetEvents.
  const move=['ramLeft','ramRight','bump','cut'].includes(s.threat)?null:s.threat
  if(!move)lastMove=null
  // A pass can finish before the dispatch exchange. Replace its generic
  // reply while the SUV is still behind, and announce a committed cut now.
  const urgent=move==='cut'||move==='crossing'
  if(!searching&&move&&move!==lastMove&&!s.detained&&!s.spinning&&
     (t>=moveAt||urgent&&['passLeft','passRight'].includes(lastMove))&&
     (urgent||t-since>=2&&gap>9&&side==='behind')){
   radio.cue(move,summary)
   lastMove=move;moveAt=t+(move==='cut'?6:2.5);crewAt=t+4;nextSide=t+6
   return
  }
  if(changed||side!==seenSide||!visible){seenSide=side;sideAt=t}
  // A brief occlusion at a corner shouldn't start a conversation. Announce
  // only a sustained change, with a cooldown between transmissions.
  if(contact!==phase){
   if(t-since<(searching?.55:.32))return
   contact=phase;notice=null
   if(t-lastSight>1.6){
    radio.cue(searching?'lost':'found',summary,searching&&s.left>4.9?'quiet':null)
    lastSight=t;crewAt=t+(searching?4.9:2.9)
   }else{
    radio.dismiss(['lost','quiet','found']);crewAt=t+.65
   }
   saidSide=null;closing=opened=false;range=gap
  }
  if(searching)return
  if(s.detained){
   if(!arrested&&t>=heldAt){
    radio.cue('boxed','Accelerate out of reach')
    heldAt=t+10;arrested=true;crewAt=t+3;notice=null
   }
   return
  }
  arrested=false
  if(gap<24){closing=true;opened=false}
  if(gap>35)saidSide=null
  if(notice&&t>notice.until)notice=null
  // Smooth the closing distance over about a second. Only congratulate a
  // getaway while the gap is actually growing.
  const gaining=gap>range+4
  range+=Math.min(1,s.dt||.03)*(gap-range)
  if(t<crewAt||radio.active)return
  // Read the direction at the instant of transmission. Never queue a bearing.
  const threat=visible&&t-sideAt>.32&&gap<(side==='behind'?18:32)&&!s.spinning
  if(threat&&saidSide!==side&&t>=nextSide){
   radio.cue(side,summary)
   nextSide=t+6.5;crewAt=t+3;saidSide=side
  }else if(notice){
   // Count cars at transmission time. A requested unit may still be en route.
   if(count>notifiedUnits){
    radio.cue(count===2?'units':count===3?'third':'backup',summary)
    notifiedUnits=count
   }
   notice=null;crewAt=t+3.4
  }else if(!wheelReported&&s.wheel>1.15&&visible&&gap>24&&!s.crash&&!s.spinning){
   radio.cue('oneWheel',summary);wheelReported=true;crewAt=t+4
  }else if(closing&&!opened&&gap>54&&gaining&&visible){
   radio.cue('opening',summary);opened=true;closing=false;crewAt=t+6
  }else if(!corner&&visible&&t-since>10&&gap<50){
   radio.cue('corner',summary);corner=true;crewAt=t+6
  }
 }
 return {reset,escape,update}
}
