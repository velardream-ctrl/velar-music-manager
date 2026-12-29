import {installGuestSession} from './guest-session.mjs?v=adaptive-orbit-1';
import {createState,restore,serialise,step,interact,canInteract,statusOf,targetFor,configOf,nearSite,built,isBuilt,LABELS,dist,LEVELS,nextLevel,patrolAlert,stageDesign,livesOf,lifeDepleted,MAX_LIVES} from './game.mjs?v=adaptive-orbit-1';
import {makeWorld,T} from './world.mjs?v=adaptive-orbit-2';
import {planRoute,routeInput} from './navigation.mjs?v=adaptive-orbit-1';
import {createMixer} from './dj.mjs?v=russia-pilot-1';
import {createGameSounds,createCueTracker,BOBR_MEDIA,mediaPath} from './game-audio.mjs?v=russia-pilot-1';
import {createNatureAmbience,loadNaturePrefs,saveNaturePrefs} from './nature.mjs?v=russia-pilot-1';
import {installPlaylist} from './playlist.mjs?v=club-playlist-1';
const $=id=>document.getElementById(id),key='crazy-bobr-russia-pilot-v250';
let s=createState();try{s=restore(localStorage.getItem(key))||s}catch{}
const dj=createMixer(),keys=new Set(),moveNames={ArrowUp:'up',KeyW:'up',ArrowDown:'down',KeyS:'down',ArrowLeft:'left',KeyA:'left',ArrowRight:'right',KeyD:'right'};
const gameSounds=createGameSounds(BOBR_MEDIA,window),cues=createCueTracker(k=>gameSounds.play(k)),nature=createNatureAmbience(window);
let autoResumeMusic=false;
const effectsMute=$('effectsMute'),effectsVolume=$('effectsVolume'),natureMute=$('natureMute'),natureVolume=$('natureVolume'),natureVolumeValue=$('natureVolumeValue');
effectsMute.checked=false;effectsVolume.value='.75';
let natureStorage;try{natureStorage=localStorage}catch{}
const initialNature=loadNaturePrefs(natureStorage,natureMute.checked);natureMute.checked=initialNature.muted;natureVolume.value=String(initialNature.volume);natureVolumeValue.textContent=Math.round(initialNature.volume*100)+'%';nature.setEnabled(!initialNature.muted);nature.setVolume(initialNature.volume);
function persistNature(){saveNaturePrefs(natureStorage,{muted:natureMute.checked,volume:Number(natureVolume.value)})}
effectsMute.addEventListener('change',()=>{gameSounds.setEnabled(!effectsMute.checked);if(!effectsMute.checked)gameSounds.unlock()});
effectsVolume.addEventListener('input',()=>{let v=gameSounds.setVolume(effectsVolume.value);$('effectsVolumeValue').textContent=Math.round(v*100)+'%';if(v>0&&!effectsMute.checked)gameSounds.unlock()});
natureMute.addEventListener('change',()=>{nature.setEnabled(!natureMute.checked);persistNature();if(!natureMute.checked)unlockNature()});
natureVolume.addEventListener('input',()=>{let v=nature.setVolume(natureVolume.value);natureVolumeValue.textContent=Math.round(v*100)+'%';persistNature();if(v>0)unlockNature()});
$('gameEffectsStatus').textContent=gameSounds.available?(BOBR_MEDIA.temporary?'Временно: звуки из игры «Крот и картошка».':'Звуковые эффекты подключены.'):'Звуковые эффекты пока не загружены.';
const tracks=BOBR_MEDIA.tracks.filter(t=>t&&mediaPath(t.url)&&typeof t.title==='string');
let musicStorage;try{musicStorage=localStorage}catch{}
const playlist=installPlaylist({tracks,mixer:dj,selects:[$('musicLibrary'),$('partyTrackLibrary')],partySelects:[$('partyTrackLibrary')],initialParty:s.done,previousButton:$('partyPrev'),nextButton:$('partyNext'),counter:$('partyTrackCounter'),files:[$('track'),$('backgroundTrack')],storage:musicStorage,key:'crazy-bobr-russia-music-v1',onChoose:()=>{autoResumeMusic=false}});
autoResumeMusic=playlist.hasDefault&&!s.done;
// Compact club transport. Scrub only on explicit input; audio remains the single mixer source.
const partyAudio=$('audio'),partySeek=$('partySeek'),partyTime=$('partyTime');
function trackClock(value){value=Number.isFinite(value)?Math.max(0,Math.floor(value)):0;return Math.floor(value/60)+':'+String(value%60).padStart(2,'0')}
function paintTransport(){const d=partyAudio.duration,t=partyAudio.currentTime;partySeek.disabled=!Number.isFinite(d)||d<=0;partySeek.max=partySeek.disabled?1:d;if(document.activeElement!==partySeek)partySeek.value=Number.isFinite(t)?t:0;partyTime.textContent=trackClock(t)+' / '+trackClock(d)}
for(const event of ['loadedmetadata','durationchange','timeupdate','emptied','ended'])partyAudio.addEventListener(event,paintTransport);
partySeek.addEventListener('input',()=>{if(!partySeek.disabled)partyAudio.currentTime=Number(partySeek.value);paintTransport()});partySeek.addEventListener('blur',paintTransport);paintTransport();

