/* True software 3D rasterization fallback: transforms the same Three.js 3D
 * geometry hierarchy (including articulated bones), projects to Canvas2D.
 * WebGL is preferred; this is deliberately lower-poly on CPU. No sprites
 * substitute for the characters or environment. Sprites only label pads. */
import * as T from './three.module.min.js';
const lowCache=new WeakMap(),dataCache=new WeakMap();
function lowGeometry(g){
 if(lowCache.has(g))return lowCache.get(g);const p=g.parameters||{};let q=g;
 if(g.type==='SphereGeometry')q=new T.SphereGeometry(p.radius,7,4,p.phiStart,p.phiLength,p.thetaStart,p.thetaLength);
 else if(g.type==='CylinderGeometry')q=new T.CylinderGeometry(p.radiusTop,p.radiusBottom,p.height,6,1,p.openEnded);
 else if(g.type==='ConeGeometry')q=new T.ConeGeometry(p.radius,p.height,6,1,p.openEnded);
 else if(g.type==='IcosahedronGeometry')q=new T.IcosahedronGeometry(p.radius,0);
 else if(g.type==='TorusGeometry')q=new T.TorusGeometry(p.radius,p.tube,4,12,p.arc);
 lowCache.set(g,q);return q;
}
// Compile convex planar primitive faces once. Boxes use six quads, cylinder
// sides use quads and the caps a single polygon. Other surfaces keep their
// triangles. The shape, normal, depth and material stay three-dimensional.
function data(g){if(dataCache.has(g))return dataCache.get(g);const p=g.getAttribute('position'),index=g.getIndex(),a=p.array;
 const idx=index?index.array:Uint32Array.from({length:p.count},(_,i)=>i),tri=[],groups=new Map(),merge=['BoxGeometry','CylinderGeometry','ConeGeometry','PlaneGeometry'].includes(g.type);
 const key=i=>[a[i*3],a[i*3+1],a[i*3+2]].map(n=>Math.round(n*1e6)).join(':');
 for(let j=0;j<idx.length;j+=3){const i=idx[j],k=idx[j+1],l=idx[j+2],x=a[k*3]-a[i*3],y=a[k*3+1]-a[i*3+1],z=a[k*3+2]-a[i*3+2],X=a[l*3]-a[i*3],Y=a[l*3+1]-a[i*3+1],Z=a[l*3+2]-a[i*3+2];let nx=y*Z-z*Y,ny=z*X-x*Z,nz=x*Y-y*X,len=Math.hypot(nx,ny,nz);if(len<1e-10)continue;nx/=len;ny/=len;nz/=len;const f={indices:[i*3,k*3,l*3],nx,ny,nz};if(!merge){tri.push(f);continue}const plane=nx*a[i*3]+ny*a[i*3+1]+nz*a[i*3+2],id=[nx,ny,nz,plane].map(n=>Math.round(n*1e5)).join(':');if(!groups.has(id))groups.set(id,[]);groups.get(id).push(f)}
 for(const fs of groups.values()){if(fs.length<2){tri.push(...fs);continue}const edges=new Map();for(const f of fs)for(let k=0;k<3;k++){const i=f.indices[k]/3,j=f.indices[(k+1)%3]/3,ki=key(i),kj=key(j);if(ki===kj)continue;const edge=ki<kj?ki+'|'+kj:kj+'|'+ki;if(edges.has(edge))edges.delete(edge);else edges.set(edge,{ki,kj,i:i*3,j:j*3})}
 const start=edges.values().next().value,byFrom=new Map([...edges.values()].map(e=>[e.ki,e]));if(!start||byFrom.size!==edges.size){tri.push(...fs);continue}let e=start,poly=[],closed=false;for(let k=0;k<=edges.size;k++){if(!e)break;poly.push(e.i);if(e.kj===start.ki){closed=true;break}e=byFrom.get(e.kj)}if(!closed||poly.length!==edges.size||poly.length<3){tri.push(...fs);continue}tri.push({...fs[0],indices:poly})}
 if(!g.boundingSphere)g.computeBoundingSphere();let d={a,polygons:tri,sphere:g.boundingSphere};dataCache.set(g,d);return d}
