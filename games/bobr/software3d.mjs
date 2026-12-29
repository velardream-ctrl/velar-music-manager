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
function data(g){if(dataCache.has(g))return dataCache.get(g);const p=g.getAttribute('position'),index=g.getIndex(),a=p.array;
 let idx=index?index.array:Uint32Array.from({length:p.count},(_,i)=>i);
 if(!g.boundingSphere)g.computeBoundingSphere();let d={a,idx,sphere:g.boundingSphere};dataCache.set(g,d);return d}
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
export function createSoftwareRenderer({canvas=document.createElement('canvas'),now=()=>performance.now(),maxFps=27}={}){
 const ctx=canvas.getContext('2d',{alpha:false,desynchronized:true});if(!ctx)throw new Error('Canvas 2D недоступен');
 let w=1,h=1,last=-Infinity,dpr=1,count=0,forced=true;
 let vp=new T.Matrix4(),mvp=new T.Matrix4(),normal=new T.Matrix3(),worldScale=new T.Vector3(),v=new T.Vector3(),center=new T.Vector3(),b=new T.Vector3(),a=new T.Vector3(),dir=new T.Vector3();
 const pointsByMesh=new WeakMap(),faces=[],ground=[];
 function setSize(x,y){const max=1100,ratio=Math.min(dpr,max/Math.max(x,y));w=Math.max(1,Math.round(x*ratio));h=Math.max(1,Math.round(y*ratio));if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h;forced=true}}
 function render(scene,camera){const time=now();if(!forced&&time-last<1000/maxFps)return;last=time;forced=false;count++;
  scene.updateMatrixWorld(true);camera.updateMatrixWorld(true);vp.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse);
  faces.length=0;ground.length=0;let night=1,club=[];scene.traverse(o=>{if(o.isHemisphereLight)night=Math.max(.15,Math.min(1,.15+.85*(o.intensity-1.08)/(2.1-1.08)));if(o.isPointLight&&o.intensity>.1)club.push({x:o.position.x,y:o.position.y,z:o.position.z,color:o.color,intensity:o.intensity})});
  scene.traverseVisible(o=>{
   if(o.isSprite){const m=o.material;if(!m?.map?.image)return;center.setFromMatrixPosition(o.matrixWorld);v.copy(center).applyMatrix4(vp);if(Math.abs(v.x)>1.3||Math.abs(v.y)>1.3||Math.abs(v.z)>1)return;worldScale.setFromMatrixScale(o.matrixWorld);
    const sx=(1+v.x)*w*.5,sy=(1-v.y)*h*.5,sw=worldScale.x*w/(camera.right-camera.left),sh=worldScale.y*h/(camera.top-camera.bottom);
    faces.push({sprite:true,z:v.z-.003,x:sx-sw*.5,y:sy-sh*.5,w:sw,h:sh,img:m.map.image,alpha:m.opacity??1});return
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
   normal.getNormalMatrix(o.matrixWorld);let colorMap=new Map();
   let floor=worldScale.x>7&&worldScale.z>7&&worldScale.y<1,local=night,tint=null;
   if(!floor&&club.length&&night<.95){tint={r:0,g:0,b:0};for(const l of club){let d2=(center.x-l.x)**2+(center.y-l.y)**2+(center.z-l.z)**2;const fall=Math.min(.35,l.intensity*.032/(1+d2/14));local+=fall;tint.r+=fall*l.color.r;tint.g+=fall*l.color.g;tint.b+=fall*l.color.b}local=Math.min(1.1,local)}
   let list=floor?ground:faces,alpha=m.transparent?m.opacity:1,ds=m.side===T.DoubleSide;
   for(let j=0;j<d.idx.length;j+=3){let i0=d.idx[j]*3,i1=d.idx[j+1]*3,i2=d.idx[j+2]*3, x0=pts[i0],y0=pts[i0+1],z0=pts[i0+2],x1=pts[i1],y1=pts[i1+1],z1=pts[i1+2],x2=pts[i2],y2=pts[i2+1],z2=pts[i2+2];
    let area=(x1-x0)*(y2-y0)-(y1-y0)*(x2-x0);if((area>=-.1&&!ds)||Math.abs(area)<.12)continue;
    if(Math.max(x0,x1,x2)<0||Math.min(x0,x1,x2)>w||Math.max(y0,y1,y2)<0||Math.min(y0,y1,y2)>h||Math.max(z0,z1,z2)<-1||Math.min(z0,z1,z2)>1)continue;
    a.set(d.a[i1]-d.a[i0],d.a[i1+1]-d.a[i0+1],d.a[i1+2]-d.a[i0+2]);b.set(d.a[i2]-d.a[i0],d.a[i2+1]-d.a[i0+1],d.a[i2+2]-d.a[i0+2]);dir.crossVectors(a,b).applyMatrix3(normal).normalize();
    let shade=m.isMeshBasicMaterial?1:.63+.37*Math.max(0,dir.dot(light))+.13*Math.max(0,dir.y);let k=Math.round(shade*12);
    if(!colorMap.has(k))colorMap.set(k,rgb(m,k/12,local,tint,Math.max(0,1-local)));list.push({z:(z0+z1+z2)/3,x0,y0,x1,y1,x2,y2,color:colorMap.get(k),alpha});
   }
  });
  const bg=scene.background?.isColor?scene.background.getStyle():'#c9e1d5';ctx.globalAlpha=1;ctx.fillStyle=bg;ctx.fillRect(0,0,w,h);
  const draw=f=>{if(f.sprite){ctx.globalAlpha=f.alpha;try{ctx.drawImage(f.img,f.x,f.y,f.w,f.h)}catch{}return}
   ctx.globalAlpha=f.alpha;ctx.fillStyle=f.color;ctx.beginPath();ctx.moveTo(f.x0,f.y0);ctx.lineTo(f.x1,f.y1);ctx.lineTo(f.x2,f.y2);ctx.closePath();ctx.fill();
   // Canvas AA can leave tiny cracks between coplanar triangles. Outline only opaque faces to close them.
   if(f.alpha>.99&&Math.abs((f.x1-f.x0)*(f.y2-f.y0)-(f.y1-f.y0)*(f.x2-f.x0))>18){ctx.strokeStyle=f.color;ctx.lineWidth=.35;ctx.stroke()}
  };
  ground.sort((a,b)=>b.z-a.z);faces.sort((a,b)=>b.z-a.z);ground.forEach(draw);faces.forEach(draw);ctx.globalAlpha=1;
  renderer.info.render={calls:ground.length+faces.length,triangles:ground.length+faces.filter(f=>!f.sprite).length,frame:count};
 }
 const renderer={isSoftwareRenderer:true,domElement:canvas,shadowMap:{},info:{render:{}},setPixelRatio(n){dpr=Math.max(.65,Math.min(1,n))},setSize,render,dispose(){faces.length=0;ground.length=0}};
 return renderer
}