// A default track starts only from the first gameplay gesture, never on page load.
for(const id of ['play','backgroundPlay'])$(id)?.addEventListener('click',()=>{autoResumeMusic=false},{capture:true});
for(const id of ['track','backgroundTrack'])$(id)?.addEventListener('change',()=>{autoResumeMusic=false},{capture:true});
function unlockNature(){if(natureMute.checked||Number(natureVolume.value)<=0)return;nature.unlock(gameSounds.unlockNatureContext())}
function natureGesture(e){if(!e.isTrusted||document.hidden||!e.target?.closest?.('#app')||e.target.closest('a,input[type=file]'))return;if(e.type==='keydown'&&!['Enter',' ','ArrowUp','ArrowDown','ArrowLeft','ArrowRight','w','a','s','d','W','A','S','D'].includes(e.key))return;unlockNature()}
for(const type of (window.PointerEvent?['pointerup','keydown']:['touchend','mouseup','keydown']))window.addEventListener(type,natureGesture,{capture:true,passive:true});
function recoverAudio(){gameSounds.unlock();unlockNature();if(autoResumeMusic&&dj.hasTrack){autoResumeMusic=false;void dj.resume().then(ok=>{if(!ok)autoResumeMusic=true})}}
function suspendAudio(){nature.suspend();autoResumeMusic=autoResumeMusic||dj.isPlaying;dj.pause();gameSounds.stop();cues.reset()}
let gameZoomPref={scale:1,overview:false},gameZoomTimer;try{const p=JSON.parse(localStorage.getItem('crazy-bobr-game-zoom-v1'));if(p&&Number.isFinite(p.scale))gameZoomPref={scale:p.scale,overview:!!p.overview}}catch{}
function rememberGameZoom(){if(s.done||!world)return;gameZoomPref={scale:world.magnification,overview:world.gameOverview};clearTimeout(gameZoomTimer);gameZoomTimer=setTimeout(()=>{try{localStorage.setItem('crazy-bobr-game-zoom-v1',JSON.stringify(gameZoomPref))}catch{}},180)}
let world=null,hasWorld=false,running=false,saveTime=0,last=0,display=0,previous='',dirty=true,drag=null,route=null;
const viewport=$('viewport'),joy=$('joystick'),knob=$('joystickKnob'),dragArrow=$('dragArrow');
const supplyMarker=$('plankSupply'),supplyAnchor=new T.Vector3();
// Count ALL remaining units in this level, across bridge, fence and stage.
export function hasEnoughPlanks(state){const metrics=statusOf(state),remaining=metrics.max-metrics.total;return !state.done&&remaining>0&&state.stock>=remaining}
function updateSupplyMarker(){
 const show=!!world&&!document.hidden&&hasEnoughPlanks(s);if(!show){supplyMarker.hidden=true;return}
 // Both WebGL and Canvas fallback use the same scene camera and actor.
 // Project just above the character's head, following every rendered frame.
 supplyAnchor.set(s.player.x,3.0,s.player.z).project(world.camera);
 const w=viewport.clientWidth,h=viewport.clientHeight;
 if(!Number.isFinite(supplyAnchor.x)||!Number.isFinite(supplyAnchor.y)||w<=0||h<=0){supplyMarker.hidden=true;return}
 const mx=Math.min(w/2,80),my=44;
 supplyMarker.style.left=Math.max(mx,Math.min(w-mx,(supplyAnchor.x+1)*w/2))+'px';
 supplyMarker.style.top=Math.max(my,Math.min(h-8,(1-supplyAnchor.y)*h/2))+'px';
 supplyMarker.hidden=false;
}
const phaseName={bridge:'Переправа',fence:'Ограда и ворота',stage:'Сцена и техника'};
function buildWorld(){
 supplyMarker.hidden=true;
 try{world?.dispose()}catch{}world=null;hasWorld=false;$('worldError').hidden=true;
 try{world=makeWorld($('world'),{level:configOf(s)});hasWorld=true;if(!s.done){if(gameZoomPref.overview)world.setGameOverview(true);else world.setMagnification(gameZoomPref.scale)}}catch(e){console.error(e);$('worldError').hidden=false}
}
buildWorld();
let lastGuestSave=null;
window.addEventListener('storage',e=>{if(e.key===key||e.key===null)lastGuestSave=null});
function guestSave(){try{const raw=serialise(s);if(raw!==lastGuestSave){localStorage.setItem(key,raw);lastGuestSave=raw}const status=$('saveStatus');if(status.textContent!=='Прогресс сохранён на устройстве')status.textContent='Прогресс сохранён на устройстве'}catch{lastGuestSave=null;$('saveStatus').textContent='Сохранение недоступно'}}
const cloud=installGuestSession({get:()=>s,set:n=>{let changed=s.level!==n.level||n.time<s.time||lifeDepleted(s)&&!lifeDepleted(n);s=n;clear();cues.reset();if(changed)buildWorld();dirty=true;previous='';ui()},guestSave,status:$('saveStatus')});
function save(force=false){void cloud.save(force)}
// Do not prevent native link navigation; flush the current guest/cloud state first.
$('gamesHome').addEventListener('click',()=>{clear();save(true)});
function action(){if(!hasWorld||s.done||lifeDepleted(s)||!cloud.canStep())return;recoverAudio();if(interact(s))gameSounds.play('chew');dirty=true}
window.addEventListener('keydown',e=>{if(e.target instanceof HTMLInputElement||e.target instanceof HTMLButtonElement||/^(A|SELECT|TEXTAREA|SUMMARY)$/.test(e.target?.tagName||'')||e.target?.isContentEditable)return;if(moveNames[e.code]||e.code==='Space'){if(!e.repeat)recoverAudio();e.preventDefault();if(e.code==='Space'){if(!e.repeat)action()}else {cancelRoute();keys.add(moveNames[e.code])}}if(e.code==='ShiftLeft'||e.code==='ShiftRight')running=true});
window.addEventListener('keyup',e=>{if(moveNames[e.code])keys.delete(moveNames[e.code]);if(e.code==='ShiftLeft'||e.code==='ShiftRight')running=false});
// Floating analogue joystick, in camera/screen coordinates, with touch fallback
// for iOS Safari. A short tap chooses a target; a drag steers manually.