export function projectVertices(positions,matrix,width,height,out=new Float32Array(positions.length)){
 const e=matrix.elements||matrix;
 for(let i=0;i<positions.length;i+=3){let x=positions[i],y=positions[i+1],z=positions[i+2];
  let w=e[3]*x+e[7]*y+e[11]*z+e[15];if(Math.abs(w)<1e-10)w=1e-10;
  out[i]=(1+(e[0]*x+e[4]*y+e[8]*z+e[12])/w)*width*.5;
  out[i+1]=(1-(e[1]*x+e[5]*y+e[9]*z+e[13])/w)*height*.5;
  out[i+2]=(e[2]*x+e[6]*y+e[10]*z+e[14])/w;
 }return out
}
const c=new T.Color(),light=new T.Vector3(-11,21,13).normalize(),unitScale=new T.Vector3();
function rgb(m,shade=1,night=1,tint=null,darkness=0){
 c.copy(m.color||new T.Color(0xffffff));if(m.userData?.clubEmitter){c.convertLinearToSRGB();return "rgb("+[c.r,c.g,c.b].map(x=>Math.max(0,Math.min(255,Math.round(x*255)))).join(",")+")"}
 // Standard materials are stored in linear RGB. Modulate by directional and hemisphere terms.
 c.multiplyScalar(Math.max(.045,shade*night));c.r*=1-darkness*.52;c.g*=1-darkness*.38;c.b+=darkness*.028;if(tint){c.r+=tint.r*.1;c.g+=tint.g*.1;c.b+=tint.b*.1}
 if(m.emissive)c.addScaledVector?c.addScaledVector(m.emissive,Math.min(.5,(m.emissiveIntensity||0)*.20)):c.add(m.emissive.clone().multiplyScalar(Math.min(.5,(m.emissiveIntensity||0)*.20)));
 c.convertLinearToSRGB();return 'rgb('+[c.r,c.g,c.b].map(x=>Math.max(0,Math.min(255,Math.round(x*255)))).join(',')+')'
}
export function createSoftwareRenderer({canvas=document.createElement('canvas'),now=()=>performance.now(),maxFps=60}={}){
 const ctx=canvas.getContext('2d',{alpha:false,desynchronized:true});if(!ctx)throw new Error('Canvas 2D недоступен');
 let w=1,h=1,last=-Infinity,dpr=1,count=0,forced=true,deadline=-Infinity;
 let vp=new T.Matrix4(),mvp=new T.Matrix4(),normal=new T.Matrix3(),worldScale=new T.Vector3(),v=new T.Vector3(),center=new T.Vector3(),b=new T.Vector3(),a=new T.Vector3(),dir=new T.Vector3();
 const pointsByMesh=new WeakMap(),faces=[],ground=[],pool=[];let used=0;
 const entry=()=>{let x=pool[used];if(!x)pool[used]=x={};used++;return x};
 function setSize(x,y){const max=1100,ratio=Math.min(dpr,max/Math.max(x,y));w=Math.max(1,Math.round(x*ratio));h=Math.max(1,Math.round(y*ratio));if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h;forced=true}}
 function render(scene,camera){const time=now();if(!forced&&time<deadline-1.6)return;const interval=1000/maxFps;deadline=forced||time-deadline>interval*2?time+interval:Math.max(deadline+interval,time);last=time;forced=false;count++;
  scene.updateMatrixWorld(true);camera.updateMatrixWorld(true);vp.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse);
  faces.length=0;ground.length=0;used=0;let night=1,club=[];scene.traverse(o=>{if(o.isHemisphereLight)night=Math.max(.15,Math.min(1,.15+.85*(o.intensity-1.08)/(2.1-1.08)));if(o.isPointLight&&o.intensity>.1)club.push({x:o.position.x,y:o.position.y,z:o.position.z,color:o.color,intensity:o.intensity})});
  scene.traverseVisible(o=>{
   if(o.isSprite){const m=o.material;if(!m?.map?.image)return;center.setFromMatrixPosition(o.matrixWorld);v.copy(center).applyMatrix4(vp);if(Math.abs(v.x)>1.3||Math.abs(v.y)>1.3||Math.abs(v.z)>1)return;worldScale.setFromMatrixScale(o.matrixWorld);
    const sx=(1+v.x)*w*.5,sy=(1-v.y)*h*.5,sw=worldScale.x*w/(camera.right-camera.left),sh=worldScale.y*h/(camera.top-camera.bottom);
    let f=entry();Object.assign(f,{sprite:true,z:v.z-.003,x:sx-sw*.5,y:sy-sh*.5,w:sw,h:sh,img:m.map.image,alpha:m.opacity??1});faces.push(f);return
   }
   if(!o.isMesh||!o.material||Array.isArray(o.material)||o.material.visible===false)return;
   let m=o.material;if(m.opacity!==undefined&&m.opacity<.045)return;let g=lowGeometry(o.geometry),d=data(g),sphere=d.sphere,e=o.matrixWorld.elements;
   center.copy(sphere.center).applyMatrix4(o.matrixWorld);v.copy(center).applyMatrix4(vp);worldScale.setFromMatrixScale(o.matrixWorld);
   let radius=sphere.radius*Math.max(worldScale.x,worldScale.y,worldScale.z),rx=radius*2/(camera.right-camera.left),ry=radius*2/(camera.top-camera.bottom);
   if(Math.max(rx*w,ry*h)<1.9)return;
   if(v.x>1+rx||v.x< -1-rx||v.y>1+ry||v.y< -1-ry||Math.abs(v.z)>1+radius/40)return;
   mvp.multiplyMatrices(vp,o.matrixWorld);
   let pts=pointsByMesh.get(o);if(!pts||pts.length!==d.a.length){pts=new Float32Array(d.a.length);pointsByMesh.set(o,pts)}
   projectVertices(d.a,mvp,w,h,pts);
   normal.getNormalMatrix(o.matrixWorld);let colors=[],floor=worldScale.x>7&&worldScale.z>7&&worldScale.y<1,local=night,tint=null;
   if(!floor&&club.length&&night<.95){tint={r:0,g:0,b:0};for(const l of club){let d2=(center.x-l.x)**2+(center.y-l.y)**2+(center.z-l.z)**2;const fall=Math.min(.35,l.intensity*.032/(1+d2/14));local+=fall;tint.r+=fall*l.color.r;tint.g+=fall*l.color.g;tint.b+=fall*l.color.b}local=Math.min(1.1,local)}
   let list=floor?ground:faces,alpha=m.transparent?m.opacity:1,ds=m.side===T.DoubleSide;
   for(const poly of d.polygons){const indices=poly.indices,n=indices.length;let i0=indices[0],i1=indices[1],i2=indices[2],x0=pts[i0],y0=pts[i0+1],z0=pts[i0+2],x1=pts[i1],y1=pts[i1+1],x2=pts[i2],y2=pts[i2+1];
    let area=(x1-x0)*(y2-y0)-(y1-y0)*(x2-x0);if((area>=-.1&&!ds)||Math.abs(area)<.12)continue;
    let minX=x0,maxX=x0,minY=y0,maxY=y0,minZ=z0,maxZ=z0,sum=z0;for(let k=1;k<n;k++){let i=indices[k],x=pts[i],y=pts[i+1],z=pts[i+2];if(x<minX)minX=x;if(x>maxX)maxX=x;if(y<minY)minY=y;if(y>maxY)maxY=y;if(z<minZ)minZ=z;if(z>maxZ)maxZ=z;sum+=z}
    if(maxX<0||minX>w||maxY<0||minY>h||maxZ<-1||minZ>1)continue;
    // Tiny subpixel polygons contribute no readable detail; keep larger
    // geometry and all nearby features at the original fallback resolution.
    if(!floor&&Math.abs(area)<.32&&n===3)continue;
    dir.set(poly.nx,poly.ny,poly.nz).applyMatrix3(normal).normalize();
    let shade=m.isMeshBasicMaterial?1:.63+.37*Math.max(0,dir.dot(light))+.13*Math.max(0,dir.y);let k=Math.round(shade*12);
    if(colors[k]===undefined)colors[k]=rgb(m,k/12,local,tint,Math.max(0,1-local));let f=entry();f.sprite=false;f.z=sum/n;f.pts=pts;f.indices=indices;f.color=colors[k];f.alpha=alpha;f.area=Math.abs(area);f.reverse=area>0;list.push(f);
   }
  });
  const bg=scene.background?.isColor?scene.background.getStyle():'#c9e1d5';ctx.globalAlpha=1;ctx.fillStyle=bg;ctx.fillRect(0,0,w,h);
  // Consecutive same-colour opaque polygons may safely share a path
  // without changing painter order. Transparent polygons remain separate.
  let operations=0;
  const path=f=>{const p=f.pts,i=f.indices,n=i.length;ctx.moveTo(p[i[0]],p[i[0]+1]);if(f.reverse){for(let j=n-1;j>=1;j--)ctx.lineTo(p[i[j]],p[i[j]+1])}else for(let j=1;j<n;j++)ctx.lineTo(p[i[j]],p[i[j]+1]);ctx.closePath()};
  const drawList=list=>{for(let i=0;i<list.length;){const f=list[i];if(f.sprite){ctx.globalAlpha=f.alpha;try{ctx.drawImage(f.img,f.x,f.y,f.w,f.h)}catch{}i++;operations++;continue}
   ctx.globalAlpha=f.alpha;ctx.fillStyle=f.color;ctx.beginPath();path(f);let j=i+1;if(f.alpha>.99)while(j<list.length&&!list[j].sprite&&list[j].alpha>.99&&list[j].color===f.color){path(list[j]);j++}ctx.fill();operations++;
   // Only larger outlines need AA seam closure; small faces at world scale
   // gain no visible detail from a second Canvas draw call.
   if(f.alpha>.99&&f.area>48){ctx.strokeStyle=f.color;ctx.lineWidth=.30;ctx.stroke();operations++}
   i=j;
  }};
  ground.sort((a,b)=>b.z-a.z);faces.sort((a,b)=>b.z-a.z);drawList(ground);drawList(faces);ctx.globalAlpha=1;
  renderer.info.render={calls:operations,triangles:ground.length+faces.filter(f=>!f.sprite).length,frame:count};
 }
 const renderer={isSoftwareRenderer:true,domElement:canvas,shadowMap:{},info:{render:{}},setPixelRatio(n){dpr=Math.max(.65,Math.min(1,n))},setSize,render,dispose(){faces.length=0;ground.length=0}};
 return renderer
}
