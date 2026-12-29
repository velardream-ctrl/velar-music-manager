import {dist,patrolPosition,fenceClosed,patrolInside,insideFence,isBuilt} from './game.mjs?v=guard-smooth-1';
import {danceLayout,rangerSeat,idleAction,partyStage,audienceArea} from './party-layout.mjs?v=238-floor';
const P=(x,z)=>({x,z}),clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
export function guardExitGoal(L,rank=0){const side=rank%2?1:-1,row=Math.floor(rank/2);return P(L.gate.x+side*(3.25+row*2.35),L.fence.maxZ+1.95+row*1.0)}
export function guardExitRank(L,p){return Math.max(0,L.patrols.filter(q=>patrolInside(L,q)).findIndex(q=>q.id===p.id))}
export function guardDanceGoal(L,i){return rangerSeat(L,i)}
// A small CPU-bounded navigation grid. The same fence, tree, boulder and
// river clearances as the player, with stand-up stage protected in party mode.
function obstacles(s,L){const b=L.bounds,r=.39,f=L.fence,R=L.river,showStage=s.phase==='party'?partyStage(L):L.stage,standing=new Set(s.trees.filter(t=>t.state==='standing').map(t=>t.id)),trees=L.trees.filter(t=>standing.has(t.id)&&!(s.phase==='party'&&insideFence(L,t)&&(audienceArea(L,t,1.35)||Math.hypot(t.x-showStage.x,t.z-showStage.z)<4.0))),west=isBuilt(s,'west'),east=isBuilt(s,'east'),north=isBuilt(s,'north'),gate=isBuilt(s,'gate'),bridge=isBuilt(s,'bridge'),stage=isBuilt(s,'stage');
 // Broad phase only: put every circular obstruction into every spatial
 // bucket intersecting its expanded bounding box. The original exact
 // hypot/radius test still decides collision, including at the boundary.
 const C=4,W=Math.floor((b.maxX-b.minX)/C)+1,H=Math.floor((b.maxZ-b.minZ)/C)+1,buckets=Array.from({length:W*H},()=>[]);
 function insert(o,rad){const x0=Math.max(0,Math.floor((o.x-rad-b.minX)/C)),x1=Math.min(W-1,Math.floor((o.x+rad-b.minX)/C)),z0=Math.max(0,Math.floor((o.z-rad-b.minZ)/C)),z1=Math.min(H-1,Math.floor((o.z+rad-b.minZ)/C));for(let j=z0;j<=z1;j++)for(let i=x0;i<=x1;i++)buckets[j*W+i].push({x:o.x,z:o.z,rad})}
 for(const o of L.obstacles)insert(o,o.r+r);for(const t of trees)insert(t,.47+r);
 return (x,z)=>{if(x<b.minX+r||x>b.maxX-r||z<b.minZ+r||z>b.maxZ-r)return true;if(R&&z>R.minZ-r*.4&&z<R.maxZ+r*.4&&(!bridge||Math.abs(x-R.x)>(R.w/2-r)))return true;
 const bucket=buckets[Math.floor((z-b.minZ)/C)*W+Math.floor((x-b.minX)/C)];if(bucket)for(const o of bucket)if(Math.hypot(o.x-x,o.z-z)<o.rad)return true;
 if(west&&Math.abs(x-f.minX)<.53&&z>f.minZ-.4&&z<f.maxZ+.4)return true;if(east&&Math.abs(x-f.maxX)<.53&&z>f.minZ-.4&&z<f.maxZ+.4)return true;if(north&&Math.abs(z-f.minZ)<.53&&x>f.minX-.4&&x<f.maxX+.4)return true;if(gate&&Math.abs(z-f.maxZ)<.53&&x>f.minX-.4&&x<f.maxX+.4&&Math.abs(x-L.gate.x)>1.30)return true;if(stage&&(s.phase==='party'?(Math.abs(x-showStage.x)<2.65&&Math.abs(z-showStage.z)<1.6):((Math.abs(x-showStage.x)<2.65+r&&Math.abs(z-showStage.z)<1.9+r)||(Math.abs(x-showStage.x)<1.125+r&&z>showStage.z+1.73-r&&z<showStage.z+2.49+r))))return true;return false}
}
// All rangers at one completed party share the same collision topology.
// Reuse only exact per-cell and directed edge results, not paths or sources.
// The fingerprint protects even restored/mutated states; mutable construction
// gets a fresh grid, while the actual BFS and tie-break order are unchanged.
const partyGrids=new WeakMap();
function navigationGrid(s,L){
 const stable=s.phase==='party'&&s.done===true||fenceClosed(s),key=stable?s.phase+';'+s.trees.map(t=>t.id+':'+t.state).join('|')+';'+s.sites.map(v=>v.id+':'+v.built).join('|'):'';
 const old=stable?partyGrids.get(s):null;if(old&&old.L===L&&old.key===key)return old.grid;
 const blocked=obstacles(s,L),b=L.bounds,C=.50,W=Math.floor((b.maxX-b.minX)/C)+1,H=Math.floor((b.maxZ-b.minZ)/C)+1,N=W*H;
 const coord=k=>P(b.minX+k%W*C,b.minZ+Math.floor(k/W)*C),cell=p=>Math.round((p.z-b.minZ)/C)*W+Math.round((p.x-b.minX)/C);
 const open=new Int8Array(N),edges=new Int8Array(N*4);
 const free=k=>{if(k<0||k>=N)return false;if(!open[k]){let p=coord(k);open[k]=blocked(p.x,p.z)?-1:1}return open[k]===1};
 const clear=(a,b)=>{let n=Math.max(1,Math.ceil(dist(a,b)/.12));for(let i=1;i<=n;i++){let f=i/n;if(blocked(a.x+(b.x-a.x)*f,a.z+(b.z-a.z)*f))return false}return true};
 const edge=(k,dir,n)=>{const index=k*4+dir;if(!edges[index])edges[index]=clear(coord(k),coord(n))?1:-1;return edges[index]===1};
 const grid={blocked,b,C,W,H,N,coord,cell,free,clear,edge};if(stable)partyGrids.set(s,{L,key,grid});return grid
}
function candidates(base){let out=[base];for(let r of [.35,.7,1.05,1.4,1.75])for(let i=0;i<12;i++)out.push(P(base.x+r*Math.cos(i*Math.PI/6),base.z+r*Math.sin(i*Math.PI/6)));return out}
export function guardRoute(s,L,from,base,allowed=()=>true){
 const {blocked,W,H,N,coord,cell,free,clear,edge}=navigationGrid(s,L),prev=new Int32Array(N);prev.fill(-2);
 // Existing legacy patrols may stand inside a tree. Step out of the overlap
 // to the nearest free cell, never across a fence or stage.
 let source=-1,start=cell(from),best=Infinity,wasBlocked=blocked(from.x,from.z);
 for(let dz=-3;dz<=3;dz++)for(let dx=-3;dx<=3;dx++){let k=start+dx+dz*W;if(!free(k))continue;let p=coord(k),d=dist(from,p);if(d<best&&(wasBlocked?d<=1.5:clear(from,p))){best=d;source=k}}
 if(source<0)return {points:[from],goal:from,ok:false};
 const queue=new Int32Array(N);let head=0,tail=0;queue[tail++]=source;prev[source]=-1;
 // Four-connected flood fill, with segment checks (sub-cell thin fences).
 while(head<tail){let k=queue[head++],x=k%W,y=Math.floor(k/W);for(let dir=0;dir<4;dir++){const n=dir===0?(x>0?k-1:-1):dir===1?(x<W-1?k+1:-1):dir===2?(y>0?k-W:-1):(y<H-1?k+W:-1);if(n>=0&&prev[n]===-2&&free(n)&&edge(k,dir,n)){prev[n]=k;queue[tail++]=n}}}

 for(const goal of candidates(base)){if(!allowed(goal)||blocked(goal.x,goal.z))continue;let k0=cell(goal),finish=-1,near=Infinity;for(let dz=-2;dz<=2;dz++)for(let dx=-2;dx<=2;dx++){let k=k0+dx+dz*W;if(k<0||k>=N||prev[k]===-2)continue;let q=coord(k),d=dist(q,goal);if(d<near&&clear(q,goal)){near=d;finish=k}}if(finish<0)continue;
  let raw=[goal];for(let k=finish;k!==-1;k=prev[k])raw.push(coord(k));raw.reverse();let simple=[from];if(wasBlocked&&dist(from,raw[0])>.01)simple.push(raw.shift());let at=simple.at(-1),i=0;
  while(i<raw.length){let j=raw.length-1;while(j>i&&!clear(at,raw[j]))j--;if(!clear(at,raw[j]))break;if(dist(at,raw[j])>.001)simple.push(raw[j]);at=raw[j];i=j+1}
  if(dist(at,goal)<.001)return {points:simple,goal,ok:true}
 }
 return {points:[from],goal:from,ok:false}
}
export function exitRoute(s,L,from,rank=0,occupied=[]){const allowed=p=>!insideFence(L,p)&&p.z>L.fence.maxZ+.9&&Math.abs(p.x-L.gate.x)>1.8&&occupied.every(q=>dist(p,q)>=2.15);const clearPatrol=p=>L.patrols.filter(g=>!patrolInside(L,g)).every(g=>g.points.every((a,i)=>{const b=g.points[(i+1)%g.points.length],dx=b.x-a.x,dz=b.z-a.z,t=clamp(((p.x-a.x)*dx+(p.z-a.z)*dz)/(dx*dx+dz*dz||1),0,1);return Math.hypot(p.x-a.x-t*dx,p.z-a.z-t*dz)>=1.8}));let r=guardRoute(s,L,from,guardExitGoal(L,rank),p=>allowed(p)&&clearPatrol(p));if(!r.ok)r=guardRoute(s,L,from,guardExitGoal(L,rank+2),p=>allowed(p)&&clearPatrol(p));if(!r.ok)r=guardRoute(s,L,from,guardExitGoal(L,rank),allowed);if(!r.ok)r=guardRoute(s,L,from,guardExitGoal(L,rank+2),allowed);return r}
export function partyRoute(s,L,from,i,occupied=[]){const base=guardDanceGoal(L,i),layout=danceLayout(L),crowd=layout.guests,a=layout.floor;return guardRoute(s,L,from,base,p=>dist(p,base)<.01&&p.x>=a.minX+.78&&p.x<=a.maxX-.78&&p.z>=a.minZ+.78&&p.z<=a.maxZ-.78&&crowd.every(q=>dist(p,q)>1.58)&&layout.rangers.every((q,j)=>j===i||dist(p,q)>1.58)&&occupied.every(q=>dist(p,q)>1.58))}
export function routePose(route,distance,facing=0){const ps=route.points;let d=Math.max(0,distance);for(let i=1;i<ps.length;i++){const a=ps[i-1],b=ps[i],len=dist(a,b);if(len<.0001)continue;facing=Math.atan2(b.x-a.x,b.z-a.z);if(d<len)return {x:a.x+(b.x-a.x)*d/len,z:a.z+(b.z-a.z)*d/len,facing,moving:true};d-=len}return {...ps.at(-1),facing,moving:false}}
export function outsidePose(s,L,p){return fenceClosed(s)&&patrolInside(L,p)?{...guardExitGoal(L,guardExitRank(L,p)),facing:Math.PI,moving:false}: {...patrolPosition(p,s.time),moving:true}}
const tau=Math.PI*2;
export function workerMotion(w,q,t,cue,party,i){
 let m=w.motion;if(!m)m=w.motion={last:t,phase:i*.79,blend:0};let dt=clamp(t-m.last,0,.1);m.last=t;let dancing=party&&!q.moving&&cue?.dancing!==false,drive=dancing?1:0;m.blend+= (drive-m.blend)*Math.min(1,dt*6);let energy=clamp(Number(cue?.energy)||0,0,1),bpm=clamp(Number(cue?.bpm)||128,60,200)*clamp(Number(cue?.rate)||1,.72,1.28);let hz=dancing||m.blend>.01?bpm/60*(i%3===0?.5:1):q.moving?1.6:0;m.phase=(m.phase+dt*tau*hz)%tau;m.accent=((m.accent||0)+dt*tau*hz*.5)%tau;
 let p=m.phase,a=Math.sin(p),b=Math.cos(p),u=m.blend,walk=q.moving?1-u:0,e=.62+.38*energy,side=i%3===0?1:i%3===1?-1:.6;
 w.hip.position.y=w.knees?.length ? .84 : .74+.035*walk*Math.abs(a);
 w.hip.rotation.z=u*.075*a;w.hip.rotation.y=u*.09*b;
 if(w.sp){w.sp.rotation.x=u*.08*b;w.sp.rotation.y=u*.12*a}if(w.head){w.head.rotation.z=-u*.075*a;w.head.rotation.y=u*.13*b}
 w.arms.forEach((o,j)=>{let s=j?1:-1;let swing=i%3===1?-.7-.24*b*s:i%3===2?-.38-.30*Math.sin(p+s*.6):-.20-.43*b*s;o.rotation.x=walk*a*-s*.45+u*e*swing;o.rotation.z=u*e*s*(.30+side*.20*a);o.rotation.y=u*.10*s*b});
 w.legs.forEach((o,j)=>{let s=j?1:-1;o.rotation.x=walk*a*s*.48+u*.155*Math.max(0,s*a);o.rotation.z=u*.045*s*b;if(w.knees?.[j])w.knees[j].rotation.x=walk*.38*Math.max(0,-s*a)+u*.14*Math.max(0,s*a)});
 if(w.elbows)w.elbows.forEach((o,j)=>{o.rotation.x=-.18-u*(.35+.24*Math.cos(p+j*.9));o.rotation.z=0});
 if(w.knees){let sole=Infinity;for(let j=0;j<w.legs.length;j++){let x=w.legs[j].rotation.x,z=w.legs[j].rotation.z,k=w.knees[j].rotation.x;sole=Math.min(sole,-.095-.31*Math.cos(x)*Math.cos(z)-.422*Math.cos(x+k)*Math.cos(z))}w.hip.position.y=-sole+.008}
 // Human dancers also raise their hands, with their own gestures.
 if(!q.moving&&party){let liftEase=.5+.5*Math.sin(m.accent+i*.67);w.arms.forEach((o,j)=>{const s=j?1:-1;o.rotation.z+=u*s*1.75*liftEase*liftEase;o.rotation.x-=u*.18*Math.sin(p+s*.6)})}
 // Rangers waiting at the party also shift their weight asynchronously,
 // occasionally glance at a wrist or scratch their helmet; no walking.
 const idle=party&&!q.moving?1-u:0;
 w.hip.position.x=0;if(w.sp)w.sp.rotation.z=0;
 if(idle>0){const quiet=idleAction(t,i+103,!!cue?.reduced),g=quiet.gesture*idle,dx=quiet.shift*idle,ang=-Math.asin(dx/.732);w.hip.position.x=dx;w.hip.position.y-=.732*(1-Math.cos(ang));w.legs.forEach(o=>o.rotation.z+=ang);if(w.sp){w.sp.rotation.z=quiet.sway*idle;w.sp.rotation.x+=quiet.breath*idle}
 if(w.head){w.head.rotation.y+=quiet.look*idle;if(quiet.kind==='look'){w.head.rotation.y+=quiet.side*.23*g;w.head.rotation.z+=quiet.side*.035*g}if(quiet.kind==='wrist'||quiet.kind==='brush')w.head.rotation.x=.14*g;else w.head.rotation.x*=1-idle}
 const j=quiet.side>0?1:0,arm=w.arms[j],elbow=w.elbows?.[j];if(quiet.kind==='scratch'){arm.rotation.x-=1.55*g;arm.rotation.z-=quiet.side*.08*g;if(elbow){elbow.rotation.x-=1.0*g-.08*quiet.detail*idle;elbow.rotation.z=-quiet.side*.17*g}}else if(quiet.kind==='wrist'){arm.rotation.x-=.62*g;if(elbow)elbow.rotation.x-=.95*g}else if(quiet.kind==='brush'){arm.rotation.x+=.16*g;if(elbow)elbow.rotation.x-=.20*g}
 }else if(w.head)w.head.rotation.x=0;

}
