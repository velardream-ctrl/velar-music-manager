import {blocked,configOf,dist,built,harvestTarget,siteAvailable} from './game.mjs?v=adaptive-orbit-1';
const CELL=.45,EPS=.09;
const P=(x,z)=>({x,z});
// Check the actual collision rules, including the axis-separated physics step.
export function clearLine(s,a,b){const len=dist(a,b),n=Math.max(1,Math.ceil(len/.12));let p=a;for(let i=1;i<=n;i++){const q=P(a.x+(b.x-a.x)*i/n,a.z+(b.z-a.z)*i/n);if(blocked(s,q.x,p.z)||blocked(s,q.x,q.z))return false;p=q}return true}
const same=(a,b)=>a.x===b.x&&a.z===b.z;
function usable(s,t){return t.kind==='tree'?s.trees.some(v=>v.id===t.id&&v.state==='standing'):t.kind==='site'?siteAvailable(s,t):true}
function goals(s,t){if(!usable(s,t))return [];if(t.kind==='ground'||t.kind==='site')return blocked(s,t.x,t.z)?[]:[P(t.x,t.z)];
 const a=[];for(let k=0;k<16;k++){const theta=k*Math.PI/8,p=P(t.x+1.35*Math.cos(theta),t.z+1.35*Math.sin(theta));if(!blocked(s,p.x,p.z)&&harvestTarget({...s,player:p})?.id===t.id)a.push(p)}return a}
function heapPush(h,v){h.push(v);for(let i=h.length-1;i>0;){let p=(i-1)>>1;if(h[p].f<=h[i].f)break;[h[p],h[i]]=[h[i],h[p]];i=p}}
function heapPop(h){const r=h[0],last=h.pop();if(h.length){h[0]=last;for(let i=0;;){let j=i*2+1;if(j>=h.length)break;if(j+1<h.length&&h[j+1].f<h[j].f)j++;if(h[i].f<=h[j].f)break;[h[i],h[j]]=[h[j],h[i]];i=j}}return r}
export function planRoute(s,target){const start=P(s.player.x,s.player.z),ends=goals(s,target);if(!ends.length)return null;const river=configOf(s).river;if(river&&built(s,'bridge')<configOf(s).sites.find(v=>v.id==='bridge').cost&&ends.every(e=>(start.z>river.maxZ&&e.z<river.minZ)||(start.z<river.minZ&&e.z>river.maxZ)))return null;
 if(ends.some(e=>clearLine(s,start,e))){let g=ends.filter(e=>clearLine(s,start,e)).sort((a,b)=>dist(start,a)-dist(start,b))[0];return {target,goal:g,points:[g]}}
 const b=configOf(s).bounds,w=Math.ceil((b.maxX-b.minX)/CELL),h=Math.ceil((b.maxZ-b.minZ)/CELL),nodes=new Map(),open=[],valid=new Map();
 function node(i,j){return P(b.minX+i*CELL,b.minZ+j*CELL)}
 function free(i,j){if(i<0||j<0||i>w||j>h)return false;const k=j*(w+1)+i;if(!valid.has(k)){const p=node(i,j);valid.set(k,!blocked(s,p.x,p.z))}return valid.get(k)}
 function add(i,j,g,from){const k=j*(w+1)+i,p=node(i,j);if(nodes.has(k)&&nodes.get(k).g<=g)return;const n={i,j,p,g,f:g+Math.min(...ends.map(e=>dist(p,e))),from,k};nodes.set(k,n);heapPush(open,n)}
 let ix=Math.round((start.x-b.minX)/CELL),iz=Math.round((start.z-b.minZ)/CELL);
 for(let j=iz-2;j<=iz+2;j++)for(let i=ix-2;i<=ix+2;i++)if(free(i,j)&&clearLine(s,start,node(i,j)))add(i,j,dist(start,node(i,j)),null);
 let result=null,finish=null;
 while(open.length){const n=heapPop(open);if(nodes.get(n.k)!==n)continue;const nearby=ends.filter(e=>dist(n.p,e)<CELL*2.7&&clearLine(s,n.p,e));if(nearby.length){result=n;finish=nearby.sort((a,b)=>dist(a,n.p)-dist(b,n.p))[0];break}
  for(let dz=-1;dz<=1;dz++)for(let dx=-1;dx<=1;dx++){if(!dx&&!dz)continue;const i=n.i+dx,j=n.j+dz;if(!free(i,j)||dx&&dz&&(!free(n.i+dx,n.j)||!free(n.i,n.j+dz)))continue;const p=node(i,j);if(clearLine(s,n.p,p))add(i,j,n.g+dist(n.p,p),n)}
 }
 if(!result)return null;const raw=[finish];for(let n=result;n;n=n.from)raw.push(n.p);raw.reverse();let at=start,points=[];while(raw.length){let k=raw.length-1;while(k>0&&!clearLine(s,at,raw[k]))k--;const p=raw[k];if(!clearLine(s,at,p))return null;if(!same(at,p))points.push(p);at=p;raw.splice(0,k+1)}return {target,goal:finish,points};
}
export function routeInput(s,route,dt,run=false){if(!usable(s,route.target))return {route:null};while(route.points.length&&dist(s.player,route.points[0])<EPS)route.points.shift();if(!route.points.length)return {route:null};let p=route.points[0];const ahead=Math.min(1,.6/Math.max(.001,dist(s.player,p)));if(!clearLine(s,s.player,P(s.player.x+(p.x-s.player.x)*ahead,s.player.z+(p.z-s.player.z)*ahead))){route=planRoute(s,route.target);if(!route||!route.points.length)return {route:null};p=route.points[0]}
 let d=dist(s.player,p),speed=(run?5.3:4.2)*(s.stock>0?Math.max(.79,1-s.stock*.009):1),mag=dt>0?Math.min(1,d/(speed*dt)):0;return {route,input:{x:(p.x-s.player.x)/d*mag,z:(p.z-s.player.z)/d*mag,run,autoHarvest:false}}
}
