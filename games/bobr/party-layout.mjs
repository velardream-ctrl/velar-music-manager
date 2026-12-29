import {stageDesign,stageFootprint} from './game.mjs?v=adaptive-orbit-1';
/* One deterministic and bounded audience layout shared by render and routing.
   Preserve exact positions for the original three levels, expand only when
   a campaign map defines an interior danceArea. */
const P=(x,z)=>({x,z}),clamp=(v,l,h)=>Math.max(l,Math.min(h,v));
// The completed concert assembles against the rear fence, leaving a clear
// audience floor in front. This is purely visual: canonical build points,
// engine collision, save identifiers and room progress never change.
export function partyStage(L){const d=stageDesign(L),margin=d.half+.45;return P(clamp(L.stage.x,L.fence.minX+margin,L.fence.maxX-margin),L.fence.minZ+2.55)}
// One shared floor plan, including every ranger. Seats use a regular
// grid with ample edge clearance for articulated limbs.
// Cache immutable level configs: lighting and tree visibility query this often.
const layoutCache=new WeakMap();
export const CROWD_PROFILES=Object.freeze(['lite','balanced','festival']);
export function crowdProfileFor({webgl=false,saved=null,memory=null,cores=null}={}){
 if(!webgl)return 'lite';
 // A measured local result is more reliable than privacy-capped core counts.
 if(CROWD_PROFILES.includes(saved))return saved;
 return Number(memory)>0&&Number(memory)<=2?'lite':'balanced'
}
// Adapt only after a sustained, settled party; choose for the next load,
// never remove a character mid-dance. This is local to the device.
export function crowdBudgetCoach(profile){
 let poor=0,good=0,next=profile,downshifted=false;
 return {sample({avg,slow,ready}){if(!ready){poor=good=0;return next}
  if(avg>.038||slow>.32){poor++;good=0}else if(avg<.022&&slow<.05){good++;poor=0}else{poor=good=0}
  if(poor>=2){next='lite';downshifted=true}else if(good>=3&&!downshifted){next=profile==='lite'?'balanced':'festival'}
  return next
 }};
}
export function danceLayout(L,profile='lite'){
 if(!CROWD_PROFILES.includes(profile))profile='lite';
 let cache=layoutCache.get(L);if(!cache){cache=new Map();layoutCache.set(L,cache)}if(cache.has(profile))return cache.get(profile);
 const stage=partyStage(L),f=L.fence,legacy=!L.danceArea,r=L.patrols.length;
 // Three bounded crowd profiles. Early levels stay unchanged. Higher
 // tiers grow only on capable renderers, not by adding endless rigs.
 const lite=[[5,3],[9,2],[6,4],[6,4],[6,4],[6,4],[6,4],[6,4],[6,4],[6,4]],balanced=[[5,3],[9,2],[6,4],[6,5],[6,5],[6,5],[6,5],[6,6],[6,6],[6,6]],festival=[[5,3],[9,2],[6,4],[6,5],[6,6],[6,6],[7,6],[7,6],[7,6],[7,6]];
 const dimensions=profile==='festival'?festival:profile==='balanced'?balanced:lite;
 const index=['forest-rave','river-rave','festival-rave','pine-ridge','silver-crossing','echo-valley','granite-river','mountain-bowl','wide-water','summit-rave'].indexOf(L.id);
 const [cols,rows]=dimensions[Math.max(0,index)],total=cols*rows;
 let floor;
 if(legacy){
  const half=Math.max(3.35,cols*1.04),depth=Math.max(4.48,rows*1.98);
  floor={minX:Math.max(f.minX+1.35,stage.x-half),maxX:Math.min(f.maxX-1.35,stage.x+half),minZ:stage.z+2.78,maxZ:Math.min(f.maxZ-.86,stage.z+2.78+depth)};
 }else floor={...L.danceArea,minZ:Math.max(stage.z+2.78,f.minZ+.8),maxZ:Math.min(L.danceArea.maxZ,f.maxZ-.86)};
 const w=floor.maxX-floor.minX,h=floor.maxZ-floor.minZ,slots=[];
 for(let i=0;i<rows;i++)for(let j=0;j<cols;j++)slots.push(P(floor.minX+(j+.5)*w/cols,floor.minZ+(i+.5)*h/rows));
 // Distribute the rangers throughout the audience, not off to the sides.
 const rangerCount=Math.min(r,4);
 const rangerSlots=new Set(Array.from({length:rangerCount},(_,i)=>Math.floor((i+.5)*total/rangerCount)));
 const guests=[],rangers=[];slots.forEach((seat,i)=>(rangerSlots.has(i)?rangers:guests).push(seat));
 const design=stageDesign(L),stageGuests=[],perSide=design.backDancers/2;for(let side of [-1,1])for(let i=0;i<perSide;i++){let x=i===0?Math.min(design.half-.65,3.35):i===1?Math.min(design.half-.65,perSide===2?3.35:4.85):Math.min(design.half-.65,4.85),z=i===0?1.12:i===1?(perSide===2?-.55:1.12):-.55;stageGuests.push({x:stage.x+side*x,z:stage.z+z,y:design.top})}const layout={stage,guests,rangers,stageGuests,design,floor,cols,rows,legacy};cache.set(profile,layout);return layout
}
export function rangerSeat(L,i){return danceLayout(L).rangers[i]}
export function audienceArea(L,q,margin=0){
 const a=danceLayout(L).floor;return q.x>=a.minX-margin&&q.x<=a.maxX+margin&&q.z>=a.minZ-margin&&q.z<=a.maxZ+margin;
}
// Reflected shafts target only the front-stage floor and the closed fence's
// inside gate apron. Phase is derived from the real audible band envelope;
// caller freezes it when paused/reduced-motion.
export function mirrorRayTargets(L,phase=0){
 const layout=danceLayout(L),a=layout.floor,f=L.fence,zFront=a.minZ+.20,zFar=a.maxZ-.20,mid=(a.minX+a.maxX)/2,half=(a.maxX-a.minX)/2,depth=zFar-zFront;
 // Three interleaved sweeps spread the reflected points across the floor.
 // Continuous phase, no wrap discontinuity and no rear-stage projection.
 const rows=[{q:.13,cols:[-.62,0,.62]},{q:.50,cols:[-.70,-.24,.24,.70]},{q:.86,cols:[-.70,-.24,.24,.70]}],out=[];
 let i=0;for(const row of rows)for(const col of row.cols){
  const theta=phase*(.82+.045*(i%4))+i*.62,offset=Math.sin(theta)*half*.29;
  const z=row.q+Math.cos(theta*.72+i*.39)*.12;
  out.push({x:clamp(mid+col*half+offset,a.minX+.20,a.maxX-.20),z:clamp(zFront+depth*z,zFront,zFar),index:i++})
 }
 // A separate long reflection sweeps the inside gate apron itself.
 out.push({x:clamp(L.gate.x+Math.sin(phase*.86)*.90,f.minX+.48,f.maxX-.48),z:f.maxZ-.52,index:i});
 return out
}
export function spotTargets(L,phase=0){
 const a=danceLayout(L).floor,mid=(a.minX+a.maxX)/2,half=(a.maxX-a.minX)/2,depth=a.maxZ-a.minZ;
 const inset=.82,radius=.61;
 const lamps=stageDesign(L).spots;return Array.from({length:lamps},(_,i)=>{
  const t=phase*(.71+.075*i)+i*Math.PI*.51,side=i<lamps/2?-1:1;
  const x=mid+half*(side*.32+.42*Math.sin(t)),z=a.minZ+depth*(.50+.32*Math.cos(t*.87+i*.31));
  return {x:clamp(x,a.minX+inset,a.maxX-inset),z:clamp(z,a.minZ+inset,a.maxZ-inset),radius,index:i}
 })
}
// Actual audible activity drives one continuous show phase; the post-mixer
// detected onset intervals slowly refine tempo, without beat-sized jumps.
// Native/no-spectrum fallback never invents light movement.
export function lightSweepClock(){
 let phase=0,last=null,lastBeat=null,lastHits=null,tempo=128,speed=.9;
 return function update(t,cue,party=true){
  const dt=last===null?0:clamp(t-last,0,.22);last=t;
  if(!party){phase=0;lastBeat=null;lastHits=null;tempo=128;speed=.9;return {phase,delta:0,active:false,tempo}}
  const source=cue.audibleSource??cue.playing??cue.active,active=!!(source&&!cue.reduced&&(cue.active||(cue.energy>.035&&cue.pulse>.035)));
  if(!active){lastBeat=null;lastHits=null;return {phase,delta:0,active:false,tempo}}
  const hits=Number(cue.hits)||0;if(lastHits===null||hits<lastHits){lastHits=hits;lastBeat=t;tempo=clamp(Number(cue.bpm)||128,60,200)}
  else if(hits>lastHits){let gap=t-lastBeat,steps=hits-lastHits;if(gap>.22&&gap<3){const observed=clamp(60*steps/gap,60,200);tempo+=(observed-tempo)*.16}lastHits=hits;lastBeat=t}
  const musical=clamp(tempo,60,200)/60*Math.PI/4,desired=musical*(.78+.22*clamp(cue.energy||0,0,1)+.16*clamp(cue.pulse||0,0,1));
  speed+=(desired-speed)*(1-Math.exp(-dt/.34));const delta=Math.min(.25,dt*speed);
  phase+=delta;return {phase,delta,active:true,tempo}
 }
}
// Shared RGB chase uses measured onset count only, not a random animation
// or a BPM timer. Identical state is read by left and right speakers.
export function speakerChase(){
 let previous=null,step=0,weights=[0,0,0];
 return function update(cue,dt,party=true){
  const active=party&&!cue.reduced&&!!cue.active,hits=Number(cue.hits)||0;
  if(!party){previous=null;step=0}
  else if(active){if(previous===null||hits<previous){previous=hits;step=0}else if(hits>previous){step=(step+(hits-previous))%3;previous=hits}}
  const chosen=[2,1,0][step],e=1-Math.exp(-Math.max(0,Math.min(.15,dt))/.105);
  for(let i=0;i<3;i++){const wanted=active&&i===chosen?1:0;weights[i]+=(wanted-weights[i])*e}
  return {chosen,weights:weights.slice()}
 }
}

