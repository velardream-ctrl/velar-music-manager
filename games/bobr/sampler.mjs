/* Original offline rendered non-melodic EDM samples. No external recordings.
 * All fourteen clips are immutable, same-origin local game assets. Musical loops are original, eight beats in A minor. */
export const SAMPLE_BASE_BPM=128;
export const SAMPLES=Object.freeze({
 kick:{name:'KICK',seconds:.35,gain:.81,cooldown:.075},clap:{name:'CLAP',seconds:.38,gain:.71,cooldown:.085},
 hat:{name:'HI-HAT',seconds:.15,gain:.67,cooldown:.060},crash:{name:'CRASH',seconds:1.48,gain:.70,cooldown:.30},
 laser:{name:'LASER',seconds:.96,gain:.72,cooldown:.20},
 drums:{name:'Барабаны',seconds:3.75,gain:.79,loop:true},perc:{name:'Перкуссия',seconds:3.75,gain:.82,loop:true},
 bass:{name:'Бас',seconds:3.75,gain:.53,loop:true,musical:true},rhythm:{name:'Ритм-синт',seconds:3.75,gain:.45,loop:true,musical:true},
 chords:{name:'Аккорды',seconds:3.75,gain:.47,loop:true,musical:true},arp:{name:'Арпеджио',seconds:3.75,gain:.40,loop:true,musical:true},
 horn:{name:'AIR HORN',seconds:.72,gain:.54,cooldown:.24},roll:{name:'SNARE ROLL',seconds:.9375,gain:.68,cooldown:.32,tempo:true},sweep:{name:'SWEEP',seconds:.96,gain:.66,cooldown:.30}
});
const clipURL=name=>'/games/bobr/sampler/'+name+'.mp3?v='+(name==='sweep'?'sweep-1':SAMPLES[name].musical?'musical-1':'215');
const clamp=(v,lo,hi)=>Math.max(lo,Math.min(hi,Number(v)||0));
function ramp(param,v,ctx,d=.022){
 try{const t=ctx.currentTime;if(param.cancelAndHoldAtTime)param.cancelAndHoldAtTime(t);else{const old=param.value;param.cancelScheduledValues(t);param.setValueAtTime(old,t)}param.linearRampToValueAtTime(v,t+d)}catch{try{param.value=v}catch{}}
}
/** Independent sample gain into the shared DJ output limiter, not the song
 * filter/speed/echo path. Loops are 8 beats, aligned to the TAP BPM beat grid. */
