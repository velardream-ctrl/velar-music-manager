/* Deterministic forest-building game simulation. */
export const VERSION=3;
export const MAX_LIVES=3;
// Old v2/v3 saves had only a catch counter. Their current level receives three fresh lives.
export function livesOf(s){return Number.isInteger(s?.lives)&&s.lives>=0&&s.lives<=MAX_LIVES?s.lives:MAX_LIVES}
export function lifeDepleted(s){return !!s&&!s.done&&livesOf(s)===0}
const legacy={
 id:'forest-rave', title:'Лесная дискотека', bounds:{minX:-18,maxX:18,minZ:-13,maxZ:13},
 start:{x:1.5,z:2},stage:{x:1.5,z:-3.8},gate:{x:1.5,z:6},fence:{minX:-6,maxX:9,minZ:-7,maxZ:6},
 trees:[
 {id:'t1',x:-3.2,z:2.4,yield:4},{id:'t2',x:-4.3,z:-2.3,yield:4},{id:'t3',x:6.3,z:2.2,yield:4},
 {id:'t4',x:-11,z:5.7,yield:4},{id:'t5',x:-12.5,z:-4.6,yield:4},{id:'t6',x:-.2,z:-10.3,yield:4},
 {id:'t7',x:13.6,z:-5.2,yield:4},{id:'t8',x:13.3,z:7.6,yield:4}],
 sites:[
 {id:'west',x:-4.6,z:.1,cost:4,label:'Западная ограда',phase:'fence'},
 {id:'north',x:1.5,z:-5.6,cost:4,label:'Северная ограда',phase:'fence'},
 {id:'east',x:7.6,z:.1,cost:4,label:'Восточная ограда',phase:'fence'},
 {id:'gate',x:1.5,z:4.7,cost:3,label:'Ворота и южная ограда',phase:'fence'},
 {id:'stage',x:1.5,z:-.5,cost:6,label:'Сцена',phase:'stage'},
 {id:'speakers',x:-2.4,z:-2.4,cost:4,label:'Колонки',phase:'stage'},
 {id:'dj',x:5.4,z:-2.4,cost:4,label:'DJ-пульт и свет',phase:'stage'}],
 obstacles:[{x:-15.3,z:-9.8,r:.8},{x:-16,z:9.6,r:1},{x:15.9,z:10,r:.8},{x:16.5,z:-9.6,r:.8},{x:6.7,z:10.1,r:.65}],
 patrols:[
 {id:'h1',points:[{x:-14,z:-8.5},{x:-14,z:9.5},{x:-8,z:9.5},{x:-8,z:-8.5}],speed:1.85,offset:8},
 {id:'h2',points:[{x:10.6,z:-9.4},{x:15.1,z:-9.4},{x:15.1,z:9.5},{x:10.6,z:9.5}],speed:1.65,offset:12}]
};
const LEGACY_TREE_IDS=legacy.trees.map(t=>t.id);
const clamp=(v,min,max)=>Math.max(min,Math.min(max,v));
export const dist=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
const point=(x,z)=>({x,z});
const site=(id,x,z,cost,label,phase)=>({id,x,z,cost,label,phase});
const patrol=(id,points,speed,offset,radius=1.0,variant=0)=>({id,points:points.map(p=>point(...p)),speed,offset,radius,variant});
// A deliberately sparse set of central lanes and denser woods around them;
// all marked trees are usable resources, not just decoration.
function addForest(c,target,seed=1){
 const ans=[...c.trees],b=c.bounds,f=c.fence,r=c.river;
 const candidates=[];
 for(let z=b.minZ+2;z<b.maxZ-1.6;z+=3.35)for(let x=b.minX+2;x<b.maxX-1.6;x+=3.35){
  let j=(Math.sin(x*12.98+z*78.23+seed)*10000)%1,k=(Math.cos(x*39.4-z*13.9+seed)*10000)%1;
  let p=point(x+j*.6,z+k*.6);
  if(r&&p.z>=r.minZ-1.25&&p.z<=r.maxZ+1.25)continue;
  if(dist(p,c.start)<2.7||dist(p,c.stage)<4||dist(p,c.gate)<2.2||c.sites.some(q=>dist(p,q)<2.05)||c.obstacles.some(q=>dist(p,q)<q.r+1.3))continue;
  if((Math.abs(p.x-f.minX)<1.25||Math.abs(p.x-f.maxX)<1.25)&&p.z>f.minZ-1&&p.z<f.maxZ+1)continue;
  if((Math.abs(p.z-f.minZ)<1.25||Math.abs(p.z-f.maxZ)<1.25)&&p.x>f.minX-1&&p.x<f.maxX+1)continue;
  candidates.push({p,key:Math.sin(x*14.77+z*66.9+seed*3.1)});
 }
 candidates.sort((a,b)=>a.key-b.key);
 for(const {p} of candidates){if(ans.length>=target)break;if(ans.some(q=>dist(p,q)<2.45))continue;ans.push({id:'tree-'+(ans.length+1),x:+p.x.toFixed(2),z:+p.z.toFixed(2),yield:4})}
 return ans
}
const riverLevel={
 id:'river-rave',title:'Дискотека за рекой',bounds:{minX:-26,maxX:26,minZ:-19,maxZ:19},
 start:point(1.5,12),stage:point(1.5,-11),gate:point(1.5,-4.8),fence:{minX:-8,maxX:11,minZ:-15.8,maxZ:-4.8},
 river:{minZ:-3.8,maxZ:2.5,x:1.5,w:3.4},
 trees:[{id:'t1',x:-3,z:11,yield:4},{id:'t2',x:7,z:11,yield:4},{id:'t3',x:-4,z:5.5,yield:4},{id:'t4',x:7.8,z:5.9,yield:4},{id:'t5',x:-5,z:-8.5,yield:4},{id:'t6',x:8.5,z:-8.5,yield:4}],
 sites:[site('bridge',1.5,3.8,12,'Переправа через реку','bridge'),site('west',-6.5,-10,6,'Западная ограда','fence'),site('north',1.5,-14.3,6,'Северная ограда','fence'),site('east',9.5,-10,6,'Восточная ограда','fence'),site('gate',1.5,-6.1,5,'Ворота и южная ограда','fence'),site('stage',1.5,-8.2,10,'Большая сцена','stage'),site('speakers',-3.1,-9.6,6,'Колонки','stage'),site('dj',6.1,-9.6,6,'DJ-пульт и свет','stage')],
 obstacles:[{x:-18,z:9,r:1.15},{x:20,z:15,r:1.3},{x:-18,z:-12,r:1.05},{x:17,z:-15,r:1.2}],
 patrols:[patrol('r1',[[-21,4.7],[-21,16],[-8,16],[-8,4.7]],2.2,3,1.1,0),patrol('r2',[[10,4.7],[22,4.7],[22,16],[10,16]],2.5,10,1.05,1),patrol('r3',[[-21,-6],[-21,-17],[-12,-17],[-12,-6]],2.2,18,1.12,2),patrol('r4',[[14,-6],[22,-6],[22,-17],[14,-17]],2.45,7,1.05,1)]
};
const festival={
 id:'festival-rave',title:'Большой лесной фестиваль',bounds:{minX:-30,maxX:30,minZ:-22,maxZ:22},
 start:point(1.5,3),stage:point(1.5,-5.5),gate:point(1.5,8),fence:{minX:-11,maxX:14,minZ:-11,maxZ:8},
 trees:[{id:'t1',x:-5,z:3.5,yield:4},{id:'t2',x:8,z:3,yield:4},{id:'t3',x:-7,z:-3.4,yield:4},{id:'t4',x:10,z:-3.4,yield:4},{id:'t5',x:-17,z:9,yield:4},{id:'t6',x:20,z:9,yield:4}],
 sites:[site('west',-9.5,-1,9,'Западная ограда','fence'),site('north',1.5,-9.5,9,'Северная ограда','fence'),site('east',12.5,-1,9,'Восточная ограда','fence'),site('gate',1.5,6.6,7,'Большие ворота','fence'),site('stage',1.5,-2.2,16,'Фестивальная сцена','stage'),site('speakers',-5.0,-5,12,'Мощные колонки','stage'),site('dj',8.0,-5,12,'DJ-пульт и свет','stage')],
 obstacles:[{x:-20,z:-15,r:1.3},{x:-20,z:15,r:1.1},{x:20,z:-15,r:1.25},{x:25,z:15,r:1.2},{x:8,z:17,r:1.0},{x:-8,z:-18,r:1.25}],
 patrols:[patrol('f1',[[-27,-17],[-27,17],[-16,17],[-16,-17]],2.8,3,1.2,0),patrol('f2',[[17,-17],[17,17],[27,17],[27,-17]],2.8,14,1.2,1),patrol('f3',[[-21,-17],[21,-17],[21,-13],[-21,-13]],2.65,7,1.08,2),patrol('f4',[[-20,12],[22,12],[22,19],[-20,19]],2.8,11,1.17,1),patrol('f5',[[-8,-7],[-8,4],[10,4],[10,-7]],2.2,17,.92,2),patrol('f6',[[18,-15],[27,-15],[27,10],[18,10]],3.1,10,1.05,0)]
};
const first={...legacy,patrols:legacy.patrols.map((p,i)=>({...p,radius:.92,variant:i}))};
// Seven new campaigns. The original three maps above remain byte-for-byte unchanged.
// On newer maps the patrol lanes and dance floor are deliberately excluded from
// forest generation. Mountains use the same circular physical obstacle as rocks.
function terrain(x,z,r,kind,height){return {x,z,r,kind,height}}
const dseg=(p,a,b)=>{let x=b.x-a.x,z=b.z-a.z,t=clamp(((p.x-a.x)*x+(p.z-a.z)*z)/(x*x+z*z||1),0,1);return Math.hypot(p.x-a.x-x*t,p.z-a.z-z*t)};
function patrolClear(c,pts,inside=false){
 const f=c.fence,r=c.river,b=c.bounds,pad=1.2;
 for(let i=0;i<pts.length;i++){const a=pts[i],e=pts[(i+1)%pts.length],n=Math.ceil(dist(a,e)/.45);for(let j=0;j<=n;j++){let p=point(a.x+(e.x-a.x)*j/n,a.z+(e.z-a.z)*j/n);
  if(p.x<b.minX+1.5||p.x>b.maxX-1.5||p.z<b.minZ+1.5||p.z>b.maxZ-1.5)return false;
  if(r&&p.z>=r.minZ-pad&&p.z<=r.maxZ+pad)return false;
  if(c.obstacles.some(o=>dist(o,p)<o.r+pad))return false;
  if(c.sites.some(s=>dist(s,p)<2.2)||dist(c.start,p)<2.5||dist(c.gate,p)<2.5)return false;
  let interior=p.x>=f.minX-pad&&p.x<=f.maxX+pad&&p.z>=f.minZ-pad&&p.z<=f.maxZ+pad;
  if(!inside&&interior)return false;
  if(inside&&(!interior||p.x<f.minX+1.5||p.x>f.maxX-1.5||p.z<f.minZ+1.5||p.z>f.maxZ-1.5))return false;
 }}return true
}
function advancedPatrols(c,n,seed,inner){
 let b=c.bounds,f=c.fence,loops=[];
 // Small varied loops, dispersed over both river banks and flanks, rather than
 // one giant ring that cuts through peaks or water. All loop segments tested.
 for(let z=b.minZ+5;z<=b.maxZ-5;z+=4.2)for(let x=b.minX+5;x<=b.maxX-5;x+=4.5){
  const wx=2.2+((Math.abs(Math.floor(x+seed))%3)*.65),wz=2.3+((Math.abs(Math.floor(z+seed))%3)*.85);
  const pts=[point(x-wx,z-wz),point(x-wx,z+wz),point(x+wx,z+wz),point(x+wx,z-wz)];
  if(patrolClear(c,pts))loops.push({x,z,pts,key:Math.sin(x*31.7+z*13.9+seed*3.1)})
 }
 // Add broad flanking patrol routes where terrain permits; select from the same
 // safe pool, favoring spatial separation among all selected patrol centres.
 loops.sort((a,b)=>a.key-b.key);let chosen=[];
 while(chosen.length<n-inner&&loops.length){let k=0,best=-Infinity;for(let i=0;i<loops.length;i++){let p=loops[i],score=chosen.length?Math.min(...chosen.map(q=>dist(p,q)))+.08*p.key:p.key;if(score>best){best=score;k=i}}chosen.push(loops.splice(k,1)[0])}
 for(let i=0;i<inner;i++){let x=i===0?f.minX+5.0:f.maxX-5.0,z=f.maxZ-5.0,pts=[point(x-1.35,z-1.9),point(x-1.35,z+1.9),point(x+1.35,z+1.9),point(x+1.35,z-1.9)];if(patrolClear(c,pts,true))chosen.push({x,z,pts})}
 if(chosen.length!==n)throw Error('Insufficient patrol lanes on '+c.id+': '+chosen.length+'/'+n);
 return chosen.map((p,i)=>patrol(c.id+'-g'+(i+1),p.pts.map(q=>[q.x,q.z]),+(Math.min(3.35,2.25+seed*.075+(i%3)*.16)).toFixed(2),i*3.4+seed,+(Math.min(1.14,.91+seed*.013+(i%2)*.07)).toFixed(2),i%3))
}
function advancedForest(c,target,seed){
 const b=c.bounds,f=c.fence,r=c.river,d=c.danceArea,ans=[],candidates=[];
 for(let z=b.minZ+2;z<b.maxZ-1.6;z+=3.05)for(let x=b.minX+2;x<b.maxX-1.6;x+=3.05){
  let j=(Math.sin(x*12.98+z*78.23+seed)*10000)%1,k=(Math.cos(x*39.4-z*13.9+seed)*10000)%1,p=point(x+j*.57,z+k*.57);
  if(r&&(p.z>=r.minZ-1.25&&p.z<=r.maxZ+1.25||Math.abs(p.x-r.x)<2.2&&p.z>r.minZ-3.3&&p.z<r.maxZ+4.2))continue;
  if(p.x>=d.minX-1.6&&p.x<=d.maxX+1.6&&p.z>=d.minZ-1.6&&p.z<=d.maxZ+1.6)continue;
  if(Math.abs(p.x-c.gate.x)<2.2&&p.z>=f.maxZ-3.6&&p.z<=f.maxZ+2.8)continue;
  if(dist(p,c.start)<2.7||dist(p,c.stage)<4||dist(p,c.gate)<2.2||c.sites.some(q=>dist(p,q)<2.1)||c.obstacles.some(q=>dist(p,q)<q.r+1.3))continue;
  if((Math.abs(p.x-f.minX)<1.25||Math.abs(p.x-f.maxX)<1.25)&&p.z>f.minZ-1&&p.z<f.maxZ+1)continue;
  if((Math.abs(p.z-f.minZ)<1.25||Math.abs(p.z-f.maxZ)<1.25)&&p.x>f.minX-1&&p.x<f.maxX+1)continue;
  if(c.patrols.some(g=>g.points.some((a,i)=>dseg(p,a,g.points[(i+1)%g.points.length])<1.45)))continue;
  candidates.push({p,key:Math.sin(x*14.77+z*66.9+seed*3.1)})
 }
 // Seed scatter deterministic. A river map reserves 2x bridge wood on the
 // accessible start bank before filling both banks with the rest of the trees.
 candidates.sort((a,b)=>a.key-b.key);
 function take(test,limit){for(const {p} of candidates){if(ans.length>=limit)break;if(!test(p)||ans.some(q=>dist(p,q)<2.45))continue;ans.push({id:'tree-'+(ans.length+1),x:+p.x.toFixed(2),z:+p.z.toFixed(2),yield:4})}}
 if(r)take(p=>p.z>r.maxZ,Math.ceil(c.sites[0].cost/4)*2+3);
 take(()=>true,target);
 if(ans.length!==target)throw Error('Insufficient forest on '+c.id+': '+ans.length+'/'+target);
 return ans
}
function advancedLevel(spec){
 const [minX,maxX,minZ,maxZ]=spec.bounds,[fx0,fx1,fz0,fz1]=spec.fence,mid=(fx0+fx1)/2,stage=point(mid,fz0+5),gate=point(mid,fz1);
 let c={id:spec.id,title:spec.title,bounds:{minX,maxX,minZ,maxZ},fence:{minX:fx0,maxX:fx1,minZ:fz0,maxZ:fz1},start:point(...spec.start),stage,gate,crowd:spec.crowd,danceArea:{minX:fx0+2.5,maxX:fx1-2.5,minZ:stage.z+3,maxZ:fz1-2.2},
  obstacles:spec.obstacles.map(o=>terrain(...o)),trees:[],sites:[],patrols:[]};
 if(spec.river){const [lo,hi,x,w,cost]=spec.river;c.river={minZ:lo,maxZ:hi,x,w};c.sites.push(site('bridge',x,hi+1.4,cost,'Переправа через реку','bridge'))}
 const [w,n,e,g,s,sp,d]=spec.costs;
 c.sites.push(site('west',fx0+1.5,(fz0+fz1)/2,w,'Западная ограда','fence'),site('north',mid,fz0+1.5,n,'Северная ограда','fence'),site('east',fx1-1.5,(fz0+fz1)/2,e,'Восточная ограда','fence'),site('gate',mid,fz1-1.4,g,'Ворота и южная ограда','fence'),site('stage',mid,stage.z+3.1,s,'Главная сцена','stage'),site('speakers',mid-4.6,stage.z+1.0,sp,'Мощные колонки','stage'),site('dj',mid+4.6,stage.z+1.0,d,'DJ-пульт и свет','stage'));
 c.patrols=advancedPatrols(c,spec.patrols,spec.seed,spec.inner);c.trees=advancedForest(c,spec.trees,spec.seed);return c
}
const advancedSpecs=[
 {id:'pine-ridge',title:'Сосновый хребет',bounds:[-35,35,-27,27],fence:[-13,13,-13,10],start:[1,15],crowd:12,trees:72,patrols:7,inner:1,seed:4,costs:[10,10,10,8,18,14,14],obstacles:[[-24,-6,4.1,'hill',3.3],[23,1,4.5,'mountain',6.9],[-8,-21,3.8,'hill',3.1],[12,20,3.7,'hill',2.8],[-15,18,2.7,'hill',2.2]]},
 {id:'silver-crossing',title:'Серебряная переправа',bounds:[-36,36,-36,27],fence:[-16,10,-30,-7],start:[-6,14],river:[-3,2,-9,3.6,16],crowd:16,trees:76,patrols:8,inner:1,seed:5,costs:[11,11,11,9,20,13,13],obstacles:[[-23,13,4.5,'hill',3.6],[18,13,4.3,'hill',3.1],[-26,-17,4.4,'mountain',7],[22,-23,4,'mountain',6.5],[1,21,2.7,'hill',2.1]]},
 {id:'echo-valley',title:'Долина эха',bounds:[-38,39,-30,29],fence:[-6,21,-15,10],start:[-12,16],crowd:20,trees:80,patrols:9,inner:1,seed:6,costs:[14,14,14,12,24,17,17],obstacles:[[-23,-3,6.6,'mountain',10.3],[-13,21,4.4,'hill',3.4],[31,11,3.5,'hill',3],[-1,-23,3.7,'mountain',6.6],[26,-24,3.3,'hill',2.9],[-31,18,3.2,'hill',2.8]]},
 {id:'granite-river',title:'Гранитная река',bounds:[-40,41,-40,30],fence:[-7,21,-34,-10],start:[14,16],river:[-6,3,15,4,20],crowd:24,trees:84,patrols:10,inner:1,seed:7,costs:[13,13,13,11,22,18,18],obstacles:[[-24,-23,5.4,'mountain',8.5],[32,-23,4.1,'mountain',6.7],[-25,12,4.5,'hill',3.4],[0,17,5.5,'mountain',7.9],[29,19,3.8,'hill',3],[-12,-9,1.9,'hill',2]]},
 {id:'mountain-bowl',title:'Горный амфитеатр',bounds:[-42,42,-32,31],fence:[-23,6,-15,10],start:[-4,17],crowd:28,trees:88,patrols:11,inner:2,seed:8,costs:[16,17,16,13,29,25,25],obstacles:[[21,0,7.2,'mountain',11.0],[28,14,4.4,'hill',3.6],[-10,22,4,'hill',3.1],[-10,-25,4.8,'mountain',7.4],[-34,-2,4.5,'mountain',7.1],[19,-23,3.9,'hill',3.2],[-29,23,3.5,'hill',2.8]]},
 {id:'wide-water',title:'За большой рекой',bounds:[-45,45,-43,32],fence:[-18,12,-37,-12],start:[-12,16],river:[-8,2,-13,4.4,24],crowd:30,trees:92,patrols:12,inner:2,seed:9,costs:[15,16,15,12,28,23,23],obstacles:[[-31,-26,5.8,'mountain',9],[27,-24,6.4,'mountain',9.5],[23,16,6.7,'mountain',9.6],[-30,15,5.2,'hill',4.2],[4,23,3.5,'hill',2.8],[36,-11,3,'hill',2.4],[-37,-11,3.1,'hill',2.7]]},
 {id:'summit-rave',title:'Большой фестиваль на вершине',bounds:[-46,46,-37,37],fence:[-15,15,-18,8],start:[0,20],crowd:32,trees:96,patrols:14,inner:2,seed:10,costs:[19,19,19,15,38,33,33],obstacles:[[-30,-6,6.9,'mountain',11.4],[31,-6,7.1,'mountain',11.8],[-2,-28,5.6,'mountain',9.5],[-19,22,5.1,'hill',4.3],[21,23,5.8,'mountain',8.7],[-37,20,4.3,'hill',3.7],[36,21,3.9,'hill',3.2],[23,-27,3.9,'hill',3.4],[-27,-27,3.8,'hill',3.3]]}
];

