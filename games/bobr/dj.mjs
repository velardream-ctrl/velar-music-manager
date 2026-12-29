import {createSampler,SAMPLES} from './sampler.mjs?v=russia-pilot-1';
import {createShowSignal} from './show-motion.mjs?v=226-lights';
/* Local user-selected audio only. All FX process the playing recording.
 * No generated replacement track, no external samples or streaming. */
const clamp=(v,min,max)=>Math.max(min,Math.min(max,Number(v)||0));
const DEFAULTS={volume:.56,rate:1,low:0,mid:0,high:0,echo:0};
const FX_NAMES={echo:'Echo',reverb:'Space',lowpass:'Low pass',highpass:'High pass',repeat:'Beat repeat',gate:'Pulse'};
function param(p,value,ctx,seconds=.035){
 if(!p)return;let now=ctx.currentTime;
 try{
  // Hold the current value while replacing an unfinished sweep.
  if(p.cancelAndHoldAtTime)p.cancelAndHoldAtTime(now);
  else{let old=p.value;p.cancelScheduledValues(now);p.setValueAtTime(old,now)}
  p.linearRampToValueAtTime(value,now+seconds);
 }catch(e){try{p.value=value}catch{}}
}
function connect(a,b){a.connect(b);return b}
function gain(ctx,value=1){let g=ctx.createGain();g.gain.value=value;return g}
function filter(ctx,type,f,q=.7){let n=ctx.createBiquadFilter();n.type=type;n.frequency.value=f;n.Q.value=q;return n}
function compressor(ctx){let n=ctx.createDynamicsCompressor();n.threshold.value=-12;n.knee.value=16;n.ratio.value=12;n.attack.value=.003;n.release.value=.15;return n}
function impulse(ctx){
 // Short, decorrelated synthetic *impulse response*, not music or a sound
 // played by itself. A convolution can sound only while user audio enters it.
 let n=Math.max(1,Math.floor(ctx.sampleRate*1.35)),b=ctx.createBuffer(2,n,ctx.sampleRate);
 for(let c=0;c<2;c++){let a=b.getChannelData(c),seed=0x9e3779b9^(c*0x85ebca6b);for(let i=0;i<n;i++){seed=(Math.imul(seed,1664525)+1013904223)|0;let noise=(seed>>>0)/2147483648-1,t=i/n;
  a[i]=noise*Math.pow(1-t,3.8)*Math.min(1,i/(ctx.sampleRate*.005));
 }}return b
}
function ceiling(ctx){
 if(!ctx.createWaveShaper)return null;
 let n=ctx.createWaveShaper(),curve=new Float32Array(4097);
 for(let i=0;i<curve.length;i++){let x=2*i/(curve.length-1)-1,a=Math.abs(x);curve[i]=Math.sign(x)*(a<=.78?a:.78+.20*(1-Math.exp(-(a-.78)/.20)))}
 n.curve=curve;try{n.oversample='none'}catch{}return n
}
/** Build the actual FX graph from any live AudioNode or test input.
 * The delay-repeat loop retains a short preceding slice of the source;
 * dry audio remains audible rather than seeking/stopping the song.
 */
