/* Only explicitly supplied and verified Velar-owned recordings belong here.
 * No generated replacement effects, background tracks or external requests.
 * Empty manifest means no media is requested; update it only when files exist.
 */
/* Временная фонограмма и записи из игры «Крот и картошка» по разрешению автора. Заменить оригинальным набором BOBR после 11 января. */
export const BOBR_MEDIA=Object.freeze({temporary:true,tracks:Object.freeze([{"url":"/games/bobr/media/potato-level-a-59711b7e.mp3","title":"Временно: музыка из игры «Крот и картошка»","constructionOnly":true},{"url":"/games/bobr/media/bobr-kureva-disco-2ff89a2c2c77face.mp3","title":"Bobr Kuréva Disco","partyOnly":true},{"url":"/games/bobr/media/bobriki-drop-76b00e5c0c58481d.mp3","title":"Bobriki Drop (DJ Set Style)","partyOnly":true},{"url":"/games/bobr/media/bobr-time-drop-a2798bf8ea5674cb.mp3","title":"Bobr Time Drop","partyOnly":true},{"url":"/games/bobr/media/bobr-kureva-extended-764d006ac7de4db0.mp3","title":"Bobr Kuréva (Extended Club Mix)","partyOnly":true},{"url":"/games/bobr/media/bobr-party-groove-5f5adaa62bee0a72.mp3","title":"Bobr Party (Groove Version)","partyOnly":true},{"url":"/games/bobr/media/bobr-silent-dj-1b81d50cbb652840.mp3","title":"Silent DJ","partyOnly":true},{"url":"/games/bobr/media/bobr-move-your-body-c2662c6dbe6a65c8.mp3","title":"Move Your Body","partyOnly":true},{"url":"/games/bobr/media/bobr-on-top-0dd36ec0962f90e7.mp3","title":"Bobr On Top","partyOnly":true},{"url":"/games/bobr/media/bobr-time-anthem-5896403627dc551b.mp3","title":"Bobr Time Anthem","partyOnly":true}]),effects:Object.freeze({"walk":"/games/bobr/media/temp-mole-dig.wav","run":"/games/bobr/media/temp-mole-dig.wav","chew":"/games/bobr/media/temp-mole-potato.wav","fall":"/games/bobr/media/temp-mole-land.wav","gather":"/games/bobr/media/temp-mole-diamond.wav","build":"/games/bobr/media/temp-mole-rock.wav","caught":"/games/bobr/media/temp-mole-timeout.wav","complete":"/games/bobr/media/temp-mole-win.wav"})});
export const GAME_CUES=Object.freeze({
 walk:{cooldown:.22,priority:1,level:.34},run:{cooldown:.16,priority:1,level:.38},
 chew:{cooldown:.70,priority:3,level:.46},fall:{cooldown:.65,priority:5,level:.45},
 gather:{cooldown:.55,priority:4,level:.37},build:{cooldown:.27,priority:3,level:.36},
 chase:{cooldown:2,priority:6,level:.46},caught:{cooldown:1.00,priority:8,level:.51},
 complete:{cooldown:1.00,priority:10,level:.65}
});
export function mediaPath(url){return typeof url==='string'&&(url==="/games/bobr/media/potato-level-a-59711b7e.mp3"||/^\/games\/bobr\/media\/[a-zA-Z0-9._-]+\.(?:mp3|wav|ogg|m4a|aac)$/i.test(url))}
export function createGameSounds(manifest=BOBR_MEDIA,root=globalThis){
 const urls=Object.fromEntries(Object.entries(manifest.effects||{}).filter(([k,v])=>GAME_CUES[k]&&mediaPath(v)));
 const cue=name=>{const base=manifest.temporary?{...GAME_CUES[name],level:Math.min(.9,GAME_CUES[name].level*1.65)}:GAME_CUES[name];return name==='build'&&manifest.temporary&&urls.build==='/games/bobr/media/temp-mole-rock.wav'?{...base,level:base.level*2}:base};
 const entries=Object.entries(urls),buffers=new Map(),pending=new Map(),broken=new Set(),media=new Map(),last=new Map();
 let ctx=null,bus=null,volume=.75,enabled=true,active=[],primed=false;
 const now=()=>root.performance?.now?.()/1000||0,AC=root.AudioContext||root.webkitAudioContext;
 const running=()=>!!ctx&&(!ctx.state||ctx.state==='running');
 const stopVoice=v=>{active=active.filter(x=>x!==v);try{if(v.source){v.source.stop();v.source.disconnect()}else if(v.audio){v.audio.pause();v.audio.currentTime=0}}catch{}};
 const stop=()=>active.slice().forEach(stopVoice);
 function getMedia(name){if(media.has(name))return media.get(name);if(!root.Audio||!urls[name])return null;try{let a=new root.Audio(urls[name]);a.preload='auto';a.loop=false;media.set(name,a);return a}catch{return null}}
 function decode(buffer){return new Promise((resolve,reject)=>{let p=ctx.decodeAudioData(buffer,resolve,reject);if(p?.then)p.then(resolve,reject)})}
 function prepare(name){if(!ctx||buffers.has(name)||pending.has(name)||broken.has(name)||!root.fetch)return;
  const p=Promise.resolve().then(()=>root.fetch(urls[name],{credentials:'same-origin',cache:'force-cache'})).then(r=>{if(!r.ok)throw Error('missing recording');return r.arrayBuffer()}).then(decode).then(b=>buffers.set(name,b)).catch(()=>broken.add(name)).finally(()=>pending.delete(name));pending.set(name,p);
 }
 // Shared AudioContext only: nature has its own destination branch, independent
 // of the SFX mute and gain. This method never prepares or plays SFX.
 function unlockNatureContext(){try{if(AC&&(!ctx||ctx.state==='closed')){ctx=new AC();buffers.clear();pending.clear();bus=ctx.createGain();bus.gain.value=volume*(manifest.temporary ? .75 : .42);const limiter=ctx.createDynamicsCompressor();limiter.threshold.value=-16;limiter.knee.value=12;limiter.ratio.value=12;bus.connect(limiter);limiter.connect(ctx.destination)}if(ctx&&!running())ctx.resume()?.catch?.(()=>{})}catch{}return ctx}
 // Only call from a trusted gesture. No requests if all optional media are absent.
 function unlock(){if(!enabled||volume===0||!entries.length)return false;
  try{unlockNatureContext();if(ctx)for(const [k] of entries)prepare(k)}catch{}
  // HTML media fallback only if context is not running. Prime real configured clips,
  // never create or request nonexistent placeholders.
  if(!running()&&!primed){primed=true;for(const [k] of entries){if(broken.has(k))continue;const a=getMedia(k);if(!a)continue;try{a.muted=true;const end=()=>{if(!active.some(v=>v.audio===a)){a.pause();a.currentTime=0;a.muted=false}};const p=a.play();if(p?.then)p.then(end,end);else end()}catch{a.muted=false}}}
  return !!ctx||!!media.size;
 }
 function prune(){for(const v of active.slice())if(v.end<=now())stopVoice(v)}
 function play(name){if(!enabled||volume===0||!urls[name]||broken.has(name))return false;
  prune();let q=cue(name),t=now(),prev=last.get(name);
  if(prev!==undefined&&t-prev<q.cooldown||active.some(v=>v.name===name))return false;
  if(q.priority>=8)stop();else if(active.length>=2){let low=active.reduce((a,b)=>a.priority<=b.priority?a:b);if(low.priority>=q.priority)return false;stopVoice(low)}
  if(running()&&buffers.has(name)){try{const b=buffers.get(name),src=ctx.createBufferSource(),gain=ctx.createGain();src.buffer=b;gain.gain.value=q.level;src.connect(gain);gain.connect(bus);let v={name,priority:q.priority,source:src,end:t+b.duration+.05};active.push(v);src.onended=()=>{active=active.filter(x=>x!==v);try{src.disconnect();gain.disconnect()}catch{}};src.start();last.set(name,t);return true}catch{}}
  const a=getMedia(name);if(!a)return false;try{a.pause();a.currentTime=0;a.muted=false;a.volume=volume*(manifest.temporary ? .75 : .42)*q.level;let v={name,priority:q.priority,audio:a,end:t+Math.min(3,Number.isFinite(a.duration)?a.duration:1)};active.push(v);const p=a.play();if(p?.catch)p.catch(()=>{active=active.filter(q=>q!==v)});last.set(name,t);return true}catch{return false}
 }
 function setVolume(v){volume=Math.max(0,Math.min(1,Number(v)||0));if(bus)bus.gain.value=volume*(manifest.temporary ? .75 : .42);for(const v of active)if(v.audio)try{v.audio.volume=volume*(manifest.temporary ? .75 : .42)*cue(v.name).level}catch{}if(!volume)stop();return volume}
 function setEnabled(v){enabled=!!v;if(!enabled)stop();return enabled}
 return {available:entries.length,unlock,unlockNatureContext,play,stop,setVolume,setEnabled,get context(){return ctx}};
}
/** Pure detection by real simulation transitions; no sound for restored state,
 * blocked movement, or a stale animation. */