// Quiet asynchronous waiting personalities. No dancing or horizontal steps.
// Most time is breathing/weight transfer; a brief purposeful gesture occurs
// on a deterministic, staggered interval unique to each character.
export function idleAction(t,seed=0,reduced=false,dj=false){
 if(reduced)return {shift:0,sway:0,breath:0,look:0,gesture:0,kind:'still',side:1,detail:0};
 const offset=seed*3.137+(dj?5.7:0),period=11.6+(seed%5)*1.83,cycle=((t+offset)%period+period)%period;
 const duration=1.85+(seed%3)*.17,phase=cycle/duration,g=phase<1?Math.sin(Math.PI*phase)**2:0;
 const kind=dj?'deck':['look','scratch','wrist','brush','still','look','still'][seed%7];
 return {shift:.018*Math.sin((t+offset)*.73),sway:.012*Math.sin((t+offset)*.82),breath:.005*Math.sin((t+offset)*1.02),look:.035*Math.sin((t+offset)*.48),gesture:kind==='still'?0:g,kind,side:seed%2===0?1:-1,detail:phase<1?Math.sin(phase*Math.PI*4)*g:0}
}

// Silent-party vignette: schedule exactly one arrived floor animal at a time.
// The director has no connection to audio, DJ, lights or camera, and returns
// only stable seat indices. One deterministic far-apart choice per event.
export const IDLE_SOLO_TIMING=Object.freeze({wait:3,dance:2.55,settle:1.15});
export function createIdleSolo(seats,arrivalTimes){
 const {wait,dance,settle}=IDLE_SOLO_TIMING,n=seats.length,seen=new Uint8Array(n),reactions=[{index:-1,kind:'laugh',side:1,amount:0},{index:-1,kind:'mime',side:-1,amount:0}],event={index:-1,active:false,elapsed:0,reactions};
 let nextAt=null,lastT=null,lastIndex=-1,start=0;
 const arrived=(i,partyElapsed)=>Number.isFinite(arrivalTimes[i])&&partyElapsed>=arrivalTimes[i];
 const distance=(i,j)=>(seats[i].x-seats[j].x)**2+(seats[i].z-seats[j].z)**2;
 function pick(partyElapsed){
  let candidates=[];for(let i=0;i<n;i++)if(i!==lastIndex&&arrived(i,partyElapsed))candidates.push(i);
  if(!candidates.length)return -1;
  let unseen=candidates.filter(i=>!seen[i]);if(!unseen.length){seen.fill(0);unseen=candidates}
  // First: staggered deterministic position among arrivals; later: choose
  // a fresh seat on the other side of the floor whenever possible.
  if(lastIndex<0)return unseen[Math.floor(unseen.length/2)];
  let winner=unseen[0],best=-1;for(let i of unseen){const d=distance(i,lastIndex);if(d>best){best=d;winner=i}}return winner;
 }
 function chooseReactions(index,partyElapsed){
  const nearby=[];for(let i=0;i<n;i++)if(i!==index&&arrived(i,partyElapsed))nearby.push(i);
  nearby.sort((a,b)=>distance(index,a)-distance(index,b)||a-b);
  for(let k=0;k<reactions.length;k++){const r=reactions[k];r.index=nearby[k]??-1;r.amount=0;r.side=r.index<0?1:seats[index].x>=seats[r.index].x?-1:1}
 }
 function reset(){if(nextAt===null&&lastT===null&&event.index<0)return;nextAt=null;lastT=null;event.index=-1;event.active=false;event.elapsed=0;for(const r of reactions){r.index=-1;r.amount=0}}
 function update(t,partyElapsed){
  if(!Number.isFinite(t)||!Number.isFinite(partyElapsed)){reset();return null}
  // Ignore tab suspension/time rewind: don't jump into a skit mid-pose.
  if(lastT!==null&&(t<lastT||t-lastT>1)){reset()}lastT=t;
  if(nextAt===null)nextAt=t+wait;
  if(event.index>=0){
   const elapsed=Math.max(0,t-start);
   if(elapsed+1e-8>=dance+settle){event.index=-1;event.active=false;event.elapsed=0;for(const r of reactions)r.amount=0;nextAt=start+dance+settle+wait}
   else{
    event.elapsed=elapsed;event.active=elapsed<dance;
    for(let i=0;i<reactions.length;i++){const r=reactions[i],a=(elapsed-(i===0?.34:.86))/(i===0?1.38:1.62);r.amount=r.index>=0&&a>0&&a<1?Math.sin(Math.PI*a)**2:0}
    return event
   }
  }
  if(t+1e-8<nextAt)return null;
  const i=pick(partyElapsed);if(i<0){nextAt=t+.15;return null}
  start=t;lastIndex=i;seen[i]=1;event.index=i;event.active=true;event.elapsed=0;chooseReactions(i,partyElapsed);return event
 }
 return {update,reset}
}