export function createSampler(ctx,destination,{fetcher=globalThis.fetch,notify=()=>{}}={}){
 const master=ctx.createGain();master.gain.value=.56*.52;master.connect(destination);
 let bpm=SAMPLE_BASE_BPM,anchor=null,anchorBeat=0,volume=.56,loading=null;
 const buffers=new Map(),pending=new Map(),failed=new Set(),ones=[],loops=new Map(),last=new Map();
 let requested=false;
 const running=()=>!ctx.state||ctx.state==='running';
 function decode(bytes){return new Promise((ok,no)=>{const p=ctx.decodeAudioData(bytes,ok,no);if(p?.then)p.then(ok,no)})}
 async function prepare(){
  if(loading)return loading;if(requested)return;
  requested=true;
  loading=Promise.all(Object.entries(SAMPLES).map(([name,q])=>{const task=(async()=>{
   try{const response=await fetcher(clipURL(name),{credentials:'same-origin',cache:'force-cache'});if(!response.ok)throw Error('sample unavailable');
    const buffer=await decode(await response.arrayBuffer());
    if(!Number.isFinite(buffer.duration)||Math.abs(buffer.duration-q.seconds)>.12)throw Error('sample duration');buffers.set(name,buffer)
   }catch{failed.add(name)}notify()
  })();pending.set(name,task);return task})).finally(()=>{loading=null;notify()});notify();return loading
 }
 function readyFor(name){if(!requested)void prepare();return pending.get(name)||Promise.resolve()}
 function inactive(v){const i=ones.indexOf(v);if(i>=0)ones.splice(i,1);if(loops.get(v.name)===v)loops.delete(v.name);try{v.source.disconnect();v.gain.disconnect()}catch{}notify()}
 function stopVoice(v,fade=true){if(v.stopped)return;v.stopped=true;const i=ones.indexOf(v);if(i>=0)ones.splice(i,1);if(loops.get(v.name)===v)loops.delete(v.name);
  try{const now=ctx.currentTime;if(fade&&v.start<=now){ramp(v.gain.gain,0,ctx,.016);v.source.stop(now+.020)}else v.source.stop(now)}catch{inactive(v)}notify()}
 function stopLoops(){for(const v of [...loops.values()])stopVoice(v);anchor=null;anchorBeat=0;notify()}
 function stopAll(){stopLoops();for(const v of ones.slice())stopVoice(v);last.clear();notify()}
 // Transport uses a continuous musical beat counter. New layers enter on the
 // next beat at that beat's offset in the shared two-bar phrase, not at clip zero.
 const beatsAt=t=>anchorBeat+(t-anchor)*bpm/60;
 const phase=b=>((b%8)+8)%8;
 function quantized(now){
  if(anchor===null){anchor=now+.045;anchorBeat=0;return {start:anchor,beat:0,offset:0}}
  const beat=Math.ceil(beatsAt(now+.025)-1e-8),start=anchor+(beat-anchorBeat)*60/bpm;
  return {start,beat,offset:phase(beat)*60/SAMPLE_BASE_BPM}
 }
 function setTempo(v,_align=false){
  const next=Math.round(clamp(v,60,200));if(next===bpm)return bpm;const now=ctx.currentTime;
  // Preserve the established downbeat, phase and active source identities. A
  // direct playbackRate change at the same audio-clock time avoids phase drift.
  if(anchor!==null&&now>=anchor){anchorBeat=beatsAt(now);anchor=now}
  bpm=next;
  // A not-yet-started layer must be rescheduled at the new next beat. No running
  // source, one-shot or user backing track is restarted or touched.
  const pending=[...loops.values()].filter(x=>x.start>now+1e-5);
  for(const x of pending)stopVoice(x,false);
  for(const x of loops.values())try{x.source.playbackRate.setValueAtTime(bpm/SAMPLE_BASE_BPM,now)}catch{x.source.playbackRate.value=bpm/SAMPLE_BASE_BPM}
  for(const x of pending)play(x.name,true);
  notify();return bpm
 }
 function setVolume(v){volume=clamp(v,0,1);ramp(master.gain,volume*.52,ctx);return volume}
 function play(name,rescheduled=false){
  const q=SAMPLES[name],buffer=buffers.get(name);if(!q||!running()||!buffer||failed.has(name))return false;
  if(q.loop&&loops.has(name)){if(rescheduled)return false;stopVoice(loops.get(name));if(!loops.size){anchor=null;anchorBeat=0}return false}
  const now=ctx.currentTime;
  if(!q.loop){if(now-(last.get(name)??-Infinity)<q.cooldown)return false;last.set(name,now);if(ones.length>=4)stopVoice(ones[0])}
  let source,gain,v;
  try{
   source=ctx.createBufferSource();source.buffer=buffer;gain=ctx.createGain();gain.gain.value=q.gain;source.connect(gain);gain.connect(master);
   const timing=q.loop?quantized(now):{start:now,offset:0};const start=timing.start;
   if(q.tempo)source.playbackRate.value=bpm/SAMPLE_BASE_BPM;
   if(q.loop){source.loop=true;source.loopStart=0;source.loopEnd=Math.min(q.seconds,buffer.duration);source.playbackRate.value=bpm/SAMPLE_BASE_BPM;gain.gain.value=0;gain.gain.setValueAtTime(0,start);gain.gain.linearRampToValueAtTime(q.gain,start+.015)}
   v={name,source,gain,start,stopped:false};source.onended=()=>inactive(v);if(q.loop)loops.set(name,v);else ones.push(v);source.start(start,timing.offset);notify();return true
  }catch{if(v)inactive(v);return false}
 }
 return {prepare,readyFor,play,setTempo,setVolume,stopLoops,stopAll,get available(){return new Set(buffers.keys())},get failed(){return new Set(failed)},get loading(){return !!loading},get requested(){return requested},get activeLoops(){return new Set(loops.keys())},get activeShots(){return new Set(ones.map(v=>v.name))},get bpm(){return bpm},get volume(){return volume},master};
}
