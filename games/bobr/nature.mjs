/* Licensed field recordings, not music. A private gain branch of the game's
 * SFX AudioContext connects directly to destination, never to the DJ analyser.
 * No fetch, AudioContext creation or playback until a deliberate game gesture. */
export const NATURE=Object.freeze({
 forest:{url:'/games/bobr/media/nature-forest-1.mp3',seconds:32,gain:.40},
 water:{url:'/games/bobr/media/nature-water-1.mp3',seconds:21,gain:.32}
});
const clip=(v,a,b)=>Math.max(a,Math.min(b,Number(v)||0));
export const NATURE_PREF_KEY='crazy-bobr-russia-nature-settings-v1';
export const NATURE_DEFAULT_VOLUME=.10;
export function loadNaturePrefs(storage,fallbackMuted=false){try{const raw=storage?.getItem(NATURE_PREF_KEY);if(raw){const p=JSON.parse(raw);if(p&&typeof p==='object')return {muted:typeof p.muted==='boolean'?p.muted:!!fallbackMuted,volume:typeof p.volume==='number'&&Number.isFinite(p.volume)&&p.volume>=0&&p.volume<=1?p.volume:NATURE_DEFAULT_VOLUME}}}catch{}return {muted:!!fallbackMuted,volume:NATURE_DEFAULT_VOLUME}}
export function saveNaturePrefs(storage,p){try{storage?.setItem(NATURE_PREF_KEY,JSON.stringify({muted:!!p.muted,volume:clip(p.volume,0,1)}))}catch{}}
export function createNatureAmbience(root=globalThis){
 let ctx=null,authorized=false,visible=true,enabled=true,volume=NATURE_DEFAULT_VOLUME,river=false,music=false,epoch=0;
 const buffers=new Map(),pending=new Map(),failed=new Set(),voices=new Map();
 const running=()=>!!ctx&&(!ctx.state||ctx.state==='running');
 function stop(name){const v=voices.get(name);if(!v)return;voices.delete(name);try{v.source.stop();v.source.disconnect();v.gain.disconnect()}catch{}}
 function stopAll(){for(const k of [...voices.keys()])stop(k)}
 function stateChanged(){if(!running())stopAll();else sync()}
 function attach(c){if(!c||c===ctx)return;stopAll();ctx?.removeEventListener?.('statechange',stateChanged);ctx=c;epoch++;buffers.clear();pending.clear();failed.clear();ctx.addEventListener?.('statechange',stateChanged)}
 async function decode(c,bytes){return new Promise((ok,no)=>{const p=c.decodeAudioData(bytes,ok,no);if(p?.then)p.then(ok,no)})}
 function prepare(k){
  if(!ctx||buffers.has(k)||pending.has(k)||failed.has(k)||!root.fetch)return;
  const c=ctx,e=epoch;
  const task=Promise.resolve().then(()=>root.fetch(NATURE[k].url,{credentials:'same-origin',cache:'force-cache'})).then(r=>{if(!r.ok)throw Error('nature file');return r.arrayBuffer()}).then(b=>decode(c,b)).then(b=>{if(epoch!==e)return;if(!Number.isFinite(b.duration)||Math.abs(b.duration-NATURE[k].seconds)>.15)throw Error('nature duration');buffers.set(k,b)}).catch(()=>{if(epoch===e)failed.add(k)}).finally(()=>{if(epoch===e){pending.delete(k);sync()}});
  pending.set(k,task)
 }
 function target(k){return enabled&&volume>0&&!music&&(k==='forest'||river)?NATURE[k].gain*volume:0}
 function ramp(v,value){
  if(v.target===value)return;v.target=value;const p=v.gain.gain,now=ctx.currentTime;
  try{if(p.cancelAndHoldAtTime)p.cancelAndHoldAtTime(now);else{let old=p.value;p.cancelScheduledValues(now);p.setValueAtTime(old,now)}p.linearRampToValueAtTime(value,now+(value>0?.70:.33))}catch{p.value=value}
 }
 function start(k){if(voices.has(k)||!buffers.has(k)||!running())return;try{
  let b=buffers.get(k),source=ctx.createBufferSource(),gain=ctx.createGain();source.buffer=b;source.loop=true;source.loopStart=0;source.loopEnd=Math.min(NATURE[k].seconds,b.duration);gain.gain.value=0;source.connect(gain);gain.connect(ctx.destination);
  let v={source,gain,target:0,retire:null};voices.set(k,v);source.onended=()=>{if(voices.get(k)===v){voices.delete(k);try{source.disconnect();gain.disconnect()}catch{}}};source.start();ramp(v,target(k))
 }catch{stop(k)}}
 function sync(){
  if(!authorized||!visible||!ctx)return;
  if(!running()){stopAll();return}
  for(const k of Object.keys(NATURE)){
   const needed=enabled&&volume>0&&(k==='forest'||river);
   if(needed){prepare(k);if(target(k)>0)start(k)}
   const v=voices.get(k);if(!v)continue;
   ramp(v,target(k));if(!needed){if(v.retire===null)v.retire=ctx.currentTime+.37;else if(ctx.currentTime>=v.retire)stop(k)}else v.retire=null;
  }
 }
 // The caller supplies the already gesture-unlocked game audio context. No
 // additional AudioContext is created; silent nature cannot unlock music.
 function unlock(c){if(!c)return false;attach(c);authorized=true;visible=true;sync();return true}
 function update(state={}){river=!!state.river;music=!!state.music;sync()}
 function setEnabled(v){enabled=!!v;sync();return enabled}
 function setVolume(v){volume=clip(v,0,1);sync();return volume}
 function suspend(){visible=false;stopAll()}
 function resume(){visible=true;sync()}
 return {unlock,update,setEnabled,setVolume,suspend,resume,get active(){return new Set([...voices].filter(([,v])=>v.target>0).map(([k])=>k))},get loaded(){return new Set(buffers.keys())}};
}