// A CSS cinema mode works in iOS Safari as well as native desktop browsers.
// Keep the original media element, mixer, camera and game state alive.
const cinemaButton=$('festivalView'),cinemaCamera=$('festivalCamera'),appRoot=$('app'),panelScroll=$('panelScroll');
let cinema=false,cinemaScroll=0,cinemaHistory=false;
function festivalView(on,{historyEntry=true,focus=true}={}){
 on=!!(on&&hasWorld);
 if(on===cinema)return;
 if(on){
  cinemaScroll=panelScroll.scrollTop;
  if(historyEntry&&!cinemaHistory)try{history.pushState({...history.state,bobrFestivalView:true},'',location.href);cinemaHistory=true}catch{}
 }
 cinema=on;appRoot.classList.toggle('is-cinema',on);
 paintCinema();
 if(!on){panelScroll.scrollTop=cinemaScroll;requestAnimationFrame(()=>{if(!cinema)panelScroll.scrollTop=cinemaScroll});if(historyEntry&&cinemaHistory){cinemaHistory=false;history.back()}}
 if(focus){if(on&&!s.done)viewport.focus({preventScroll:true});else cinemaButton.focus({preventScroll:true})}
 world?.resize();
}
const cinemaGame=$('cinemaGameControls'),cinemaRun=$('cinemaRun'),cinemaAction=$('cinemaAction');
function paintCinema(){
 cinemaButton.hidden=!hasWorld;
 cinemaButton.textContent=cinema?(s.done?'▣ Показать пульт':'▣ Показать панель'):'⛶ На весь экран';cinemaButton.setAttribute('aria-pressed',String(cinema));
 cinemaCamera.hidden=!cinema||!s.done;cinemaGame.hidden=!cinema||s.done;
 cinemaRun.setAttribute('aria-pressed',String($('run').checked));cinemaAction.disabled=!canInteract(s)||!cloud.canStep();
}
cinemaButton.addEventListener('click',()=>festivalView(!cinema));
cinemaRun.addEventListener('click',()=>{$('run').checked=!$('run').checked;paintCinema();viewport.focus({preventScroll:true})});
cinemaAction.addEventListener('click',()=>{action();viewport.focus({preventScroll:true})});
cinemaCamera.addEventListener('click',()=>{$('partyCamera').click()});
for(const button of [cinemaButton,cinemaCamera,cinemaRun,cinemaAction])for(const event of ['pointerdown','mousedown','touchstart'])button.addEventListener(event,e=>e.stopPropagation(),{passive:true});
window.addEventListener('keydown',e=>{if(e.key==='Escape'&&cinema){e.preventDefault();festivalView(false)}});
window.addEventListener('popstate',()=>{cinemaHistory=false;if(cinema)festivalView(false,{historyEntry:false})});

