import * as THREE from './three.module.min.js';
import {createSoftwareRenderer} from './software3d.mjs?v=adaptive-orbit-1';
import {LEVELS,patrolPosition,targetFor,built,isBuilt,fenceClosed,patrolInside,patrolActive,insideFence,siteAvailable,stageDesign,stageFootprint} from './game.mjs?v=adaptive-orbit-1';
import {exitRoute,guardExitRank,partyRoute,routePose,outsidePose,workerMotion} from './guard-motion.mjs?v=hop-show-1';
import {choreography,cameraOrbit,ORBIT_CAMERA} from './show-motion.mjs?v=adaptive-orbit-2';
import {danceLayout,audienceArea,mirrorRayTargets,spotTargets,lightSweepClock,riverStreaks,riverStreakPose,speakerChase,idleAction,partyStage,createIdleSolo,crowdProfileFor,crowdBudgetCoach,createMusicHops,idleSoloHop} from './party-layout.mjs?v=hop-show-1';
export const T=THREE;
const C={grass:0x79a94e,leaf:0x3a8056,leafLight:0x75b86d,darkLeaf:0x24604d,wood:0x8c5c37,woodLight:0xbc884a,stone:0x9ca9a8,water:0x3faec7,cream:0xffe6bc,night:0x1d254b};
const mcache=new Map(),gcache=new Map();
const mat=(color,opts={})=>{const key=JSON.stringify([color,opts]);if(!mcache.has(key))mcache.set(key,new THREE.MeshStandardMaterial({color,roughness:.8,metalness:0,...opts}));return mcache.get(key)};
const geo=(key,fn)=>{if(!gcache.has(key))gcache.set(key,fn());return gcache.get(key)};
const sphereGeo=()=>geo('ball',()=>new THREE.SphereGeometry(1,16,12));
const icoGeo=()=>geo('ico',()=>new THREE.IcosahedronGeometry(1,1));
const boxGeo=()=>geo('box',()=>new THREE.BoxGeometry(1,1,1));
const cylGeo=(a=1,b=1)=>geo('cyl'+a+':'+b,()=>new THREE.CylinderGeometry(a,b,1,14));
const torGeo=()=>geo('tor',()=>new THREE.TorusGeometry(1,.07,8,36));
function mesh(g,material,pos=[0,0,0],scale=[1,1,1],p=null,shadow=true){const o=new THREE.Mesh(g,typeof material==='number'?mat(material):material);o.position.set(...pos);o.scale.set(...scale);o.castShadow=shadow;o.receiveShadow=true;p?.add(o);return o}
const ell=(p,c,pos,scale,shadow=true)=>mesh(sphereGeo(),c,pos,scale,p,shadow);
const box=(p,c,pos,scale,shadow=true)=>mesh(boxGeo(),c,pos,scale,p,shadow);
const cyl=(p,c,pos,scale,top=1,bottom=1,shadow=true)=>mesh(cylGeo(top,bottom),c,pos,scale,p,shadow);
const ico=(p,c,pos,scale,shadow=true)=>mesh(icoGeo(),mat(c,{flatShading:true}),pos,scale,p,shadow);
const ring=(p,c,pos,size,em=false)=>{const o=mesh(torGeo(),mat(c,em?{emissive:c,emissiveIntensity:.75}:{}),pos,[size,size,size],p,false);o.rotation.x=-Math.PI/2;return o}
function lineRod(p,color,a,b,r=.04){let A=new THREE.Vector3(...a),B=new THREE.Vector3(...b),d=B.clone().sub(A),o=cyl(p,color,A.clone().add(B).multiplyScalar(.5).toArray(),[r,d.length(),r],1,1,false);o.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),d.normalize());return o}
function bone(name,parent,pos){let o=new THREE.Bone();o.name=name;o.position.set(...pos);parent.add(o);return o}
const speciesStyle={
 beaver:{fur:0xd68125,face:0xffb747,ears:'round',tail:'paddle',shirt:0x171719,accent:0xff3296,nose:0x131016},
 rabbit:{fur:0xc2b0d7,face:0xf2e5e9,ears:'rabbit',tail:'round',shirt:0xe98e56,accent:0xfce58b,nose:0x9b5b79},
 fox:{fur:0xe58a39,face:0xffe3c2,ears:'fox',tail:'fox',shirt:0x3d709d,accent:0xace8de,nose:0x302136},
 bear:{fur:0x946454,face:0xe7be96,ears:'round',tail:'round',shirt:0xf2ba57,accent:0xffdd9d,nose:0x362734},
 squirrel:{fur:0xc16e44,face:0xf5cda9,ears:'fox',tail:'fluff',shirt:0x5baf78,accent:0xd9f4ab,nose:0x58312e},
 panda:{fur:0xf6f2e7,face:0xffffff,ears:'panda',tail:'round',shirt:0x7268ac,accent:0x7ae8fa,nose:0x242c38},
 raccoon:{fur:0x8b9b9b,face:0xe1e7db,ears:'fox',tail:'raccoon',shirt:0xb6558a,accent:0xffe777,nose:0x263645},
 owl:{fur:0xc39965,face:0xf8ddaa,ears:'owl',tail:'round',shirt:0x5f9c87,accent:0xe8a9ff,nose:0xe49d37}
};
// Geometric shirt lettering, tiny 5x7 stencil strips attached to the chest bone.
// Works in the software 3D renderer too; there is no flat character image.
const glyph={C:['01111','10000','10000','10000','10000','10000','01111'],R:['11110','10001','10001','11110','10100','10010','10001'],A:['01110','10001','10001','11111','10001','10001','10001'],Z:['11111','00001','00010','00100','01000','10000','11111'],Y:['10001','10001','01010','00100','00100','00100','00100'],B:['11110','10001','10001','11110','10001','10001','11110'],O:['01110','10001','10001','10001','10001','10001','01110']};
function shirtWord(parent,word,y){
 const px=.0215,verts=[];
 for(let i=0;i<word.length;i++)for(let row=0;row<7;row++)for(let col=0;col<5;col++)if(glyph[word[i]][row][col]==='1'){
  let x=(i*6+col-(word.length*6-1)/2)*px,b=y-row*px,z=.436-.22*x*x,h=px*.92,w=px*.92;
  verts.push(x,b,z,x+w,b,z,x+w,b+h,z,x,b,z,x+w,b+h,z,x,b+h,z);
 }
 const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(verts,3));g.computeVertexNormals();
 const label=mesh(g,mat(0xff3593,{side:THREE.DoubleSide}),[0,0,0],[1,1,1],parent,false);label.name='CRAZY BOBR chest lettering';
}
// Hero-only sculpted geometry, modelled from the artist's original avatar.
// The crowd remains on its original rigs and the hero retains the same bones.
const heroS={...speciesStyle.beaver,fur:0xd56d19,face:0xf8a63e,shirt:0x101014,nose:0x171314};
const heroSphere=()=>geo('hero-smooth-ball',()=>new THREE.SphereGeometry(1,28,18));
const heroEll=(p,c,pos,scale,shadow=false)=>mesh(Math.max(...scale)>=.18?heroSphere():sphereGeo(),c,pos,scale,p,shadow);
let heroFurMap=null,heroColorMap=null;
function furMat(color){
 if(!heroFurMap&&typeof document!=='undefined')try{
  const c=document.createElement('canvas');c.width=128;c.height=128;const ctx=c.getContext('2d');if(ctx){ctx.fillStyle='#888';ctx.fillRect(0,0,128,128);let s=872931;const rand=()=>((s=Math.imul(s,1664525)+1013904223>>>0)/4294967296);
   ctx.lineWidth=.65;for(let i=0;i<2600;i++){let x=rand()*128,y=rand()*128,len=3+rand()*12,g=85+Math.floor(rand()*96);ctx.strokeStyle='rgba('+g+','+g+','+g+',.58)';ctx.beginPath();ctx.moveTo(x,y);ctx.quadraticCurveTo(x+(rand()-.5)*3,y+len*.5,x+(rand()-.5)*4,y+len);ctx.stroke()}
   heroFurMap=new THREE.CanvasTexture(c);heroFurMap.wrapS=heroFurMap.wrapT=THREE.RepeatWrapping;heroFurMap.repeat.set(3,2);
   const colorCanvas=document.createElement('canvas');colorCanvas.width=128;colorCanvas.height=128;
   const cc=colorCanvas.getContext('2d');const pixels=ctx.getImageData(0,0,128,128);for(let n=0;n<pixels.data.length;n+=4){const gray=Math.max(138,Math.min(255,215+(pixels.data[n]-128)*1.6));pixels.data[n]=pixels.data[n+1]=pixels.data[n+2]=gray}cc.putImageData(pixels,0,0);heroColorMap=new THREE.CanvasTexture(colorCanvas);heroColorMap.wrapS=heroColorMap.wrapT=THREE.RepeatWrapping;heroColorMap.repeat.set(3,2);
  }
 }catch{}
 const key='hero-fur-'+color;if(!mcache.has(key))mcache.set(key,new THREE.MeshStandardMaterial({color,roughness:.96,metalness:0,map:heroColorMap||null,bumpMap:heroFurMap||null,bumpScale:.045}));return mcache.get(key)
}
function heroCurve(parent,color,points,r=.014,segments=12){
 const curve=new THREE.CatmullRomCurve3(points.map(v=>new THREE.Vector3(...v)));
 return mesh(new THREE.TubeGeometry(curve,segments,r,6,false),mat(color,{roughness:.86}),[0,0,0],[1,1,1],parent,false)
}
function heroShape(parent,name,shape,color,zFn){
 const source=new THREE.ShapeGeometry(shape,20).toNonIndexed(),v=source.attributes.position,arr=[];
 const mid=(a,b)=>[(a[0]+b[0])/2,(a[1]+b[1])/2];
 const tri=(a,b,c,n)=>{if(!n){for(const p of [a,b,c])arr.push(p[0],p[1],zFn(p[0],p[1]));return}const ab=mid(a,b),bc=mid(b,c),ca=mid(c,a);tri(a,ab,ca,n-1);tri(ab,b,bc,n-1);tri(ca,bc,c,n-1);tri(ab,bc,ca,n-1)};
 for(let i=0;i<v.count;i+=3)tri([v.getX(i),v.getY(i)],[v.getX(i+1),v.getY(i+1)],[v.getX(i+2),v.getY(i+2)],2);source.dispose();
 const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(arr,3));g.computeVertexNormals();let o=mesh(g,mat(color,{side:THREE.DoubleSide,roughness:.9}),[0,0,0],[1,1,1],parent,false);o.name=name;return o
}
function mouthOutline(s=1){const q=new THREE.Shape();q.moveTo(-.36*s,-.035*s);q.bezierCurveTo(-.28*s,-.11*s,-.12*s,-.13*s,0,-.12*s);q.bezierCurveTo(.12*s,-.13*s,.28*s,-.11*s,.36*s,-.035*s);q.bezierCurveTo(.33*s,-.17*s,.22*s,-.36*s,0,-.365*s);q.bezierCurveTo(-.22*s,-.36*s,-.33*s,-.17*s,-.36*s,-.035*s);return q}
function heroTooth(parent,side){
 const shape=new THREE.Shape(),w=.115,h=.152,r=.042;
 shape.moveTo(-w/2+r,h/2);shape.lineTo(w/2-r,h/2);shape.quadraticCurveTo(w/2,h/2,w/2,h/2-r);
 shape.lineTo(w/2,-h/2+r);shape.quadraticCurveTo(w/2,-h/2,w/2-r,-h/2);
 shape.lineTo(-w/2+r,-h/2);shape.quadraticCurveTo(-w/2,-h/2,-w/2,-h/2+r);shape.lineTo(-w/2,h/2-r);shape.quadraticCurveTo(-w/2,h/2,-w/2+r,h/2);
 const g=geo('hero-rounded-incisor',()=>new THREE.ExtrudeGeometry(shape,{depth:.057,bevelEnabled:true,bevelSegments:2,steps:1,bevelSize:.016,bevelThickness:.012,curveSegments:5}));
 let tooth=mesh(g,mat(0xfff8e6,{roughness:.45}),[side*.073,-.166,.609],[1,1,1],parent,false);tooth.rotation.z=side*-.035;tooth.name=side<0?'Left rounded upper incisor':'Right rounded upper incisor';return tooth
}
function sculptHeroHead(head){
 const fur=furMat(heroS.fur),cheek=furMat(heroS.face),chin=furMat(0xd77a22);
 heroEll(head,fur,[0,.18,-.015],[.585,.575,.49],true).name='Rounded orange fur head';
 heroEll(head,chin,[0,-.14,.20],[.49,.28,.40],true).name='Rounded chin';
 const mouthZ=(x,y)=>.525+.108*Math.max(0,1-(x/.42)**2)-.08*Math.max(0,(-y-.15)/.28);
 heroShape(head,'Warm lip outline',mouthOutline(.965),0x914416,(x,y)=>mouthZ(x,y)+.003);
 heroShape(head,'Open smiling mouth',mouthOutline(.92),0x240d10,(x,y)=>mouthZ(x,y)+.014);
 const tongue=heroEll(head,mat(0xd54242,{roughness:.55}),[.025,-.274,.607],[.132,.047,.021]);tongue.rotation.z=.10;tongue.name='Red tongue';
 heroCurve(head,0xb52c31,[[.025,-.246,.629],[.033,-.274,.630],[.04,-.303,.624]],.008,7);
 for(const side of [-1,1]){
  const c=heroEll(head,fur,[side*.325,-.045,.30],[.267,.257,.275],true);c.rotation.z=side*.19;c.name='Full furry cheek';
  const l=heroEll(head,cheek,[side*.284,.027,.421],[.255,.173,.197],true);l.rotation.z=side*.25;l.name='Golden cheek muzzle';
  const u=heroEll(head,cheek,[side*.138,.012,.540],[.220,.146,.151],true);u.rotation.z=side*.10;u.name='Rounded upper muzzle';
  heroEll(head,0x563119,[side*.225,.244,.380],[.196,.237,.108]);
  heroEll(head,mat(0xfffcf4,{roughness:.5}),[side*.225,.248,.399],[.182,.222,.125]);
  heroEll(head,mat(0x7d3611,{roughness:.42}),[side*.205,.222,.506],[.105,.129,.054]);
  heroEll(head,mat(0xa34c1e,{roughness:.44}),[side*.205,.222,.543],[.084,.108,.023]);
  heroEll(head,mat(0x181113,{roughness:.25}),[side*.205,.222,.565],[.061,.082,.021]);
  heroEll(head,0xffffff,[side*.205-.028,.267,.586],[.027,.031,.011]);
  heroEll(head,0xffefda,[side*.205+.029,.187,.580],[.012,.013,.008]);
  heroCurve(head,0x3a231b,[[side*.072,.446,.423],[side*.155,.493,.420],[side*.255,.499,.384],[side*.348,.453,.342]],.035,16).name='Rounded expressive brow';
  for(let i=0;i<3;i++){const sy=.08-i*.055;heroEll(head,0xa44b1c,[side*(.248+i*.018),sy,.641-i*.012],[.013,.012,.009]);
   heroCurve(head,0x4a271c,[[side*.27,sy,.646],[side*.41,sy+.015*(1-i),.561],[side*.53,sy+.04*(1-i),.444]],.009,10)
  }
  heroTooth(head,side);
  heroEll(head,0x141418,[side*.555,.20,-.010],[.146,.278,.255],true).name='Padded black headphone cup';
  heroEll(head,mat(0x303036,{roughness:.45}),[side*.666,.20,-.01],[.080,.221,.199],true);
  heroEll(head,mat(0x17171b,{roughness:.5}),[side*.714,.20,-.01],[.036,.169,.154]);
  heroEll(head,0x4b494a,[side*.650,.39,.057],[.035,.13,.048]);
 }
 const noseGeo=geo('hero-triangular-nose',()=>{let g=new THREE.SphereGeometry(1,28,20),v=g.attributes.position;for(let i=0;i<v.count;i++){let y=v.getY(i);v.setX(i,v.getX(i)*(.73+.28*(y+1)/2));}v.needsUpdate=true;g.computeVertexNormals();return g});
 mesh(noseGeo,mat(0x1b1716,{roughness:.82}),[0,.070,.655],[.243,.150,.126],head,false).name='Rounded triangular nose';
 for(const side of [-1,1]){let n=heroEll(head,0x09090b,[side*.098,.021,.748],[.044,.027,.014]);n.rotation.z=side*.35}

 const cap=mesh(geo('hero-cap',()=>new THREE.SphereGeometry(1,32,20,0,Math.PI*2,0,Math.PI/2)),furMat(0xea6419),[0,.545,-.015],[.59,.345,.49],head,true);cap.name='Orange backwards baseball cap';
 const bill=heroEll(head,furMat(0xca4e12),[0,.548,-.513],[.46,.057,.301],true);bill.rotation.x=.14;bill.name='Backwards cap bill';
 const aperture=new THREE.Shape();aperture.moveTo(-.204,.553);aperture.bezierCurveTo(-.195,.70,-.09,.777,0,.782);aperture.bezierCurveTo(.09,.777,.195,.70,.204,.553);aperture.closePath();
 const capZ=(x,y)=>-.015+.49*Math.sqrt(Math.max(.04,1-(x/.59)**2-((y-.545)/.345)**2))+.006;
 heroShape(head,'Back cap opening',aperture,0x71310f,(x,y)=>capZ(x,y)+.014);
 heroCurve(head,0xf0832a,[[-.204,.554,capZ(-.204,.554)],[-.157,.705,capZ(-.157,.705)], [0,.781,capZ(0,.781)], [.157,.705,capZ(.157,.705)],[.204,.554,capZ(.204,.554)]],.018,18);
 heroCurve(head,0x242226,[[-.226,.558,capZ(-.226,.558)+.022],[0,.575,capZ(0,.575)+.025],[.226,.558,capZ(.226,.558)+.022]],.037,16).name='Curved adjustable cap strap';
 for(let i=-2;i<=2;i++){let x=i*.072,y=.571-.014*Math.abs(i)/2;heroEll(head,0x656163,[x,y,capZ(x,y)+.058],[.015,.014,.008])}
 const band=mesh(geo('hero-headband',()=>new THREE.TorusGeometry(.624,.048,10,42,Math.PI)),mat(0x111217,{roughness:.5}),[0,.234,-.025],[1,1.10,1],head,true);band.name='Black headphone headband';
 mesh(geo('hero-headband-edge',()=>new THREE.TorusGeometry(.627,.012,8,42,Math.PI)),mat(0x5a5556,{roughness:.45}),[0,.234,.017],[1,1.10,1],head,false);
}