export const LEVELS=[first,riverLevel,festival,...advancedSpecs.map(advancedLevel)];
first.trees=addForest(first,26,1);riverLevel.trees=addForest(riverLevel,42,2);festival.trees=addForest(festival,64,3);
// The deck grows with the campaign while its stairs and the DJ area stay familiar.
const stageDesignCache=new WeakMap();
export function stageDesign(L){let result=stageDesignCache.get(L);if(result)return result;const tier=Math.max(1,LEVELS.findIndex(c=>c.id===L.id)+1),half=(5.3+.8*(tier-1))/2;result={tier,half,width:half*2,depth:3.8,wingRear:-1.20,wingFront:1.9,top:.44,truss:3.48+.18*(tier-1),height:4.0+.18*(tier-1),spots:4+2*Math.floor((tier-1)/3),backScreen:tier>=3,sideScreens:tier>=6,backDancers:tier>=9?6:tier>=7?4:tier>=4?2:0};stageDesignCache.set(L,result);return result}
export function stageFootprint(L,x,z,center=L.stage,pad=.39){const d=stageDesign(L),dx=Math.abs(x-center.x),dz=z-center.z;return (dx<2.65+pad&&Math.abs(dz)<1.9+pad)||(dx<d.half+pad&&dz>d.wingRear-pad&&dz<d.wingFront+pad)||(dx<1.125+pad&&dz>1.73-pad&&dz<2.49+pad)}
// Side construction pads must stay outside the wider deck, without changing
// trees, resources, save IDs or the previous target coordinates if already safe.
for(const L of LEVELS){for(const id of ['speakers','dj']){let site=L.sites.find(p=>p.id===id);if(!site||!stageFootprint(L,site.x,site.z,L.stage,.70))continue;const sign=id==='speakers'?-1:1,baseX=site.x;let candidates=[];for(let dz=2.95;dz<=5.4;dz+=.25)for(let k=0;k<11;k++){let dx=k===0?0:Math.ceil(k/2)*.35*(k%2?sign:-sign);candidates.push({x:baseX+dx,z:L.stage.z+dz})}const f=L.fence,valid=p=>p.x>f.minX+1.15&&p.x<f.maxX-1.15&&p.z>f.minZ+1.15&&p.z<f.maxZ-1.15&&!stageFootprint(L,p.x,p.z,L.stage,.72)&&L.trees.every(t=>dist(t,p)>1.30)&&L.obstacles.every(o=>dist(o,p)>o.r+.85)&&L.sites.every(q=>q.id===id||dist(q,p)>1.85);let p=candidates.filter(valid).sort((a,b)=>dist(a,site)-dist(b,site))[0];if(p){site.x=p.x;site.z=p.z}}}