export function createFXGraph(ctx,source,destination=ctx.destination){
 const low=filter(ctx,'lowshelf',180),mid=filter(ctx,'peaking',1000,.75),high=filter(ctx,'highshelf',3900);
 connect(connect(connect(source,low),mid),high);
 const bypass=gain(ctx,1),lp=filter(ctx,'lowpass',18000,.85),hp=filter(ctx,'highpass',25,.85),lpMix=gain(ctx,0),hpMix=gain(ctx,0),filtered=gain(ctx,1);
 connect(connect(high,bypass),filtered);connect(connect(connect(high,lp),lpMix),filtered);connect(connect(connect(high,hp),hpMix),filtered);
 // Each path adds the processed user signal, with headroom before limiter.
 const dry=gain(ctx,1),mix=gain(ctx,.77);connect(connect(filtered,dry),mix);
 const delay=ctx.createDelay(2),echoIn=gain(ctx,1),echoWet=gain(ctx,0),echoFeed=gain(ctx,0);
 connect(connect(filtered,echoIn),delay);connect(connect(delay,echoWet),mix);connect(connect(delay,echoFeed),delay);
 let room=null,reverbWet=null;
 try{
  room=ctx.createConvolver();room.buffer=impulse(ctx);room.normalize=true;reverbWet=gain(ctx,0);connect(connect(connect(filtered,room),reverbWet),mix);
 }catch(e){room=null;reverbWet=null}
 const repeatDelay=ctx.createDelay(1),repeatIn=gain(ctx,1),repeatWet=gain(ctx,0),repeatFeed=gain(ctx,0);
 connect(connect(filtered,repeatIn),repeatDelay);connect(connect(repeatDelay,repeatWet),mix);connect(connect(repeatDelay,repeatFeed),repeatDelay);
 const chopper=gain(ctx,1),comp=compressor(ctx),limit=ceiling(ctx),master=gain(ctx,0),analyser=ctx.createAnalyser();
 analyser.fftSize=1024;analyser.smoothingTimeConstant=.32;analyser.smoothingTimeConstant=.73;
 connect(connect(mix,chopper),comp);
 if(limit)connect(connect(comp,limit),master);else connect(comp,master);
 connect(connect(master,analyser),destination);
 let bpm=128,echoSlider=0,echoOn=false,reverbOn=false,filterMode='',repeatOn=false,gateOn=false,gateNext=0,gateBeat=0;
 function setEQ(l,m,h){param(low.gain,clamp(l,-9,9),ctx);param(mid.gain,clamp(m,-9,9),ctx);param(high.gain,clamp(h,-9,9),ctx)}
 function setVolume(v){param(master.gain,clamp(v,0,.75),ctx,.035)}
 function setTempo(v){bpm=clamp(v,60,200);param(delay.delayTime,60/bpm*.75,ctx,.08);if(!repeatOn)param(repeatDelay.delayTime,60/bpm/4,ctx,.045);
  if(gateOn){setGate(false);setGate(true)}return bpm
 }
 function echo(level=echoSlider,on=echoOn){
  echoSlider=clamp(level,0,.35);echoOn=!!on;
  let amount=Math.min(.40,echoSlider+(echoOn?.24:0));param(echoWet.gain,amount,ctx);param(echoFeed.gain,amount>0?.30:0,ctx);
 }
 function reverb(on){reverbOn=!!on&&!!reverbWet;param(reverbWet&&reverbWet.gain,reverbOn?.24:0,ctx,.07);return reverbOn}
 function setFilter(mode=''){
  filterMode=mode==='lowpass'||mode==='highpass'?mode:'';
  // Parallel dry share retains musical clarity even at narrow cutoff.
  param(bypass.gain,filterMode?.24:1,ctx,.10);param(lpMix.gain,filterMode==='lowpass'?.76:0,ctx,.10);param(hpMix.gain,filterMode==='highpass'?.76:0,ctx,.10);
  param(lp.frequency,filterMode==='lowpass'?550:18000,ctx,.32);
  param(hp.frequency,filterMode==='highpass'?950:25,ctx,.32);return filterMode
 }
 function setRepeat(on){
  repeatOn=!!on;
  if(repeatOn){
   // Delay buffer was fed from the playing track before the press; close
   // the input and feed its last 1/16-beat slice back with safe decay.
   param(repeatIn.gain,0,ctx,.016);param(repeatFeed.gain,.83,ctx,.016);param(repeatWet.gain,.69,ctx,.025);param(dry.gain,.44,ctx,.025)
  }else{
   param(repeatFeed.gain,0,ctx,.018);param(repeatWet.gain,0,ctx,.035);param(repeatIn.gain,1,ctx,.025);param(dry.gain,1,ctx,.035);param(repeatDelay.delayTime,60/bpm/4,ctx,.045)
  }
  return repeatOn
 }
 function scheduleGate(){
  if(!gateOn)return;let now=ctx.currentTime,p=chopper.gain;
  if(gateNext<now){gateNext=now+.012;gateBeat=0}
  let step=30/bpm,guard=0;
  try{while(gateNext<now+.48&&guard++<10){
   let target=gateBeat%2===0?1:.28;
   p.setValueAtTime(gateBeat%2===0?.28:1,gateNext);p.linearRampToValueAtTime(target,gateNext+.012);gateNext+=step;gateBeat++;
  }}catch(e){gateOn=false;param(p,1,ctx,.02)}
 }
 function setGate(on){gateOn=!!on;
  if(gateOn){try{chopper.gain.cancelScheduledValues(ctx.currentTime)}catch{}gateNext=ctx.currentTime+.012;gateBeat=0;scheduleGate()}
  else param(chopper.gain,1,ctx,.035);
  return gateOn
 }
 function clear({keepEcho=false}={}){
  echo(keepEcho?echoSlider:0,false);reverb(false);setFilter('');setRepeat(false);setGate(false)
 }
 setTempo(bpm);echo(0,false);
 return {analyser,setEQ,setVolume,setTempo,echo,reverb,setFilter,setRepeat,setGate,scheduleGate,clear,available:{echo:true,reverb:!!room,lowpass:true,highpass:true,repeat:true,gate:true},get bpm(){return bpm},
  // Exposed for deterministic graph/parameter checks; never transmits data.
  nodes:{low,mid,high,bypass,lp,hp,lpMix,hpMix,filtered,dry,mix,delay,echoIn,echoWet,echoFeed,reverbWet,room,repeatDelay,repeatIn,repeatWet,repeatFeed,chopper,comp,limit,master,analyser},
  state:()=>({bpm,echoSlider,echoOn,reverbOn,filterMode,repeatOn,gateOn})
 }
}
export function createMixer(){
 const $=id=>document.getElementById(id),audio=$('audio'),file=$('track'),play=$('play'),status=$('audioStatus'),canvas=$('spectrum'),pen=canvas.getContext('2d');
 const backgroundFile=$('backgroundTrack'),backgroundPlay=$('backgroundPlay'),backgroundName=$('backgroundTrackName'),backgroundStatus=$('backgroundStatus'),backgroundVolume=$('musicVolume'),backgroundVolumeValue=$('musicVolumeValue'),musicMute=$('musicMute');
 const pads=Array.from(document.querySelectorAll('[data-fx]')),fxOff=$('fxOff'),fxStatus=$('fxStatus'),bpmInput=$('fxBpm'),tapButton=$('tapBpm'),pitch=$('keepPitch');
 const samplePads=Array.from(document.querySelectorAll('[data-sample]')),sampleStatus=$('sampleStatus'),sampleStop=$('samplesStop'),sampleVolume=$('sampleVolume'),sampleVolumeValue=$('sampleVolumeValue');
 const showSignal=createShowSignal();let lightProbe=null,probeCue=null,probeReceived=-Infinity,probeWanted=false,probeActive=false,probeEpoch=0,lastVisualAt=null;let visualCue={energy:0,low:0,mid:0,high:0,pulse:0,clock:0,bpm:128,rate:1,active:false,reduced:false};
 let sampler=null,party=false,ctx,source,fx,inputBus,sumBus,analyser,data,dbData,url,localUrl=false,muted=false,native=false,ready=false,samplerUnavailable=false,sampleEpoch=0,beat=0,repeatTimer=null,gateTimer=null,tapTimer=null;
 const pendingSamples=new Map();
 let selected={echo:false,reverb:false,lowpass:false,highpass:false,repeat:false,gate:false},tapTimes=[];
 const settings={...DEFAULTS,bpm:128,keepPitch:true};
 function setStatus(s){status.textContent=s;if(backgroundStatus)backgroundStatus.textContent=s}
 function setTrackName(s){$('trackName').textContent=s;if(backgroundName)backgroundName.textContent=s}
 function setPlayLabel(s){play.textContent=s;if(backgroundPlay)backgroundPlay.textContent=s}
 function paintMusic(){if(backgroundPlay){backgroundPlay.disabled=play.disabled;backgroundPlay.textContent=play.textContent}}
 function running(){return !!ctx&&(!ctx.state||ctx.state==='running')}
 function paintSampler(){
  if(!sampleStatus)return;const AC=window.AudioContext||window.webkitAudioContext,live=party&&!!AC&&!samplerUnavailable;
  const available=sampler?.available||new Set(),failed=sampler?.failed||new Set(),activeLoops=sampler?.activeLoops||new Set(),activeShots=sampler?.activeShots||new Set();
  for(const pad of samplePads){let k=pad.dataset.sample;pad.disabled=!live||failed.has(k);pad.setAttribute('data-active',String(activeShots.has(k)));pad.setAttribute('data-pending',String(pendingSamples.has(k)));if(SAMPLES[k]?.loop)pad.setAttribute('aria-pressed',String(activeLoops.has(k)))}
  if(sampleStop)sampleStop.disabled=!activeLoops.size&&!activeShots.size&&!pendingSamples.size;
  sampleStatus.textContent=!AC||samplerUnavailable?'Сэмплер требует WebAudio.':!party?'Сэмплер откроется на дискотеке.':pendingSamples.size?'Загружаем выбранный сэмпл…':activeLoops.size?'Лупы: '+[...activeLoops].map(k=>SAMPLES[k].name).join(' · ')+' · '+settings.bpm+' BPM':sampler?.loading?'Загружаем DJ сэмплы…':available.size?'Сэмплер готов • песня не обязательна.':'Нажми любой пэд • песня не обязательна.';
 }
 function prepareSampler(){if(party&&sampler){void sampler.prepare();paintSampler()}}
 function stopSampler(){sampleEpoch++;pendingSamples.clear();sampler?.stopAll();paintSampler()}
 function setProbeActive(value){probeWanted=!!value;if(!lightProbe||probeActive===probeWanted)return;probeActive=probeWanted;probeCue=null;probeEpoch++;try{lightProbe.port.postMessage({enabled:probeActive,epoch:probeEpoch})}catch{}}
 function startLightProbe(){const own=ctx,Worklet=window.AudioWorkletNode;if(!own?.audioWorklet||!Worklet)return;
  // Do not await in the trusted play gesture. Older Safari uses the existing
  // analyser fallback; a failed probe never interrupts playback.
  own.audioWorklet.addModule('/games/bobr/light-probe.js?v=226-lights').then(()=>{if(ctx!==own||own.state==='closed')return;let node=new Worklet(own,'velar-light-probe',{numberOfInputs:1,numberOfOutputs:1,outputChannelCount:[1]});node.port.onmessage=e=>{if(lightProbe===node&&probeActive&&e.data?.epoch===probeEpoch){probeCue=e.data;probeReceived=performance.now()}};node.onprocessorerror=()=>{if(lightProbe===node){lightProbe=null;probeCue=null;try{analyser.disconnect(node);node.disconnect()}catch{}}};analyser.connect(node);node.connect(own.destination);lightProbe=node;probeActive=false;setProbeActive(probeWanted)}).catch(()=>{});
 }
 function graph(){
  if(ctx&&sampler)return true;if(samplerUnavailable)return false;
  const AC=window.AudioContext||window.webkitAudioContext;
  if(!AC){samplerUnavailable=true;native=true;setStatus('На этом устройстве доступны только громкость и скорость.');paintPads();return false}
  try{
   ctx=new AC();sumBus=ctx.createGain();const final=compressor(ctx),hard=ceiling(ctx);final.threshold.value=-2;final.knee.value=0;final.ratio.value=20;final.attack.value=.001;final.release.value=.08;sumBus.connect(final);analyser=ctx.createAnalyser();analyser.fftSize=1024;analyser.smoothingTimeConstant=.075;analyser.minDecibels=-95;analyser.maxDecibels=-10;data=new Uint8Array(analyser.frequencyBinCount);dbData=new Float32Array(analyser.frequencyBinCount);if(hard){final.connect(hard);hard.connect(analyser)}else final.connect(analyser);analyser.connect(ctx.destination);startLightProbe();
   // No MediaElementSource until a track is explicitly started; sampler works independently.
   sampler=createSampler(ctx,sumBus,{notify:paintSampler});sampler.setVolume(sampleVolume?Number(sampleVolume.value||.56):.56);sampler.setTempo(settings.bpm);
   ctx.addEventListener?.('statechange',()=>{if(!running()){setProbeActive(false);stopSampler();if(!audio.paused&&!native){clearPads(false);setPlayLabel('▶ Возобновить звук');setStatus('Звук прерван системой. Нажми, чтобы продолжить.')}}else if(!audio.paused){apply();setPlayLabel('Ⅱ Пауза')}paintPads()});paintPads();return true
  }catch(e){samplerUnavailable=true;native=true;ready=false;try{ctx?.close?.()?.catch?.(()=>{})}catch{}ctx=null;sampler=null;setStatus('Расширенные звуковые эффекты недоступны; трек можно слушать.');paintPads();return false}
 }
 function connectMusic(){
  if(ready||native)return;if(!graph())return;
  try{inputBus=ctx.createGain();fx=createFXGraph(ctx,inputBus,sumBus);source=ctx.createMediaElementSource(audio);source.connect(inputBus);ready=true;apply();paintPads()}
  catch(e){native=true;ready=false;fx=null;setStatus('Эффекты трека не поддерживаются; трек можно слушать.');try{if(source){source.disconnect();source.connect(sumBus)}}catch{}paintPads()}
 }
 async function hitSample(name){
  if(!party||!SAMPLES[name])return;
  if(pendingSamples.has(name)){if(SAMPLES[name].loop){pendingSamples.delete(name);paintSampler()}return}
  if(!graph())return;
  if(running()&&sampler.available.has(name)){sampler.play(name);paintSampler();return}
  const own=sampler,epoch=sampleEpoch,token={};pendingSamples.set(name,token);paintSampler();
  // resume() is invoked synchronously in the trusted tap, even before decoding.
  let resumed;
  try{resumed=!running()&&ctx.state!=='closed'?ctx.resume():Promise.resolve();await Promise.all([resumed,own.readyFor(name)]);
   if(party&&epoch===sampleEpoch&&own===sampler&&pendingSamples.get(name)===token&&running()){
    pendingSamples.delete(name);own.play(name)
   }
  }catch{}
  finally{if(pendingSamples.get(name)===token)pendingSamples.delete(name);paintSampler()}
 }
 function paintPads(){
  paintMusic();paintSampler();
  const live=ready&&running()&&!!url&&!audio.paused;
  for(const pad of pads){let key=pad.dataset.fx;pad.disabled=!live||!fx?.available[key];pad.setAttribute('aria-pressed',String(!!selected[key]))}
  fxOff.disabled=!live;
  let active=Object.keys(selected).filter(k=>selected[k]);
  fxStatus.textContent=native?'Расширенные FX недоступны в этом браузере.':!url?'Загрузи трек и нажми воспроизведение.':audio.paused?'Нажми воспроизведение, чтобы включить DJ FX.':!running()?'Нажми «Возобновить звук», чтобы восстановить DJ FX.':active.length?'Активны: '+active.map(k=>FX_NAMES[k]).join(' · '):'Пульт готов: нажимай пэды по ходу музыки.'
 }
 function apply(){
  audio.playbackRate=settings.rate;try{audio.muted=muted}catch{}
  for(const name of ['preservesPitch','webkitPreservesPitch','mozPreservesPitch'])if(name in audio)try{audio[name]=settings.keepPitch}catch{}
  if(native||!ready){try{audio.volume=muted?0:settings.volume}catch{}}
  else{
   try{audio.volume=1}catch{}fx.setVolume(audio.paused||muted?0:settings.volume);fx.setEQ(settings.low,settings.mid,settings.high);fx.echo(settings.echo,selected.echo);
  }
 }
 function setBpm(v){settings.bpm=Math.round(clamp(v,60,200));bpmInput.value=settings.bpm;fx?.setTempo(settings.bpm);sampler?.setTempo(settings.bpm,true);return settings.bpm}
 function clearTimers(){if(repeatTimer!==null){clearTimeout(repeatTimer);repeatTimer=null}if(gateTimer!==null){clearInterval(gateTimer);gateTimer=null}}
 function clearPads(resetEcho=false){
  clearTimers();Object.keys(selected).forEach(k=>selected[k]=false);
  if(resetEcho){settings.echo=0;$('echo').value=0;$('echoValue').textContent='0%'}
  if(fx){fx.clear({keepEcho:!resetEcho});fx.echo(settings.echo,false)}
  paintPads()
 }
 function toggleFx(key){
  if(!ready||!running()||audio.paused||!url||!fx.available[key])return;
  if(key==='lowpass'||key==='highpass'){
   let chosen=selected[key]?'':key;selected.lowpass=chosen==='lowpass';selected.highpass=chosen==='highpass';fx.setFilter(chosen)
  }else if(key==='repeat'){
   selected.repeat=!selected.repeat;fx.setRepeat(selected.repeat);
   if(repeatTimer!==null){clearTimeout(repeatTimer);repeatTimer=null}
   if(selected.repeat)repeatTimer=setTimeout(()=>{repeatTimer=null;selected.repeat=false;fx.setRepeat(false);paintPads()},Math.min(1200,Math.max(500,120000/settings.bpm*1.25)));
  }else if(key==='gate'){
   selected.gate=!selected.gate;fx.setGate(selected.gate);
   if(gateTimer!==null){clearInterval(gateTimer);gateTimer=null}
   if(selected.gate)gateTimer=setInterval(()=>fx.scheduleGate(),85);
  }else if(key==='echo'){selected.echo=!selected.echo;fx.echo(settings.echo,selected.echo)}
  else if(key==='reverb')selected.reverb=fx.reverb(!selected.reverb);
  paintPads()
 }
 // Patches are tied only to this media element; no fetching or export/upload.
 for(const id of Object.keys(DEFAULTS)){
  let input=$(id),out=$(id+'Value');
  input.addEventListener('input',()=>{
   let val=Number(input.value);settings[id]=id==='volume'?clamp(val,0,.75):id==='rate'?clamp(val,.72,1.28):id==='echo'?clamp(val,0,.35):clamp(val,-9,9);
   if(id==='volume'&&backgroundVolume){backgroundVolume.value=String(settings.volume);if(backgroundVolumeValue)backgroundVolumeValue.textContent=Math.round(settings.volume*100)+'%'}
   out.textContent=id==='rate'?settings[id].toFixed(2)+'×':id==='volume'||id==='echo'?Math.round(settings[id]*100)+'%':settings[id]+' dB';apply()
  });input.dispatchEvent(new Event('input'))
 }
 if(backgroundVolume)backgroundVolume.addEventListener('input',()=>{const v=$('volume');v.value=backgroundVolume.value;v.dispatchEvent(new Event('input'))});
 if(musicMute){musicMute.checked=false;musicMute.addEventListener('change',()=>{muted=!!musicMute.checked;apply()})}
 pitch.addEventListener('change',()=>{settings.keepPitch=!!pitch.checked;apply()});
 bpmInput.addEventListener('change',()=>setBpm(Number(bpmInput.value)||128));
 tapButton.onclick=()=>{
  const now=performance.now();if(tapTimes.length&&now-tapTimes[tapTimes.length-1]>2000)tapTimes=[];
  tapTimes.push(now);if(tapTimes.length>5)tapTimes.shift();
  if(tapTimes.length>=2){let gaps=tapTimes.slice(1).map((t,i)=>t-tapTimes[i]).filter(ms=>ms>=300&&ms<=1000).sort((a,b)=>a-b);if(gaps.length){let med=gaps.length%2?gaps[Math.floor(gaps.length/2)]:(gaps[gaps.length/2-1]+gaps[gaps.length/2])/2;setBpm(60000/med)}}
  tapButton.classList.add('tapping');if(tapTimer!==null)clearTimeout(tapTimer);tapTimer=setTimeout(()=>{tapButton.classList.remove('tapping');tapTimer=null},150)
 };
 for(const pad of pads)pad.addEventListener('click',()=>toggleFx(pad.dataset.fx));
 for(const pad of samplePads)pad.addEventListener('click',()=>{void hitSample(pad.dataset.sample)});
 if(sampleStop)sampleStop.onclick=()=>stopSampler();
 if(sampleVolume)sampleVolume.addEventListener('input',()=>{let v=clamp(sampleVolume.value,0,1);sampler?.setVolume(v);if(sampleVolumeValue)sampleVolumeValue.textContent=Math.round(v*100)+'%'});
 fxOff.onclick=()=>clearPads(true);
 $('mixReset').onclick=()=>{
  clearPads(true);for(const [id,v] of Object.entries(DEFAULTS)){$(id).value=v;$(id).dispatchEvent(new Event('input'))}
  pitch.checked=true;settings.keepPitch=true;tapTimes=[];setBpm(128);apply()
 };
 function loadTrack(src,name,isLocal){
  audio.pause();clearPads(false);if(url&&localUrl)URL.revokeObjectURL(url);url=src;localUrl=!!isLocal;audio.src=url;audio.loop=true;setTrackName(name);play.disabled=false;setStatus('Можно начинать!');setPlayLabel('▶ Воспроизвести');paintPads();
 }
 function chooseFile(event){let f=event?.target?.files?.[0]||this?.files?.[0];if(!f)return;loadTrack(URL.createObjectURL(f),f.name,true)}
 file.addEventListener('change',chooseFile);if(backgroundFile)backgroundFile.addEventListener('change',chooseFile);
 audio.addEventListener('error',()=>{clearPads(false);setStatus('Не удалось прочитать файл. Попробуй MP3 или WAV.');play.disabled=true;paintPads()});
 audio.addEventListener('pause',()=>{if(!sampler?.activeShots.size&&!sampler?.activeLoops.size)setProbeActive(false);setPlayLabel('▶ Воспроизвести');fx?.setVolume(0);clearPads(false)});
 audio.addEventListener('playing',()=>{setProbeActive(!muted&&settings.volume>0);setPlayLabel('Ⅱ Пауза');apply();prepareSampler();paintPads()});
 async function resume(){
  if(!url)return false;if(!audio.paused&&(native||running()))return true;
  try{
   connectMusic();
   // Invoke resume AND play while the trusted click is still active on iOS.
   let resume=ctx&&!running()&&ctx.state!=='closed'?ctx.resume():Promise.resolve(),started=audio.play();await Promise.all([resume,started]);
   if(ready&&!running())throw Error('audio context unavailable');
   if(!native)setStatus(localUrl?'Трек играет локально • свет реагирует на музыку':'Трек играет • свет реагирует на музыку');apply();prepareSampler();paintPads();return true
  }catch(e){try{audio.pause()}catch{}setStatus('Не получилось запустить трек. Нажми ещё раз.');paintPads();return false}
 }
 play.onclick=()=>!audio.paused&&(native||running())?(audio.pause(),false):resume();if(backgroundPlay)backgroundPlay.onclick=play.onclick;
 function update(t){
  if(pen)pen.clearRect(0,0,canvas.width,canvas.height);let n=26,w=canvas.width/n;
  const trackAudible=!!(!audio.paused&&!audio.ended&&!muted&&settings.volume>.001&&(native||running())&&audio.readyState>=2),sampleAudible=!!(running()&&sampler?.volume>.001&&(sampler.activeShots.size||sampler.activeLoops.size));
  let live=!!(running()&&analyser&&(trackAudible||sampleAudible));setProbeActive(live);let spectrum=null;if(live){analyser.getByteFrequencyData(data);if(typeof analyser.getFloatFrequencyData==="function"){analyser.getFloatFrequencyData(dbData);spectrum=dbData}else spectrum=data}
  const reduce=!!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  const fallback=showSignal(t,spectrum,ctx?.sampleRate||48000,live,settings.bpm,settings.rate,reduce);
  const dt=lastVisualAt===null?0:Math.min(.2,Math.max(0,t-lastVisualAt));lastVisualAt=t;
  if(live&&probeActive&&lightProbe&&probeCue&&running()&&performance.now()-probeReceived<1200){visualCue={...fallback,...probeCue,clock:fallback.clock,bpm:settings.bpm,rate:settings.rate,reduced:reduce,active:probeCue.active,pulse:reduce?0:probeCue.pulse,source:'audio-thread'}}
  else if(!live){const fade=Math.exp(-dt/.13),old=visualCue;visualCue={...fallback,low:old.low*fade,mid:old.mid*fade,high:old.high*fade,energy:old.energy*fade,pulse:reduce?0:old.pulse*fade,hits:old.hits,active:false,source:lightProbe?'audio-thread-idle':'frame-analyser'}}
  else visualCue={...fallback,source:'frame-analyser'};
  // Native playback has no spectrum so never invent light pulses. Its valid
  // audible playback state can still start a gentle dance.
  visualCue={...visualCue,audibleSource:trackAudible||sampleAudible,danceActive:visualCue.active||!!(native&&trackAudible),trackAudible,sampleAudible};
  if(pen)for(let i=0;i<n;i++){let b=live?data[Math.floor((i/n)**1.4*data.length)]/255:0,h=Math.max(2,b*(canvas.height-3));pen.fillStyle=i%3===0?'#ffe380':i%3===1?'#81e4b7':'#b89bea';pen.fillRect(i*w+1,canvas.height-h,w-3,h)}
  return visualCue.energy
 }
 function pause(){audio.pause();stopSampler();setProbeActive(false);clearPads(false);fx?.setVolume(0)}
 function setParty(v){v=!!v;if(v===party)return;party=v;if(!v)stopSampler();else prepareSampler();paintSampler()}
 paintPads();
 return {update,pause,resume,loadTrack,setParty,get visualCue(){return visualCue},get isPlaying(){return !audio.paused},get hasTrack(){return !!url},reset(){pause();audio.removeAttribute('src');audio.load();if(url&&localUrl)URL.revokeObjectURL(url);url=null;localUrl=false;file.value='';if(backgroundFile)backgroundFile.value='';setTrackName('Трек ещё не выбран');play.disabled=true;setStatus('');paintPads()},get ready(){return ready}}
}