// Hot-pink shirt lettering traced from the supplied original image, as curved chest geometry.
const originalLogoRuns=[[4,96,98],[5,95,100],[6,82,86],[6,94,101],[7,75,79],[7,81,87],[7,94,101],[8,71,80],[8,82,87],[8,93,100],[9,68,81],[9,82,88],[9,93,100],[10,51,58],[10,65,88],[10,92,99],[11,51,58],[11,63,82],[11,83,89],[11,92,99],[12,50,58],[12,63,81],[12,83,89],[12,91,98],[13,16,19],[13,31,41],[13,49,59],[13,63,80],[13,84,90],[13,91,98],[14,14,21],[14,28,42],[14,49,59],[14,63,70],[14,73,79],[14,84,97],[15,12,22],[15,25,43],[15,49,59],[15,62,67],[15,72,79],[15,85,96],[16,11,23],[16,25,44],[16,48,59],[16,63,65],[16,71,78],[16,85,96],[17,10,23],[17,25,35],[17,37,44],[17,48,59],[17,70,77],[17,86,95],[18,9,23],[18,25,33],[18,38,44],[18,47,59],[18,70,76],[18,86,95],[19,8,16],[19,17,23],[19,25,32],[19,37,44],[19,47,59],[19,69,76],[19,87,94],[20,7,14],[20,17,23],[20,26,32],[20,36,43],[20,46,52],[20,53,59],[20,68,75],[20,87,94],[21,6,13],[21,17,23],[21,26,32],[21,35,42],[21,46,52],[21,53,59],[21,67,74],[21,87,93],[22,6,13],[22,17,23],[22,26,31],[22,33,41],[22,45,51],[22,53,59],[22,67,74],[22,87,93],[23,5,12],[23,17,22],[23,26,31],[23,32,40],[23,45,51],[23,54,59],[23,66,73],[23,86,93],[24,5,11],[24,16,22],[24,25,39],[24,45,50],[24,54,60],[24,65,72],[24,86,92],[25,4,11],[25,16,21],[25,25,38],[25,44,50],[25,51,60],[25,65,71],[25,85,92],[26,4,10],[26,16,19],[26,25,37],[26,44,60],[26,64,71],[26,76,81],[26,85,91],[27,3,10],[27,24,35],[27,43,60],[27,63,70],[27,72,81],[27,85,91],[28,3,9],[28,24,35],[28,42,60],[28,63,81],[28,84,91],[29,3,9],[29,24,36],[29,41,60],[29,62,81],[29,84,90],[30,2,9],[30,24,37],[30,41,52],[30,54,60],[30,61,81],[30,84,90],[31,2,8],[31,23,29],[31,30,38],[31,41,49],[31,54,60],[31,61,77],[31,84,89],[32,2,8],[32,18,20],[32,23,29],[32,31,39],[32,41,47],[32,54,60],[32,61,74],[32,87,89],[33,2,8],[33,17,21],[33,23,29],[33,32,40],[33,41,47],[33,55,60],[33,62,71],[33,93,95],[34,2,8],[34,16,21],[34,23,28],[34,33,47],[34,55,60],[34,63,68],[34,88,99],[35,2,8],[35,15,21],[35,22,28],[35,34,46],[35,55,60],[35,63,65],[35,85,100],[36,2,8],[36,14,20],[36,22,28],[36,35,46],[36,56,58],[36,70,77],[36,83,101],[37,2,8],[37,13,19],[37,22,28],[37,36,45],[37,66,79],[37,82,101],[38,2,9],[38,11,19],[38,22,27],[38,37,39],[38,40,45],[38,64,80],[38,82,102],[39,2,18],[39,22,27],[39,61,80],[39,82,90],[39,96,102],[40,3,17],[40,24,25],[40,59,80],[40,82,90],[40,95,101],[41,4,16],[41,58,71],[41,74,80],[41,82,83],[41,84,90],[41,94,101],[42,5,14],[42,45,48],[42,58,68],[42,73,80],[42,84,90],[42,93,100],[43,6,12],[43,21,32],[43,43,52],[43,58,67],[43,72,79],[43,84,89],[43,92,100],[44,18,33],[44,42,54],[44,58,67],[44,71,78],[44,84,89],[44,91,99],[45,15,34],[45,41,55],[45,61,67],[45,70,78],[45,83,89],[45,90,98],[46,13,34],[46,40,55],[46,61,67],[46,69,77],[46,83,97],[47,11,35],[47,39,48],[47,49,56],[47,60,66],[47,68,75],[47,83,96],[48,10,23],[48,28,34],[48,39,47],[48,50,56],[48,60,77],[48,83,94],[49,10,21],[49,27,34],[49,38,46],[49,50,57],[49,60,80],[49,83,93],[50,10,20],[50,26,34],[50,38,45],[50,51,57],[50,60,81],[50,83,94],[51,10,20],[51,25,33],[51,37,44],[51,51,57],[51,60,81],[51,82,95],[52,10,12],[52,14,20],[52,24,32],[52,37,44],[52,51,57],[52,59,81],[52,82,96],[53,13,20],[53,23,31],[53,36,43],[53,51,57],[53,59,70],[53,75,81],[53,82,88],[53,89,97],[54,13,20],[54,22,30],[54,36,43],[54,51,57],[54,59,67],[54,74,81],[54,82,88],[54,90,98],[55,13,19],[55,21,29],[55,36,43],[55,51,57],[55,59,65],[55,73,80],[55,82,88],[55,91,100],[56,13,28],[56,36,42],[56,50,57],[56,59,65],[56,72,80],[56,82,88],[56,92,101],[57,12,30],[57,35,42],[57,50,57],[57,58,65],[57,71,79],[57,82,88],[57,93,102],[58,12,32],[58,35,42],[58,50,56],[58,58,64],[58,70,78],[58,82,87],[58,94,103],[59,12,33],[59,35,41],[59,50,56],[59,58,64],[59,69,78],[59,82,87],[59,96,102],[60,12,34],[60,35,41],[60,49,56],[60,58,64],[60,67,77],[60,81,87],[60,97,100],[61,12,26],[61,27,34],[61,35,41],[61,49,55],[61,58,64],[61,66,76],[61,82,87],[61,99,100],[62,11,21],[62,28,34],[62,35,41],[62,48,55],[62,58,74],[62,81,87],[63,11,19],[63,27,34],[63,35,41],[63,47,54],[63,57,73],[63,81,87],[64,11,18],[64,26,34],[64,35,41],[64,47,54],[64,57,72],[65,11,17],[65,25,33],[65,35,42],[65,46,53],[65,57,70],[66,11,17],[66,24,33],[66,35,42],[66,45,53],[66,57,69],[67,11,17],[67,23,32],[67,36,52],[67,57,67],[68,10,17],[68,22,31],[68,36,51],[68,59,65],[68,83,93],[69,10,17],[69,20,30],[69,37,50],[69,60,63],[69,75,99],[70,10,17],[70,18,29],[70,38,49],[70,70,97],[71,10,28],[71,39,47],[71,65,95],[72,10,27],[72,61,86],[73,10,26],[73,58,79],[74,10,24],[74,54,73],[75,9,23],[75,51,68],[76,9,21],[76,48,64],[77,9,19],[77,45,59],[78,10,17],[78,43,56],[79,11,15],[79,40,52],[80,38,48],[81,35,44],[82,34,36],[82,39,41]];
function sculptHeroLogo(parent){
 const arr=[],x=u=>(u/108-.5)*.775,y=v=>.48-v/83*.474,z=(x,y)=>.02+.39*Math.sqrt(Math.max(.02,1-(x/.48)**2-((y-.26)/.46)**2))+.010;
 const put=(x,y)=>arr.push(x,y,z(x,y));
 for(const [row,start,end] of originalLogoRuns){const t=y(row),b=y(row+1);for(let u=start;u<end;u+=4){let l=x(u),r=x(Math.min(end,u+4));put(l,b);put(r,b);put(r,t);put(l,b);put(r,t);put(l,t)}}
 let g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(arr,3));g.computeVertexNormals();mesh(g,mat(0xff248d,{side:THREE.DoubleSide,roughness:.84}),[0,0,0],[1,1,1],parent,false).name='Original CRAZY BOBR lettering';
}

export function createActor(kind='beaver',hero=false){
 const S=hero?heroS:(speciesStyle[kind]||speciesStyle.beaver);
 let root=new THREE.Group();root.name=hero?'Crazy Bobr':'Dancer '+kind;
 const hips=bone('pelvis',root,[0,.77,0]),spine=bone('spine',hips,[0,.22,0]),head=bone('head',spine,[0,.79,.02]),tail=bone('tail',hips,[0,.02,-.31]);
 const arms=[],legs=[];
 ell(hips,hero?furMat(S.fur):S.fur,[0,.05,0],[.44,.45,.37]);
 ell(spine,S.shirt,[0,.26,.02],[.48,.46,.39]);if(!hero)ell(spine,S.face,[0,.23,.33],[.27,.32,.11],false);
 // Rounded garment trim and DJ zipper. All parts move as a rigid hierarchy, no flat sprites.
 cyl(spine,hero?0x111113:S.accent,[0,.61,.02],[.28,.075,.27]);
 if(hero)sculptHeroLogo(spine);
 for(const side of [-1,1]){
  const shoulder=bone(side<0?'shoulder.L':'shoulder.R',spine,[side*.49,.48,0]);
  ell(shoulder,S.shirt,[side*.015,-.12,0],[.18,.24,.18]);
  const elbow=bone(side<0?'elbow.L':'elbow.R',shoulder,[0,-.34,0]);
  ell(elbow,hero?furMat(S.fur):S.fur,[0,-.13,0],[.13,.19,.14]);ell(elbow,hero?furMat(S.fur):S.fur,[0,-.29,.02],[.15,.12,.14]);
  for(let i=0;i<3;i++)ell(elbow,S.face,[(i-1)*.067,-.33,.105],[.032,.04,.026],false);
  arms.push({shoulder,elbow,side});
  const thigh=bone(side<0?'hip.L':'hip.R',hips,[side*.25,-.11,0]);
  ell(thigh,S.fur,[0,-.14,0],[.175,.235,.17]);const knee=bone(side<0?'knee.L':'knee.R',thigh,[0,-.30,0]);
  ell(knee,S.fur,[0,-.12,0],[.13,.18,.13]);ell(knee,hero?0x29233f:S.fur,[0,-.31,.10],[.19,.115,.26]);
  if(hero){ell(knee,0x3c3937,[0,-.355,.14],[.175,.05,.22],false)}
  legs.push({thigh,knee,side});
 }
 if(hero)sculptHeroHead(head);else{
 ell(head,S.fur,[0,.16,0],[.58,.525,.48]);
 ell(head,S.face,[0,-.025,.355],[.35,.245,.22]);
 ell(head,S.face,[-.19,.04,.406],[hero?.28:.22,.185,.16]);ell(head,S.face,[.19,.04,.406],[hero?.28:.22,.185,.16]);
 if(kind==='panda'||kind==='raccoon')for(const side of [-1,1])ell(head,0x45495a,[side*.25,.19,.374],[.21,.19,.11],false);
 for(const side of [-1,1]){
  ell(head,0xfffcf4,[side*.23,.205,.405],[hero?.181:.154,hero?.214:.187,.085],false);
  if(hero){ell(head,0x7d401f,[side*.217,.19,.484],[.093,.119,.034],false);ell(head,0x1b1416,[side*.217,.19,.514],[.054,.077,.022],false)}else ell(head,0x3c2e2f,[side*.217,.201,.477],[.067,.095,.028],false);
  ell(head,0xffffff,[side*.217-.025,.246,hero?.535:.498],[.025,.028,.012],false);
  const brow=ell(head,S.nose,[side*.23,.39,.353],[.14,.044,.035],false);brow.rotation.z=side*-.12;
  if(S.ears==='rabbit'){
   const ear=ell(head,S.fur,[side*.31,.64,-.02],[.15,.40,.125]);ear.rotation.z=side*-.16;
   ell(head,0xe39faf,[side*.31,.67,.075],[.08,.29,.035],false).rotation.z=side*-.16;
  }else if(['fox','owl'].includes(S.ears)){
   let ear=cyl(head,S.fur,[side*.38,.59,0],[.22,.44,.18],0,1);ear.rotation.z=side*-.18;
   let inner=cyl(head,S.face,[side*.38,.59,.071],[.135,.3,.06],0,1,false);inner.rotation.z=side*-.18;
  }else{
   ell(head,S.ears==='panda'?0x262b38:S.fur,[side*.43,.48,-.01],[.23,.24,.15]);
   ell(head,0xb77567,[side*.43,.49,.11],[.145,.145,.05],false);
  }
  if(hero){
   // Headphone cushions and band are head-bone attachments, not texture deformation.
   ell(head,0x16161b,[side*.56,.19,-.015],[.125,.27,.25]);
   ell(head,0x353439,[side*.656,.19,-.015],[.055,.19,.18],false);
  }
 }
 if(hero){
 // Orange baseball cap worn backwards. The black strap faces the eyes;
 // the brim extends visibly from the back over the neck, matching the avatar.
 let cap=mesh(geo('capback',()=>new THREE.SphereGeometry(1,24,12,0,Math.PI*2,0,Math.PI/2)),mat(0xf47d20),[0,.42,-.01],[.60,.37,.49],head);
 cap.name='orange backwards baseball cap';
 let bill=ell(head,0xd66a16,[0,.415,-.54],[.46,.052,.31]);bill.rotation.x=.12;
 ell(head,0xc46922,[0,.43,.392],[.37,.11,.12],false);
 box(head,0x1c1b20,[0,.43,.492],[.48,.07,.045],false);
 for(let i=-2;i<=2;i++)ell(head,0x554841,[i*.085,.43,.519],[.018,.018,.012],false);
 const band=mesh(geo('headband',()=>new THREE.TorusGeometry(.60,.065,8,36,Math.PI)),mat(0x17171c),[0,.21,-.015],[1,1.10,1],head);band.rotation.z=0;
 mesh(geo('headbandline',()=>new THREE.TorusGeometry(.605,.021,6,36,Math.PI)),mat(0x46454a),[0,.21,.036],[1,1.09,1],head,false);
}
 ell(head,S.nose,[0,.062,.605],[hero?.195:.138,hero?.128:.102,.105],false);
 ell(head,hero?0x261217:0x4f302d,[0,hero?-.17:-.133,hero?.578:.517],[hero?.236:.17,hero?.145:.085,.048],false);if(hero){ell(head,0xf25f62,[0,-.237,.625],[.139,.057,.020],false);for(let side of [-1,1])for(let i=0;i<3;i++)lineRod(head,0x382626,[side*.25,-.015+i*.05,.535],[side*.485,.025+i*.08,.47],.011)}
 if(kind==='beaver'||kind==='rabbit'){
  for(const side of [-1,1])box(head,0xfffbef,[side*.073,hero?-.141:-.175,hero?.627:.566],[hero?.145:.121,hero?.175:.158,.057],false);
 }else if(kind==='owl')cyl(head,S.nose,[0,-.015,.56],[.13,.21,.14],1,0,false).rotation.x=.8;
 }
 if(S.tail==='paddle'){
  ell(tail,0x62422d,[0,-.08,-.54],[.39,.10,.65]);
  for(let i=-2;i<=2;i++){let z=-.54+i*.19;for(const sign of [-1,1])lineRod(tail,0x825a3c,[-.25,.004,z+sign*.16],[.25,.004,z-sign*.16],.013);}
 }else if(S.tail==='fox'||S.tail==='fluff'||S.tail==='raccoon'){
  let o=ell(tail,S.fur,[0,.18,-.43],[.24,.60,.25]);o.rotation.x=-.8;ell(tail,S.face,[0,.52,-.72],[.205,.26,.20]);if(S.tail==='raccoon')for(let j=0;j<3;j++)ell(tail,0x48515e,[0,-.02+j*.195,-.17-j*.145],[.245,.085,.26],false)
 }else ell(tail,S.face,[0,.04,-.29],[.19,.19,.19]);
 const carried=new THREE.Group();carried.position.set(0,.29,.55);spine.add(carried);carried.visible=false;
 const log=makeStumpLog(1.34,.15);log.rotation.z=Math.PI/2;carried.add(log);
 const gearBox=new THREE.Group();carried.add(gearBox);box(gearBox,0x2f315a,[0,0,0],[.77,.5,.5]);box(gearBox,S.accent,[0,.25,0],[.67,.07,.45]);gearBox.visible=false;
 return {root,hips,spine,head,tail,arms,legs,carried,log,gearBox,style:S};
}
// A full left/right groove spans two beats. Faster tracks naturally fall into
// half-time; analysing energy may change intensity, never absolute phase.
function createCrowdActor(kind,seed){
 const S=speciesStyle[kind]||speciesStyle.beaver,root=new THREE.Group();root.name='Dancer '+kind+' '+seed;
 const hips=bone('pelvis',root,[0,.77,0]),spine=bone('spine',hips,[0,.22,0]),head=bone('head',spine,[0,.79,.02]),tail=bone('tail',hips,[0,.02,-.31]),arms=[],legs=[];
 const shape=(p,c,pos,size)=>mesh(icoGeo(),mat(c),pos,size,p,false),shirt=[S.shirt,S.accent,0x70b6ba,0xca759a,0xd7b64f,0x6da778][seed%6];
 shape(hips,S.fur,[0,.05,0],[.44,.45,.37]);shape(spine,shirt,[0,.26,.02],[.48,.46,.39]);shape(head,S.fur,[0,.16,0],[.58,.525,.48]);shape(head,S.face,[0,-.025,.355],[.35,.245,.22]);
 for(const side of [-1,1]){
  const shoulder=bone(side<0?'shoulder.L':'shoulder.R',spine,[side*.49,.48,0]),elbow=bone(side<0?'elbow.L':'elbow.R',shoulder,[0,-.34,0]);shape(shoulder,shirt,[0,-.13,0],[.18,.24,.18]);shape(elbow,S.fur,[0,-.15,0],[.145,.25,.145]);arms.push({shoulder,elbow,side});
  const thigh=bone(side<0?'hip.L':'hip.R',hips,[side*.25,-.11,0]),knee=bone(side<0?'knee.L':'knee.R',thigh,[0,-.30,0]);shape(thigh,S.fur,[0,-.14,0],[.175,.235,.17]);shape(knee,S.fur,[0,-.12,0],[.13,.18,.13]);shape(knee,S.fur,[0,-.31,.10],[.19,.115,.26]);legs.push({thigh,knee,side});
  shape(head,S.ears==='panda'?0x262b38:S.fur,[side*.39,S.ears==='rabbit'?.63:.53,0],S.ears==='rabbit'?[.15,.42,.125]:S.ears==='fox'||S.ears==='owl'?[.17,.23,.14]:[.22,.23,.14]);
  shape(head,0x2a2333,[side*.21,.19,.450],[.073,.10,.045]);
 }
 shape(head,S.nose,[0,.055,.585],[.135,.10,.095]);if(kind==='rabbit'||kind==='beaver')box(head,0xfffbef,[0,-.17,.56],[.19,.13,.06],false);
 shape(tail,S.fur,[0,.09,S.tail==='fox'||S.tail==='fluff'?-.44:-.28],['fox','fluff','raccoon'].includes(S.tail)?[.22,.32,.50]:[.20,.17,.22]);
 return {root,hips,spine,head,tail,arms,legs,style:S};
}
// Keep every original mesh, bone and material, but submit repeated opaque
// parts as instances. This also covers the detailed guests and ranger rigs.
// Preserve each part's exact shadow flags and visibility of all ancestors.
// Canvas software rendering still uses the original scene hierarchy.
function batchCrowd(actors,scene,renderer){
 if(!renderer?.isWebGLRenderer||actors.length===0||!THREE.InstancedMesh)return null;
 const grouped=new Map();
 for(const actor of actors)actor.root.traverse(o=>{
  if(!o.isMesh||o===actor.danger||Array.isArray(o.material)||o.material.transparent)return;
  // Guests never carry construction gear; leave hidden subtrees untouched.
  const path=[];for(let p=o;p&&p!==actor.root;p=p.parent)path.push(p);
  if(path.some(p=>!p.visible))return;
  const key=o.geometry.uuid+':'+o.material.uuid+':'+Number(o.castShadow)+':'+Number(o.receiveShadow);
  if(!grouped.has(key))grouped.set(key,{geometry:o.geometry,material:o.material,castShadow:o.castShadow,receiveShadow:o.receiveShadow,parts:[]});
  grouped.get(key).parts.push({actor,mesh:o,path,layerMask:o.layers.mask});
 });
 // A singleton does not benefit from instancing.
 const entries=[...grouped.values()].filter(e=>e.parts.length>1);
 for(const entry of entries){
  for(const {mesh} of entry.parts){mesh.layers.disable(0);mesh.updateMatrix();mesh.matrixAutoUpdate=false}
  entry.batch=new THREE.InstancedMesh(entry.geometry,entry.material,entry.parts.length);entry.batch.name="Audience instances";entry.batch.frustumCulled=false;entry.batch.castShadow=entry.castShadow;entry.batch.receiveShadow=entry.receiveShadow;entry.batch.count=0;entry.batch.instanceMatrix.setUsage(THREE.DynamicDrawUsage);scene.add(entry.batch)
 }
 const roots=new Set(entries.flatMap(e=>e.parts.map(p=>p.actor))),dayRoots=[...roots].filter(a=>a.danger);
 for(const e of entries)e.dayParts=e.parts.filter(p=>p.actor.danger);
 // Roots are updated explicitly above the GPU buffer upload; prevent Three
 // from walking the same bones and meshes a second time during scene render.
 for(const actor of roots)actor.root.matrixWorldAutoUpdate=false;
 return {update(party=true){for(const actor of party?roots:dayRoots)if(actor.root.visible)actor.root.updateMatrixWorld(true);for(const {batch,parts,dayParts} of entries){let n=0;for(const {actor,mesh,path} of party?parts:dayParts)if(actor.root.visible&&path.every(p=>p.visible))batch.setMatrixAt(n++,mesh.matrixWorld);batch.count=n;batch.visible=n>0;if(n>0)batch.instanceMatrix.needsUpdate=true}},dispose(){for(const actor of roots)actor.root.matrixWorldAutoUpdate=true;for(const {batch,parts} of entries){for(const {mesh,layerMask} of parts){mesh.layers.mask=layerMask;mesh.matrixAutoUpdate=true}scene.remove(batch);batch.dispose?.()}}};
}
// Persistent spatial instance groups for both daylight construction and party.
// Every original geometry, material, transform and shadow flag is retained.
// Hidden/visible planks, stumps and tree crowns change only the affected buffers;
// falling tree trunks stay as original animated meshes until the fall completes.
// Picking keeps the original meshes on a dedicated layer not seen by the camera.
function batchPartyScenery(scene,renderer,roots,marks){
 if(!renderer?.isWebGLRenderer||!THREE.InstancedMesh)return null;
 scene.updateMatrixWorld(true);
 const byRoot=new Map([...marks.values()].map(m=>[m.root,m])),groups=new Map(),entries=[],metas=[];
 for(const root of roots){
  const mark=byRoot.get(root),meta={root,mark,key:-1,falling:false,entries:new Set()};metas.push(meta);
  root.traverse(o=>{
   if(!o.isMesh||o.isInstancedMesh||o===mark?.circle||Array.isArray(o.material)||o.material.transparent||o.material.userData?.clubEmitter||!o.layers.isEnabled(0))return;
   const path=[];for(let q=o;q;q=q.parent){path.push(q);if(q===root)break}
   const e=o.matrixWorld.elements,chunk=Math.floor(e[12]/14)+':'+Math.floor(e[14]/14);
   const key=o.geometry.uuid+':'+o.material.uuid+':'+Number(o.castShadow)+':'+Number(o.receiveShadow)+':'+chunk;
   if(!groups.has(key))groups.set(key,{geometry:o.geometry,material:o.material,castShadow:o.castShadow,receiveShadow:o.receiveShadow,parts:[],dirty:true});
   groups.get(key).parts.push({mesh:o,meta,path,animated:!!mark&&path.includes(mark.trunk),matrix:o.matrixWorld.clone(),layerMask:o.layers.mask,auto:o.matrixAutoUpdate});
  });
 }
 for(const entry of groups.values()){
  if(entry.parts.length<2)continue;
  const batch=new THREE.InstancedMesh(entry.geometry,entry.material,entry.parts.length);
  batch.name='Persistent scenery instances';batch.castShadow=entry.castShadow;batch.receiveShadow=entry.receiveShadow;batch.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  entry.parts.forEach(({mesh,meta,matrix},i)=>{batch.setMatrixAt(i,matrix);mesh.layers.disable(0);mesh.layers.enable(2);mesh.updateMatrix();mesh.matrixAutoUpdate=false;meta.entries.add(entry)});
  // Bounds will be evaluated only when this chunk's visible membership changes.
  batch.count=0;batch.visible=false;entry.batch=batch;scene.add(batch);entries.push(entry);
 }
 function update(){
  for(const meta of metas){const {root,mark}=meta;const falling=!!mark&&mark.fall>0&&mark.fall<.99,key=Number(root.visible)+(mark?(Number(mark.trunk.visible)<<1)+(Number(mark.stump.visible)<<2)+(Number(falling)<<3):0);if(meta.key===key)continue;meta.key=key;meta.falling=falling;for(const entry of meta.entries)entry.dirty=true}
  for(const entry of entries){if(!entry.dirty)continue;entry.dirty=false;const {batch,parts}=entry;let n=0;
   for(const p of parts){const {mesh,meta,animated,path,matrix}=p;const moving=animated&&meta.falling;
    if(moving)mesh.layers.enable(0);else mesh.layers.disable(0);
    if(!moving&&path.every(o=>o.visible))batch.setMatrixAt(n++,matrix);
   }
   batch.count=n;batch.visible=n>0;if(n>0){batch.computeBoundingSphere();batch.instanceMatrix.needsUpdate=true}
  }
 }
 update();
 return {update,dispose(){for(const {batch,parts} of entries){for(const {mesh,layerMask,auto} of parts){mesh.layers.mask=layerMask;mesh.matrixAutoUpdate=auto}scene.remove(batch);batch.dispose?.()}}};
}
const TAU=Math.PI*2;
const clip=(n,a,b)=>Math.max(a,Math.min(b,n));
const smooth=u=>{u=clip(u,0,1);return u*u*(3-2*u)};
function danceTarget(cue){const raw=typeof cue==='object'&&cue?cue:{energy:cue};const energy=clip(Number(raw.energy)||0,0,1),bpm=clip(Number(raw.bpm)||128,60,200),rate=clip(Number(raw.rate)||1,.72,1.28),effective=bpm*rate;
 const half=smooth((effective-108)/48),hz=clip((effective/120)*(1-half*.5),.38,1.08);return {hz,energy}}