// A smooth, bounded in-place hop. Starts and ends at ground level with
// zero vertical velocity; the actor never changes floor cell.
export function jumpArc(elapsed,duration=.55){const q=elapsed/duration;return q>0&&q<1?Math.sin(Math.PI*q)**2:0}
export function idleSoloHop(event){if(!event||!event.active)return 0;return Math.max(jumpArc(event.elapsed-.35,.55),jumpArc(event.elapsed-1.40,.55))}
// Beat-paced but deliberately asynchronous: one eligible dancer per slot,
// a coprime traversal visits each participant without repeats. This is
// purely an animation instruction, never a fake audio/light signal.
export function createMusicHops(count){
 const n=Math.max(0,Math.floor(count)),gcd=(a,b)=>{while(b){let r=a%b;a=b;b=r}return a};
 let stride=Math.max(1,Math.floor(n/2));while(n>1&&gcd(stride,n)!==1)stride++;
 const view={index:-1,height:0},none=()=>{view.index=-1;view.height=0;return view};let cursor=0,last=null,nextAt=null,start=0,duration=.55,active=-1;
 function reset(){active=-1;nextAt=null;last=null;return none()}
 function update(t,enabled,ready,bpm=120,allowLanding=true){
  if(!Number.isFinite(t)||!allowLanding){return reset()}
  if(last!==null&&(t<last||t-last>1)){reset()}last=t;
  if(active>=0){const elapsed=t-start;if(elapsed<duration&&elapsed>=0){view.index=active;view.height=jumpArc(elapsed,duration);return view}active=-1}
  if(!enabled){nextAt=null;return none()}
  if(nextAt===null)nextAt=t+.65;if(t+1e-8<nextAt||!n)return none();
  let selected=-1;for(let j=0;j<n;j++){let i=cursor;cursor=(cursor+stride)%n;if(ready(i)){selected=i;break}}
  if(selected<0){nextAt=t+.2;return none()}
  const secondsPerBeat=60/clamp(Number(bpm)||120,60,200);start=t;duration=clamp(secondsPerBeat*1.12,.43,.70);active=selected;nextAt=t+clamp(secondsPerBeat*2,.90,1.55);view.index=active;view.height=0;return view
 }
 return {update,reset}
}