export function createCueTracker(emit){
 let distance=0,wasDanger=false,gatherDelay=0;
 function reset(){distance=0;wasDanger=false;gatherDelay=0}
 function capture(s,alert){return {x:s.player.x,z:s.player.z,stock:s.stock,action:s.action?.id||null,build:s.sites.reduce((n,x)=>n+x.built,0),catches:s.catches,done:s.done,level:s.level,danger:!!alert}}
 function after(before,s,alert,dt){if(before.level!==s.level||before.done){reset();return}
  let next=capture(s,alert);if(next.done){reset();emit('complete');return}
  if(next.catches>before.catches){distance=0;gatherDelay=0;wasDanger=false;emit('caught');return}
  if(!before.action&&next.action){distance=0;emit('chew')}
  if(before.action&&!next.action&&next.stock>before.stock){emit('fall');gatherDelay=.16}
  if(next.build>before.build)emit('build');
  if(next.danger&&!wasDanger)emit('chase');wasDanger=next.danger;
  if(gatherDelay>0){gatherDelay-=dt;if(gatherDelay<=0)emit('gather')}
  let d=Math.hypot(next.x-before.x,next.z-before.z);
  if(d>.001&&!next.action){distance+=d;let run=s.player.velocity>4.5,threshold=run?.9:1.05;if(distance>=threshold){distance%=threshold;emit(run?'run':'walk')}}
  else if(d===0)distance=0;
 }
 return {capture,after,reset};
}