// Stable, distinct movement personalities. None contains a high-frequency shake.
const danceProfiles=[
 {sway:.126,bend:.042,twist:.10,arm:.32,lift:.30,head:.055,tail:.18,style:0}, // rabbit: soft bounce
 {sway:.13,bend:.025,twist:.15,arm:.24,lift:.24,head:.05,tail:.24,style:1}, // fox: side groove
 {sway:.095,bend:.025,twist:.075,arm:.20,lift:.18,head:.040,tail:.10,style:2}, // bear: weighty swing
 {sway:.12,bend:.038,twist:.11,arm:.34,lift:.32,head:.06,tail:.25,style:3}, // squirrel
 {sway:.105,bend:.032,twist:.09,arm:.28,lift:.17,head:.045,tail:.12,style:4}, // panda: hands together
 {sway:.12,bend:.03,twist:.13,arm:.26,lift:.25,head:.055,tail:.19,style:5}, // raccoon
 {sway:.085,bend:.024,twist:.095,arm:.19,lift:.36,head:.044,tail:.10,style:6}, // owl: relaxed wings
 {sway:.119,bend:.038,twist:.11,arm:.29,lift:.27,head:.052,tail:.17,style:7} // second rabbit: different phrasing
];
function memoryPose(r){return {hips:r.hips.position.clone(),hipRot:r.hips.rotation.clone(),spine:r.spine.rotation.clone(),head:r.head.rotation.clone(),tail:r.tail.rotation.clone(),arms:r.arms.map(a=>[a.shoulder.rotation.clone(),a.elbow.rotation.clone()]),legs:r.legs.map(l=>[l.thigh.rotation.clone(),l.knee.rotation.clone()])}}
function blendPose(r,from,k){const mix=(v,a)=>{v.x=a.x+(v.x-a.x)*k;v.y=a.y+(v.y-a.y)*k;v.z=a.z+(v.z-a.z)*k};mix(r.hips.position,from.hips);mix(r.hips.rotation,from.hipRot);mix(r.spine.rotation,from.spine);mix(r.head.rotation,from.head);mix(r.tail.rotation,from.tail);r.arms.forEach((a,i)=>{mix(a.shoulder.rotation,from.arms[i][0]);mix(a.elbow.rotation,from.arms[i][1])});r.legs.forEach((l,i)=>{mix(l.thigh.rotation,from.legs[i][0]);mix(l.knee.rotation,from.legs[i][1])})}
function danceMotion(r,mode,t,cue,seed){const target=danceTarget(cue),s=r._danceState,active=cue?.dancing!==false;
 // Initial phase is a stable per-character offset, not t*speed. Integrate small time deltas.
 // After background/suspended rendering, ignore large wall-clock gaps instead of jumping poses.
 const delta=t-s.last,dt=Number.isFinite(delta)&&delta>=0&&delta<.75?Math.min(delta,.12):0;s.last=t;s.age+=dt;s.mix+=(Number(active)-s.mix)*(1-Math.exp(-dt/(active?.20:.23)));s.hz+=(target.hz-s.hz)*(1-Math.exp(-dt/0.55));s.energy+=(target.energy-s.energy)*(1-Math.exp(-dt/0.38));s.phase=(s.phase+TAU*s.hz*dt*Math.max(s.mix,active?.20:0))%TAU;
 const p=s.phase,drive=.68+.32*s.energy,q=danceProfiles[((seed%8)+8)%8],dj=mode==='dj',show=choreography(Number(cue?.clock)||s.age*2,seed),sync=dj?0:show.group;
 const mix=(a,b)=>a+(b-a)*sync,slide=mix(Math.sin(p),Math.sin(show.p)),bounce=mix(.5-.5*Math.cos(p*2),.5-.5*Math.cos(show.p*2)),cross=mix(Math.sin(p+.68),Math.sin(show.p+.68));
 const shift=(dj?.038:q.sway)*slide*drive,bend=(dj?.015:q.bend)*bounce*drive;
 r.hips.position.set(shift,.77-.012-bend,0);r.hips.rotation.z=.034*slide*drive;
 r.spine.rotation.x=-.035-.065*bounce*drive;r.spine.rotation.z=-(dj?.07:.16)*slide*drive;r.spine.rotation.y=(dj?.085:q.twist+sync*.20)*cross*drive;
 r.head.rotation.x=.025+.055*Math.sin(p*2-.5)*drive;r.head.rotation.z=.032*slide*drive;r.head.rotation.y=-(dj?.05:q.head)*Math.sin(p+.9)*drive;
 r.tail.rotation.x=.08+q.tail*.48*Math.sin(p+.5)*drive;r.tail.rotation.y=q.tail*.42*Math.sin(p-.6)*drive;
 r.legs.forEach(({thigh,knee,side})=>{
  const free=.5-.5*side*slide,soft=free*free; // weight stays on one foot while the other heel rolls
  thigh.rotation.x=-.06+(dj?.055:.19)*Math.sin(p+side*.8)*soft*drive;
  thigh.rotation.z=-shift/.64+side*.05;thigh.rotation.y=side*.035*cross;
  knee.rotation.x=.10+(dj?.07:.15+q.bend*2.15)*soft*bounce*drive;knee.rotation.z=shift/.85;
 });
 if(!dj){
  // Plant the lower heel in local actor-space: no full-body pogo bouncing or buried feet.
  // The small remaining rise comes from the flexed knee, not from beat spikes.
  let lowest=Infinity;for(const {thigh,knee} of r.legs){const sole=new THREE.Vector3(0,-.425,.10).applyEuler(knee.rotation).add(knee.position).applyEuler(thigh.rotation).add(thigh.position).applyEuler(r.hips.rotation);lowest=Math.min(lowest,sole.y)}
  r.hips.position.y=-lowest+.006+.008*(1-bounce);
 }
 r.arms.forEach(({shoulder,elbow,side})=>{
  const handPhase=p+side*1.15+q.style*.24,hand=Math.sin(handPhase),raise=.5+.5*Math.sin(handPhase+.72),alternate=.5+.5*side*slide;
  if(dj){ // hands remain by the mixer, one hand rolls a control while the other follows the beat
   shoulder.rotation.x=-1.05-.12*hand*drive;shoulder.rotation.z=side*(.18+.075*raise*drive);shoulder.rotation.y=side*.055*cross;elbow.rotation.x=-.43-.13*alternate*drive;
  }else if(q.style===4){ // panda: relaxed hands nearer the chest
   shoulder.rotation.x=-.58+q.arm*.55*hand*drive;shoulder.rotation.z=side*(.36+q.lift*raise*drive);shoulder.rotation.y=-side*.14*raise;elbow.rotation.x=-.74-.17*alternate*drive;
  }else if(q.style===6){ // owl: gently unfolding separate wings
   shoulder.rotation.x=-.25+q.arm*hand*drive;shoulder.rotation.z=side*(.55+q.lift*raise*drive);shoulder.rotation.y=side*.08*cross;elbow.rotation.x=-.38-.12*alternate*drive;
  }else{
   shoulder.rotation.x=-.38+q.arm*hand*drive;shoulder.rotation.z=side*(.37+q.lift*raise*drive);shoulder.rotation.y=side*.075*Math.sin(handPhase+.3);elbow.rotation.x=-.52-.21*alternate*drive;
  }
  if(!dj){
   // Individual accents between coordinated phrases. Raise the actual
   // shoulder/elbow joints, never stretch a texture or lift the entire body.
   const flourish=smooth((.5+.5*Math.sin(s.age*1.65+seed*.8+side*.65)-.43)/.46)*.84;
   const wave=.5+.5*Math.sin(show.p+side*.8),overhead=.5+.5*Math.sin(show.p+side*.8);
   const targetZ=side*(1.72+.80*overhead),targetX=-.30-.26*Math.cos(show.p+side*.55);
   let v=Math.max(sync,flourish*(1-sync));let iz=side*(1.45+.70*raise),ix=-.33-.40*hand;
   shoulder.rotation.z+=( (iz+(targetZ-iz)*sync)-shoulder.rotation.z)*v;
   shoulder.rotation.x+=((ix+(targetX-ix)*sync)-shoulder.rotation.x)*v;
   shoulder.rotation.y+=(-side*.16*wave-shoulder.rotation.y)*sync;
   elbow.rotation.x+=(-.22-.48*(.5+.5*Math.cos(show.p+side*.7))-elbow.rotation.x)*v;
  }
 });
 // Rest pose keeps feet planted, hands quiet, a tiny breathing sway in torso.
 const rest=s.rest,waiting=idleAction(t,seed,!!cue?.reduced,dj),g=waiting.gesture,side=waiting.side;
 // Weight shift uses a tiny analytical counter-angle in each leg: the
 // soles stay exactly in place despite the pelvis moving left or right.
 const legLen=.725,legAngle=-Math.asin(waiting.shift/legLen);
 rest.hips.x=waiting.shift;rest.hips.y=s.restY-legLen*(1-Math.cos(legAngle));
 rest.spine.set(waiting.breath,0,waiting.sway);rest.head.set(0,waiting.look,0);
 for(let i=0;i<2;i++){let b=r.arms[i].side;rest.arms[i][0].set(0,0,b*.14);rest.arms[i][1].set(-.14,0,0);rest.legs[i][0].set(0,0,legAngle);rest.legs[i][1].set(0,0,0)}
 const [hand,forearm]=rest.arms[side>0?1:0];
 if(waiting.kind==='look'){rest.head.y+=side*.24*g;rest.head.z+=side*.045*g}
 else if(waiting.kind==='scratch'){hand.x=-1.72*g;hand.z=side*(.14-.075*g);forearm.x=-.14-1.08*g+.10*waiting.detail;forearm.z=-side*.20*g;rest.head.z-=side*.08*g}
 else if(waiting.kind==='wrist'){hand.x=-.60*g;hand.z=side*(.14+.15*g);forearm.x=-.14-1.04*g;rest.head.x=.16*g;rest.head.y+=side*.14*g}
 else if(waiting.kind==='brush'){hand.x=.20*g;forearm.x=-.14-.22*g;rest.spine.x+=.10*g;rest.head.x=.15*g}
 else if(waiting.kind==='deck'){rest.head.x=.17*g;rest.head.y+=side*.16*g;hand.x=-.72*g;forearm.x=-.14-.25*g}
 // Only the two chosen seated neighbours get a brief, asynchronous comic
 // reaction. Smooth envelope, planted feet, no dance beat and no audio.
 const reaction=cue?.waitingReaction;if(!dj&&!active&&!cue?.reduced&&reaction?.amount>0){
  const v=clip(reaction.amount,0,1),dir=reaction.side<0?-1:1,[arm,elbow]=rest.arms[dir>0?1:0];
  rest.head.y+=dir*.30*v;rest.spine.y+=dir*.11*v;
  if(reaction.kind==='laugh'){rest.head.x+=.16*v;rest.spine.x+=.09*v;rest.spine.z+=dir*.026*v;arm.x+=(-.78-arm.x)*v;arm.z+=(dir*.23-arm.z)*v;elbow.x+=(-1.24-elbow.x)*v}
  else if(reaction.kind==='mime'){rest.head.z+=dir*.06*v;arm.x+=(-.22-arm.x)*v;arm.z+=(dir*.62-arm.z)*v;elbow.x+=(-.49-elbow.x)*v}
 }
 blendPose(r,rest,s.mix<.009?0:s.mix);
 if(s.age<.52)blendPose(r,s.from,smooth(s.age/.52));else s.from=null;
}