// River flows left-to-right along its actual horizontal channel, independent
// of any music. Fade streaks before wrap and under the bridge so they never
// appear on the planks or jump across the map edge.
export function riverStreaks(L){
 if(!L.river)return [];const B=L.bounds,R=L.river,W=B.maxX-B.minX,D=R.maxZ-R.minZ,n=clamp(Math.round(W*.58+D*1.1),26,60);
 return Array.from({length:n},(_,i)=>{const a=((i*0.61803398875)%1),lane=i%5,z=R.minZ+.32+(D-.64)*(lane+.5)/5+(Math.sin(i*3.71)*.14),length=.80+.94*a;return {id:i,z,length,width:.055+.045*a,offset:(i+.45)/n,speed:.46+.25*((lane+1)/5)+.12*a}})
}
export function riverStreakPose(L,s,flowTime=0,bridge=false){
 const B=L.bounds,R=L.river,left=B.minX+s.length/2+.1,right=B.maxX-s.length/2-.1,span=right-left;
 const u=((s.offset*span+flowTime*s.speed)%span+span)%span,x=left+u;
 const fade=v=>{v=clamp(v,0,1);return v*v*(3-2*v)},edge=fade(Math.min(u,span-u)/1.15);
 const covered=bridge?fade((Math.abs(x-R.x)-R.w/2-s.length/2-.12)/.65):1;
 return {x,z:s.z,opacity:(.34+.15*s.offset)*edge*covered}
}
