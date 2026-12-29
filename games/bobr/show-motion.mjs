const cap=(n,l,h)=>Math.max(l,Math.min(h,n)),ease=n=>{n=cap(n,0,1);return n*n*(3-2*n)},TAU=Math.PI*2;
// Actual post-mixer spectrum, not a random light sequence. Slow envelope and
// 400ms refractory interval cap new pulse onsets below 3/s. Native fallback
// without an analyser keeps the lights steady rather than fabricating beats.
export function createShowSignal(){
 let last=null,low=0,mid=0,high=0,energy=0,pulse=0,strength=0,floor=0,spread=.004,lastHit=-Infinity,clock=0,hits=0,prev=null,wasPlaying=false;
 return function update(t,bytes,rate=48000,playing=false,bpm=128,speed=1,reduced=false){
  const dt=last===null?0:cap(t-last,0,.1);last=t;const beatRate=cap(bpm,60,200)*cap(speed,.72,1.28)/60;clock+=dt*beatRate;
  const music=!!(playing&&bytes?.length),isDb=bytes instanceof Float32Array||bytes instanceof Float64Array;
  // Float decibels avoid the old capped byte spectrum (-30 dB saturation).
  // The byte fallback maps the configured -95..-10 dB range.
  let current=music?Float32Array.from(bytes,v=>cap(((isDb?(Number.isFinite(v)?v:-95):-95+85*v/255)+82)/66,0,1)):null;
  const band=(lo,hi)=>{if(!current)return [0,0];let a=Math.max(1,Math.floor(lo*2*current.length/rate)),b=Math.min(current.length-1,Math.max(a,Math.ceil(hi*2*current.length/rate))),sum=0,flux=0;for(let i=a;i<=b;i++){sum+=current[i]**2;if(prev?.length===current.length)flux+=Math.max(0,current[i]-prev[i])}return [Math.sqrt(sum/Math.max(1,b-a+1)),flux/Math.max(1,b-a+1)]};
  const [l,lf]=band(38,260),[m,mf]=band(270,2600),[h,hf]=band(2700,9000),signal=l*.60+m*.29+h*.11;
  const smooth=(x,y,rise=.15,fall=.30)=>x+(y-x)*(1-Math.exp(-dt/(y>x?rise:fall)));
  // Adaptive spectral onset. Bass dominates, with mid/high transients as
  // supporting evidence, so volume changes do not create a false fixed beat.
  const flux=.66*lf+.25*mf+.09*hf,threshold=Math.max(.012,floor+spread*.9);
  if(music&&!reduced&&wasPlaying&&flux>threshold&&signal>.11&&t-lastHit>=.40){lastHit=t;strength=cap(.42+signal*1.1,.42,1);hits++}
  floor=smooth(floor,flux,.82,.62);spread=smooth(spread,Math.abs(flux-floor),.85,.85);prev=current;wasPlaying=music;
  const target=music&&!reduced&&t-lastHit<.135?strength:0;pulse=smooth(pulse,target,.065,.18);
  low=smooth(low,l,.20,.32);mid=smooth(mid,m,.20,.32);high=smooth(high,h,.20,.32);energy=smooth(energy,signal);
  if(reduced){pulse=0}else if(!music){pulse=smooth(pulse,0,.10,.13);if(energy<.004){low=mid=high=energy=pulse=0}}
  return {low,mid,high,energy,pulse,clock,bpm:cap(bpm,60,200),rate:cap(speed,.72,1.28),active:music&&signal>.035,playing:!!playing,reduced:!!reduced,hits,flux,threshold};
 };
}
// A shared 16-beat structure: synchronized first eight beats, individual
// second eight, with eased one-beat transitions. Phase never resets.
export function choreography(clock,seed=0){const phase=clock%16,group=phase<8?Math.min(ease(phase/.9),ease((8-phase)/.9)):0;const p=clock*TAU/4,pattern=clock%8;return {group,p,pattern,individual:(seed*.73)%TAU}}
// The same orbit limits also define the worst-angle orthographic fit.
export const ORBIT_CAMERA=Object.freeze({radius:14.33,minHeight:7,maxHeight:15,defaultHeight:9.5});
export function cameraOrbit(){
 const {radius,minHeight,maxHeight,defaultHeight}=ORBIT_CAMERA;
 let yaw=Math.atan2(7,12.5),height=defaultHeight,automatic=true,paused=false,last=null;
 return {
  update(t,reduced=false){let elapsed=last===null?0:t-last,dt=elapsed>1?0:cap(elapsed,0,1);last=t;if(automatic&&!paused&&!reduced)yaw=(yaw+dt*TAU/75)%TAU;return {x:Math.sin(yaw)*radius,y:height,z:Math.cos(yaw)*radius}},
  drag(dx,dy){if(!Number.isFinite(dx)||!Number.isFinite(dy)||(!dx&&!dy))return;automatic=false;yaw=((yaw+dx*.009)%TAU+TAU)%TAU;height=cap(height-dy*.035,minHeight,maxHeight)},
  setAuto(v){automatic=!!v},pause(v){paused=!!v},get automatic(){return automatic},
  reset(){yaw=Math.atan2(7,12.5);height=defaultHeight;last=null;paused=false}
 }
}