export function animateActor(r,mode,t,beat=0,seed=0){
 const k=t+seed*.31,w=mode==='run'?11:mode==='walk'||mode==='carry'?8:4.7;
 const grooving=mode==='dance'||mode==='dj';if(grooving){if(!r._danceState||r._danceState.mode!==mode){const target=danceTarget(beat);r._danceState={mode,last:t,age:0,hz:target.hz,energy:0,mix:0,phase:(seed*.91+.35)%TAU,from:memoryPose(r),rest:null}}}else r._danceState=null;
 r.hips.position.set(0,.77,0);r.hips.rotation.set(0,0,0);r.spine.rotation.set(0,0,0);r.head.rotation.set(0,0,0);r.tail.rotation.set(.05,0,0);
 r.arms.forEach(({shoulder,elbow,side})=>{shoulder.rotation.set(0,0,side*.14);elbow.rotation.set(-.14,0,0)});
 r.legs.forEach(({thigh,knee})=>{thigh.rotation.set(0,0,0);knee.rotation.set(0,0,0)});
 if(mode==='walk'||mode==='run'||mode==='carry'){
  let a=Math.sin(k*w),amp=mode==='run'?.78:.50;
  r.hips.position.y+=Math.abs(a)*.06;r.spine.rotation.x=-.15;r.spine.rotation.z=a*.045;r.head.rotation.x=.09;r.tail.rotation.x=.05+a*.14;
  r.legs.forEach(({thigh,knee,side})=>{thigh.rotation.x=side*a*amp;knee.rotation.x=Math.max(0,-side*a)*.50});
  r.arms.forEach(({shoulder,elbow,side})=>{shoulder.rotation.x=side*-a*.53;elbow.rotation.x=-.22});
  if(mode==='carry')r.arms.forEach(({shoulder,elbow,side})=>{shoulder.rotation.x=-1.05;shoulder.rotation.z=side*.24;elbow.rotation.x=-.46});
 }else if(mode==='cut'){
  const a=Math.sin(k*17);r.spine.rotation.x=.24+.17*a;r.head.rotation.x=.12+.15*a;
  r.arms.forEach(({shoulder,elbow,side})=>{shoulder.rotation.x=-1.05+.3*a;shoulder.rotation.z=side*.15;elbow.rotation.x=-.60});
  r.tail.rotation.x=-.18+.16*a;
 }else if(mode==='pick'||mode==='drop'){
  r.spine.rotation.x=.27+.14*Math.sin(k*7);r.legs.forEach(({thigh,knee})=>{thigh.rotation.x=-.18;knee.rotation.x=.32});
  r.arms.forEach(({shoulder,elbow})=>{shoulder.rotation.x=-1.1;elbow.rotation.x=-.72});
 }else if(grooving){
  if(!r._danceState.rest){r._danceState.rest=memoryPose(r);const rest=r._danceState.rest;let lowest=Infinity;for(const {thigh,knee} of r.legs){const sole=new THREE.Vector3(0,-.425,.10).add(knee.position).add(thigh.position);lowest=Math.min(lowest,sole.y)}rest.hips.y=-lowest+.006;r._danceState.restY=rest.hips.y;}
  danceMotion(r,mode,t,beat,seed);
 }else{
  r.spine.rotation.z=.018*Math.sin(k*2);r.head.rotation.y=.10*Math.sin(k*.9);r.tail.rotation.x=.10*Math.sin(k*1.4);
 }
}
function makeStumpLog(length=1.5,r=.22){
 let o=new THREE.Group();cyl(o,0x946640,[0,0,0],[r,length,r]);for(const sign of [-1,1]){
  cyl(o,0xe3b87c,[0,sign*(length/2+.006),0],[r*.92,.012,r*.92],1,1,false);
  for(const size of [.43,.76]){let rr=mesh(torGeo(),mat(0xb88144),[0,sign*(length/2+.014),0],[r*size,r*size,r*size],o,false);rr.rotation.x=-Math.PI/2;}
 }return o
}
function tree(x,z,seed=0,marked=false){
 let root=new THREE.Group();root.position.set(x,0,z);let trunk=new THREE.Group();root.add(trunk);const h=marked?3.9:3.3+(seed%4)*.26;
 cyl(trunk,0x936241,[0,h*.37,0],[.265,h*.74,.265],.65,1);
 if(seed%3===0){ // conifers interspersed with broadleaf forest
  let colors=marked?[0x3c8e50,0x4ca157,0x71b56b]:[0x306c47,0x478b50,0x5ca65d];
  for(let i=0;i<3;i++){let size=1.22-i*.22;cyl(trunk,colors[i],[0,h*.54+i*.63,0],[size,1.8-i*.05,size],0,1)}
 }else{
  for(const dir of [-1,1])lineRod(trunk,0x936241,[0,h*.6,0],[dir*.78,h*.88,.03],.07);
  for(let i=0;i<4;i++){let a=i*1.9+seed;ico(trunk,marked?0x75b364:[0x468f58,0x65a964,0x38734e,0x72aa51][(seed+i)%4],[Math.cos(a)*.60,h*.74+i*.20,Math.sin(a)*.61],[.92,1.10,.86]);}
  ico(trunk,marked?0x96c269:0x75b367,[0,h*.99,0],[.99,1.03,.96]);
 }
 if(marked){cyl(trunk,mat(0xe4bb54,{emissive:0x815117,emissiveIntensity:.4}),[0,.5,0],[.28,.16,.28]);}
 return {root,trunk}
}
export function worker(variant=0){
 let root=new THREE.Group(),hip=bone('pelvis',root,[0,.84,0]),sp=bone('chest',hip,[0,.25,0]),head=bone('head',sp,[0,.56,0]),arms=[],legs=[],elbows=[],knees=[];
 const jacket=[0x607a4f,0x58788b,0x9a7848][variant%3],stripe=[0x94a974,0xe0cc7a,0xd1ad71][variant%3],denim=[0x344653,0x3c4656,0x4c4840][variant%3];
 // Solid pelvis overlaps the chest and both hip joints; proper work overalls.
 ell(hip,denim,[0,.045,0],[.35,.265,.255]);ell(sp,jacket,[0,.20,0],[.34,.42,.27]);
 box(sp,denim,[0,.077,.232],[.48,.46,.115],false);
 box(sp,0x263741,[0,.11,.305],[.245,.19,.04],false);
 box(sp,stripe,[0,.204,.31],[.252,.032,.04],false);
 for(const side of [-1,1]){box(sp,denim,[side*.19,.39,.218],[.102,.40,.10],false);ell(sp,stripe,[side*.19,.259,.297],[.046,.046,.026],false)}
 ell(head,0xeac098,[0,.12,0],[.25,.29,.23]);ell(head,0xd99076,[0,.11,.22],[.06,.06,.04],false);
 ell(head,[0x7d8f52,0x416174,0xb08a4d][variant%3],[0,.31,0],[.31,.19,.29]);ell(head,0x4c603c,[0,.26,.06],[.35,.045,.36],false);
 for(const side of [-1,1]){
  ell(head,0x40362f,[side*.105,.145,.207],[.035,.051,.035],false);
  let arm=bone('shoulder',sp,[side*.31,.40,0]);ell(arm,jacket,[0,-.13,0],[.15,.225,.14]);let elbow=bone('elbow',arm,[0,-.30,0]);ell(elbow,jacket,[0,-.10,0],[.125,.17,.13]);ell(elbow,0xd4bea0,[0,-.24,.015],[.105,.10,.11]);arms.push(arm);elbows.push(elbow);
  let thigh=bone('hip joint',hip,[side*.165,-.095,0]);ell(thigh,denim,[0,-.135,0],[.155,.225,.16]);let knee=bone('knee',thigh,[0,-.31,0]);ell(knee,denim,[0,-.135,0],[.132,.205,.135]);ell(knee,0x40382e,[0,-.31,.065],[.145,.112,.23]);legs.push(thigh);knees.push(knee);
 }return {root,hip,sp,head,arms,legs,elbows,knees}
}
function crateObj(color=0x5acdff,name='gear'){
 let g=new THREE.Group();g.name=name;box(g,0x344259,[0,.45,0],[.70,.80,.62]);box(g,color,[0,.865,0],[.77,.12,.68]);
 for(const x of [-.24,.24])box(g,0xbfd9d8,[x,.45,.33],[.065,.72,.07],false);
 const belt=mesh(torGeo(),mat(color,{emissive:color,emissiveIntensity:.6}),[0,.44,.36],[.14,.14,.14],g,false);return g;
}
function makeConcertScreen(parent,{x,y,z,w,h,mode='brand'}){
 const group=new THREE.Group();group.name='Concert LED '+mode;group.position.set(x,y,z);parent.add(group);
 const frame=box(group,0x293449,[0,0,0],[w+.13,h+.13,.16],false);
 const canvas=document.createElement('canvas');canvas.width=320;canvas.height=144;const c=canvas.getContext('2d');
 const tex=new THREE.CanvasTexture(canvas);tex.colorSpace=THREE.SRGBColorSpace;tex.generateMipmaps=false;tex.minFilter=THREE.LinearFilter;
 const material=new THREE.MeshBasicMaterial({color:0xffffff,map:tex,toneMapped:false,side:THREE.FrontSide});material.userData.clubEmitter=true;const panel=mesh(new THREE.PlaneGeometry(w,h),material,[0,0,.09],[1,1,1],group,false);panel.name='Animated concert screen '+mode;
 function neon(color){const m=new THREE.MeshBasicMaterial({color,toneMapped:false,fog:false,side:THREE.DoubleSide});m.userData.clubEmitter=true;return m}
 const edge=neon(0x64eaff);for(let sy of [-1,1])box(group,edge,[0,sy*(h/2+.055),.10],[w+.05,.055,.04],false);for(let sx of [-1,1])box(group,edge,[sx*(w/2+.055),0,.10],[.055,h+.05,.04],false);
 const word=mode==='brand'?'CRAZY BOBR':mode==='left'?'DANCE':'RAVE',advance=w*.84/word.length,letterW=advance*.72,letterH=mode==='brand'?h*.28:h*.18,total=(word.length-1)*advance+letterW,paths=[];
 for(let i=0;i<word.length;i++)for(const stroke of CLUB_GLYPHS[word[i]]||[])paths.push(stroke.map(([xx,yy])=>[-total/2+i*advance+xx*letterW,(yy-.5)*letterH+(mode==='brand'?0:h*.34)]));
 const haloMat=neon(0x8744ca),logoMat=neon(0xffe6fa),haloGeo=neonStrokeGeometry(paths,mode==='brand'?.085:.045),logoGeo=neonStrokeGeometry(paths,mode==='brand'?.038:.022);mesh(haloGeo,haloMat,[0,0,.105],[1,1,1],group,false);mesh(logoGeo,logoMat,[0,0,.109],[1,1,1],group,false);
 let last=-Infinity,lastActive=false;
 function draw(phase=0,energy=0,active=false,t=0){if(!c)return;if(active&&t-last<.12)return;if(!active&&last!==-Infinity&&!lastActive)return;last=t;lastActive=active;c.fillStyle='#111627';c.fillRect(0,0,320,144);const colors=['#41d9de','#b768ff','#fa5d98','#f9ca68'];
  for(let i=0;i<20;i++){let p=active?phase:0,a=.5+.5*Math.sin(i*.72+p*1.1),height=6+(active?(12+energy*28)*a:5*a);c.fillStyle=colors[i%4];c.globalAlpha=.22+(active?.35*energy:0);c.fillRect(i*16+3,144-height,10,height);c.globalAlpha=.46;c.fillRect(i*16+3,0,10,Math.max(3,height*.30));}
  c.globalAlpha=1;c.strokeStyle='#2e4969';c.lineWidth=1;for(let i=0;i<5;i++){c.beginPath();c.moveTo(0,18+i*24);c.lineTo(320,15+i*24);c.stroke()}
  if(mode==='brand'){for(let i=0;i<5;i++){let r=21+i*12+(active?energy*6:0);c.strokeStyle=colors[i%4];c.globalAlpha=.16;c.lineWidth=2;c.beginPath();c.arc(160,74,r,0,Math.PI*2);c.stroke()}}
  else {for(let j=0;j<3;j++){let cx=72+j*88,cy=76,beat=active?Math.sin(phase*2+j*.8):0;let color=colors[(j+(mode==='left'?0:2))%4];c.globalAlpha=.85;c.fillStyle=color;c.strokeStyle=color;c.lineWidth=5;c.beginPath();c.arc(cx,cy-24,9,0,Math.PI*2);c.fill();c.beginPath();c.moveTo(cx-7,cy-31);c.lineTo(cx-10,cy-44);c.lineTo(cx-1,cy-32);c.fill();c.beginPath();c.moveTo(cx+7,cy-31);c.lineTo(cx+10,cy-44);c.lineTo(cx+1,cy-32);c.fill();c.beginPath();c.moveTo(cx,cy-15);c.lineTo(cx,cy+12);c.moveTo(cx,cy-8);c.lineTo(cx-20,cy-15-12*beat);c.moveTo(cx,cy-8);c.lineTo(cx+20,cy-15+12*beat);c.moveTo(cx,cy+12);c.lineTo(cx-12-5*beat,cy+29);c.moveTo(cx,cy+12);c.lineTo(cx+12+5*beat,cy+29);c.stroke()}}
  c.globalAlpha=1;tex.needsUpdate=true;
 }draw();return {group,draw,dispose(){tex.dispose();material.dispose();panel.geometry.dispose();haloGeo.dispose();logoGeo.dispose();haloMat.dispose();logoMat.dispose();edge.dispose()}};
}
// Local static hardware batches move with the stage and preserve build-group
// visibility. No extra light sources or shadow maps are allocated.
function batchHardware(group,renderer){
 if(!renderer?.isWebGLRenderer||!THREE.InstancedMesh)return;
 group.updateMatrixWorld(true);const inverse=new THREE.Matrix4().copy(group.matrixWorld).invert(),groups=new Map();
 group.traverse(o=>{if(!o.isMesh||o.isInstancedMesh||o.material.transparent||Array.isArray(o.material)||o.material.userData?.clubEmitter)return;const k=o.geometry.uuid+':'+o.material.uuid+':'+Number(o.castShadow)+':'+Number(o.receiveShadow);if(!groups.has(k))groups.set(k,[]);groups.get(k).push(o)});
 for(const arr of groups.values()){if(arr.length<2)continue;const a=arr[0],batch=new THREE.InstancedMesh(a.geometry,a.material,arr.length);batch.name='Batched concert equipment';batch.castShadow=a.castShadow;batch.receiveShadow=a.receiveShadow;
  arr.forEach((o,i)=>{batch.setMatrixAt(i,new THREE.Matrix4().multiplyMatrices(inverse,o.matrixWorld));o.layers.disable(0)});batch.instanceMatrix.needsUpdate=true;batch.computeBoundingSphere();group.add(batch);
 }
}
// Stage architecture spans many individually revealed planks. Once fully
// completed, use identical local instanced geometry (keeps moving DJ/lighting
// and animated video separate). The exact original meshes return on restart.
function batchFinishedStage(g,roots,renderer){
 if(!renderer?.isWebGLRenderer||!THREE.InstancedMesh)return null;
 g.updateMatrixWorld(true);const inv=new THREE.Matrix4().copy(g.matrixWorld).invert(),groups=new Map(),entries=[];
 for(const root of roots)root.traverse(o=>{if(!o.isMesh||o.isInstancedMesh||!o.layers.isEnabled(0)||Array.isArray(o.material)||o.material.transparent||o.material.userData?.clubEmitter)return;let k=o.geometry.uuid+':'+o.material.uuid+':'+Number(o.castShadow)+':'+Number(o.receiveShadow);if(!groups.has(k))groups.set(k,[]);groups.get(k).push(o)});
 for(const arr of groups.values()){if(arr.length<2)continue;const a=arr[0],b=new THREE.InstancedMesh(a.geometry,a.material,arr.length);b.name='Completed stage instances';b.castShadow=a.castShadow;b.receiveShadow=a.receiveShadow;
  arr.forEach((o,i)=>b.setMatrixAt(i,new THREE.Matrix4().multiplyMatrices(inv,o.matrixWorld)));b.instanceMatrix.needsUpdate=true;b.computeBoundingSphere();b.visible=false;g.add(b);entries.push({arr,b})}
 let last=false;
 return {update(on){if(on===last)return;last=on;for(const {arr,b} of entries){b.visible=on;for(const m of arr)if(on)m.layers.disable(0);else m.layers.enable(0)}},dispose(){for(const {arr,b} of entries){arr.forEach(m=>m.layers.enable(0));g.remove(b);b.dispose?.()}}}
}
function makeStage(scene,L,renderer){
 const g=new THREE.Group(),showStage=partyStage(L),design=stageDesign(L),screens=[];g.name='DJ stage assembly';g.position.set(L.stage.x,0,L.stage.z);scene.add(g);
 let deck=box(g,0x5a4a43,[0,.20,0],[5.3,.4,3.8]);
 // Real timber wing decks grow by one plank strip each side at every tier.
 const extra=design.half-2.65;if(extra>.01)for(let side of [-1,1]){const wx=side*(2.65+extra/2),cz=(design.wingRear+design.wingFront)/2,dz=design.wingFront-design.wingRear;let wing=box(g,0x493947,[wx,.20,cz],[extra,.4,dz]);wing.name='Stage wing timber '+side;const strips=design.tier-1;for(let j=0;j<strips;j++){const x=side*(2.65+extra*(j+.5)/strips);let plank=box(g,j%2?0xa17042:0xad804c,[x,.435,cz],[Math.max(.05,extra/strips-.025),.06,dz-.04]);plank.name='Extension plank '+side+' '+j}
 for(const zz of [design.wingRear+.15,design.wingFront-.15])box(g,0x4c3b42,[side*(design.half-.14),.20,zz],[.20,.43,.20]);box(g,mat(0x2fbdd0,{emissive:0x2496ca,emissiveIntensity:.65}),[wx,.29,design.wingFront+.016],[extra-.04,.085,.025],false)}
 for(let i=0;i<12;i++)box(g,i%2?0xa17042:0xad804c,[0,.435,-1.76+i*.32],[5.25,.06,.30]);
 for(const x of [-2.57,2.57]){box(g,0x514c67,[x,.47,0],[.1,.14,3.75]);for(let z=-1.65;z<1.8;z+=.42)ell(g,mat(0xffcc63,{emissive:0xffaa44,emissiveIntensity:1}),[x,.56,z],[.07,.05,.07],false);}
 const trussHalf=design.half-.25,postXs=design.tier>=4?[-trussHalf,-2.4,2.4,trussHalf]:[-trussHalf,trussHalf];
 for(const x of [...new Set(postXs)]){const rear=Math.abs(x)>2.65?-1.03:-1.55;cyl(g,0x524960,[x,(design.truss+.30)/2,rear],[.115,design.truss-.30,.115]);ell(g,0xffcb6d,[x,design.truss+.05,rear],[.20,.20,.20]);}
 lineRod(g,0x544d6d,[-trussHalf,design.truss,-1.03],[trussHalf,design.truss,-1.03],.10);for(const x of [...new Set(postXs)])if(Math.abs(x)<=2.65)lineRod(g,0x544d6d,[x,design.truss,-1.55],[x,design.truss,-1.03],.095);
 for(let x=-trussHalf+.2;x<trussHalf;x+=.38)ell(g,mat(0xffd278,{emissive:0xffaa3a,emissiveIntensity:1}),[x,design.truss-.11,-1.03],[.085,.085,.085],false);
 if(design.tier>=4)for(let side of [-1,1]){const curtain=new THREE.Group();curtain.name='Concert stage wings curtain '+side;curtain.position.set(side*(design.half-.24),0,-1.12);g.add(curtain);const width=.52+Math.min(.5,(design.tier-4)*.08),height=design.truss-.58;for(let j=0;j<7;j++){const xx=(j-3)*width/7;box(curtain,j%2?0x633657:0x442944,[xx,.45+height/2,Math.cos(j*2.7)*.043],[width/7+.022,height,.14],false)}}
 if(design.backScreen){const width=Math.min(5.1,design.width*.62),height=1.34+.20*(design.tier-3),y=.58+height/2+.40;let mount=new THREE.Group();mount.name='Rear LED screen support';g.add(mount);for(let side of [-1,1])box(mount,0x35384a,[side*(width*.40),y/2,-1.70],[.11,y,.13]);screens.push(makeConcertScreen(mount,{x:0,y,z:-1.70,w:width,h:height,mode:'brand'}))}
 if(design.sideScreens){const width=Math.min(2.40,design.half-2.75),height=1.18+.16*(design.tier-6),y=.88+height/2+.7;for(let side of [-1,1]){let mount=new THREE.Group();mount.name='Side LED video tower '+side;g.add(mount);const x=side*(design.half-width/2-.16);box(mount,0x33394c,[x,y/2,-1.08],[.14,y,.18]);screens.push(makeConcertScreen(mount,{x,y,z:-1.08,w:width,h:height,mode:side<0?'left':'right'}))}}
 // Open festival truss, deliberately no solid roof obscuring Bobr or dancers.
 if(design.tier>=4){
  const canopy=new THREE.Group();canopy.name='Open festival lighting truss';g.add(canopy);
  const hh=design.truss+.54,half=design.half-.09,rear=-1.60,front=.24,span=front-rear;
  for(let side of [-1,1]){
   const x=side*(design.half-.22),zRear=design.wingRear+.15;
   box(canopy,0x35384c,[x,(hh+.45)/2,zRear],[.18,hh-.45,.18],false);
   box(canopy,0x35384c,[x,(hh+.45)/2,1.67],[.18,hh-.45,.18],false);
   lineRod(canopy,0x8e92a8,[x,hh,zRear],[x,hh,1.67],.075);
   lineRod(canopy,0x626e8a,[x,hh-.43,zRear],[x,hh,1.67],.045);
  }
  for(let z of [rear,front,1.67])lineRod(canopy,0x606b85,[-half,hh,z],[half,hh,z],.085);
  for(let x=-half+.25;x<half;x+=.70)lineRod(canopy,0x768099,[x,hh-.18,rear],[x+.22,hh-.18,front],.035);
  const trim=mat(0x42dbff,{emissive:0x28bcd4,emissiveIntensity:.75});box(canopy,trim,[0,hh-.13,front],[half*2,.065,.045],false);
  if(design.tier>=7){const sideTrim=mat(0xbc77ff,{emissive:0x7442cb,emissiveIntensity:.6});for(let side of [-1,1])box(canopy,sideTrim,[side*(half-.04),hh-.10,rear+span/2],[.045,.055,span],false)}
  batchHardware(canopy,renderer);
 }
 const staircase=new THREE.Group();g.add(staircase);box(staircase,0xc09261,[0,.125,2.20],[2.25,.25,.58]);box(staircase,0xa87a4c,[0,.25,1.94],[2.25,.18,.42]);
 const booth=new THREE.Group();g.add(booth);box(booth,0x24263d,[0,.9,.30],[2.58,.86,.92]);box(booth,0x42466a,[0,1.36,.3],[2.72,.10,.98]);
 const neon=box(booth,mat(0x36efc5,{emissive:0x36efc5,emissiveIntensity:1}),[0,.95,.782],[2.25,.055,.025],false);
 const records=[];for(let side of [-1,1]){
  const disc=new THREE.Group();disc.name="DJ record "+side;disc.position.set(side*.73,1.438,.3);booth.add(disc);records.push(disc);
  cyl(disc,0x0f1729,[0,0,0],[.38,.05,.29]);ell(disc,0x44e5bc,[0,.032,0],[.075,.025,.055],false);
  box(disc,0xffd75e,[.23,.032,.02],[.13,.012,.026],false);
  for(let i=0;i<3;i++)box(booth,0xe6b65d,[side*.22,1.44,.04+i*.2],[.07,.035,.075],false);
 }
 if(design.tier>=4){
  const console=new THREE.Group();console.name='Professional DJ mixer';booth.add(console);
  box(console,0x151c29,[0,1.46,.30],[.57,.10,.72],false);
  for(let j=0;j<4;j++){let x=-.20+j*.133;box(console,0x858ba1,[x,1.525,.29],[.023,.014,.37],false);box(console,0x38d9e8,[x,1.54,.12+(j%3)*.10],[.075,.027,.06],false)}
  for(let side of [-1,1]){box(console,0x243b50,[side*.96,1.46,.70],[.47,.10,.18],false);for(let i=0;i<4;i++)box(console,i%2?0xdc5dff:0x69f2d2,[side*.8+i*.10-.15,1.52,.70],[.075,.021,.085],false)}
  if(design.tier>=7)for(let side of [-1,1]){let x=side*1.52;box(console,0x1d2534,[x,.94,.28],[.48,.93,.91],false);box(console,0x61778e,[x,1.45,.29],[.51,.07,.87],false);for(let j=0;j<4;j++)box(console,j%2?0xffbc53:0x48e4d7,[x+(j%2-.5)*.16,1.50,.14+Math.floor(j/2)*.24],[.14,.022,.15],false)}
  batchHardware(console,renderer);
 }
 const sound=new THREE.Group(),speakerRings=[];g.add(sound);
 for(const side of [-1,1]){let x=side*1.91;box(sound,0x242c45,[x,1.34,.83],[.72,1.72,.58]);for(let i=0;i<3;i++){const y=[.86,1.39,1.89][i],color=[0xff3146,0x438aff,0x29ee79][i],r=[.26,.205,.165][i];ell(sound,0x101521,[x,y,1.13],[r+.04,r+.04,.05],false);ell(sound,0x35465b,[x,y,1.16],[r*.58,r*.58,.039],false);
 const material=new THREE.MeshBasicMaterial({color});material.userData.clubEmitter=true;const neon=mesh(geo("club-neon-ring",()=>new THREE.TorusGeometry(1,.19,8,32)),material,[x,y,1.18],[r,r,r],sound,false);neon.name="Club speaker ring "+i;
 const core=new THREE.MeshBasicMaterial({color});core.userData.clubEmitter=true;const cone=ell(sound,core,[x,y,1.196],[r*.53,r*.53,.027],false);cone.name="Speaker LED centre "+side+"-"+i;
 speakerRings.push({material,core,base:new THREE.Color(color),band:i})}}
 if(design.tier>=4){
  const rig=new THREE.Group();rig.name='Concert speaker arrays';sound.add(rig);
  const colorBands=[0xff3146,0x438aff,0x29ee79],mats=colorBands.map(color=>{const m=new THREE.MeshBasicMaterial({color});m.userData.clubEmitter=true;return m});
  for(let band=0;band<3;band++)speakerRings.push({material:mats[band],core:mats[band],base:new THREE.Color(colorBands[band]),band,shared:true});
  for(let side of [-1,1]){const x=side*(design.half-.34),z=.25;
   const modules=design.tier>=9?4:design.tier>=7?3:2;
   for(let j=0;j<modules;j++){const y=(design.tier>=6?1.12:.67)+.43*j;
    box(rig,0x222938,[x,y,z],[.62,.42,.55],false);
    ell(rig,0x121825,[x,y,z+.287],[.29,.19,.04],false);
    const led=mesh(geo("array-led-ring",()=>new THREE.TorusGeometry(1,.13,6,16)),mats[j%3],[x,y,z+.332],[.21,.145,.16],rig,false);led.name='Speaker array LED';
   }
   if(design.tier>=6){let sx=x;box(rig,0x191f2a,[sx,.65,z],[.66,.42,.67],false);ell(rig,0x101521,[sx,.66,z+.34],[.29,.19,.04],false);mesh(geo("array-led-ring",()=>new THREE.TorusGeometry(1,.13,6,16)),mats[0],[sx,.66,z+.38],[.25,.18,.16],rig,false).name='Subwoofer bass LED'}
  }
  batchHardware(rig,renderer);
 }
 const beams=new THREE.Group(),spots=[];g.add(beams);
 const up=new THREE.Vector3(0,1,0),pointDir=new THREE.Vector3(),tip=new THREE.Vector3();
 for(let j=0;j<design.spots;j++){let color=[0xe375ff,0x38efd4,0xffde6b,0x64b7ff][j%4],span=design.tier===1?3.70:Math.max(3.7,design.width-1.6),x=-span/2+j*span/(design.spots-1);
  const origin=new THREE.Vector3(x,design.truss-.23,-1.03),lamp=cyl(beams,mat(color,{emissive:color,emissiveIntensity:1.1}),origin.toArray(),[.17,.25,.17]);lamp.name='Stage spotlight lamp '+j;lineRod(beams,0x524960,[x,design.truss,-1.03],[x,design.truss-.12,-1.03],.045);
  const material=new THREE.MeshBasicMaterial({color,transparent:true,opacity:.09,side:THREE.DoubleSide,depthWrite:false,blending:THREE.AdditiveBlending});material.userData.clubEmitter=true;
  const spot=mesh(geo('cone-light-sweep',()=>new THREE.ConeGeometry(1,1,18,1,true)),material,[x,1.9,.18],[.61,3.3,.61],beams,false);spot.name='Stage moving spotlight '+j;
  const pool=new THREE.Group();pool.name='Stage spotlight footprint '+j;beams.add(pool);pool.visible=false;
  const poolMaterials=[];for(let i=0;i<2;i++){const m=new THREE.MeshBasicMaterial({color,transparent:true,opacity:0,depthWrite:false,side:THREE.DoubleSide,blending:THREE.AdditiveBlending});m.userData.clubEmitter=true;const disk=mesh(geo('moving-spot-pool-'+i,()=>new THREE.CircleGeometry(i?.36:.61,24)),m,[0,i*.002,0],[1,1,1],pool,false);disk.rotation.x=-Math.PI/2;poolMaterials.push(m)}
  spots.push({spot,lamp,origin,pool,poolMaterials,color,band:j%3})
 }
 function pointSpots(phase){const targets=spotTargets(L,phase);spots.forEach(({spot,lamp,origin,pool},i)=>{const q=targets[i];tip.set(q.x-showStage.x,.13,q.z-showStage.z);pointDir.copy(tip).sub(origin);let length=pointDir.length();pointDir.normalize();lamp.quaternion.setFromUnitVectors(up,pointDir);spot.position.copy(origin).addScaledVector(pointDir,length*.5);spot.quaternion.setFromUnitVectors(up,pointDir.clone().negate());spot.scale.set(q.radius,length,q.radius);pool.position.copy(tip)})}
 pointSpots(0);
 // Facet pattern physically attached to the spinning mirror ball. One mesh
 // (no extra dynamic lights/shadows); moving mosaic is visible even at zoom.
 const orbGeo=geo('mirror-mosaic',()=>{let q=new THREE.SphereGeometry(1,12,8).toNonIndexed(),p=q.getAttribute('position'),colors=[];for(let i=0;i<p.count;i+=3){const x=(p.getX(i)+p.getX(i+1)+p.getX(i+2))/3,y=(p.getY(i)+p.getY(i+1)+p.getY(i+2))/3,z=(p.getZ(i)+p.getZ(i+1)+p.getZ(i+2))/3;const v=(Math.floor((Math.atan2(z,x)+Math.PI)*6/Math.PI)+Math.floor((y+1)*4))%4,c=new THREE.Color([0xffffff,0xadbce8,0xe9ccff,0x6478a8][v]);for(let k=0;k<3;k++)colors.push(c.r,c.g,c.b)}q.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));return q});
 const orb=mesh(orbGeo,new THREE.MeshStandardMaterial({color:0xffffff,vertexColors:true,metalness:.72,roughness:.18,emissive:0x8275b8,emissiveIntensity:.42}),[0,design.truss-.15,-.60],[.37,.37,.37],beams,false);orb.name="Mirror disco ball";
 // Two crossed, slender gradient ribbons make each long reflected ray
 // readable from an orbit view, without the chunky capped cone silhouette.
 // Every shaft begins at the sphere surface and terminates on the floor,
 // including the gate apron, never behind the stage or outside the fence.
 const mirror=new THREE.Group(),mirrorRays=[];mirror.position.copy(orb.position);beams.add(mirror);
 const rayAxis=new THREE.Vector3(0,1,0),rayDir=new THREE.Vector3(),rayPalette=[0xdaf6ff,0xffa8de,0xffe6a3,0xa0ffce,0xd4c3ff];
 const shaftGeo=geo('mirror-ribbon-shaft',()=>{let verts=[],rgba=[];
  const profile=[[0,.025,.5],[.06,.055,1],[.28,.105,.87],[.56,.17,.64],[.83,.24,.42],[1,.29,.12]];
  for(let plane=0;plane<2;plane++)for(let j=1;j<profile.length;j++){
   const vertex=(row,side)=>{const [y,w,a]=profile[row];verts.push(plane?0:w*side,y,plane?w*side:0);rgba.push(1,1,1,a)};
   vertex(j-1,-1);vertex(j-1,1);vertex(j,1);vertex(j-1,-1);vertex(j,1);vertex(j,-1);
  }
  let g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(verts,3));g.setAttribute('color',new THREE.Float32BufferAttribute(rgba,4));g.computeVertexNormals();return g
 });
 for(let i=0;i<12;i++){
  const color=rayPalette[i%rayPalette.length],m=new THREE.MeshBasicMaterial({color,vertexColors:true,transparent:true,opacity:0,depthWrite:false,side:THREE.DoubleSide,blending:THREE.AdditiveBlending});m.userData.clubEmitter=true;
  const shaft=mesh(shaftGeo,m,[0,0,0],[1,1,1],mirror,false);shaft.name="Disco ball ray "+i;
  const spillMaterial=new THREE.MeshBasicMaterial({color,transparent:true,opacity:0,depthWrite:false,side:THREE.DoubleSide,blending:THREE.AdditiveBlending});spillMaterial.userData.clubEmitter=true;
  const spill=mesh(geo("mirror-spill",()=>new THREE.CircleGeometry(.21,16)),spillMaterial,[0,.126,0],[1,1,1],g,false);spill.name="Disco ray floor reflection "+i;spill.rotation.x=-Math.PI/2;spill.visible=false;
  mirrorRays.push({shaft,material:m,spill,spillMaterial,band:i%3})
 }
 // Sky wash fixtures attached to the truss, not floating above it. Use
 // light cones only, not additional real-time PointLights or shadow maps.
 const skyline=[],skyUp=new THREE.Vector3(0,1,0),skyDir=new THREE.Vector3();
 if(design.tier>=6){const count=design.tier>=9?4:2;
  for(let j=0;j<count;j++){const color=[0x52dfff,0xce72ff,0x69f7c4,0xffdb77][j],x=(j/(count-1)-.5)*(design.width-1),base=new THREE.Vector3(x,design.truss+.64,.24);
   const fixture=new THREE.Group();fixture.name='Sky moving head '+j;fixture.position.copy(base);beams.add(fixture);
   box(fixture,0x2a344b,[0,-.08,0],[.27,.12,.27],false);const head=cyl(fixture,mat(color,{emissive:color,emissiveIntensity:.8}),[0,.05,0],[.13,.25,.13],1,1,false);
   const m=new THREE.MeshBasicMaterial({color,transparent:true,opacity:0,depthWrite:false,side:THREE.DoubleSide,blending:THREE.AdditiveBlending});m.userData.clubEmitter=true;
   const shaft=mesh(geo('sky-beam',()=>new THREE.ConeGeometry(1,1,8,1,true)),m,base.toArray(),[.32,7,.32],beams,false);shaft.name='Sky light beam '+j;shaft.visible=false;skyline.push({shaft,head,base,material:m,band:j%3});
  }
 }
 function updateSky(phase,night,bands,rhythm,active,party){skyline.forEach(({shaft,head,base,material,band},j)=>{const a=phase*.66+j*1.9;skyDir.set(.35*Math.sin(a),1,.25*Math.cos(a*.81)).normalize();head.quaternion.setFromUnitVectors(skyUp,skyDir);shaft.position.copy(base).addScaledVector(skyDir,3.55);shaft.quaternion.setFromUnitVectors(skyUp,skyDir.clone().negate());shaft.visible=party&&active;material.opacity=night*(.035+(bands[band]||0)*.10+rhythm*.10)})}
 mirror.visible=false;
 function pointMirror(phase){
  const targets=mirrorRayTargets(L,phase);
  mirrorRays.forEach(({shaft,spill},i)=>{
   const q=targets[i];rayDir.set(q.x-showStage.x-mirror.position.x,.126-mirror.position.y,q.z-showStage.z-mirror.position.z);
   const length=rayDir.length();rayDir.normalize();shaft.position.copy(rayDir).multiplyScalar(.36);
   shaft.quaternion.setFromUnitVectors(rayAxis,rayDir);shaft.scale.set(.50,length-.36,.50);
   spill.position.set(q.x-showStage.x,.126,q.z-showStage.z)
  })
 }
 pointMirror(0);
 sound.visible=false;beams.visible=false;booth.visible=false;
 return {g,deck,sound,booth,beams,spots,orb,neon,speakerRings,mirror,mirrorRays,pointMirror,pointSpots,records,screens,updateSky};
}
function labelTexture(text){const c=document.createElement('canvas');c.width=512;c.height=192;const x=c.getContext('2d');x.fillStyle='#153c37';x.fillRect(0,0,512,192);x.strokeStyle='#efd16d';x.lineWidth=7;x.strokeRect(4,4,504,184);x.fillStyle='#fff9dc';x.textAlign='center';x.textBaseline='middle';x.font='bold 55px system-ui';x.fillText(text,256,99,480);let tex=new THREE.CanvasTexture(c);tex.colorSpace=THREE.SRGBColorSpace;return tex;}
// Physical two-sided club sign, rigidly mounted atop the gate lintel.
const CLUB_GLYPHS={
 B:[[[0,0],[0,1],[.58,1],[.91,.85],[.91,.66],[.58,.51],[0,.51]],[[.58,.51],[1,.35],[1,.17],[.66,0],[0,0]]],
 O:[[[.24,0],[.76,0],[1,.23],[1,.77],[.76,1],[.24,1],[0,.77],[0,.23],[.24,0]]],
 R:[[[0,0],[0,1],[.60,1],[.92,.84],[.92,.65],[.60,.51],[0,.51]],[[.51,.51],[1,0]]],
 C:[[[1,.88],[.76,1],[.24,1],[0,.76],[0,.24],[.24,0],[.76,0],[1,.12]]],
 L:[[[0,1],[0,0],[1,0]]],
 U:[[[0,1],[0,.24],[.24,0],[.76,0],[1,.24],[1,1]]],
 A:[[[0,0],[.50,1],[1,0]],[[.24,.48],[.76,.48]]],
 Z:[[[0,1],[1,1],[0,0],[1,0]]],
 Y:[[[0,1],[.5,.52],[1,1]],[[.5,.52],[.5,0]]],
 D:[[[0,0],[0,1],[.64,1],[1,.73],[1,.27],[.64,0],[0,0]]],
 N:[[[0,0],[0,1],[1,0],[1,1]]],
 E:[[[1,1],[0,1],[0,0],[1,0]],[[0,.5],[.82,.5]]],
 V:[[[0,1],[.5,0],[1,1]]]
};
function neonStrokeGeometry(paths,width){
 const v=[],r=width/2,add=(a,b,c)=>v.push(a[0],a[1],0,b[0],b[1],0,c[0],c[1],0);
 for(const points of paths){
  for(let i=1;i<points.length;i++){const a=points[i-1],b=points[i],dx=b[0]-a[0],dy=b[1]-a[1],l=Math.hypot(dx,dy);if(!l)continue;
   const x=-dy*r/l,y=dx*r/l,A=[a[0]+x,a[1]+y],B=[a[0]-x,a[1]-y],C=[b[0]+x,b[1]+y],D=[b[0]-x,b[1]-y];add(A,B,C);add(B,D,C)}
  for(const a of points)for(let k=0;k<8;k++){const t=k*Math.PI/4,u=(k+1)*Math.PI/4;add(a,[a[0]+Math.cos(t)*r,a[1]+Math.sin(t)*r],[a[0]+Math.cos(u)*r,a[1]+Math.sin(u)*r])}
 }
 const geom=new THREE.BufferGeometry();geom.setAttribute('position',new THREE.Float32BufferAttribute(v,3));geom.computeVertexNormals();return geom
}
function makeClubSign(arch){
 const sign=new THREE.Group();sign.name='BOBR CLUB fixed gate sign';sign.position.set(0,2.63,0);arch.add(sign);
 const owned=[];
 function neon(color){const m=new THREE.MeshBasicMaterial({color,toneMapped:false,fog:false,side:THREE.DoubleSide});m.userData.clubEmitter=true;owned.push(m);return m}
 const panel=neon(0x102034),glow=neon(0x00738b),cyan=neon(0x71ffff),pinkGlow=neon(0xb22c9a),letters=neon(0xffebfb),gold=neon(0xffd49a);
 const plate=box(sign,panel,[0,0,0],[2.30,.65,.105],false);plate.name='Club sign solid backing';
 // The base brackets meet the wooden crossbeam, so the sign cannot float.
 for(const x of [-.88,.88])box(arch,0x243546,[x,2.32,0],[.12,.18,.17],false);
 const border=[[[ -1.02,-.259],[1.02,-.259],[1.089,-.19],[1.089,.19],[1.02,.259],[-1.02,.259],[-1.089,.19],[-1.089,-.19],[-1.02,-.259]]];
 const word='BOBR CLUB',paths=[],advance=.205,letterW=.155,letterH=.30,total=(word.length-1)*advance+letterW;
 for(let i=0;i<word.length;i++){const g=CLUB_GLYPHS[word[i]];if(!g)continue;for(const stroke of g)paths.push(stroke.map(([x,y])=>[-total/2+i*advance+x*letterW,(y-.5)*letterH]))}
 const haloFrame=neonStrokeGeometry(border,.064),coreFrame=neonStrokeGeometry(border,.021),haloLetters=neonStrokeGeometry(paths,.045),coreLetters=neonStrokeGeometry(paths,.022);
 owned.push(haloFrame,coreFrame,haloLetters,coreLetters);
 for(const side of [1,-1]){
  const face=new THREE.Group();face.name=side===1?'BOBR CLUB exterior face':'BOBR CLUB interior face';face.position.z=side*.055;face.rotation.y=side===1?0:Math.PI;sign.add(face);
  mesh(haloFrame,glow,[0,0,.001],[1,1,1],face,false);mesh(coreFrame,cyan,[0,0,.003],[1,1,1],face,false);
  mesh(haloLetters,pinkGlow,[0,0,.004],[1,1,1],face,false);mesh(coreLetters,letters,[0,0,.006],[1,1,1],face,false);
  for(const x of [-1.005,1.005])for(const y of [-.13,0,.13]){const bulb=ell(face,gold,[x,y,.011],[.024,.024,.011],false);bulb.name='Club sign steady accent light'}
 }
 return {dispose(){for(const item of owned)item.dispose()}}
}
function board(p,pos,size,rot=0){let m=box(p,0xc49052,pos,size);m.rotation.y=rot;return m}
// Perspective-independent orthographic framing of the finished dance floor,
// stage, DJ and dancers. Uses the identical camera for WebGL and Canvas fallback.
// The projected safe rectangle reserves screen space for the fixed HUD/tip.
export function partyFraming(stage,actors,width,height,view={x:7,y:9.5,z:12.5},danceArea=null,design=null){
 const w=Math.max(1,width),h=Math.max(1,height),aspect=w/h;
 const dir=new THREE.Vector3(view.x,view.y,view.z).normalize(),right=new THREE.Vector3(view.z,0,-view.x).normalize(),up=new THREE.Vector3().crossVectors(dir,right).normalize();
 const base=new THREE.Vector3(stage.x,.65,stage.z+2.35);
 let minX=Infinity,maxX=-Infinity,minY=Infinity,maxY=-Infinity;
 function bounds(x0,x1,y0,y1,z0,z1){
  const dx0=x0-base.x,dx1=x1-base.x,dy0=y0-base.y,dy1=y1-base.y,dz0=z0-base.z,dz1=z1-base.z;
  // A linear projection reaches its extrema at the corners selected by
  // component signs. Exactly the same projected envelope, without 8 loops.
  const rx0=right.x*(right.x>=0?dx0:dx1)+right.y*(right.y>=0?dy0:dy1)+right.z*(right.z>=0?dz0:dz1),rx1=right.x*(right.x>=0?dx1:dx0)+right.y*(right.y>=0?dy1:dy0)+right.z*(right.z>=0?dz1:dz0);
  const uy0=up.x*(up.x>=0?dx0:dx1)+up.y*(up.y>=0?dy0:dy1)+up.z*(up.z>=0?dz0:dz1),uy1=up.x*(up.x>=0?dx1:dx0)+up.y*(up.y>=0?dy1:dy0)+up.z*(up.z>=0?dz1:dz0);
  minX=Math.min(minX,rx0);maxX=Math.max(maxX,rx1);minY=Math.min(minY,uy0);maxY=Math.max(maxY,uy1);
 }
 // The stage arch/speakers/DJ and floor are separate envelopes; avoiding
 // a giant merged box leaves more room for the characters on a phone.
 const half=design?design.half+.45:3.1;bounds(stage.x-half,stage.x+half,0,design?design.height+(design.tier>=4?.25:0):4.0,stage.z-2.2,stage.z+2.7);
 if(danceArea)bounds(danceArea.minX-.25,danceArea.maxX+.25,0,2.4,danceArea.minZ-.25,danceArea.maxZ+.25);else bounds(stage.x-3.6,stage.x+3.6,0,2.4,stage.z+2.1,stage.z+6.7);
 // Include animals actually approaching the floor (river-level gate farther).
 for(const a of actors){if(!a.visible)continue;const q=a.position||a;bounds(q.x-.88,q.x+.88,Math.max(0,q.y-.1),q.y+2.6,q.z-.88,q.z+.88)}
 const side=Math.min(32,w*.07),top=Math.min(61,h*.23),bottom=Math.min(37,h*.15),fx=Math.max(.56,1-2*side/w),fy=Math.max(.52,1-(top+bottom)/h);
 const zoom=Math.max(6.15,(maxX-minX)/(2*aspect*fx),(maxY-minY)/(2*fy));
 const midX=(minX+maxX)/2,midY=(minY+maxY)/2,ndcMidY=(bottom-top)/h;
 const focus=base.addScaledVector(right,midX).addScaledVector(up,midY-ndcMidY*zoom);
 return {focus,zoom,aspect}
}
// Fixed stage/floor envelope over a complete orbit. The old camera retargeted
// the projected bounds every frame, causing acceleration when the corners
// swapped and a pulsing zoom. A fixed pivot and worst-angle fit avoid this.
export function orbitFraming(L,layout,width,height,view){
 const stage=layout.stage,d=layout.design,a=layout.floor,w=Math.max(1,width),h=Math.max(1,height),aspect=w/h;
 const minX=Math.min(stage.x-d.half-.45,a.minX-.25,L.gate.x-1.8),maxX=Math.max(stage.x+d.half+.45,a.maxX+.25,L.gate.x+1.8);
 const minZ=Math.min(stage.z-2.2,a.minZ-.25),maxZ=Math.max(stage.z+2.7,a.maxZ+.25,L.gate.z+1.9);
 const high=Math.max(2.6,d.height+(d.tier>=4?.25:0)),radius=Math.hypot((maxX-minX)/2,(maxZ-minZ)/2),focus=new THREE.Vector3((minX+maxX)/2,high/2,(minZ+maxZ)/2);
 // The vertical envelope is worst at a fixed allowed pitch, not the
 // current drag angle. This keeps metres-per-pixel unchanged as we orbit.
 const minPitch=Math.atan2(ORBIT_CAMERA.minHeight,ORBIT_CAMERA.radius),maxPitch=Math.atan2(ORBIT_CAMERA.maxHeight,ORBIT_CAMERA.radius);
 const pitch=clip(Math.atan2(radius,high/2),minPitch,maxPitch),padX=Math.min(32,w*.07),padY=Math.max(Math.min(61,h*.23),Math.min(37,h*.15));
 const zoom=Math.max(6.15,radius/(aspect*Math.max(.56,1-2*padX/w)),(radius*Math.sin(pitch)+high/2*Math.cos(pitch))/Math.max(.52,1-2*padY/h));
 return {focus,zoom,aspect}
}
export function makeWorld(host,{renderer:supplied,level=LEVELS[0],crowdProfile:requestedProfile}={}){
 const scene=new THREE.Scene();if(!supplied||supplied.isWebGLRenderer){scene.updateMatrix();scene.matrixAutoUpdate=false}scene.background=new THREE.Color(0xc9e1d5);scene.fog=new THREE.Fog(0xc9e1d5,26,65);
 let renderer=supplied;if(!renderer){try{renderer=new THREE.WebGLRenderer({antialias:true,alpha:false,powerPreference:'high-performance'})}catch(e){console.warn('WebGL недоступен, включён программный 3D-рендер.');renderer=createSoftwareRenderer()}}
 const fullDpr=Math.min(window.devicePixelRatio||1,renderer.isSoftwareRenderer?1:1.5);let renderDpr=fullDpr;renderer.setPixelRatio(renderDpr);renderer.shadowMap.enabled=true;renderer.shadowMap.type=THREE.PCFSoftShadowMap;
 renderer.outputColorSpace=THREE.SRGBColorSpace;renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=1.25;host.appendChild(renderer.domElement);
 renderer.domElement.setAttribute('aria-label','Трёхмерная сцена леса');const camera=new THREE.OrthographicCamera(-12,12,10,-10,.1,100);let aspect=1,zoom=8.5,focus=new THREE.Vector3(),first=true,wasParty=false;
 const hemi=new THREE.HemisphereLight(0xfff0cc,0x5f7f74,2.1);scene.add(hemi);const sun=new THREE.DirectionalLight(0xfff1cb,2.25);sun.position.set(-11,21,13);scene.add(sun);sun.castShadow=true;sun.shadow.mapSize.set(1024,1024);Object.assign(sun.shadow.camera,{left:-22,right:22,top:21,bottom:-21,near:1,far:65});sun.shadow.normalBias=.035;
 let savedCrowd=null;const crowdKey='crazy-bobr-crowd-device-v1';try{savedCrowd=localStorage.getItem(crowdKey)}catch{}
 const deviceNav=typeof navigator==='undefined'?{}:navigator;
 const crowdProfile=requestedProfile|| (supplied?'lite':crowdProfileFor({webgl:!!renderer.isWebGLRenderer,saved:savedCrowd,memory:deviceNav.deviceMemory,cores:deviceNav.hardwareConcurrency}));
 const deviceCoach=crowdBudgetCoach(crowdProfile);
 const L=level,F=L.fence,B=L.bounds,R=L.river,audience=danceLayout(L,crowdProfile),showStage=audience.stage,floor=new THREE.Group();scene.add(floor);
 const W=B.maxX-B.minX,D=B.maxZ-B.minZ,MX=(B.maxX+B.minX)/2,MZ=(B.maxZ+B.minZ)/2;
 // Extend the distant visual ground only for wider campaign camera views.
 // The playable collision boundary remains exactly the canonical bounds.
 if(L.danceArea){box(floor,0x597c55,[MX,-.77,MZ],[W+28,.28,D+28],false);if(R)box(floor,0x3b9eb1,[MX,-.33,(R.minZ+R.maxZ)/2],[W+28,.15,R.maxZ-R.minZ],false)}

 const land=(a,b)=>{box(floor,0x726b50,[MX,-.58,(a+b)/2],[W,.95,b-a]);box(floor,0x81b263,[MX,-.095,(a+b)/2],[W,.18,b-a])};
 const waterLines=[];let waterTime=0,waterLast=null;
 if(R){land(B.minZ,R.minZ);land(R.maxZ,B.maxZ);box(floor,0x3b9eb1,[MX,-.28,(R.minZ+R.maxZ)/2],[W,.19,R.maxZ-R.minZ]);
  for(const spec of riverStreaks(L)){const q=riverStreakPose(L,spec),m=new THREE.MeshBasicMaterial({color:0xd9f4f4,transparent:true,opacity:q.opacity,depthWrite:false});m.userData.clubEmitter=true;const streak=box(floor,m,[q.x,-.176,q.z],[spec.length,.018,spec.width],false);streak.name='River current streak '+spec.id;waterLines.push({streak,spec})}
 }else land(B.minZ,B.maxZ);
 box(floor,0x9abd75,[(F.minX+F.maxX)/2,.008,(F.minZ+F.maxZ)/2],[F.maxX-F.minX,.035,F.maxZ-F.minZ],false);
 const rnd=seed=>{let v=Math.sin(seed*127.1+311.7)*43758.5453;return v-Math.floor(v)};
 for(let i=0;i<Math.min(140,90+L.trees.length);i++){let x=B.minX+.8+rnd(i+10)*(W-1.6),z=B.minZ+.4+rnd(i+200)*(D-.8);if(x>F.minX&&x<F.maxX&&z>F.minZ&&z<F.maxZ)continue;if(R&&z>=R.minZ&&z<=R.maxZ)continue;if(L.trees.some(t=>Math.hypot(t.x-x,t.z-z)<2))continue;for(let j=0;j<2;j++){let o=cyl(floor,0x548e58,[x+j*.13,.11,z],[.035,.23,.035],0,1,false);o.rotation.z=j?-.25:.28}if(i%5===0)ell(floor,0xffdc83,[x,.24,z],[.072,.061,.071],false)}
 for(let i=0;i<L.obstacles.length;i++){let o=L.obstacles[i];if(o.kind==='hill'||o.kind==='mountain'){
  const high=o.height||o.r*(o.kind==='mountain'?1.5:.85),hill=new THREE.Group();hill.name=o.kind+' '+i;hill.position.set(o.x,0,o.z);scene.add(hill);
  ico(hill,o.kind==='mountain'?0x687c80:0x65934e,[0,high*.27,0],[o.r,high*.63,o.r]);ico(hill,o.kind==='mountain'?0x87908d:0x83a957,[-o.r*.22,high*.66,-o.r*.12],[o.r*.62,high*.42,o.r*.61]);
  if(o.kind==='mountain')ico(hill,0xdde8e0,[-o.r*.25,high*.93,-o.r*.18],[o.r*.28,high*.17,o.r*.26],false);
 }else if(i%2){scene.add(tree(o.x,o.z,i).root)}else ico(scene,C.stone,[o.x,.28,o.z],[o.r,.45,o.r*.83])}
 for(let i=0;i<22;i++){let x=i<12?B.minX+.4:B.maxX-.35,z=B.minZ+.5+(i%11)*(D-1.2)/10;if(R&&z>=R.minZ&&z<=R.maxZ)continue;let t=tree(x,z,10+i);t.root.scale.setScalar(.85+rnd(i)*.27);scene.add(t.root)}
 const marks=new Map();L.trees.forEach((v,i)=>{const a=tree(v.x,v.z,i,true);scene.add(a.root);const circle=ring(a.root,0xffd76b,[0,.06,0],.99,true);let stump=cyl(a.root,0xa77b4a,[0,.17,0],[.28,.34,.28]);stump.name="Tree stump "+v.id;stump.visible=false;marks.set(v.id,{...a,circle,stump,fall:0,previous:'standing'})});
 const sceneryRoots=scene.children.filter(o=>o.isGroup||o.isMesh);
 const stage=makeStage(scene,L,renderer);const siteMap=new Map();
 for(const p of L.sites){let holder=new THREE.Group();holder.name='Build site '+p.id;holder.position.set(p.x,.02,p.z);scene.add(holder);
  let disc=mesh(new THREE.CylinderGeometry(.9,.9,.07,36),mat(p.phase==='bridge'?0x346e88:p.phase==='fence'?0x365d4c:0x544d78,{transparent:true,opacity:.85}),[0,.025,0],[1,1,1],holder,false);
  ring(holder,p.phase==='bridge'?0x7af7ff:p.phase==='fence'?0xffd569:0xc39afa,[0,.076,0],.93,true);
  let label=new THREE.Sprite(new THREE.SpriteMaterial({map:labelTexture(p.cost+' доски'),depthWrite:false,transparent:true}));label.position.set(0,.64,0);label.scale.set(2.2,.82,1);holder.add(label);
  siteMap.set(p.id,{holder,label,last:null});
 }
 // Physical sections are divided into one visible parcel per plank delivered.
 let sectionParts={};function fenceSegment(id,a,b,count){let list=[];for(let i=0;i<count;i++){let g=new THREE.Group();scene.add(g);let x=a[0]+(b[0]-a[0])*(i+.5)/count,z=a[1]+(b[1]-a[1])*(i+.5)/count,len=Math.hypot(b[0]-a[0],b[1]-a[1])/count,rot=Math.atan2(-(b[1]-a[1]),b[0]-a[0]);g.position.set(x,0,z);g.rotation.y=rot;for(let n=0;n<3;n++)board(g,[0,.32+n*.32,0],[len-.015,.17,.13]);for(let sign of [-1,1])board(g,[sign*(len/2-.08),.67,0],[.19,1.35,.2]);g.visible=false;list.push(g)}sectionParts[id]=list}
 const cost=id=>L.sites.find(p=>p.id===id)?.cost||0;
 fenceSegment('west',[F.minX,F.minZ],[F.minX,F.maxZ],cost('west'));fenceSegment('north',[F.minX,F.minZ],[F.maxX,F.minZ],cost('north'));fenceSegment('east',[F.maxX,F.minZ],[F.maxX,F.maxZ],cost('east'));
 // Split the southern fence into build parcels, with an open portal at the gate.
 const leftCount=Math.floor((cost('gate')-1)/2),rightCount=cost('gate')-1-leftCount;
 fenceSegment('gateLeft',[F.minX,F.maxZ],[L.gate.x-1.6,F.maxZ],leftCount);
 fenceSegment('gateRight',[L.gate.x+1.6,F.maxZ],[F.maxX,F.maxZ],rightCount);
 const arch=new THREE.Group();arch.position.set(L.gate.x,0,F.maxZ);scene.add(arch);for(let s of [-1,1])board(arch,[s*1.6,1.13,0],[.28,2.26,.28]);board(arch,[0,2.15,0],[3.5,.31,.29]);const clubSign=makeClubSign(arch);arch.visible=false;sectionParts.gate=[...sectionParts.gateLeft,...sectionParts.gateRight,arch];
 // LED fence accent only in finished concert, four cheap material groups.
 const fenceGlow=[];if(audience.design.tier>=7){const frame=new THREE.Group();frame.name='Festival fence LED trim';scene.add(frame);frame.visible=false;
  const pins=[];for(let x=F.minX+1;x<F.maxX-.5;x+=1.9){pins.push([x,1.39,F.minZ]);if(Math.abs(x-L.gate.x)>2)pins.push([x,1.39,F.maxZ])}for(let z=F.minZ+1;z<F.maxZ-.5;z+=1.9){pins.push([F.minX,1.39,z],[F.maxX,1.39,z])}
  [0x40e9f2,0xdf71ff,0xffd26a].forEach((color,b)=>{const m=new THREE.MeshBasicMaterial({color});m.userData.clubEmitter=true;const entries=pins.filter((_,i)=>i%3===b);
   if(renderer.isWebGLRenderer&&THREE.InstancedMesh){const batch=new THREE.InstancedMesh(boxGeo(),m,entries.length);const mat4=new THREE.Matrix4();entries.forEach((v,i)=>{mat4.makeScale(.24,.055,.16);mat4.setPosition(...v);batch.setMatrixAt(i,mat4)});batch.instanceMatrix.needsUpdate=true;batch.computeBoundingSphere();frame.add(batch)}
   else entries.forEach(v=>box(frame,m,v,[.24,.055,.16],false));fenceGlow.push({frame,m,base:new THREE.Color(color),band:b})
  })
 }
 const bridgeParts=[];if(R){const count=cost('bridge'),len=(R.maxZ-R.minZ+.45)/count;
  for(let i=0;i<count;i++){const g=new THREE.Group();scene.add(g);let z=R.maxZ+.225-(i+.5)*len;g.position.set(R.x,0,z);board(g,[0,.035,0],[R.w,.17,len-.025]);for(let sign of [-1,1]){board(g,[sign*(R.w*.48),.28,0],[.14,.58,.13]);board(g,[sign*(R.w*.48),.5,0],[.12,.12,len+.02]);}g.visible=false;bridgeParts.push(g)}
 }
 sceneryRoots.push(...Object.values(sectionParts).flat(),...bridgeParts);
 const staticPartyBatch=batchPartyScenery(scene,renderer,[...new Set(sceneryRoots)],marks);let sceneryBatched=false,sceneryState=null;
 // Stage meshes reveal with the appropriate level's costs.
 let stageBase=stage.g.children.filter(o=>![stage.booth,stage.sound,stage.beams].includes(o));const stageParts=Array.from({length:cost('stage')},()=>[]);stageBase.forEach((o,i)=>stageParts[Math.min(stageParts.length-1,Math.floor(i*stageParts.length/stageBase.length))].push(o));const stageBatch=batchFinishedStage(stage.g,stageBase,renderer);
 const player=createActor('beaver',true);player.root.scale.setScalar(1.14);scene.add(player.root);const stack=new THREE.Group();stack.position.set(0,.10,-.58);player.spine.add(stack);
 const rack=[];for(let i=0;i<32;i++){let b=box(stack,i%2?0xd4a164:0xe7be82,[0,.08+i*.105,0],[.97,.095,.43]);b.rotation.y=(i%3-1)*.025;rack.push(b);}
 const workers=L.patrols.map((p,i)=>{let w=worker(p.variant||0);w.root.name='Ranger dancer '+i;scene.add(w.root);let danger=ring(w.root,0xff7954,[0,.03,0],(p.radius||.92)+.23,true);danger.visible=false;return {p,...w,danger}});
 const target=new THREE.Group();scene.add(target);const goalRing=ring(target,0xffdd66,[0,.07,0],1.13,true);const arrow=cyl(target,mat(0xffdd66,{emissive:0xffbf4b,emissiveIntensity:.7}),[0,2.1,0],[.28,.45,.28],1,0,false);
 // Cyan destination and breadcrumbs, independent of the golden mission hint.
 const routeMarker=new THREE.Group();scene.add(routeMarker);const destRing=ring(routeMarker,0x55f5ff,[0,.09,0],.72,true);routeMarker.visible=false;
 const routeDots=[];for(let i=0;i<64;i++){let d=cyl(scene,mat(0x55f5ff,{emissive:0x28c5db,emissiveIntensity:.8}),[0,.07,0],[.095,.035,.095],1,1,false);d.visible=false;routeDots.push(d)}
 let activeRoute=null;
 function showRoute(route){activeRoute=route;if(!route){routeMarker.visible=false;routeDots.forEach(d=>d.visible=false)}}
 const ray=new THREE.Raycaster(),ground=new THREE.Plane(new THREE.Vector3(0,1,0),0),ndc=new THREE.Vector2();ray.layers.enable(2);
 function pickTarget(x,y,s){const r=renderer.domElement.getBoundingClientRect();if(first||!r.width||!r.height||x<r.left||x>r.left+r.width||y<r.top||y>r.top+r.height)return null;
  ndc.set((x-r.left)/r.width*2-1,1-(y-r.top)/r.height*2);scene.updateMatrixWorld(true);camera.updateMatrixWorld(true);ray.setFromCamera(ndc,camera);
  const candidates=[],lookup=new Map();for(const t of L.trees){if(s.trees.find(v=>v.id===t.id)?.state!=='standing')continue;const root=marks.get(t.id).trunk;root.traverseVisible(o=>{if(o.isMesh){candidates.push(o);lookup.set(o,{...t,kind:'tree'})}})}
  for(const p of L.sites){if(!siteAvailable(s,p))continue;siteMap.get(p.id).holder.traverseVisible(o=>{if(o.isMesh||o.isSprite){candidates.push(o);lookup.set(o,{...p,kind:'site'})}})}
  const hits=ray.intersectObjects(candidates,false);const hit=hits.find(v=>v.object.isSprite)||hits[0];if(hit)return lookup.get(hit.object);
  const q=ray.ray.intersectPlane(ground,new THREE.Vector3());if(!q||q.x<B.minX||q.x>B.maxX||q.z<B.minZ||q.z>B.maxZ)return null;return {x:q.x,z:q.z,kind:'ground'};
 }
 const flight=box(scene,0xe9c388,[0,0,0],[.85,.13,.35]);flight.visible=false;
 const cast=['rabbit','fox','bear','squirrel','panda','raccoon','owl','rabbit','beaver','fox','panda','squirrel'];
 const dancers=audience.guests.map((seat,i)=>{const species=cast[i%cast.length],a=i<8?createActor(species,false):createCrowdActor(species,i),size=.64+rnd(i+950)*.16;a.root.scale.setScalar(size);a.root.name='Animal dancer '+i;a.root.visible=false;scene.add(a.root);return a});
 const stageDancers=audience.stageGuests.map((seat,i)=>{const a=i<2?createActor(cast[(i+1)%cast.length],false):createCrowdActor(cast[(i+1)%cast.length],i+120);a.root.scale.setScalar(.68);a.root.name='Stage backup dancer '+i;a.root.visible=false;scene.add(a.root);return a});
 const allDancers=[...dancers,...stageDancers],crowdBatch=batchCrowd([...allDancers,...workers],scene,renderer);
 const stageGuestPaths=audience.stageGuests.map(seat=>{const points=[{x:L.gate.x,z:L.gate.z+1.6},{x:L.gate.x,z:L.gate.z-.90},{x:showStage.x,z:showStage.z+2.72},{x:showStage.x,z:showStage.z+1.72},{x:seat.x,z:showStage.z+1.72},seat],liftStart=Math.hypot(points[1].x-points[0].x,points[1].z-points[0].z)+Math.hypot(points[2].x-points[1].x,points[2].z-points[1].z);return {points,goal:seat,ok:true,liftStart}});
 // New map guests physically travel through the bridge (when present) and
 // open gate before spreading onto the LED floor. Routes remain inside the
 // fence after crossing it; preserve old three-level entrance animation.
 const guestPaths=audience.guests.map(seat=>{let points=[];
 if(R)points.push({x:R.x,z:R.maxZ+1.8},{x:R.x,z:R.minZ-.90});
 points.push({x:L.gate.x,z:L.gate.z+1.6},{x:L.gate.x,z:L.gate.z-.90},seat);
 const length=points.slice(1).reduce((n,q,i)=>n+Math.hypot(q.x-points[i].x,q.z-points[i].z),0);
 return {points,goal:seat,length,ok:true}
 });
 const guestArrivalTimes=guestPaths.map((path,i)=>i*(audience.legacy?.34:.20)+path.length/3.25);
 const idleSoloDirector=createIdleSolo(audience.guests,guestArrivalTimes),guestsSettledAt=Math.max(0,...guestArrivalTimes)+2;
 const rangerOffset=dancers.length,stageOffset=rangerOffset+audience.rangers.length,heroHopIndex=stageOffset+stageDancers.length,musicHops=createMusicHops(heroHopIndex+1);
 const stageArrivalTimes=stageGuestPaths.map((path,i)=>i*.75+path.points.slice(1).reduce((n,q,j)=>n+Math.hypot(q.x-path.points[j].x,q.z-path.points[j].z),0)/3.1);

 // Private animation-only cue; never enters mixer, record rotation, lighting,
 // camera or the six stage backup dancers. Reuse two neighbour cue objects.
 const soloCue={dancing:true,energy:.5,bpm:96,rate:1,clock:0};
 const neighbourCues=[{dancing:false,energy:0,waitingReaction:{kind:'laugh',side:1,amount:0}},{dancing:false,energy:0,waitingReaction:{kind:'mime',side:1,amount:0}}];
 const partyFloor=new THREE.Group(),danceTiles=[],lightPools=[];partyFloor.name='Club dance floor';partyFloor.position.set(0,0,0);scene.add(partyFloor);partyFloor.visible=false;
 // Distinct inset LED cells, bright colored glass faces, illuminated edges
 // and fine dark joints. A two-surface cell reads clearly from either camera.
 const ledPalette=[0x30e6ff,0xff3dba,0xffbd3f,0x65ff61,0x8b66ff,0xff485c].map(c=>new THREE.Color(c));
 const aw=audience.floor.maxX-audience.floor.minX,ah=audience.floor.maxZ-audience.floor.minZ,cellW=aw/audience.cols,cellH=ah/audience.rows;
 for(let i=0;i<audience.rows;i++)for(let j=0;j<audience.cols;j++){let c=ledPalette[(j+i*2)%6],x=audience.floor.minX+(j+.5)*cellW,z=audience.floor.minZ+(i+.5)*cellH;
 const rim=new THREE.MeshBasicMaterial({color:c});rim.userData.clubEmitter=true;
 const material=new THREE.MeshBasicMaterial({color:c});material.userData.clubEmitter=true;
 const edge=box(partyFloor,rim,[x,.045,z],[cellW-.025,.09,cellH-.025],false);edge.name="LED tile bezel "+i+"-"+j;
 const top=box(partyFloor,material,[x,.093,z],[cellW*.8545,.014,cellH*.8491],false);top.name='Club tile '+i+'-'+j;
 danceTiles.push({edge,top,material,rim,base:c.clone(),tint:c.clone(),band:(i+j)%3,row:i,col:j})}
 let tileBatch=null;
 if(renderer.isWebGLRenderer&&THREE.InstancedMesh&&danceTiles.length){
  const material=new THREE.MeshBasicMaterial({color:0xffffff});material.userData.clubEmitter=true;
  tileBatch=new THREE.InstancedMesh(boxGeo(),material,danceTiles.length*2);tileBatch.name='Instanced LED floor';tileBatch.castShadow=false;tileBatch.receiveShadow=true;
  danceTiles.forEach(({edge,top,rim,material},i)=>{edge.updateMatrix();top.updateMatrix();tileBatch.setMatrixAt(i*2,edge.matrix);tileBatch.setMatrixAt(i*2+1,top.matrix);tileBatch.setColorAt(i*2,rim.color);tileBatch.setColorAt(i*2+1,material.color);edge.layers.disable(0);top.layers.disable(0)});
  tileBatch.instanceMatrix.needsUpdate=true;tileBatch.instanceColor.setUsage(THREE.DynamicDrawUsage);tileBatch.computeBoundingSphere();partyFloor.add(tileBatch)
 }
 // Hidden rigs are retained intact, but aren't traversed by Three every daytime frame.
 // Restore each at its original scene-order slot before the first party frame.
 const dayHidden=[...allDancers.map(a=>a.root),partyFloor].map(root=>({root,index:scene.children.indexOf(root)})).sort((a,b)=>a.index-b.index);let guestsAttached=true;
 function attachGuests(on){if(guestsAttached===on)return;guestsAttached=on;for(const {root,index} of dayHidden){if(on){scene.add(root);scene.children.splice(scene.children.indexOf(root),1);scene.children.splice(Math.min(index,scene.children.length),0,root)}else scene.remove(root)}}
 attachGuests(false);
 let ledPattern=0,ledHitOrigin=null;const chaseSpeaker=speakerChase(),sweep=lightSweepClock();
 const ledTarget=new THREE.Color();
 // Low translucent pools add visible stage light in WebGL *and* software 3D.
 // Independent soft rings, all driven by the very same globally limited pulse.
 for(const [color,x,z] of [[0x45f0d7,-2.35,.35],[0xc66fff,0,.4],[0xffb74f,2.35,.35],[0x3c8bff,-3.9,5.9],[0xff416e,3.9,5.9]]){
  const group=new THREE.Group();group.position.set(showStage.x+x,.09,Math.min(showStage.z+z,F.maxZ-.60));group.visible=false;scene.add(group);const materials=[];for(let r=0;r<3;r++){const material=new THREE.MeshBasicMaterial({color,transparent:true,opacity:.08,depthWrite:false,side:THREE.DoubleSide});material.userData.clubEmitter=true;const pool=mesh(geo("club-pool-"+r,()=>new THREE.CircleGeometry(1.7-r*.42,32)),material,[0,r*.003,0],[1,1,1],group,false);pool.rotation.x=-Math.PI/2;materials.push(material)}lightPools.push({group,materials})}

 // The old two blue/red point emitters were at y=1.8 INSIDE the
 // audience. At level one their positions coincide with a panda's and a
 // fox's ear; inverse-square lighting could blow those pixels out.
 // Keep five live wash lights and their palette, but mount them at actual
 // visible fixtures (three stage sources + two elevated fence lamps).
 const liveLights=[],sideWash=[],range=12+Math.min(4,(audience.design.tier-1)*.45);
 function addWash(color,pos,source,side=false){
  const light=new THREE.PointLight(color,0,side?Math.max(range,15+Math.min(5,audience.design.tier*.4)):range,2);light.name='Concert wash from '+source;light.userData.fixture=source;light.position.copy(pos);scene.add(light);liveLights.push({light,side,band:(liveLights.length%3)});return light
 }
 function stageLamp(color,desiredX){const candidates=stage.spots.filter(x=>x.color===color),arr=candidates.length?candidates:stage.spots;return arr.reduce((a,b)=>Math.abs(a.origin.x-desiredX)<Math.abs(b.origin.x-desiredX)?a:b)}
 const stageOffsetVec=new THREE.Vector3(showStage.x,0,showStage.z);
 const tealLamp=stageLamp(0x38efd4,-2.25),goldLamp=stageLamp(0xffde6b,2.25);
 addWash(0x4eeaca,tealLamp.origin.clone().add(stageOffsetVec),tealLamp.lamp.name);
 addWash(0xc777e5,stage.orb.position.clone().add(stageOffsetVec),stage.orb.name);
 addWash(0xffcc59,goldLamp.origin.clone().add(stageOffsetVec),goldLamp.lamp.name);
 for(const side of [-1,1]){
  const color=side<0?0x428cff:0xff426d,tag=side<0?'left':'right',x=side<0?F.minX+.22:F.maxX-.22,z=clip(showStage.z+5.9,F.minZ+1.25,F.maxZ-1.25),height=3.65+Math.min(.55,(audience.design.tier-1)*.055);
  const tower=new THREE.Group();tower.name='Fence wash fixture '+tag;tower.position.set(x,0,z);scene.add(tower);tower.visible=false;
  // A real metal support bolted to the fence, with an inward-facing housing.
  box(tower,0x354357,[0,.15,0],[.32,.30,.32],false);
  box(tower,0x38485c,[0,height*.5,0],[.12,height,.12],false);
  box(tower,0x637084,[0,1.17,0],[.23,.12,.24],false);
  const pivot=new THREE.Vector3(0,height,0),aim=new THREE.Vector3(clip(showStage.x+side*3.9,audience.floor.minX+.6,audience.floor.maxX-.6)-x,.12,clip(showStage.z+5.9,audience.floor.minZ+.5,audience.floor.maxZ-.5)-z),dir=aim.clone().sub(pivot).normalize();
  const head=cyl(tower,0x202c3d,pivot.toArray(),[.22,.40,.22],1,1,false);head.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),dir);
  const lensPos=pivot.clone().addScaledVector(dir,.215),lensMat=new THREE.MeshBasicMaterial({color});lensMat.userData.clubEmitter=true;
  const lens=cyl(tower,lensMat,lensPos.toArray(),[.17,.045,.17],1,1,false);lens.name='Fence wash lens '+tag;lens.quaternion.copy(head.quaternion);
  const source=lensPos.clone().add(tower.position);addWash(color,source,lens.name,true);
  const end=aim.clone().sub(lensPos),len=end.length(),beamMat=new THREE.MeshBasicMaterial({color,transparent:true,opacity:0,depthWrite:false,side:THREE.DoubleSide,blending:THREE.AdditiveBlending});beamMat.userData.clubEmitter=true;
  const beam=mesh(geo('fence-wash-cone',()=>new THREE.ConeGeometry(1,1,10,1,true)),beamMat,lensPos.clone().addScaledVector(dir,len*.5).toArray(),[1.15,len,1.15],tower,false);beam.name='Fence wash beam '+tag;beam.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),dir.clone().negate());
  sideWash.push({tower,lensMat,beamMat,base:new THREE.Color(color),band:side<0?1:0});
 }
 // Match the old typical diffuse illumination at audience height, NOT
 // the old spikes where an invisible source intersected an ear. Calibration
 // is deterministic, once per level; farther fence posts get more wash.
 function diffuseAt(q,pos,power,reach){const d2=(q.x-pos.x)**2+(1.65-pos.y)**2+(q.z-pos.z)**2,d=Math.sqrt(d2);return power*Math.max(0,1-(d/reach)**4)**2/Math.max(.01,d2)}
 const sampleSeats=[...audience.guests,...audience.rangers],median=values=>values.sort((a,b)=>a-b)[Math.floor((values.length-1)/2)]||0;
 const oldWash= [[-2.25,2.5,.2],[0,2.9,.2],[2.25,2.5,.2],[-3.9,1.8,5.9],[3.9,1.8,5.9]].map(([x,y,z])=>({x:showStage.x+x,y,z:Math.min(showStage.z+z,F.maxZ-.60)}));
 const oldMedian=median(sampleSeats.map(q=>oldWash.reduce((sum,pos)=>sum+diffuseAt(q,pos,3,10),0)));
 const medianAt=power=>median(sampleSeats.map(q=>liveLights.reduce((sum,{light,side})=>sum+diffuseAt(q,light.position,side?7.2*power:4.8,light.distance),0)));
 let washPower=1;if(medianAt(1)<oldMedian){let lo=1,hi=8;for(let i=0;i<13;i++){const m=(lo+hi)/2;if(medianAt(m)<oldMedian)lo=m;else hi=m}washPower=hi}
 const pulsePower=Math.sqrt(washPower);
 // From level two the four LED-floor corners acquire distinctive neon
 // towers. All RGB strips share ONE instanced draw on WebGL; no PointLight,
 // shadow maps, bloom pass, or extra real-time lighting shaders.
 const cornerTowers=[],cornerPalette=[0x31e8ff,0xff427d,0x966aff,0x54f999].map(c=>new THREE.Color(c));
 let cornerRoot=null,cornerBatch=null;
 if(audience.design.tier>=2){
  cornerRoot=new THREE.Group();cornerRoot.name='Four festival neon corners';cornerRoot.visible=false;scene.add(cornerRoot);
  const supports=new THREE.Group();cornerRoot.add(supports);
  const h=2.0+Math.min(.7,(audience.design.tier-2)*.10),a=audience.floor,positions=[];
  for(const [i,[sx,sz]] of [[-1,-1],[1,-1],[1,1],[-1,1]].entries()){
   const x=clip(sx<0?a.minX-.32:a.maxX+.32,F.minX+.42,F.maxX-.42),z=clip(sz<0?a.minZ-.32:a.maxZ+.32,F.minZ+.42,F.maxZ-.42);
   const pole=new THREE.Group();pole.name='Neon corner tower '+(i+1);pole.position.set(x,0,z);supports.add(pole);
   box(pole,0x292d42,[0,.10,0],[.40,.20,.40],false);box(pole,0x38435a,[0,h/2,0],[.19,h,.19],false);box(pole,0x576379,[0,h-.09,0],[.27,.14,.27],false);
   // Three luminous faces per tower; orient the two long strips inward.
   const stripes=[{pos:[x-sx*.108,h*.51,z],scale:[.035,h*.75,.132]},{pos:[x,h*.51,z-sz*.108],scale:[.132,h*.75,.035]},{pos:[x,h+.01,z],scale:[.29,.072,.29]}];
   if(audience.design.tier>=6)stripes.push({pos:[x,h*.34,z],scale:[.25,.075,.25]});
   if(audience.design.tier>=9)stripes.push({pos:[x,h*.68,z],scale:[.25,.075,.25]});
   const color=cornerPalette[i].clone(),m=new THREE.MeshBasicMaterial({color,toneMapped:false});m.userData.clubEmitter=true;const indices=[];
   for(const v of stripes){const id=positions.length;indices.push(id);positions.push(v);if(!renderer.isWebGLRenderer){const strip=box(cornerRoot,m,v.pos,v.scale,false);strip.name='Neon corner strip '+i+'-'+id}}
   const haloMat=new THREE.MeshBasicMaterial({color,transparent:true,opacity:.04,depthWrite:false,side:THREE.DoubleSide,blending:THREE.AdditiveBlending});haloMat.userData.clubEmitter=true;
   const disk=mesh(geo('corner-neon-floor-glow',()=>new THREE.CircleGeometry(.65,16)),haloMat,[x,.075,z],[1,1,1],cornerRoot,false);disk.rotation.x=-Math.PI/2;disk.name='Corner neon ground reflection '+i;
   cornerTowers.push({indices,m,haloMat,base:color.clone(),tint:color.clone(),band:i%3});
  }
  batchHardware(supports,renderer);
  if(renderer.isWebGLRenderer&&THREE.InstancedMesh){const m=new THREE.MeshBasicMaterial({color:0xffffff,toneMapped:false});m.userData.clubEmitter=true;cornerBatch=new THREE.InstancedMesh(boxGeo(),m,positions.length);cornerBatch.name='Instanced RGB corner neon';const mm=new THREE.Matrix4();positions.forEach(({pos,scale},i)=>{mm.makeScale(...scale);mm.setPosition(...pos);cornerBatch.setMatrixAt(i,mm);cornerBatch.setColorAt(i,cornerPalette[0])});cornerBatch.instanceMatrix.needsUpdate=true;cornerBatch.instanceColor.setUsage(THREE.DynamicDrawUsage);cornerBatch.computeBoundingSphere();cornerRoot.add(cornerBatch)}
 }
 let partyStart=null,seenFlight=null,flightStart=0;
 const cameraDir={x:10,z:16},orbit=cameraOrbit();let night=0,previousFrame=null,audioHold=0,recordDrive=0,lightingInitialized=false,lightWasNight=false;
 // Magnification is separate from auto-fit, so the existing all-guests
 // framing remains exact at 1x and still adjusts during orbit/rotation.
 let zoomTarget=1,zoomScale=1,partyZoomTarget=1,djZoomTarget=1,djFocus=false,djMix=0,gameZoomTarget=1,gameZoomScale=1,gameOverview=false;
 const mapCenter=new THREE.Vector3((B.minX+B.maxX)/2,0,(B.minZ+B.maxZ)/2),gameFocus=new THREE.Vector3();
 const gameBase=()=>aspect<.9?7.3:7.6;
 const gameMin=()=>{const hx=(B.maxX-B.minX)/2,hz=(B.maxZ-B.minZ)/2,cs=16/Math.hypot(10,16),sn=10/Math.hypot(10,16);return Math.min(.60,gameBase()/Math.max((hx*cs+hz*sn+3)/aspect,.64*(hx*sn+hz*cs)+7))};
 function overviewMix(){return clip((.70-gameZoomScale)/Math.max(.001,.70-gameMin()),0,1)}
 function setGameOverview(on=!gameOverview){gameOverview=!!on;gameZoomTarget=gameOverview?gameMin():1;return gameZoomTarget}
 const djPoint=new THREE.Vector3(showStage.x,1.35,showStage.z+.25);
 const setMagnification=value=>{if(Number.isFinite(value)){if(wasParty){zoomTarget=clip(value,.70,4);if(djFocus)djZoomTarget=zoomTarget;else partyZoomTarget=zoomTarget}else {gameZoomTarget=clip(value,gameMin(),4);gameOverview=gameZoomTarget<=gameMin()+.001}}return wasParty?zoomTarget:gameZoomTarget};
 function setDJFocus(on){on=!!on;if(on!==djFocus){djFocus=on;zoomTarget=djFocus?djZoomTarget:partyZoomTarget}return djFocus}
 function projectCamera(updateMatrix=true){
  // DJ changes the framing preset, never the chosen magnification.
  const deckHalfHeight=Math.max(2.25,2.15/aspect),base=wasParty?zoom+(deckHalfHeight-zoom)*djMix:zoom;
  const z=base/(wasParty?zoomScale:gameZoomScale);camera.left=-z*aspect;camera.right=z*aspect;camera.top=z;camera.bottom=-z;if(updateMatrix)camera.updateProjectionMatrix()}
 function resize(){const w=Math.max(1,host.clientWidth),h=Math.max(1,host.clientHeight);aspect=w/h;if(!wasParty){zoom=gameBase();gameZoomTarget=gameOverview?gameMin():clip(gameZoomTarget,gameMin(),4);gameZoomScale=Math.max(gameMin(),gameZoomScale)}else zoom=orbitFraming(L,audience,w,h).zoom;renderer.setSize(w,h,false);projectCamera()}
 // Sustained-load watchdog uses actual frame intervals, not a synthetic
 // device list. Do not penalize tab suspension or occasional loading spikes.
 let qualityLast=-Infinity,windowStart=null,windowN=0,windowSlow=0,windowSum=0,goodWindows=0;
 function adaptRender(t,party,previous){
  if(previous===null)return;
  const interval=t-previous;if(interval<=0||interval>1){windowStart=null;return}
  if(windowStart===null){windowStart=t;windowN=windowSlow=windowSum=0}
  windowN++;windowSum+=interval;if(interval>.034)windowSlow++;
  if(t-windowStart<2)return;
  const avg=windowSum/windowN,slow=windowSlow/windowN,poor=avg>.039||slow>.32,good=avg<.022&&slow<.05;
  goodWindows=good?goodWindows+1:0;
  if(!supplied&&renderer.isWebGLRenderer){const budget=deviceCoach.sample({avg:renderDpr<fullDpr*.90?Math.max(avg,.024):avg,slow,ready:audience.design.tier>=4&&party&&partyStart!==null&&t-partyStart>=guestsSettledAt&&night>.98});if(budget!==savedCrowd&&budget!==crowdProfile){try{localStorage.setItem(crowdKey,budget);savedCrowd=budget}catch{}}}
  let next=renderDpr;
  if(poor&&t-qualityLast>=3)next=Math.max(Math.min(fullDpr,renderer.isSoftwareRenderer?.65:.70),renderDpr-.14);
  else if(goodWindows>=6&&t-qualityLast>=12)next=Math.min(fullDpr,renderDpr+.10);
  if(Math.abs(next-renderDpr)>.001){renderDpr=next;renderer.setPixelRatio(renderDpr);renderer.setSize(Math.max(1,host.clientWidth),Math.max(1,host.clientHeight),false);qualityLast=t;goodWindows=0}
  windowStart=t;windowN=windowSlow=windowSum=0;
 }
 // The sun never changes position. At a completed concert the terrain,
 // stage and fences do not move, so a static shadow map can be reused.
 // No every-third-frame shadow spike. Moving rigs retain contact shadows
 // via inexpensive soft disks and return to normal real shadows on gameplay.
 const movingShadows=[];if(renderer.isWebGLRenderer){const collect=o=>{if(o.isMesh&&o.castShadow)movingShadows.push(o)};[player.root,...allDancers.map(a=>a.root),...workers.map(w=>w.root),...stage.records,stage.beams,flight].forEach(root=>root.traverse(collect));scene.children.filter(o=>o.name==='Audience instances').forEach(collect)}
 let shadowParty=false,shadowSettled=false,contact=null;
 if(renderer.isWebGLRenderer&&THREE.InstancedMesh){const cv=document.createElement('canvas');cv.width=cv.height=32;const c=cv.getContext('2d');if(c){const g=c.createRadialGradient?.(16,16,2,16,16,15);if(g?.addColorStop){g.addColorStop(0,'rgba(0,0,0,.50)');g.addColorStop(1,'rgba(0,0,0,0)');c.fillStyle=g;c.fillRect(0,0,32,32);const tex=new THREE.CanvasTexture(cv),m=new THREE.MeshBasicMaterial({map:tex,transparent:true,opacity:.38,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1});contact=new THREE.InstancedMesh(new THREE.PlaneGeometry(1.3,1.0),m,allDancers.length+workers.length+1);contact.name='Moving dancer soft contact shadows';contact.castShadow=false;contact.receiveShadow=false;contact.visible=false;contact.count=0;contact.frustumCulled=false;scene.add(contact)}}}
 const contactMat=new THREE.Matrix4().makeRotationX(-Math.PI/2),contactPos=new THREE.Vector3();
 function updateShadows(party,settled){
  if(!renderer.isWebGLRenderer||!renderer.shadowMap)return;
  if(party!==shadowParty){shadowParty=party;shadowSettled=false;for(const o of movingShadows)o.castShadow=!party;renderer.shadowMap.autoUpdate=!party;renderer.shadowMap.needsUpdate=true}
  if(party&&settled&&!shadowSettled){shadowSettled=true;renderer.shadowMap.needsUpdate=true}
  if(contact){contact.visible=party;let n=0;if(party)for(const root of [player.root,...allDancers.map(a=>a.root),...workers.map(w=>w.root)]){if(!root.visible)continue;const baseY=root.userData.contactY??root.position.y,onStage=baseY>.1;contactMat.setPosition(contactPos.set(root.position.x,onStage?baseY+.015:.115,root.position.z));contact.setMatrixAt(n++,contactMat)}contact.count=n;contact.instanceMatrix.needsUpdate=true}
 }
 function update(s,t,inputCue=0){
  let party=s.phase==='party',p=s.player;adaptRender(t,party,previousFrame);attachGuests(party);if(party&&partyStart===null){partyStart=t;orbit.reset();zoomTarget=zoomScale=partyZoomTarget=djZoomTarget=1;djFocus=false;djMix=0}if(!party){partyStart=null;zoomTarget=zoomScale=partyZoomTarget=djZoomTarget=1;djFocus=false;djMix=0;}stage.g.position.set(party?showStage.x:L.stage.x,0,party?showStage.z:L.stage.z);
  const cue=typeof inputCue==='object'?inputCue:{energy:Number(inputCue)||0,bpm:Number(typeof document!=='undefined'&&document.getElementById?.('fxBpm')?.value)||128,rate:Number(typeof document!=='undefined'&&document.getElementById?.('audio')?.playbackRate)||1};
  const beat=cue.energy||0,reduced=!!cue.reduced,dt=previousFrame===null?0:clip(t-previousFrame,0,.1);previousFrame=t;
  if(R){const waterDt=waterLast===null?0:clip(t-waterLast,0,.18);waterLast=t;if(!reduced)waterTime+=waterDt;const bridge=built(s,'bridge')>0;waterLines.forEach(({streak,spec})=>{const q=riverStreakPose(L,spec,waterTime,bridge);streak.position.x=q.x;streak.material.opacity=q.opacity;streak.visible=q.opacity>.015})}

  // Actual post-mixer audible flag. Hold small true signal gaps for drum
  // transients; explicit pause/mute/interruption bypasses the hold.
  const source=party&&(cue.audibleSource??cue.playing??(beat>0)),signalNow=source&&(cue.danceActive??cue.active??(beat>0));
  audioHold=!source?0:signalNow?.30:Math.max(0,audioHold-dt);
  const danceCue=party?{...cue,dancing:audioHold>0}:beat;
  // A live track OR sampler suppresses the comedy, even within a quiet
  // musical passage. Native/reduced-mode cues never enter this director.
  let silentScene=null;
  if(party&&!source&&!reduced&&!audioHold){
   silentScene=idleSoloDirector.update(t,t-partyStart);
   if(silentScene){soloCue.clock=Math.max(.001,silentScene.elapsed*2);for(let i=0;i<neighbourCues.length;i++){const r=silentScene.reactions[i],v=neighbourCues[i].waitingReaction;v.amount=r.amount;v.side=r.side}}
  }else idleSoloDirector.reset();
  const elapsedParty=party?t-partyStart:0,hop=musicHops.update(t,party&&source&&audioHold>0&&!reduced,i=>{
   if(i<rangerOffset)return elapsedParty>=guestArrivalTimes[i];
   if(i<stageOffset){const w=workers[i-rangerOffset];return !!(w?.partyRoute?.ok&&w.lastGuard&&!w.lastGuard.moving&&t>=w.partyAt)}
   if(i<heroHopIndex)return elapsedParty>=stageArrivalTimes[i-stageOffset];
   return i===heroHopIndex
  },(cue.bpm||120)*(cue.rate||1),party&&!reduced);
  const hopFor=(i,height)=>hop.index===i?hop.height*height:0;
  recordDrive+=(Number(audioHold>0)-recordDrive)*(1-Math.exp(-dt/.22));
  stage.records.forEach((disc,i)=>{if(recordDrive>.012&&party&&source)disc.rotation.y+=dt*recordDrive*(i?2.45:2.7)});
  night=party?Math.min(1,night+dt/5.5):Math.max(0,night-dt/2.0);
  const view=party?orbit.update(t,reduced):null;
  if(sceneryState!==s||!party){sceneryBatched=false;sceneryState=party?s:null}
  const closed=party||fenceClosed(s);let goal=party?null:targetFor(s);
  if(!party||!sceneryBatched){s.trees.forEach(v=>{let m=marks.get(v.id);if(v.state==='standing'){const clearView=party&&insideFence(L,m.root.position)&&(audienceArea(L,m.root.position,1.35)||stageFootprint(L,m.root.position.x,m.root.position.z,showStage,.8));m.trunk.visible=!clearView;m.circle.visible=!party&&(goal?.id===v.id||Math.hypot(m.root.position.x-p.x,m.root.position.z-p.z)<4.0);m.trunk.rotation.z=0;m.fall=0;m.stump.visible=false}else{m.fall=Math.min(1,m.fall+.10);m.trunk.rotation.z=-1.52*m.fall;m.trunk.visible=m.fall<.99;m.circle.visible=false;m.stump.visible=!(closed&&insideFence(L,m.root.position))}});
  L.sites.forEach(v=>{let o=siteMap.get(v.id),n=built(s,v.id);o.holder.visible=siteAvailable(s,v);let txt=(v.cost-n)+' 🪵';if(o.last!==txt){o.label.material.map?.dispose();o.label.material.map=labelTexture(txt);o.label.material.needsUpdate=true;o.last=txt}});
  for(const id of ['west','east','north','gate'])sectionParts[id].forEach((g,i)=>g.visible=i<built(s,id));bridgeParts.forEach((o,i)=>o.visible=i<built(s,'bridge'));
  stageParts.forEach((part,i)=>part.forEach(o=>o.visible=i<built(s,'stage')));
  const stageReady=isBuilt(s,'stage');stageBatch?.update(stageReady);stage.booth.visible=stageReady&&built(s,'dj')>=Math.ceil(cost('dj')*.25);stage.beams.visible=stageReady&&built(s,'dj')>=Math.ceil(cost('dj')*.75);stage.sound.visible=stageReady&&built(s,'speakers')>=Math.ceil(cost('speakers')*.5);}
  rack.forEach((b,i)=>b.visible=!party&&i<s.stock);player.root.scale.setScalar(party?.76:1);player.root.position.set(party?showStage.x:p.x,party?.43+hopFor(heroHopIndex,.11):0,party?showStage.z-.47:p.z);player.root.userData.contactY=party?.43:0;player.root.rotation.y=party?0:p.facing;
  animateActor(player,party?'dj':s.action?.kind==='cut'?'cut':p.velocity>.1?(p.velocity>4.5?'run':'walk'):'idle',t,danceCue);
  player.root.visible=party||s.invulnerable<=0||Math.floor(t*11)%4!==2;
  if(s.flight&&seenFlight!==s.flight){seenFlight=s.flight;flightStart=t}
  let frac=(t-flightStart)/.30;
  if(!party&&seenFlight&&frac>=0&&frac<1){let site=L.sites.find(v=>v.id===seenFlight.id),n=seenFlight.n,a;let sx=seenFlight.x,sz=seenFlight.z;
   if(site.id==='bridge')a=[R.x,.35,R.maxZ-(n-.5)*(R.maxZ-R.minZ)/site.cost];else if(sectionParts[site.id]){let pos=sectionParts[site.id][n-1].position;a=[pos.x,.7,pos.z]}else a=[L.stage.x,.7,L.stage.z];
   flight.position.set(sx+(a[0]-sx)*frac,1.2+(a[1]-1.2)*frac+Math.sin(frac*Math.PI)*1.5,sz+(a[2]-sz)*frac);flight.rotation.y=frac*4;flight.visible=true;
  }else flight.visible=false;
  // Once the fence closes, the inside patrol withdraws via navigable ground and
  // the gate. At the party all rangers stop patrolling, walk to reserved places
  // on the LED dance floor, and dance. No state/progress is changed by visuals.
  const reserved=[];let routeBudget=audience.legacy?Infinity:1,exitGateBusy=false;const exitReserved=workers.filter(w=>w.exitRoute?.ok).map(w=>w.exitRoute.goal);
  workers.forEach((w,i)=>{const guard=w.p;let q;
   if(party){
    if(i>=audience.rangers.length){w.root.visible=false;w.danger.visible=false;return}
    if(!w.partyRoute&&routeBudget>0){routeBudget--;const from=w.lastGuard||outsidePose(s,L,guard);w.partyRoute=partyRoute(s,L,from,i,reserved,audience);w.partyAt=t+i*.12}
    if(w.partyRoute){reserved.push(w.partyRoute.goal);q=routePose(w.partyRoute,Math.max(0,t-w.partyAt)*Math.max(2.6,guard.speed),w.lastGuard?.facing||0);
    if(!q.moving&&w.partyRoute.ok)q.facing=Math.PI+(i%2===0?.15:-.15)}
    else q={...(w.lastGuard||outsidePose(s,L,guard)),moving:false};
   }else{w.partyRoute=null;
    if(closed&&patrolInside(L,guard)){
     if(!w.exitRoute&&!exitGateBusy){const from=w.lastGuard||patrolPosition(guard,s.time);w.exitRoute=exitRoute(s,L,from,guardExitRank(L,guard),exitReserved);w.exitAt=t;if(w.exitRoute.ok)exitReserved.push(w.exitRoute.goal)}
     q=w.exitRoute?.ok?routePose(w.exitRoute,Math.max(0,t-w.exitAt)*Math.max(2.4,guard.speed),w.lastGuard?.facing||0):{...(w.lastGuard||patrolPosition(guard,s.time)),moving:false};
     if(w.exitRoute?.ok&&q.moving)exitGateBusy=true;
    }else{w.exitRoute=null;q={...patrolPosition(guard,s.time),moving:true}}
   }
   w.lastGuard=q;w.root.visible=true;w.root.position.set(q.x,party&&!q.moving&&i<audience.rangers.length?hopFor(rangerOffset+i,.24):0,q.z);w.root.userData.contactY=0;w.root.rotation.y=q.facing;
   w.danger.visible=!party&&patrolActive(s,guard)&&Math.hypot(q.x-p.x,q.z-p.z)<(guard.radius||.92)+2;
   workerMotion(w,q,t,danceCue,party&&!!w.partyRoute?.ok,i);
  });
  target.visible=!!goal&&!party;if(goal){target.position.set(goal.x,0,goal.z);arrow.position.y=(goal.kind==='cut'?5.15:2.1)+Math.sin(t*4)*.20;goalRing.scale.setScalar(1.02+.08*Math.sin(t*3))}
  routeMarker.visible=!!activeRoute&&!party;if(routeMarker.visible){let g=activeRoute.goal;routeMarker.position.set(g.x,0,g.z);destRing.scale.setScalar(1+.12*Math.sin(t*5));let points=[p,...activeRoute.points],dots=[];for(let i=1;i<points.length&&dots.length<64;i++){const a=points[i-1],b=points[i],len=Math.hypot(b.x-a.x,b.z-a.z);for(let d=.55;d<len&&dots.length<64;d+=.65)dots.push({x:a.x+(b.x-a.x)*d/len,z:a.z+(b.z-a.z)*d/len})}routeDots.forEach((d,i)=>{d.visible=i<dots.length;if(d.visible)d.position.set(dots[i].x,.075,dots[i].z)})}else routeDots.forEach(d=>d.visible=false);
  partyFloor.visible=party;if(!party&&wasParty)allDancers.forEach(a=>a.root.visible=false);if(party)dancers.forEach((a,i)=>{a.root.visible=true;let elapsed=t-partyStart-i*(audience.legacy?.34:.20),finalX=audience.guests[i].x;
   if(elapsed<0){a.root.visible=false;return}
   const enter=guestPaths[i],distance=elapsed*3.25,q=routePose(enter,distance,Math.PI);a.root.position.set(q.x,0,q.z);
   a.root.userData.contactY=0;
   if(q.moving){a.root.rotation.y=q.facing;animateActor(a,'walk',t,0,i)}else{
    a.root.position.y=Math.max(hopFor(i,.30),silentScene?.index===i?idleSoloHop(silentScene)*.25:0);
    a.root.rotation.y=Math.PI+Math.atan2((showStage.x-finalX)*.12,2.1)*.35;
    let actorCue=danceCue;
    if(silentScene){if(silentScene.index===i&&silentScene.active)actorCue=soloCue;else if(silentScene.reactions[0].index===i&&silentScene.reactions[0].amount>0)actorCue=neighbourCues[0];else if(silentScene.reactions[1].index===i&&silentScene.reactions[1].amount>0)actorCue=neighbourCues[1]}
    if(reduced&&a._silentSolo&&a._danceState)a._danceState.mix=0;
    a._silentSolo=!!(silentScene&&silentScene.index===i);
    animateActor(a,'dance',t,actorCue,i)
   }

  });
  if(party)stageDancers.forEach((a,i)=>{const elapsed=t-partyStart-i*.75;if(elapsed<0){a.root.visible=false;return}a.root.visible=true;const path=stageGuestPaths[i],distance=elapsed*3.1,q=routePose(path,distance,0),lift=clip((distance-path.liftStart)/1.0,0,1);const deckY=audience.design.top*lift;a.root.position.set(q.x,deckY+(q.moving?0:hopFor(stageOffset+i,.20)),q.z);a.root.userData.contactY=deckY;a.root.rotation.y=q.moving?q.facing:0;animateActor(a,q.moving?'walk':'dance',t,q.moving?0:danceCue,i+120)});
  const motion=sweep(t,cue,party),speakerPhase=chaseSpeaker(cue,dt,party);
  if(party)for(const screen of stage.screens)screen.draw(motion.phase,Math.min(1,cue.energy||0),motion.active,t);

  if(party||night>0||lightWasNight||!lightingInitialized){lightingInitialized=true;lightWasNight=night>0;
  const bands=[cue.low||0,cue.mid||0,cue.high||0],rhythm=party&&!reduced?cue.pulse||0:0,glow=party&&!reduced?1:0,n=smooth(night);
 const signal=party&&!reduced&&!!cue.active;
 // Hold a color arrangement until two actual detected onsets have elapsed.
 // Smoothly crossfade colors over several frames, even if rendering is slow.
 if(!party){ledHitOrigin=null;ledPattern=0}
 else if(signal){const hits=Number(cue.hits)||0;if(ledHitOrigin===null||hits<ledHitOrigin)ledHitOrigin=hits;ledPattern=Math.floor((hits-ledHitOrigin)/2)%12}
 const colorEase=1-Math.exp(-dt/.24);
  // Shared smooth pulse makes the whole floor obviously breathe in rhythm.
  // No independently fast blinking pixels or hard brightness switches.
 stage.speakerRings.forEach(({material,core,base,band})=>{
  const response=glow*bands[band],weight=speakerPhase.weights[band],accent=band===0?1.12:band===1?.96:.92;
  // Green, blue, red take turns at detected onsets; the corresponding
  // frequency strength still sets amplitude. Both cabinets share one phase.
  const level=Math.min(1.35,.042+n*(.035+response*.075+weight*(response*.24+rhythm*accent*(.62+.95*response))));
  material.color.copy(base).multiplyScalar(level);
  if(core!==material)core.color.copy(base).multiplyScalar(.018+n*(.018+response*.025+weight*(response*.08+rhythm*accent*(.23+.40*response))));
 });
  danceTiles.forEach(({material,rim,base,tint,band,row,col},i)=>{
  // Alternating stripes, diagonal trails and checkerboard cells advance
  // only on measured audio onsets. Frequency bands set each cell intensity.
  const mode=ledPattern%3,group=mode===0?col:mode===1?row+col:row+2*col;
  const preferred=signal?ledPalette[(group+Math.floor(ledPattern/3)+row%2)%6]:base;
  ledTarget.copy(preferred);tint.lerp(ledTarget,colorEase);
  const selected=(group+ledPattern)%3===0,bandLevel=glow*bands[band];
  const level=.12+n*(.05+bandLevel*.22+rhythm*(selected?1.05:.30)+rhythm*bandLevel*.21);
  material.color.copy(tint).multiplyScalar(Math.min(1.18,level));
  rim.color.copy(tint).multiplyScalar(Math.min(1.4,.16+n*(.09+bandLevel*.27+rhythm*(selected?1.16:.45))));
  if(tileBatch){tileBatch.setColorAt(i*2,rim.color);tileBatch.setColorAt(i*2+1,material.color)}
 });
 if(tileBatch)tileBatch.instanceColor.needsUpdate=true;
  lightPools.forEach(({group,materials},i)=>{group.visible=party;materials.forEach((m,j)=>m.opacity=party?n*(.035+glow*bands[i%3]*.04+rhythm*(.075+j*.025)):0)});

  stage.updateSky(motion.phase,n,bands,rhythm,motion.active,party);
  fenceGlow.forEach(({frame,m,base,band})=>{frame.visible=party;m.color.copy(base).multiplyScalar(.12+n*(.18+glow*bands[band]*.4+rhythm*.55))});
  if(motion.active){stage.pointSpots(motion.phase);stage.pointMirror(motion.phase);stage.orb.rotation.y+=motion.delta*1.10}
 if(!party&&wasParty){stage.pointSpots(0);stage.pointMirror(0);stage.orb.rotation.y=0}
 stage.spots.forEach(({spot,lamp,pool,poolMaterials,band})=>{const response=glow*bands[band];spot.visible=party;pool.visible=party;spot.material.opacity=party?n*(.024+response*.075+rhythm*.12):0;poolMaterials.forEach((m,i)=>m.opacity=party?n*(.035+response*.08+rhythm*(.065+i*.045)):0);lamp.material.emissiveIntensity=.32+n*(.34+response*.9+rhythm*1.85)});
 stage.mirror.visible=party;
 stage.mirrorRays.forEach(({shaft,material,spill,spillMaterial,band},i)=>{
  const response=glow*bands[band];material.opacity=party?n*(.013+response*.18+rhythm*(.07+.10*response)):0;
  shaft.visible=party&&material.opacity>.018;spillMaterial.opacity=party?n*(.012+response*.085+rhythm*.10):0;spill.visible=party&&spillMaterial.opacity>.018;
 });
  // Elevated sources are farther away: a little more wash power keeps
  // the ambience lively without a source intersecting any character.
  liveLights.forEach(({light,side,band})=>{light.intensity=party?n*(side?7.2*washPower+glow*bands[band]*8.5*pulsePower+rhythm*12.5*pulsePower:4.8+glow*bands[band]*6+rhythm*10):0});
  sideWash.forEach(({tower,lensMat,beamMat,base,band})=>{tower.visible=party;lensMat.color.copy(base).multiplyScalar(.38+n*(.28+glow*bands[band]*.55+rhythm*.75));beamMat.opacity=party?n*(.018+glow*bands[band]*.055+rhythm*.10):0});
  if(cornerRoot){
   cornerRoot.visible=party;
   if(party){cornerTowers.forEach(({indices,m,haloMat,base,tint,band},i)=>{
    // Only measured musical onsets can switch the phase. Silence settles
    // smoothly to the original four colours with a calm steady glow.
    const desired=signal?cornerPalette[(i+ledPattern)%4]:base;tint.lerp(desired,colorEase);
    const response=glow*bands[band],accent=(i+ledPattern)%4===0?1:.42,brightness=.18+n*(.26+response*.38+rhythm*.78*accent);
    m.color.copy(tint).multiplyScalar(Math.min(1.25,brightness));haloMat.color.copy(tint);haloMat.opacity=n*(.035+response*.05+rhythm*.075*accent);
    if(cornerBatch)for(const id of indices)cornerBatch.setColorAt(id,m.color)
   });if(cornerBatch)cornerBatch.instanceColor.needsUpdate=true}
  }
  // Twilight arrives as guests approach, settling to deep blue night with
  // enough soft fill on faces. Pause/reduced-motion retains only steady light.
  scene.background.copy(new THREE.Color(0xc9e1d5).lerp(new THREE.Color(0x10182f),n));scene.fog.color.copy(scene.background);
  hemi.intensity=2.1+(.63-2.1)*n;hemi.color.copy(new THREE.Color(0xfff0cc).lerp(new THREE.Color(0xabbcff),n));sun.intensity=2.25+(.16-2.25)*n;sun.color.copy(new THREE.Color(0xfff1cb).lerp(new THREE.Color(0x8ca9ff),n));
  }
  if(party){
   const fit=orbitFraming(L,audience,host.clientWidth,host.clientHeight,view);aspect=fit.aspect;
   const easeView=1-Math.pow(.82,Math.max(0,dt)*60);
   djMix+=(Number(djFocus)-djMix)*easeView;if(Math.abs(Number(djFocus)-djMix)<.001)djMix=Number(djFocus);
   focus.copy(fit.focus).lerp(djPoint,djMix);zoom=fit.zoom;
   first=false;
  }else{
   gameZoomScale+=(gameZoomTarget-gameZoomScale)*.23;if(Math.abs(gameZoomTarget-gameZoomScale)<.001)gameZoomScale=gameZoomTarget;const want=gameFocus.set(p.x,0,p.z).lerp(mapCenter,overviewMix());if(first){focus.copy(want);first=false}else focus.lerp(want,.095);
   const desiredZoom=aspect<.9?7.3:7.6;zoom+=(desiredZoom-zoom)*.09;
  }
  if(party&&!sceneryBatched&&[...marks.values()].every(m=>!m.fall||m.fall>=.99))sceneryBatched=true;
  staticPartyBatch?.update();crowdBatch?.update(party);wasParty=party;
  if(party){zoomScale+=(zoomTarget-zoomScale)*(1-Math.pow(.77,Math.max(0,dt)*60));if(Math.abs(zoomTarget-zoomScale)<.001)zoomScale=zoomTarget}
  projectCamera(false);
  // Orthographic perspective is unchanged when the camera travels backward
  // on its viewing axis. Keep the whole large floor in front of the near
  // plane, even while orbiting or focusing DJ. Offset fog by the same
  // distance so apparent lighting and atmosphere remain the same.
  if(party){
   const natural=Math.hypot(view.x,view.y,view.z),nx=view.x/natural,ny=view.y/natural,nz=view.z/natural;
   const pad=L.danceArea?14:0,front=(nx>=0?B.maxX+pad:B.minX-pad)-focus.x,side=(nz>=0?B.maxZ+pad:B.minZ-pad)-focus.z;
   const maxAhead=front*nx+(Math.max(5.8,audience.design.height+1)-focus.y)*ny+side*nz;
   const d=Math.max(natural,maxAhead+3.5),extra=d-natural;
   camera.position.set(focus.x+nx*d,focus.y+ny*d,focus.z+nz*d);
   camera.far=Math.max(100,d+Math.hypot(B.maxX-B.minX+2*pad,B.maxZ-B.minZ+2*pad)+12);scene.fog.near=26+extra;scene.fog.far=65+extra;
  }else{const mix=overviewMix(),natural=Math.hypot(cameraDir.x,15.5,cameraDir.z),nx=cameraDir.x/natural,ny=15.5/natural,nz=cameraDir.z/natural;const maxAhead=(B.maxX-focus.x+3)*nx+(12-focus.y)*ny+(B.maxZ-focus.z+3)*nz;const d=natural+Math.max(0,maxAhead+4-natural)*mix,extra=d-natural;camera.position.set(focus.x+nx*d,focus.y+ny*d,focus.z+nz*d);camera.far=Math.max(100,d+Math.hypot(B.maxX-B.minX,B.maxZ-B.minZ)+16);scene.fog.near=26+extra;scene.fog.far=65+extra+Math.hypot(B.maxX-B.minX,B.maxZ-B.minZ)*mix}
  camera.updateProjectionMatrix();camera.lookAt(focus);updateShadows(party,sceneryBatched);renderer.render(scene,camera);
 }
 resize();return {scene,renderer,camera,player,resize,update,cameraDir,pickTarget,showRoute,orbitBy:(dx,dy)=>orbit.drag(dx,dy),setOrbit:v=>orbit.setAuto(v),pauseOrbit:v=>orbit.pause(v),get autoOrbit(){return orbit.automatic},setMagnification,setDJFocus,setGameOverview,get gameOverview(){return gameOverview},get minMagnification(){return wasParty?.70:gameMin()},get djFocused(){return djFocus},get magnification(){return wasParty?zoomTarget:gameZoomTarget},get crowdProfile(){return crowdProfile},get crowdCount(){return audience.guests.length+audience.rangers.length},guardLocations:s=>workers.map(w=>({x:w.root.position.x,z:w.root.position.z,active:patrolActive(s,w.p)})),dispose(){tileBatch?.dispose();tileBatch?.material.dispose();staticPartyBatch?.dispose();stageBatch?.dispose();crowdBatch?.dispose();for(const o of siteMap.values())o.label.material.map?.dispose();clubSign.dispose();stage.screens.forEach(x=>x.dispose());if(cornerBatch){cornerBatch.material.dispose();cornerBatch.dispose?.()}cornerTowers.forEach(x=>{x.m.dispose();x.haloMat.dispose()});if(contact){contact.material.map?.dispose();contact.material.dispose();contact.geometry.dispose();contact.dispose?.()}renderer.dispose();renderer.domElement.remove()}};
}