// Stage location is canonical from the first plank to the final rave.
// Apply AFTER the historical map generation and old pad adjustments so
// tree IDs, yields, patrols, stage costs and saved progress remain stable.
for(const L of LEVELS){
 const f=L.fence,b=L.bounds,d=stageDesign(L),oldStage={...L.stage},margin=d.half+.45;
 const finalStage=point(clamp(oldStage.x,f.minX+margin,f.maxX-margin),f.minZ+2.55);
 L.stage=finalStage;
 const delta=point(finalStage.x-oldStage.x,finalStage.z-oldStage.z);
 const stages=L.sites.filter(q=>q.phase==='stage');
 for(const q of stages){q.x+=delta.x;q.z+=delta.z;if(q.id==='stage')q.z=Math.max(q.z,L.stage.z+3.15)}
 const treeInDeck=t=>stageFootprint(L,t.x,t.z,L.stage,1.05);
 const safePad=(q,id)=>q.x>f.minX+1.15&&q.x<f.maxX-1.15&&q.z>f.minZ+1.15&&q.z<f.maxZ-1.15&&!stageFootprint(L,q.x,q.z,L.stage,.72)&&L.trees.every(t=>treeInDeck(t)||dist(t,q)>1.30)&&L.obstacles.every(o=>dist(o,q)>o.r+.85)&&L.sites.every(t=>t.id===id||dist(t,q)>1.85);
 for(const q of stages){
  if(safePad(q,q.id))continue;
  const base={...q};let best=null;
  for(let r=.25;r<=5&&!best;r+=.25)for(let k=0;k<32;k++){
   const a=k*Math.PI/16,u=point(base.x+Math.sin(a)*r,base.z+Math.cos(a)*r);if(safePad(u,q.id)){best=u;break}
  }
  if(!best)throw Error('No safe pad for '+L.id+' '+q.id);
  q.x=best.x;q.z=best.z
 }
 // Move only trees which would intersect the permanent deck. Keep their
 // identity, yield, harvested/standing status and river bank intact.
 const deckTrees=L.trees.filter(treeInDeck);
 const safeTree=(q,t,sameArea)=>{
  if(q.x<b.minX+1.55||q.x>b.maxX-1.55||q.z<b.minZ+1.55||q.z>b.maxZ-1.55||stageFootprint(L,q.x,q.z,L.stage,1.12))return false;
  const inF=v=>v.x>f.minX&&v.x<f.maxX&&v.z>f.minZ&&v.z<f.maxZ;
  if(sameArea&&inF(q)!==inF(t))return false;
  if(L.river&&(q.z>=L.river.minZ-1.20&&q.z<=L.river.maxZ+1.20||(q.z>L.river.maxZ)!==(t.z>L.river.maxZ)))return false;
  if((Math.abs(q.x-f.minX)<1.20||Math.abs(q.x-f.maxX)<1.20)&&q.z>f.minZ-1&&q.z<f.maxZ+1)return false;
  if((Math.abs(q.z-f.minZ)<1.20||Math.abs(q.z-f.maxZ)<1.20)&&q.x>f.minX-1&&q.x<f.maxX+1)return false;
  const a=L.danceArea;if(a&&q.x>=a.minX-.8&&q.x<=a.maxX+.8&&q.z>=a.minZ-.8&&q.z<=a.maxZ+.8)return false;
  if(dist(q,L.start)<2.7||dist(q,L.gate)<2.2||L.sites.some(v=>dist(q,v)<1.8)||L.obstacles.some(v=>dist(q,v)<v.r+1.25)||L.trees.some(v=>v!==t&&dist(q,v)<2.30))return false;
  if(L.patrols.some(g=>g.points.some((a,i)=>dseg(q,a,g.points[(i+1)%g.points.length])<1.35)))return false;
  return true
 };
 for(const t of deckTrees){
  let dest=null;
  for(const preserve of [true,false]){
   for(let r=.4;r<=12&&!dest;r+=.4)for(let j=0;j<48;j++){
    const a=j*Math.PI/24,q=point(+(t.x+Math.sin(a)*r).toFixed(2),+(t.z+Math.cos(a)*r).toFixed(2));if(safeTree(q,t,preserve)){dest=q;break}
   }
   if(dest)break
  }
  if(!dest)throw Error('No safe relocation for '+L.id+' '+t.id);
  t.x=dest.x;t.z=dest.z
 }
}