function paintCamera(){const b=$('partyCamera');if(b){let a=!!world?.autoOrbit;b.textContent=a?'🎥 Авто-камера':'🎥 Ручная камера';b.setAttribute('aria-pressed',String(a));b.title=a?'Нажми для ручного обзора.':'Нажми для автоматического кругового обзора.';cinemaCamera.setAttribute('aria-pressed',String(a));cinemaCamera.title=b.title;cinemaCamera.setAttribute('aria-label',b.textContent);cinemaCamera.textContent=a?'🎥 Авто':'🎥 Ручная'}}
$('partyCamera')?.addEventListener('click',()=>{if(s.done&&world){world.setOrbit(!world.autoOrbit);paintCamera()}});
function startDrag(x,y,id){if(!hasWorld||drag||lifeDepleted(s)||!cloud.canStep())return false;
 if(s.done){if(partyTouches.size)return false;drag={id,x,y,startX:x,startY:y,orbit:true,moved:false};return true}recoverAudio();
 const rect=viewport.getBoundingClientRect();drag={id,x,y,dx:0,dz:0,moved:false,started:Date.now()};joy.style.left=(x-rect.left)+'px';joy.style.top=(y-rect.top)+'px';joy.hidden=false;knob.style.transform='translate(0px,0px)';dragArrow.hidden=true;return true
}
function moveDrag(x,y,id){if(!drag||drag.id!==id)return;if(drag.orbit){if(!drag.moved){if(Math.hypot(x-drag.startX,y-drag.startY)<=5)return;drag.moved=true;world?.setOrbit(false);paintCamera()}world?.orbitBy(x-drag.x,y-drag.y);drag.x=x;drag.y=y;return}let dx=x-drag.x,dy=y-drag.y,len=Math.hypot(dx,dy),max=55,dead=7;
 if(len<dead){drag.dx=0;drag.dz=0;knob.style.transform='translate(0px,0px)';dragArrow.hidden=true;return}
 drag.moved=true;cancelRoute();let ux=dx/len,uy=dy/len,v=Math.min(1,(len-dead)/(max-dead)),radius=Math.min(max,len);
 drag.dx=ux*v;drag.dz=uy*v;knob.style.transform='translate('+ux*radius+'px,'+uy*radius+'px)';dragArrow.hidden=false;dragArrow.style.transform='translate(-50%,-50%) rotate('+Math.atan2(dx,-dy)*180/Math.PI+'deg)'
}
function cancelRoute(){if(route&&s.notice==='Иду к выбранной цели.')s.notice='Выбери новую цель.';route=null;world?.showRoute(null)}
function chooseTarget(x,y){if(!world||!cloud.canStep()||s.done||lifeDepleted(s))return;cancelRoute();const pick=world.pickTarget(x,y,s);if(!pick)return;route=planRoute(s,pick);if(route){world.showRoute(route);s.notice='Иду к выбранной цели.'}else s.notice='Сюда пока не пройти. Выбери доступную точку.';dirty=true}
function endDrag(id,tap=false,x,y,release=true){if(!drag||id!==undefined&&drag.id!==id)return;const d=drag;drag=null;if(release&&typeof d.id==='number')try{if(viewport.hasPointerCapture?.(d.id))viewport.releasePointerCapture(d.id)}catch{}joy.hidden=true;dragArrow.hidden=true;if(d.orbit)return;if(tap&&!d.moved&&Date.now()-d.started<500&&Math.hypot((x??d.x)-d.x,(y??d.y)-d.y)<8)chooseTarget(x??d.x,y??d.y)}
// Camera pinch is independent of one-finger game navigation. A touch
// must actually move before switching auto-orbit off; two fingers retain
// the orbit mode, and a remaining finger after pinch cannot cause a jump.
const zoomControls=$('festivalZoom'),zoomMinus=$('zoomMinus'),zoomPlus=$('zoomPlus'),zoomFit=$('zoomFit'),zoomDJ=$('zoomDJ');
const partyTouches=new Map();let pinching=false,pinchDistance=0,pinchZoom=1,pinchPair=[],pinchFrame=0,touchOrbit=false;
function cameraAvailable(){return !!(hasWorld&&world&&(s.done?cloud.canStep():true))}
function setZoom(value){if(cameraAvailable()){world.setMagnification(value);rememberGameZoom()}}
function zoomBy(multiplier){if(cameraAvailable()&&Number.isFinite(multiplier)&&multiplier>0)setZoom(world.magnification*multiplier)}
function paintZoom(){zoomControls.hidden=!hasWorld;const z=world?.magnification??1;zoomMinus.disabled=z<=(world?.minMagnification??.70)+.001;zoomPlus.disabled=z>=3.999;zoomDJ.textContent=s.done?'DJ':'Обзор';zoomDJ.title=s.done?'Крупный план DJ-пульта':'Показать весь уровень';zoomDJ.setAttribute('aria-label',zoomDJ.title);zoomDJ.setAttribute('aria-pressed',String(s.done?!!world?.djFocused:zoomMinus.disabled));zoomFit.textContent=Math.round(z*100)+'%';zoomFit.title='Вернуть обычный масштаб (100%)'}
for(const b of [zoomMinus,zoomFit,zoomPlus,zoomDJ])for(const event of ['pointerdown','mousedown','touchstart'])b.addEventListener(event,e=>e.stopPropagation(),{passive:true});
zoomMinus.addEventListener('click',()=>zoomBy(1/1.2));zoomPlus.addEventListener('click',()=>zoomBy(1.2));zoomFit.addEventListener('click',()=>{if(cameraAvailable()){if(s.done)world.setDJFocus(false);setZoom(1)}});zoomDJ.addEventListener('click',()=>{if(cameraAvailable()){if(s.done)world.setDJFocus(!world.djFocused);else {world.setGameOverview();rememberGameZoom()}}});
viewport.addEventListener('wheel',e=>{if(!cameraAvailable()||!e.target.closest('#world'))return;e.preventDefault();const delta=e.deltaY*(e.deltaMode===1?16:e.deltaMode===2?viewport.clientHeight:1);zoomBy(Math.exp(Math.max(-.35,Math.min(.35,-delta*.0025))))},{passive:false});
function pinchLength(){const [a,b]=pinchPair.map(id=>partyTouches.get(id));return a&&b?Math.hypot(a.x-b.x,a.y-b.y):0}
function flushPinch(){
 if(pinchFrame){cancelAnimationFrame(pinchFrame);pinchFrame=0}
 if(!pinching||partyTouches.size<2)return;
 const distance=pinchLength();if(distance<=12)return;
 if(pinchDistance<=12){pinchDistance=distance;pinchZoom=world?.magnification??1;return}
 // Absolute scale from the start of this pair. Clamping or a coalesced
 // pointer event cannot accumulate a different scale on the reverse motion.
 setZoom(pinchZoom*distance/pinchDistance)
}
function queuePinch(){if(!pinchFrame)pinchFrame=requestAnimationFrame(()=>{pinchFrame=0;flushPinch()})}
function rebasePinch(){pinchPair=[...partyTouches.keys()].slice(0,2);pinchDistance=pinchLength();pinchZoom=world?.magnification??1}
function partyTouchStart(id,x,y){
 if(!cameraAvailable())return false;
 if(!partyTouches.size){touchOrbit=false;pinching=false;if(s.done&&drag)endDrag();if(!s.done&&!startDrag(x,y,id))return false}
 partyTouches.set(id,{x,y,startX:x,startY:y});
 if(partyTouches.size>=2){
  if(!pinching){if(s.done)world.pauseOrbit(true);else endDrag(undefined,false,undefined,undefined,false);pinching=true;rebasePinch()}
  else if(pinchPair.length<2||pinchPair.some(p=>!partyTouches.has(p)))rebasePinch()
 }
 return true
}
function partyTouchMove(points){
 if(!partyTouches.size)return false;
 let move=null;
 for(const {id,x,y} of points){const p=partyTouches.get(id);if(!p)continue;move={dx:x-p.x,dy:y-p.y,total:Math.hypot(x-p.startX,y-p.startY),x,y,startX:p.startX,startY:p.startY};p.x=x;p.y=y}
 if(pinching){if(partyTouches.size>=2)queuePinch();return true}
 if(move&&partyTouches.size===1&&!s.done){const [id,p]=partyTouches.entries().next().value;moveDrag(p.x,p.y,id);return true}
 if(move&&partyTouches.size===1){if(!touchOrbit&&move.total>5){touchOrbit=true;world?.setOrbit(false);paintCamera();world?.orbitBy(move.x-move.startX,move.y-move.startY)}else if(touchOrbit)world?.orbitBy(move.dx,move.dy)}
 return true
}
function partyTouchEnd(id,tap=false,x,y){
 if(!partyTouches.has(id))return false;if(pinching&&pinchPair.includes(id))flushPinch();
 partyTouches.delete(id);
 if(!s.done&&!pinching)endDrag(id,tap,x,y,false);
 if(pinching&&partyTouches.size>=2&&pinchPair.includes(id))rebasePinch();
 else if(pinching&&partyTouches.size<2){pinchPair=[];pinchDistance=0}
 if(!partyTouches.size){pinching=false;pinchDistance=0;pinchPair=[];touchOrbit=false;world?.pauseOrbit(false)}
 return true
}
function resetPartyTouch(){
 const ids=[...partyTouches.keys()];if(pinchFrame){cancelAnimationFrame(pinchFrame);pinchFrame=0}
 if(drag&&partyTouches.has(drag.id))endDrag(drag.id,false,undefined,undefined,false);
 partyTouches.clear();pinching=false;pinchDistance=0;pinchPair=[];touchOrbit=false;world?.pauseOrbit(false);
 if(window.PointerEvent)for(const id of ids)try{if(viewport.hasPointerCapture?.(id))viewport.releasePointerCapture(id)}catch{}
}
if(window.PointerEvent){
 viewport.addEventListener('pointerdown',e=>{if(e.pointerType==='mouse'&&e.button!==0)return;if(e.pointerType==='touch'){if(partyTouchStart(e.pointerId,e.clientX,e.clientY)){e.preventDefault();try{viewport.setPointerCapture(e.pointerId)}catch{}}return}if(startDrag(e.clientX,e.clientY,e.pointerId)){e.preventDefault();try{viewport.setPointerCapture(e.pointerId)}catch{}}});
 viewport.addEventListener('pointermove',e=>{if(partyTouches.has(e.pointerId)){e.preventDefault();partyTouchMove([{id:e.pointerId,x:e.clientX,y:e.clientY}]);return}if(drag?.id===e.pointerId){e.preventDefault();moveDrag(e.clientX,e.clientY,e.pointerId)}});
 viewport.addEventListener('pointerup',e=>{if(!partyTouchEnd(e.pointerId,true,e.clientX,e.clientY))endDrag(e.pointerId,true,e.clientX,e.clientY)});for(const type of ['pointercancel','lostpointercapture'])viewport.addEventListener(type,e=>{if(!partyTouchEnd(e.pointerId))endDrag(e.pointerId)});
}else{
 viewport.addEventListener('touchstart',e=>{if(cameraAvailable()){for(const t of Array.from(e.changedTouches))partyTouchStart(t.identifier,t.clientX,t.clientY);e.preventDefault();return}let t=e.changedTouches[0];if(startDrag(t.clientX,t.clientY,t.identifier))e.preventDefault()},{passive:false});
 viewport.addEventListener('touchmove',e=>{if(partyTouches.size){e.preventDefault();partyTouchMove(Array.from(e.touches,t=>({id:t.identifier,x:t.clientX,y:t.clientY})));return}if(drag){for(const t of Array.from(e.touches))if(t.identifier===drag.id){e.preventDefault();moveDrag(t.clientX,t.clientY,t.identifier);break}}},{passive:false});
 for(const type of ['touchend','touchcancel'])viewport.addEventListener(type,e=>{for(const t of Array.from(e.changedTouches))if(!partyTouchEnd(t.identifier,type==='touchend',t.clientX,t.clientY))endDrag(t.identifier,type==='touchend',t.clientX,t.clientY)},{passive:false});
 viewport.addEventListener('mousedown',e=>{if(e.button===0&&startDrag(e.clientX,e.clientY,'mouse'))e.preventDefault()});window.addEventListener('mousemove',e=>moveDrag(e.clientX,e.clientY,'mouse'));window.addEventListener('mouseup',e=>endDrag('mouse',true,e.clientX,e.clientY));
}
function clear(){resetPartyTouch();keys.clear();running=false;endDrag();cancelRoute()}
window.addEventListener('blur',clear);window.addEventListener('pagehide',()=>{clear();save(true);suspendAudio()});document.addEventListener('visibilitychange',()=>{if(document.hidden){clear();save(true);suspendAudio()}else {last=0;nature.resume()}});
$('actionText').onclick=action;
$('restart').onclick=async()=>{if(lifeDepleted(s)){lifeTryAt=0;maybeRestartLife(performance.now()/1000);return}if(confirm('Начать этот уровень заново? Текущий прогресс уровня будет сброшен.')&&await cloud.restart()){gameSounds.stop();cues.reset();dirty=true;previous='';ui()}};
$('nextLevel').onclick=async()=>{if(await cloud.advance()){gameSounds.stop();cues.reset();dirty=true;previous='';ui()}};
const mini=$('miniMap'),miniCanvas=$('miniMapCanvas'),mc=miniCanvas?.getContext('2d');
 function drawMiniMap(cfg,goal){
  if(!mini||!mc)return;mini.hidden=s.done||!hasWorld;if(mini.hidden)return;
  const w=miniCanvas.width,h=miniCanvas.height,b=cfg.bounds,scale=Math.min((w-10)/(b.maxX-b.minX),(h-10)/(b.maxZ-b.minZ)),ox=(w-scale*(b.maxX-b.minX))/2-b.minX*scale,oy=(h-scale*(b.maxZ-b.minZ))/2-b.minZ*scale;
  const X=x=>ox+x*scale,Y=z=>oy+z*scale,dot=(x,z,r,color,outline)=>{mc.beginPath();mc.arc(X(x),Y(z),r,0,Math.PI*2);mc.fillStyle=color;mc.fill();if(outline){mc.strokeStyle=outline;mc.lineWidth=1.5;mc.stroke()}};
  const line=(x,z,xx,zz,color,width=2)=>{mc.beginPath();mc.moveTo(X(x),Y(z));mc.lineTo(X(xx),Y(zz));mc.strokeStyle=color;mc.lineWidth=width;mc.stroke()};
  mc.clearRect(0,0,w,h);mc.fillStyle='#15372c';mc.fillRect(X(b.minX),Y(b.minZ),(b.maxX-b.minX)*scale,(b.maxZ-b.minZ)*scale);mc.strokeStyle='#7fa78a';mc.lineWidth=1;mc.strokeRect(X(b.minX),Y(b.minZ),(b.maxX-b.minX)*scale,(b.maxZ-b.minZ)*scale);
  if(cfg.river){const r=cfg.river;mc.fillStyle='#327b9b';mc.fillRect(X(b.minX),Y(r.minZ),(b.maxX-b.minX)*scale,(r.maxZ-r.minZ)*scale);if(isBuilt(s,'bridge')){mc.fillStyle='#d3b480';mc.fillRect(X(r.x-r.w/2),Y(r.minZ),r.w*scale,(r.maxZ-r.minZ)*scale)}}
  for(const o of cfg.obstacles)dot(o.x,o.z,Math.max(2,o.r*scale),'#768780','#9aa89d');
  const standing=new Set(s.trees.filter(t=>t.state==='standing').map(t=>t.id));for(const tr of cfg.trees)if(standing.has(tr.id))dot(tr.x,tr.z,1.8,'#6bb56a');
  if(isBuilt(s,'stage')){const p=cfg.stage,d=stageDesign(cfg);mc.fillStyle='#be9b6f';mc.fillRect(X(p.x-2.65),Y(p.z-1.9),5.3*scale,3.8*scale);mc.fillRect(X(p.x-d.half),Y(p.z+d.wingRear),d.width*scale,(d.wingFront-d.wingRear)*scale);mc.fillRect(X(p.x-1.125),Y(p.z+1.73),2.25*scale,.76*scale)}
  const f=cfg.fence;const edge=(id,...args)=>line(...args,isBuilt(s,id)?'#d8b27f':'#507060',isBuilt(s,id)?2:1);edge('west',f.minX,f.minZ,f.minX,f.maxZ);edge('north',f.minX,f.minZ,f.maxX,f.minZ);edge('east',f.maxX,f.minZ,f.maxX,f.maxZ);edge('gate',f.minX,f.maxZ,cfg.gate.x-1.3,f.maxZ);edge('gate',cfg.gate.x+1.3,f.maxZ,f.maxX,f.maxZ);
  if(route?.points?.length){let p=s.player;for(const q of route.points){line(p.x,p.z,q.x,q.z,'#8de7df',1);p=q}}
  for(const g of world.guardLocations(s))dot(g.x,g.z,g.active?3:2.5,g.active?'#ff6464':'#9aada2','#2b1d1b');
  if(goal){const x=X(goal.x),y=Y(goal.z);mc.beginPath();mc.moveTo(x,y-5);mc.lineTo(x+5,y);mc.lineTo(x,y+5);mc.lineTo(x-5,y);mc.closePath();mc.fillStyle='#ffe16b';mc.fill();mc.strokeStyle='#372f17';mc.lineWidth=1.5;mc.stroke()}
  dot(s.player.x,s.player.z,4.2,'#ffb25a','#fff2ce');const p=s.player;line(p.x,p.z,p.x+Math.sin(p.facing)*4/scale,p.z+Math.cos(p.facing)*4/scale,'#fff2ce',1.8);
 }
