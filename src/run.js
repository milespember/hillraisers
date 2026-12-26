import {feetText} from './units.js'
// A ride has one log. Positions are in the world graph's metre coordinates.
const {max,min,hypot,floor}=Math;
const cards=[
  ['wheel','Front up','Hold one wheelie',3,'s',340],
  ['pack','Roll deep','Ride with 2 crew',6,'s',380],
  ['spin','Full circle','Spin one donut',1,'turn',320],
  ['clean','Clean line','Keep your speed up',7,'s',350],
  ['mix','Mix it up','Chain 2 different tricks',2,'moves',450],
  ['air','Take flight','Land a jump',.35,'s',480],
  ['move','Keep rolling','Cover '+feetText(300),300,'ft',300],
  ['escape','Lose the tail','Escape this pursuit',1,'escape',500],
  ['lock','Dead center','Steady wheelie',2,'s',425]
];
export class RideLog {
  constructor(number, start, random=Math.random){
    this.number=number;this.random=random;this.start=start;
    this.trace=[];this.events=[];this.distance=0;this.air=0;this.wheel=0;this.donuts=0;
    this.turns=0;this.bestTurn=0;this.bestPack=0;this.pack=0;this.clean=0;
    this.chain=[];this.chainUntil=0;this.bestChain=0;this.longest=0;
    this.crew=0;this.completed=0;this.close=0;this.next=8;this.card=null;this.previous='';
    this.bonus=0;this.ribbon='';this.showUntil=0;this.lastWheel=0;
    this.spots=[];this.payout=0;this.milestone=30;this.incidents=0;
  }
  point(p,phase,force=false,cut=false,t=0){
    const prev=this.trace.at(-1);
    if(prev){
      const d=hypot(p.x-prev.x,p.z-prev.z);
      if(d<1.4 && !force && phase===prev.phase){prev.until=t;return}
      if(!cut)this.distance+=d;
    }
    this.trace.push({x:p.x,z:p.z,phase,cut,t,until:t});
  }
  mark(p,kind,t){
    this.events.push({x:p.x,z:p.z,kind,t});
  }
  award(label,value,t){
    this.payout+=value;
    this.ribbon=label+'  +'+value;
    this.showUntil=t+2.25;
  }
  trick(kind,t,p){
    if(t>this.chainUntil)this.chain.length=0;
    if(this.chain.includes(kind))return;
    this.chain.push(kind);
    this.chainUntil=t+8;
    const n=this.chain.length;
    this.bestChain=max(this.bestChain,n);
    if(n>1)this.award('Style ×'+n,100*(n-1),t);
    if(kind==='jump'||kind==='gate'||n>=3)this.mark(p,'stunt',t);
  }
  crash(){
    this.incidents++;this.chain.length=0;this.clean=this.pack=this.lastWheel=0;
  }
  offer(t,canJump,chasing){
    const pool=cards.filter(([id])=>id!==this.previous &&
      (id!=='lock'||!chasing) && (id!=='air'||canJump) && (id!=='escape'||chasing) && (id!=='spin'||!chasing));
    const pick=chasing && this.previous!=='escape' && this.random()<.45 ? cards[7] :
      canJump && this.previous!=='air' && this.random()<.5 ? cards[5] : pool[floor(this.random()*pool.length)];
    const [id,title,task,goal,units,value]=pick;
    this.card={id,title,task,goal,units,value,progress:0,until:t+(id==='escape'?38:26),base:this.distance,
      from:this.donuts,escaped:false,opened:t,oldChain:this.chain.length};
    this.previous=id;
  }
  // Any one-off trick must actually happen while its challenge is live.
  step(dt,t,p,wheel,donut,pack,landing,crashed,phase){
    this.point(p,phase,false,false,t);
    if(t>=this.milestone){
      this.award('Survival · '+this.milestone+'s',min(600,100+floor(this.milestone/30)*25),t);
      this.milestone+=30;
    }
    if(t>this.chainUntil)this.chain.length=0;
    this.crew=pack;
    const lastPack=this.pack;
    this.pack=!crashed && pack>=2 && p.v>6?this.pack+dt:0;
    this.bestPack=max(this.bestPack,this.pack);
    if(floor(this.pack/8)>floor(lastPack/8))this.award('Crew formation',150,t);
    this.clean=!crashed && p.v>=11.176?this.clean+dt:0;
    this.wheel=max(this.wheel,wheel);
    if(wheel>=1 && this.lastWheel<1)this.trick('wheel',t,p);
    if(floor(wheel/3)>floor(this.lastWheel/3))this.award('Balance · '+floor(wheel)+'s',min(480,40*floor(wheel)),t);
    this.lastWheel=wheel;
    if(landing>.24){
      this.air=max(this.air,landing);this.trick('jump',t,p);
    }
    const turns=floor(donut/(Math.PI*2));
    if(turns>this.turns){this.donuts++;this.trick('spin',t,p);this.award('Full circle',125,t)}
    this.turns=turns;this.bestTurn=max(this.bestTurn,turns);
    const c=this.card;
    if(!c)return;
    if(t>c.until){this.card=null;this.next=t+6+this.random()*6;return}
    switch(c.id){
      case 'wheel':c.progress=min(wheel,t-c.opened);break;
      case 'lock':
        // Count green time earned since the offer, all on one lift.
        if(!wheel||crashed||!p.balance)c.progress=0
        else if(p.balance.inGreen)c.progress+=dt
        break;
      case 'clean':c.progress=min(this.clean,t-c.opened);break;
      case 'pack':c.progress=min(this.pack,t-c.opened);break;
      case 'spin':c.progress=max(this.donuts-c.from,donut/(Math.PI*2)%1);break;
      case 'mix':if(!this.chain.length)c.oldChain=0;c.progress=max(0,this.chain.length-c.oldChain);break;
      case 'air':c.progress=landing;break;
      case 'move':c.progress=this.distance-c.base;break;
      case 'escape':c.progress=+c.escaped;break;
    }
    if(c.progress>=c.goal){
      this.completed++;this.mark(p,'challenge',t);this.award(c.title,c.value,t);
      this.next=t+7+this.random()*6;this.card=null;
    }
  }
}