export const PHASES=['bridge','fence','stage','party'];
export const LABELS={bridge:'Построй переправу',fence:'Построй ограду и ворота',stage:'Построй сцену и пульт',party:'Лесная дискотека!'};
export function createState(config=LEVELS[0]){return {version:VERSION,level:config.id,phase:config.river?'bridge':'fence',done:false,player:{...config.start,facing:Math.atan2(10,16),velocity:0},trees:config.trees.map(t=>({id:t.id,state:'standing'})),sites:config.sites.map(p=>({id:p.id,built:0})),stock:0,action:null,buildTimer:0,harvestTimer:0,flight:null,time:0,catches:0,lives:MAX_LIVES,invulnerable:2,notice:'Остановись рядом с деревом с золотой меткой.'}}
export function configOf(s){return LEVELS.find(l=>l.id===s.level)||LEVELS[0]}
export function nextLevel(s){return s.done?LEVELS[LEVELS.findIndex(c=>c.id===s.level)+1]||null:null}
export function phaseOf(s){const c=configOf(s);return PHASES.slice(0,-1).find(phase=>c.sites.some(t=>t.phase===phase&&!isBuilt(s,t.id)))||'party'}
const patrolGeometry=new WeakMap(),treeIndexes=new WeakMap(),siteIndexes=new WeakMap(),collisionGrids=new WeakMap();
function itemIndex(cache,items){let m=cache.get(items);if(!m){m=new Map(items.map(v=>[v.id,v]));cache.set(items,m)}return m}
function treeRecord(s,id){return itemIndex(treeIndexes,s.trees).get(id)}
function collisionGrid(c){let old=collisionGrids.get(c);if(old)return old;const b=c.bounds,C=4,W=Math.floor((b.maxX-b.minX)/C)+1,H=Math.floor((b.maxZ-b.minZ)/C)+1,buckets=Array.from({length:W*H},()=>[]);function insert(o,rad,tree){let x0=Math.max(0,Math.floor((o.x-rad-b.minX)/C)),x1=Math.min(W-1,Math.floor((o.x+rad-b.minX)/C)),z0=Math.max(0,Math.floor((o.z-rad-b.minZ)/C)),z1=Math.min(H-1,Math.floor((o.z+rad-b.minZ)/C));for(let j=z0;j<=z1;j++)for(let i=x0;i<=x1;i++)buckets[j*W+i].push({o,rad,tree})}for(const o of c.obstacles)insert(o,o.r+.39,false);for(const t of c.trees)insert(t,.47+.39,true);old={C,W,buckets};collisionGrids.set(c,old);return old}
export function patrolPosition(p,time){
 let g=patrolGeometry.get(p);if(!g){let lengths=p.points.map((a,i)=>dist(a,p.points[(i+1)%p.points.length]));g={lengths,total:lengths.reduce((a,b)=>a+b,0)};patrolGeometry.set(p,g)}let {lengths,total}=g,d=((time*p.speed+p.offset)%total+total)%total;
 for(let i=0;i<lengths.length;i++){if(d<=lengths[i]){const a=p.points[i],b=p.points[(i+1)%p.points.length],k=d/lengths[i];return {x:a.x+(b.x-a.x)*k,z:a.z+(b.z-a.z)*k,facing:Math.atan2(b.x-a.x,b.z-a.z)}}d-=lengths[i]}return {...p.points[0],facing:0}
}
export const built=(s,id)=>itemIndex(siteIndexes,s.sites).get(id)?.built||0;
export function isBuilt(s,id){let p=configOf(s).sites.find(x=>x.id===id);return p&&built(s,id)>=p.cost}
// Stage equipment is locked until the central deck and light crossbar are complete.
export function siteAvailable(s,t){return !!t&&!s.done&&t.phase===s.phase&&!isBuilt(s,t.id)&&(t.phase!=='stage'||t.id==='stage'||isBuilt(s,'stage'))}
// Match the physical deck (5.3 × 3.8 m) and entrance steps, plus BOBR's radius.
export function stageBlocked(s,x,z){if(s.done||s.phase==='party'||!isBuilt(s,'stage'))return false;return stageFootprint(configOf(s),x,z)}
function freeStagePosition(s,p){if(!blocked(s,p.x,p.z))return p;const c=configOf(s),f=c.fence,inside=q=>q.x>f.minX&&q.x<f.maxX&&q.z>f.minZ&&q.z<f.maxZ;const closed=['west','north','east','gate'].every(id=>isBuilt(s,id));for(let r=.08;r<=4;r+=.08){for(let i=0;i<32;i++){const a=i*Math.PI/16,q={...p,x:p.x+Math.sin(a)*r,z:p.z+Math.cos(a)*r,velocity:0};if(closed&&inside(q)!==inside(p))continue;if(c.river&&(p.z>c.river.maxZ&&q.z<c.river.minZ||p.z<c.river.minZ&&q.z>c.river.maxZ))continue;if(!blocked(s,q.x,q.z))return q}}return p}
export function blocked(s,x,z){
 const c=configOf(s),b=c.bounds,r=.39,f=c.fence;
 if(x<b.minX+r||x>b.maxX-r||z<b.minZ+r||z>b.maxZ-r)return true;
 if(c.river&&z>c.river.minZ-r*.4&&z<c.river.maxZ+r*.4&&(!isBuilt(s,'bridge')||Math.abs(x-c.river.x)>(c.river.w/2-r)))return true;
 const grid=collisionGrid(c),bucket=grid.buckets[Math.floor((z-b.minZ)/grid.C)*grid.W+Math.floor((x-b.minX)/grid.C)];if(bucket)for(const {o,rad,tree} of bucket)if(Math.hypot(o.x-x,o.z-z)<rad&&(!tree||treeRecord(s,o.id)?.state==='standing'))return true;
 if(isBuilt(s,'west')&&Math.abs(x-f.minX)<.53&&z>f.minZ-.4&&z<f.maxZ+.4)return true;
 if(isBuilt(s,'east')&&Math.abs(x-f.maxX)<.53&&z>f.minZ-.4&&z<f.maxZ+.4)return true;
 if(isBuilt(s,'north')&&Math.abs(z-f.minZ)<.53&&x>f.minX-.4&&x<f.maxX+.4)return true;
 if(isBuilt(s,'gate')&&Math.abs(z-f.maxZ)<.53&&x>f.minX-.4&&x<f.maxX+.4&&Math.abs(x-c.gate.x)>1.30)return true;
 if(stageBlocked(s,x,z))return true;
 return false
}
const closest=(a,p)=>a.reduce((r,t)=>!r||dist(t,p)<dist(r,p)?t:r,null);
function routeGoal(s,t){
 if(!t)return null;const c=configOf(s),r=c.river,p=s.player;
 if(r&&isBuilt(s,'bridge')){
  if((p.z>=r.minZ&&t.z<r.minZ)||(p.z<=r.maxZ&&t.z>r.maxZ)){
   let north=t.z<r.minZ,entry=north?r.maxZ+.85:r.minZ-.85,exit=north?r.minZ-.85:r.maxZ+.85;
   if(Math.abs(p.x-r.x)>.70&&((north&&p.z>r.maxZ)||(p.z<r.minZ&&!north)))return {x:r.x,z:entry,kind:'route',label:'К мосту'};
   return {x:r.x,z:exit,kind:'route',label:'Через мост'};
  }
 }
 const f=c.fence,all=['west','north','east','gate'].every(id=>isBuilt(s,id));
 const inside=q=>q.x>f.minX&&q.x<f.maxX&&q.z>f.minZ&&q.z<f.maxZ;
 if(all&&inside(p)!==inside(t)){
  // Route via the open southern gate, rather than asking the player to walk through a fence.
  const gate={x:c.gate.x,z:f.maxZ};if(Math.abs(p.x-gate.x)>1.05||Math.abs(p.z-gate.z)>1.05)return {x:gate.x,z:inside(t)?gate.z-.9:gate.z+.9,kind:'route',label:'Через ворота'};
 }
 return t;
}
export function targetFor(s){const c=configOf(s);if(s.done)return null;const p=closest(c.sites.filter(t=>siteAvailable(s,t)),s.player);if(s.stock>0&&p)return routeGoal(s,{...p,kind:'build',label:p.label});let t=harvestTarget(s);return routeGoal(s,t?{...t,kind:'cut',label:'Сгрызть дерево'}:p?{...p,kind:'build',label:p.label}:null)}
export function harvestTarget(s){const c=configOf(s);const across=!c.river||isBuilt(s,'bridge');let best=null,d=Infinity;for(const t of c.trees){if(treeRecord(s,t.id)?.state!=='standing'||!across&&t.z<=c.river.maxZ)continue;const q=dist(t,s.player);if(q<d){best=t;d=q}}return best}
export function fenceClosed(s){const c=configOf(s),f=c.sites.filter(v=>v.phase==='fence');return f.length>0&&f.every(v=>isBuilt(s,v.id))}
export function insideFence(c,q,margin=0){const f=c.fence;return !!f&&q.x>f.minX+margin&&q.x<f.maxX-margin&&q.z>f.minZ+margin&&q.z<f.maxZ-margin}
export function patrolInside(c,p){return p.points.some(q=>insideFence(c,q))}
export function patrolActive(s,p){const c=configOf(s);return !s.done&&!(fenceClosed(s)&&(insideFence(c,s.player)||patrolInside(c,p)))}
export function patrolAlert(s){return configOf(s).patrols.some(p=>patrolActive(s,p)&&dist(patrolPosition(p,s.time),s.player)<(p.radius||.92)+1.4)}