// The restart is a real attempt transition, not a local overwrite of a cloud save.
let lifeResetState=null,lifeTryAt=0,lifeResetBusy=false;
function maybeRestartLife(t){
 if(!lifeDepleted(s)){lifeResetState=null;return}
 if(lifeResetState!==s){lifeResetState=s;lifeTryAt=t+.65;clear();dirty=true;save(true)}
 if(document.hidden||lifeResetBusy||t<lifeTryAt||!cloud.canTransition())return;
 const lost=s;lifeResetBusy=true;lifeTryAt=t+2.5;
 void(async()=>{try{
  // Flush the final catch first, so an exhausted attempt can be restored after
  // a reload or interrupted network request and cannot reset another device.
  if(!await cloud.save(true)||s!==lost||!cloud.canTransition())return;
  if(await cloud.restart()&&s!==lost){gameSounds.stop();cues.reset();s.notice='Три жизни потеряны. Уровень начат заново!';dirty=true;previous='';ui()}
 }finally{lifeResetBusy=false}})();
}
const lifeMeter=$('lives');
function paintLives(){
 if(!lifeMeter)return;
 const count=livesOf(s);lifeMeter.hidden=s.done;
 if(lifeMeter.dataset.count===String(count))return;
 lifeMeter.dataset.count=String(count);lifeMeter.setAttribute('aria-label','Жизни: '+count+' из '+MAX_LIVES);
 Array.from(lifeMeter.querySelectorAll('.life-heart')).forEach((el,i)=>{el.textContent=i<count?'♥':'♡';el.classList.toggle('lost',i>=count)});
}
const hud=document.querySelector('.hud'),navOverlay=$('navigator');
function placeMissionHUD(){
 if(!hud||!navOverlay)return;
 viewport.style.setProperty('--bobr-nav-top',Math.ceil(hud.offsetTop+hud.offsetHeight+6)+'px');
 viewport.style.setProperty('--bobr-warning-top',Math.ceil(hud.offsetTop+hud.offsetHeight+12+navOverlay.offsetHeight)+'px');
}
if(window.ResizeObserver&&hud&&navOverlay){const hudObserver=new ResizeObserver(placeMissionHUD);hudObserver.observe(hud);hudObserver.observe(navOverlay)}
function ui(){
 let state=statusOf(s),cfg=configOf(s),t=targetFor(s),site=nearSite(s),can=canInteract(s),level=LEVELS.findIndex(c=>c.id===cfg.id)+1;
 $('levelLabel').textContent='УРОВЕНЬ '+level+'/'+LEVELS.length+' · '+cfg.title.toUpperCase();$('panelLevel').textContent='УРОВЕНЬ '+level+'/'+LEVELS.length;$('panelMission').textContent=s.done?(level===LEVELS.length?'КАМПАНИЯ ЗАВЕРШЕНА!':'МИССИЯ ВЫПОЛНЕНА!'):LABELS[s.phase];$('phase').textContent=LABELS[s.phase];$('meter').textContent=state.total+'/'+state.max+' · 🪵 '+s.stock;
 $('progressBar').style.width=(100*state.total/state.max)+'%';paintLives();
 const design=stageDesign(cfg),stageSize=design.width.toFixed(1).replace('.',',')+' м';$('objectiveText').textContent=s.done?'Сцена '+stageSize+' · '+design.spots+' прожекторов'+(design.backDancers?' · подтанцовка '+design.backDancers:'')+'.':s.phase==='bridge'?'Собери доски для моста. Встань на площадку у берега.':s.phase==='fence'?'Заготавливай доски. Встань на площадку — стройка начнётся сама.':!isBuilt(s,'stage')?'Построй сцену шириной '+stageSize+(design.backScreen?' с LED-экраном':'')+(design.sideScreens?' и боковыми панелями':'')+'.':'Теперь установи колонки и DJ-пульт с '+design.spots+' прожекторами.';
 let signature=JSON.stringify([cfg.id,state.steps,s.phase]);if(previous!==signature){$('steps').replaceChildren();state.steps.forEach(v=>{let el=document.createElement('div');el.className='step '+(v.done===v.total?'done':v.key===s.phase?'active':'');let a=document.createElement('span'),b=document.createElement('b');a.textContent=phaseName[v.key];b.textContent=v.done+'/'+v.total+' 🪵';el.append(a,b);$('steps').append(el)});previous=signature}
 let danger=!s.done&&!lifeDepleted(s)&&patrolAlert(s)&&s.invulnerable<=0;
 $('warning').hidden=!danger;
 $('tip').textContent=s.done?(level===LEVELS.length?'Все '+LEVELS.length+' уровней пройдены! Дискотека открыта!':'Дискотека открыта!'):lifeDepleted(s)?'Три жизни потеряны! Начинаем этот уровень заново…':site&&s.stock>0?'Стройка: '+site.label+' — '+built(s,site.id)+'/'+site.cost:site?'Нужны доски':s.action?'Бобр грызёт дерево…':can?'Отпусти палец — бобр сам сгрызёт дерево':danger?'Лесник рядом! Убегай или обойди.':s.notice;
 drawMiniMap(cfg,route?route.goal:t);const nav=$('navigator');nav.replaceChildren();if(t&&!s.done&&!lifeDepleted(s)&&world){let goal=route?route.goal:t;let v=new T.Vector3(goal.x,.4,goal.z).project(world.camera),p=new T.Vector3(s.player.x,.4,s.player.z).project(world.camera);let a=document.createElement('b'),b=document.createElement('span');a.textContent='↑';a.style.transform='rotate('+Math.atan2(v.x-p.x,v.y-p.y)*180/Math.PI+'deg)';b.textContent=(route?'К выбранной цели':t.label)+' · '+Math.round(dist(goal,s.player))+' м';nav.append(a,b)}
 const text=$('actionText');text.textContent=can?'Сгрызть дерево':t?.kind==='build'&&s.stock>0?'Стройка — встань на площадку':'Подойди к дереву';text.disabled=!hasWorld||!can;
 playlist.setParty(s.done);dj.setParty(s.done);$('app').classList.toggle('is-party',s.done);$('party').hidden=!s.done;$('controls').hidden=s.done;if(!hasWorld&&cinema)festivalView(false,{focus:false});if(s.done)paintCamera();paintCinema();paintZoom();
 const next=nextLevel(s);$('nextLevel').hidden=!next;$('nextLevel').disabled=!cloud.canTransition();if(next){$('nextLevel').textContent='Далее →';$('nextLevel').title='Следующий уровень: '+next.title;$('nextLevel').setAttribute('aria-label','Следующий уровень: '+next.title)}
 $('partyTitle').textContent=s.done&&level===LEVELS.length?'Все уровни пройдены!':'DJ на сцене!';
}
const resize=()=>{if(!s.done)resetPartyTouch();world?.resize();placeMissionHUD()};window.addEventListener('resize',resize);if(window.ResizeObserver)new ResizeObserver(resize).observe(viewport);
let partyUiSignature='';
// Optional local diagnostic overlay, no telemetry or account data.
const debugFrames=new URLSearchParams(location.search).get('diagnostics')==='1';let debugLabel=null,debugLast=0,debugSince=0,debugSamples=[],debugCpu=[];
if(debugFrames){debugLabel=document.createElement('output');debugLabel.className='fps-diagnostic';debugLabel.setAttribute('aria-label','Диагностика кадров');document.body.append(debugLabel)}
function sampleFPS(ms,began){if(!debugLabel)return;if(document.hidden){debugLast=0;debugSamples=[];debugCpu=[];return}if(debugLast&&ms>debugLast&&ms-debugLast<1000){debugSamples.push(ms-debugLast);debugCpu.push(performance.now()-began)}debugLast=ms;
 if(!debugSince)debugSince=ms;if(ms-debugSince<1500||debugSamples.length<3)return;let n=debugSamples.length,mean=debugSamples.reduce((a,b)=>a+b,0)/n,p95=debugSamples.slice().sort((a,b)=>a-b)[Math.min(n-1,Math.floor(n*.95))],cpu=debugCpu.reduce((a,b)=>a+b,0)/n,r=world?.renderer;
 debugLabel.textContent=(r?.isWebGLRenderer?'WebGL':'Canvas 3D')+' · '+Math.round(1000/mean)+' FPS · p95 '+Math.round(p95)+' ms · CPU '+cpu.toFixed(1)+' ms · '+(r?.domElement?.width||0)+'×'+(r?.domElement?.height||0)+' · Гости '+(world?.crowdCount||0);debugSince=ms;debugSamples=[];debugCpu=[];
}
function frame(ms){const debugBegan=debugFrames?performance.now():0;
 let t=ms/1000,dt=last?Math.min(.1,t-last):0;last=t;
 let x=Number(keys.has('right'))-Number(keys.has('left')),z=Number(keys.has('down'))-Number(keys.has('up'));
 if(drag){x=drag.dx;z=drag.dz}
 const sin=10/Math.hypot(10,16),cos=16/Math.hypot(10,16);
 let wasDone=s.done,catches=s.catches;
 if(!s.done&&!lifeDepleted(s)&&!document.hidden&&hasWorld&&cloud.canStep()){
  let input={x:cos*x+sin*z,z:-sin*x+cos*z,run:running||$('run').checked||Math.hypot(x,z)>.88,autoHarvest:true};
  if(route&&!drag&&!keys.size){if(!s.action){let next=routeInput(s,route,dt,running||$('run').checked);if(next.route){route=next.route;world.showRoute(route)}else cancelRoute();if(next.input)input=next.input}}
  else if(route&&drag)input.autoHarvest=false;
  const before=cues.capture(s,patrolAlert(s)&&s.invulnerable<=0);step(s,dt,input);cues.after(before,s,patrolAlert(s)&&s.invulnerable<=0,dt);if(catches!==s.catches){cancelRoute();dirty=true;save(true)}
 }else if(!cloud.canStep())cancelRoute();
 if(s.done&&!wasDone){endDrag();cancelRoute();save(true);dirty=true}
 maybeRestartLife(t);
 const beat=dj.update(t);nature.update({river:!!configOf(s).river,music:!!(dj.visualCue?.trackAudible||dj.visualCue?.sampleAudible)});if(world){try{world.update(s,t,dj.visualCue||beat)}catch(e){console.error(e);world=null;hasWorld=false;$('worldError').hidden=false;dirty=true}}
 if(!s.done||!supplyMarker.hidden)updateSupplyMarker();
 // Completed gameplay state is immutable; only touch UI when an actual
 // camera/control/account change occurs, not every 130 ms on the dance floor.
 if(dirty||t-display>.13){
  const signature=s.done?JSON.stringify([s.level,hasWorld,cloud.canStep(),cloud.canTransition(),world?.autoOrbit,world?.magnification,world?.djFocused,cinema]):'';
  if(dirty||!s.done||signature!==partyUiSignature)ui();
  partyUiSignature=signature;display=t;dirty=false
 }
 if(t-saveTime>1.3&&!lifeDepleted(s)){save(s.done);saveTime=t}
 if(debugFrames)sampleFPS(ms,debugBegan);requestAnimationFrame(frame)
}
ui();placeMissionHUD();requestAnimationFrame(frame);