export function canInteract(s){let t=harvestTarget(s);return !s.action&&!s.done&&!lifeDepleted(s)&&!!t&&dist(t,s.player)<1.9}
export function interact(s){
 if(!canInteract(s)){s.notice='Подойди к отмеченному дереву. Стройка начинается сама на площадке.';return false}
 const t=harvestTarget(s);s.player.facing=Math.atan2(t.x-s.player.x,t.z-s.player.z);s.player.velocity=0;
 s.action={kind:'cut',id:t.id,left:.8,total:.8};return true
}
function finishCut(s){const a=s.action,t=configOf(s).trees.find(t=>t.id===a.id);s.action=null;const v=s.trees.find(v=>v.id===t?.id);if(v?.state==='standing'){v.state='felled';s.stock+=t.yield;s.notice='+'+t.yield+' доски! Неси запас к строительной площадке.'}}
export function nearSite(s){let t=closest(configOf(s).sites.filter(t=>siteAvailable(s,t)),s.player);return t&&dist(t,s.player)<1.02?t:null}
export function step(s,dt,input={}){
 dt=clamp(Number(dt)||0,0,.1);if(s.done||lifeDepleted(s))return;s.time+=dt;s.invulnerable=Math.max(0,s.invulnerable-dt);
 if(s.action){s.action.left-=dt;if(s.action.left<=0)finishCut(s)}
 else{let dx=clamp(Number(input.x)||0,-1,1),dz=clamp(Number(input.z)||0,-1,1),mag=Math.hypot(dx,dz);if(mag>0){dx/=Math.max(1,mag);dz/=Math.max(1,mag);let speed=input.run?5.3:4.2;if(s.stock>0)speed*=Math.max(.79,1-s.stock*.009);let nx=s.player.x+dx*speed*dt,nz=s.player.z+dz*speed*dt;if(!blocked(s,nx,s.player.z))s.player.x=nx;if(!blocked(s,s.player.x,nz))s.player.z=nz;s.player.facing=Math.atan2(dx,dz);s.player.velocity=speed*Math.min(1,mag)}else s.player.velocity=0;
 const site=nearSite(s);if(input.autoHarvest&&!site&&s.player.velocity<.1&&canInteract(s)){s.harvestTimer=(s.harvestTimer||0)+dt;if(s.harvestTimer>=.34){s.harvestTimer=0;interact(s)}}else{s.harvestTimer=0}if(site&&s.stock>0){s.buildTimer+=dt;if(s.buildTimer>=.30){s.buildTimer=0;s.stock--;let v=s.sites.find(v=>v.id===site.id);v.built++;s.flight={id:site.id,n:v.built,x:s.player.x,z:s.player.z,at:s.time};if(site.id==='stage'&&v.built===site.cost)s.player=freeStagePosition(s,s.player);
 s.notice=v.built===site.cost?site.id==='stage'?'Сцена и перекладина готовы! Теперь установи колонки и DJ-пульт со светом.':site.label+' — готово!':site.label+': '+v.built+'/'+site.cost;
 if(configOf(s).sites.filter(t=>t.phase===s.phase).every(t=>isBuilt(s,t.id))){s.phase=phaseOf(s);if(s.phase==='fence'){s.notice='Мост готов! Теперь строй ограду.'}else if(s.phase==='stage'){s.notice='Ограда готова! Сначала построй сцену с перекладиной.'}else if(s.phase==='party'){s.done=true;s.notice='Лесная дискотека открыта!';s.player={...configOf(s).stage,facing:0,velocity:0};return}}
 }}else{s.buildTimer=0;if(site&&!s.stock)s.notice='Нужны доски! Найди дерево с золотой меткой.'}}
 if(s.invulnerable<=0)for(const p of configOf(s).patrols){if(patrolActive(s,p)&&dist(patrolPosition(p,s.time),s.player)<(p.radius||.92)){s.catches++;s.lives=Math.max(0,livesOf(s)-1);s.invulnerable=3;s.action=null;s.buildTimer=0;s.harvestTimer=0;s.player={...configOf(s).start,facing:Math.atan2(10,16),velocity:0};s.notice=s.lives===0?'Три жизни потеряны! Этот уровень начнётся заново.':'Лесник заметил бобра! Осталось жизней: '+s.lives+'. Стройка и доски сохранены.';break}}
}
export function statusOf(s){let c=configOf(s),phases=PHASES.slice(0,-1).filter(key=>c.sites.some(t=>t.phase===key));let steps=phases.map(key=>{const a=c.sites.filter(t=>t.phase===key);return {key,done:a.reduce((n,t)=>n+built(s,t.id),0),total:a.reduce((n,t)=>n+t.cost,0)}});return {phase:s.phase,steps,total:steps.reduce((n,v)=>n+v.done,0),max:steps.reduce((n,v)=>n+v.total,0),stock:s.stock}}
export function serialise(s){return JSON.stringify({...s,lives:livesOf(s),action:null,flight:null,buildTimer:0,harvestTimer:0,player:{...s.player,velocity:0}})}
export function restore(raw){try{
 let s=JSON.parse(raw),c=LEVELS.find(x=>x.id===s.level);
 if(!c||![2,VERSION].includes(s.version)||!Array.isArray(s.trees)||!Array.isArray(s.sites))return null;
 const old=s.version===2;
 if(old&&c.id!==legacy.id)return null;
 const required=old?LEGACY_TREE_IDS:c.trees.map(t=>t.id);
 if(s.trees.length!==required.length||s.sites.length!==c.sites.length||
 !required.every(id=>s.trees.filter(v=>v.id===id&&['standing','felled'].includes(v.state)).length===1)||
 !c.sites.every(t=>s.sites.filter(v=>v.id===t.id&&Number.isInteger(v.built)&&v.built>=0&&v.built<=t.cost).length===1))return null;
 let n=createState(c);
 n.trees=c.trees.map(t=>({id:t.id,state:s.trees.find(v=>v.id===t.id)?.state||'standing'}));
 n.sites=c.sites.map(t=>({id:t.id,built:s.sites.find(v=>v.id===t.id).built}));
 let collected=c.trees.filter(t=>n.trees.find(v=>v.id===t.id).state==='felled').reduce((a,t)=>a+t.yield,0);
 n.stock=collected-n.sites.reduce((a,t)=>a+t.built,0);
 if(n.stock<0)return null;n.phase=phaseOf(n);
 if(c.sites.some(t=>PHASES.indexOf(t.phase)>PHASES.indexOf(n.phase)&&built(n,t.id)>0))return null;
 n.done=n.phase==='party';
 if([s.player?.x,s.player?.z,s.player?.facing].every(Number.isFinite)){let p=freeStagePosition(n,{x:s.player.x,z:s.player.z,facing:s.player.facing,velocity:0});if(!blocked(n,p.x,p.z))n.player=p}
 if(n.done)n.player={...c.stage,facing:0,velocity:0};
 n.time=clamp(Number(s.time)||0,0,18000);n.catches=clamp(Math.round(Number(s.catches)||0),0,10000);
 n.lives=livesOf(s);
 n.notice=n.done?'Твоя дискотека сохранена.':lifeDepleted(n)?'Три жизни потеряны! Этот уровень начнётся заново.':'Продолжай своё приключение!';return n
 }catch{return null}}
