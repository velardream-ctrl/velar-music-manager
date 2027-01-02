const scoreGuideBridge={};
(function(){
'use strict';
var M=window.ScoreModel,V=window.VexFlow||window.Vex?.Flow||window.Vex, A=window.ScoreAudio, $=id=>document.getElementById(id);
var score=M.create(),part=0,cursor=0,sel=null,mode='entry',dur=8,dotted=false,rest=false,acc='auto',pendingArt='',oct=4,chord=false,muted=false,metronome=false,zoom=1,history=[],future=[],rendered=[],playing=false,source=[],timers=[],audioCtx=null,recording=false,recordStart=0,recordNotes=[],recordHeld={},recordTimer=null,printLayout=false,renderTimer;

let boundaryAcknowledged=false,activeMeasure=0,focusStart=null,focusChoice=null,pendingViewport=null,renderingBoth=false,restoreSerial=0,userScrollSerial=0,printSnapshot=null,lastMotionAt=-Infinity,touchMoving=false,panGesture=false,touchOrigin=null,touchStartAt=0,lastTouchEndAt=-Infinity,tapTooLong=false,lastLayoutKey=null,lastAutoLayoutKey=null,lastDockHeight=-1;
activeMeasure=Math.max(0,Math.floor(M.length(score.parts[part])/M.barLength(score)));
const phoneFocusQuery=window.matchMedia('(max-width: 650px)');
function focusEnabled(){return !printLayout&&(focusChoice!==null?focusChoice:(phoneFocusQuery.matches||document.body.classList.contains('gamepad-mode')))}
function clampActive(){activeMeasure=M.clip(activeMeasure,0,M.scoreDisplayBars(score)-1)}
function systemForBar(bar){return [...$('score').children].filter(e=>e.classList.contains('system')).find(e=>bar>=+e.dataset.startBar&&bar<=+e.dataset.endBar)||null}
// A viewport snapshot belongs to one explicit render, not to scrolling. Native
// scrolling includes touch inertia (no touchmove), scrollbars, keyboard and wheel.
function motionActive(){return touchMoving||performance.now()-lastMotionAt<170}
function verticalPaperScroll(vp){let o=getComputedStyle(vp).overflowY;return (o==='auto'||o==='scroll')&&vp.scrollHeight>vp.clientHeight+3}
function invalidateViewport(){userScrollSerial++;restoreSerial++;pendingViewport=null;lastMotionAt=performance.now()}
function captureViewport(preferred=null){let vp=$('paperViewport'),docY=window.scrollY||window.pageYOffset||0,docX=window.scrollX||window.pageXOffset||0,visibleH=window.visualViewport?.height||window.innerHeight,vr=vp.getBoundingClientRect(),nested=verticalPaperScroll(vp),top=nested?Math.max(0,vr.top):0,bottom=nested?Math.min(visibleH,vr.bottom):visibleH;let node=preferred==null?systemForBar(activeMeasure):systemForBar(preferred),r=node?.getBoundingClientRect(),visible=b=>!!b&&b.bottom>=top&&b.top<=bottom;if(!visible(r)){let candidates=[...$('score').children].filter(e=>e.classList.contains('system')).filter(e=>visible(e.getBoundingClientRect()));node=candidates[0]||null;r=node?.getBoundingClientRect()}return {x:docX,y:docY,left:vp.scrollLeft,top:vp.scrollTop,bar:node?(preferred!=null&&preferred>=+node.dataset.startBar&&preferred<=+node.dataset.endBar?preferred:activeMeasure>=+node.dataset.startBar&&activeMeasure<=+node.dataset.endBar?activeMeasure:+node.dataset.startBar):null,anchorTop:r?.top??null,anchorVisible:visible(r),epoch:userScrollSerial,at:performance.now()}}
function takeViewport(){let s=pendingViewport;pendingViewport=null;if(s&&performance.now()-s.at<900&&s.epoch===userScrollSerial)return s;return captureViewport()}
function restoreViewport(snap){
 // One synchronous correction at a completed explicit render is sufficient.
 // Never schedule retries: a late Safari resize/RAF/timer must not compete with
 // a finger or with native kinetic scrolling after touchend.
 if(!snap||snap.epoch!==userScrollSerial||motionActive()||printLayout)return;
 restoreSerial++;let vp=$('paperViewport'),nested=verticalPaperScroll(vp);if(Math.abs(vp.scrollLeft-snap.left)>1)vp.scrollLeft=snap.left;
 let target=snap.bar==null?null:systemForBar(snap.bar),y=snap.y;if(target&&snap.anchorVisible&&snap.anchorTop!=null){let delta=target.getBoundingClientRect().top-snap.anchorTop;if(nested){vp.scrollTop+=delta;y=snap.y}else y=(window.scrollY||window.pageYOffset||0)+delta}else if(nested&&Math.abs(vp.scrollTop-snap.top)>1)vp.scrollTop=snap.top;
 if(Math.abs((window.scrollY||window.pageYOffset||0)-y)>1||Math.abs((window.scrollX||window.pageXOffset||0)-snap.x)>1)window.scrollTo(snap.x,Math.max(0,y));
}
function captureInteraction(e){let target=e.target.closest?.('#workspace button,#score .hit,#scoreNav input');if(!target)return;let hit=target.closest?.('[data-bar]');pendingViewport=captureViewport(hit?+hit.dataset.bar:null)}
// A short tap selects a note; a native drag/pinch must never click the sheet.
const TAP_SLOP=8,TAP_MS=650;
function beginTouch(e){touchMoving=false;panGesture=false;tapTooLong=false;touchStartAt=performance.now();let t=e.touches?.[0]||e;touchOrigin={x:t.clientX,y:t.clientY};if(e.touches?.length>1){panGesture=true;touchMoving=true;invalidateViewport();downPoint=null}}
function moveTouch(e){let t=e.touches?.[0]||e,dx=touchOrigin?t.clientX-touchOrigin.x:0,dy=touchOrigin?t.clientY-touchOrigin.y:0;if(panGesture||e.touches?.length>1||Math.hypot(dx,dy)>=TAP_SLOP){touchMoving=true;panGesture=true;invalidateViewport();downPoint=null}}
function endTouch(e){if(e?.touches?.length)return;touchMoving=false;touchOrigin=null;tapTooLong=performance.now()-touchStartAt>TAP_MS;lastTouchEndAt=performance.now()}
function cancelTouch(e){panGesture=true;touchMoving=false;touchOrigin=null;lastTouchEndAt=performance.now();invalidateViewport();downPoint=null}
function skipTouchClick(e){let touch=e.pointerType==='touch'||e.pointerType==='pen'||e.sourceCapabilities?.firesTouchEvents||!e.pointerType&&performance.now()-lastTouchEndAt<900;return touch&&(panGesture||tapTooLong)}
function observedScroll(){if(touchOrigin){panGesture=true;touchMoving=true;downPoint=null}invalidateViewport()}
document.addEventListener('touchstart',beginTouch,{capture:true,passive:true});document.addEventListener('touchmove',moveTouch,{capture:true,passive:true});document.addEventListener('touchend',endTouch,{capture:true,passive:true});document.addEventListener('touchcancel',cancelTouch,{capture:true,passive:true});
document.addEventListener('pointerdown',e=>{if(e.pointerType==='touch'||e.pointerType==='pen')beginTouch(e);captureInteraction(e)},true);
document.addEventListener('pointermove',e=>{if((e.pointerType==='touch'||e.pointerType==='pen')&&touchOrigin)moveTouch(e)},{capture:true,passive:true});
document.addEventListener('pointerup',e=>{if(e.pointerType==='pen')endTouch(e)},true);
document.addEventListener('pointercancel',e=>{if(e.pointerType==='touch'||e.pointerType==='pen')cancelTouch(e)},true);
if(!window.PointerEvent){document.addEventListener('touchstart',captureInteraction,{capture:true,passive:true});document.addEventListener('mousedown',captureInteraction,true)}
document.addEventListener('mousedown',e=>{if(e.detail>0&&e.target.closest?.('#workspace button'))e.preventDefault()},true);
document.addEventListener('wheel',invalidateViewport,{capture:true,passive:true});document.addEventListener('scroll',observedScroll,{capture:true,passive:true});window.addEventListener('scroll',observedScroll,{passive:true});
function setText(id,text){$(id).textContent=text}
function status(s,t=''){setText('status',s);$('status').parentNode.className='status'+(t?' '+t:'')}
const localKey='velardream.score.file.v1.backup';
let autoCopy=false, lastCopy=null;
function disableCopy(){
 autoCopy=false;
 $('saveBtn').textContent='Сохранить';
}
function remember(){
 if(!autoCopy)return;
 try{
  if(localStorage.getItem(localKey)!==lastCopy)throw Error();
  const value=JSON.stringify(score);
  localStorage.setItem(localKey,value);lastCopy=value;
 }catch{
  disableCopy();alert('Автокопия остановлена. Хранилище недоступно или копия изменилась в другой вкладке. Скачайте JSON.');
 }
}
function backupPanel(box){
 const panel=document.createElement('section');panel.className='local-copy';
 const title=document.createElement('strong'),info=document.createElement('p');
 title.textContent='Автокопия в браузере';
 info.textContent='По умолчанию выключена. Одна копия на этом устройстве доступна страницам этого сайта. Браузер может её удалить. Не используйте на общем устройстве. Скачивайте JSON отдельно.';
 panel.append(title,info);
 let saved;
 try{saved=localStorage.getItem(localKey)}catch{info.textContent='Браузер запретил хранилище. Скачайте JSON.';box.prepend(panel);return}
 panel.append(button(autoCopy?'Остановить автокопию':'Включить автокопию',()=>{
  if(autoCopy){disableCopy();saveProject();return}
  if(!confirm('Сохранять изменения этой партитуры в браузере до закрытия вкладки или смены проекта?'+(saved!==null?' Прежняя автокопия будет заменена.':'')))return;
  autoCopy=true;lastCopy=saved;$('saveBtn').textContent='Копия ✓';remember();saveProject()
 }));
 if(saved!==null){
  panel.append(button('Восстановить копию',()=>{
   if(!confirm('Открыть автокопию вместо текущей партитуры? Текущее состояние можно вернуть кнопкой отмены.'))return;
   try{
    const restored=M.validate(JSON.parse(saved));
    checkpoint();useScore(restored);close()
   }catch{alert('Не удалось открыть автокопию. Она не удалена.')}
  }),button('Удалить автокопию',()=>{
   if(!confirm('Удалить только автокопию локального Score из этого браузера?'))return;
   try{
    if(localStorage.getItem(localKey)!==saved)throw Error();
    localStorage.removeItem(localKey);disableCopy();saveProject()
   }catch{alert('Копия изменилась или хранилище недоступно.')}
  }))
 }
 box.prepend(panel)
}

function checkpoint(){gapCursor=null;history.push(JSON.stringify(score));if(history.length>60)history.shift();future=[]}
function changed(text){boundaryAcknowledged=false;stop(false);remember();if(render()!==false&&text)status(text)}
function validCursor(){clampActive();part=M.clip(part,0,score.parts.length-1);cursor=M.clip(cursor,0,score.parts[part].events.length);if(sel&&(sel.part>=score.parts.length||sel.index>=score.parts[sel.part].events.length))sel=null}
function chosen(){return sel&&score.parts[sel.part]?.events[sel.index]||null}
function timeAt(p,index){return p.events.slice(0,index).reduce((a,e)=>a+e.d,0)}
function currentDuration(){return dotted?dur*1.5:dur}
function frac(n){if(n===0)return '0';let a=n,b=32;while(b){let r=a%b;a=b;b=r}return n/a+'/'+32/a}
function barAt(t){return Math.floor(t/M.barLength(score))+1}
let editRest=false,fragment=null,paintedRest=null;
function selectedBase(e=chosen()){return e?[32,16,8,4,2,1].find(x=>x===e.d||x>1&&x*1.5===e.d):null}
function selectedDot(){let e=chosen(),b=selectedBase(e);return !!e&&!!b&&e.d!==b}
function syncChosen(){editRest=!!chosen()&&!chosen().p.length}
function setMode(m){quickEnd();stop(false);mode=m;if(mode==='select')syncChosen();else if(score.parts[part].events[cursor]&&!score.parts[part].events[cursor].placeholder){cursor=score.parts[part].events.length;sel=null;activeMeasure=Math.floor(M.length(score.parts[part])/M.barLength(score))}render()}
function inEdit(){return mode==='select'&&!!chosen()}
function paletteIsRest(){return inEdit()?editRest:rest}
function useScore(s){quickEnd();disableCopy();boundaryAcknowledged=false;score=M.validate(s);part=0;cursor=0;sel=null;mode='entry';fragment=null;activeMeasure=0;focusStart=null;changed('Проект открыт.')}
function select(p,i,bar=null){gapCursor=null;boundaryAcknowledged=false;part=p;cursor=M.clip(i+1,0,score.parts[p].events.length);sel=i>=0&&i<score.parts[p].events.length?{part:p,index:i}:null;activeMeasure=bar!==null?bar:Math.floor(timeAt(score.parts[p],i)/M.barLength(score));if(mode==='select')syncChosen();}
function noteCount(){return score.parts.reduce((n,p)=>n+p.events.filter(e=>e.p.length).length,0)}
let padPitch=28,padDismissed=false;function padUpdate(){let p=M.pitch(padPitch,acc==='auto'?M.keyAlter(score.key,padPitch):+acc);setText('padPitch',inEdit()&&chosen()?.p.length?M.noteName(chosen().p[0]):M.noteName(p));setText('padDuration',frac(inEdit()?chosen().d:currentDuration()));document.querySelectorAll('[data-pad-dur]').forEach(b=>b.classList.toggle('active',+b.dataset.padDur===(inEdit()?selectedBase():dur)));}
function renderControls(){
 let controlSnap=renderingBoth?null:takeViewport();validCursor();$('title').value=score.title;$('author').value=score.author;$('key').value=score.key+'|'+score.mode;$('meter').value=score.num+'/'+score.den;$('tempo').value=score.tempo;
 if(!$('meter').value){let op=new Option(score.num+'/'+score.den,score.num+'/'+score.den);$('meter').add(op);$('meter').value=op.value}
 $('clef').value=score.parts[part].clef;$('partName').value=score.parts[part].name;
 $('parts').replaceChildren();score.parts.forEach((p,i)=>{let b=document.createElement('button');b.type='button';b.className='partbtn'+(i===part?' active':'');let clef=document.createElement('span');clef.className='clefsymbol';clef.textContent=p.clef==='bass'?'𝄢':p.clef==='treble'?'𝄞':'𝄡';let label=document.createElement('span');label.textContent=p.name;let sub=document.createElement('span');sub.className='partdata';sub.textContent=p.events.filter(x=>x.p.length).length+' нот';label.appendChild(sub);b.append(clef,label);b.onclick=()=>{part=i;cursor=cursorForBar(score.parts[i],activeMeasure);sel=null;render()};$('parts').appendChild(b)});
 $('deletePart').disabled=score.parts.length<=1;$('addPart').disabled=score.parts.length>=6;
 $('entryMode').setAttribute('aria-pressed',mode==='entry');$('selectMode').setAttribute('aria-pressed',mode==='select');$('entryMode').classList.toggle('active',mode==='entry');$('selectMode').classList.toggle('active',mode==='select');
 $('undoBtn').disabled=!history.length;$('redoBtn').disabled=!future.length;$('deleteNote').disabled=!chosen();$('prev').disabled=cursor<=0;$('next').disabled=cursor>=score.parts[part].events.length;
 syncZoomControls();
 var t=entryTime(score.parts[part]),B=M.barLength(score),beat=32/score.den;
 setText('position','Такт '+(activeMeasure+1)+(Math.floor(t/B)===activeMeasure?' • доля '+String(Math.round(((t%B)/beat+1)*100)/100):''));
 setText('countLabel',noteCount()+' нот · '+Math.max(1,...score.parts.map(p=>Math.ceil(M.length(p)/B)))+' т.');
 let selectedNote=chosen();
 let edit=inEdit(),activeDur=edit?selectedBase():dur;paintPalette();document.querySelectorAll('[data-dur]').forEach(b=>{let active=+b.dataset.dur===activeDur;b.classList.toggle('active',active);b.setAttribute('aria-pressed',active)});
 $('dot').setAttribute('aria-pressed',edit?selectedDot():dotted);$('dot').disabled=activeDur===1||!activeDur;$('rest').setAttribute('aria-pressed',paletteIsRest());$('mute').setAttribute('aria-pressed',muted);setText('mute',muted?'🔇 Ввод':'🔊 Ввод');$('metronome').setAttribute('aria-pressed',metronome);$('chordBtn').setAttribute('aria-pressed',chord);$('recordBtn').setAttribute('aria-pressed',recording);setText('recordBtn',recording?'■ Завершить':'● Запись');
 document.querySelectorAll('[data-acc]').forEach(b=>{b.classList.toggle('active',b.dataset.acc===acc);b.setAttribute('aria-pressed',b.dataset.acc===acc)});
 document.querySelectorAll('[data-art]').forEach(b=>{b.classList.toggle('active',b.dataset.art===(selectedNote?.art||pendingArt));b.setAttribute('aria-pressed',b.dataset.art===(selectedNote?.art||pendingArt))});
 $('slur').setAttribute('aria-pressed',!!selectedNote?.slur);$('tie').setAttribute('aria-pressed',!!selectedNote?.tie);$('dynamic').value=selectedNote?.dynamic||'';
 $('selection').replaceChildren();if(selectedNote){let info=document.createElement('div');info.className='selectedInfo';info.textContent=(selectedNote.p.length?selectedNote.p.map(M.noteName).join(' + '):selectedNote.placeholder?'Свободное место':'Пауза')+' · '+frac(selectedNote.d);$('selection').appendChild(info);let move=document.createElement('div');move.className='pitchmove';[['− ½','На полтона ниже',()=>movePitch(-1,true)],['＋ ½','На полтона выше',()=>movePitch(1,true)],['↓','На одну ступень ниже',()=>movePitch(-1,false)],['↑','На одну ступень выше',()=>movePitch(1,false)],['◀','Сдвинуть ноту на одну позицию влево',()=>moveNoteTime(-1)],['▶','Сдвинуть ноту на одну позицию вправо',()=>moveNoteTime(1)]].forEach(([l,title,fn])=>{let b=document.createElement('button');b.textContent=l;b.title=title;b.disabled=!selectedNote.p.length;b.onclick=fn;move.appendChild(b)});$('selection').appendChild(move)}else{let a=document.createElement('div');a.className='empty-selection';a.textContent='Выберите ноту на нотном стане, чтобы изменить высоту, длительность и текст.';$('selection').appendChild(a)}
 $('lyric').disabled=quickLyrics||!selectedNote?.p.length;$('applyLyric').disabled=$('lyric').disabled;$('prevLyric').disabled=$('lyric').disabled;$('lyric').value=selectedNote?.lyric||'';quickRefresh();
 setText('paperTitle',score.title||'Без названия');setText('paperAuthor',score.author||'');padUpdate();
 $('selectedTools').hidden=false;if(!selectedNote){setText('selectedLabel','Нет выбора');$('selectedDown').disabled=$('selectedUp').disabled=true} if(selectedNote){setText('selectedLabel',(edit?'Правка: ':'Последняя: ')+(selectedNote.p.length?selectedNote.p.map(M.noteName).join(' + '):'Пауза')+' · '+frac(selectedNote.d));$('selectedLabel').title=$('selectedLabel').textContent;$('selectedDown').disabled=!selectedNote.p.length;$('selectedUp').disabled=!selectedNote.p.length}
 let totalBars=Math.max(1,...score.parts.map(p=>Math.ceil(M.length(p)/B)));$('fragmentStart').max=totalBars;$('fragmentEnd').max=totalBars;$('pasteAfter').max=totalBars;if(+$('fragmentStart').value>totalBars)$('fragmentStart').value=totalBars;if(+$('fragmentEnd').value>totalBars)$('fragmentEnd').value=totalBars;if(+$('pasteAfter').value>totalBars)$('pasteAfter').value=totalBars;$('pasteFragment').disabled=!fragment;renderScoreNav();if(controlSnap)restoreViewport(controlSnap);
}
function modal(title,body){if($('fragmentPanel').open)closeFragmentMenu();setText('modalTitle',title);let b=$('modalBody');b.replaceChildren();if(typeof body==='string'){let p=document.createElement('p');p.textContent=body;b.appendChild(p)}else b.appendChild(body);$('modal').hidden=false}
function close(){ $('modal').hidden=true;$('modalBody').replaceChildren() }
function button(text,fn,cls){let b=document.createElement('button');b.textContent=text;b.className=cls||'';b.onclick=fn;return b}
function confirmAction(title,text,fn){let d=document.createElement('div');let p=document.createElement('p');p.textContent=text;let actions=document.createElement('div');actions.className='dialog-actions';actions.append(button('Продолжить',()=>{close();fn()},'primary'),button('Отмена',close));d.append(p,actions);modal(title,d)}
const BAR_LABELS={auto:'Авто (сброс)',single:'Обычная │',double:'Двойная ║',final:'Финальная │┃',repeat_start:'Начало репризы ┃│:',repeat_end:'Конец репризы :│┃',repeat_both:'Конец и начало :│┃│:'};
function barlineDialog(){
 const bar=activeMeasure+1,body=document.createElement('div'),desc=document.createElement('p');desc.textContent='Выбран такт '+bar+'. Черта общая для всех партий.';body.append(desc);
 let controls=document.createElement('div');controls.className='key-change-options';
 let edgeLabel=document.createElement('label');edgeLabel.textContent='Граница такта '+bar;let edge=document.createElement('select');edge.id='barlineEdge';
 edge.add(new Option('Конец такта '+bar+' / перед тактом '+(bar+1),'end'));
 edge.add(new Option('Начало такта '+bar+(bar>1?' / после такта '+(bar-1):''),'start'));edgeLabel.append(edge);
 let typeLabel=document.createElement('label');typeLabel.textContent='Тактовая черта';let type=document.createElement('select');type.id='barlineType';typeLabel.append(type);
 let target=()=>edge.value==='start'?bar-1:bar;
 function update(){let b=target();type.replaceChildren();for(let key of ['auto',...M.BARLINES]){if(b===0&&!['auto','single','repeat_start'].includes(key)||b===256&&['repeat_start','repeat_both'].includes(key))continue;type.add(new Option(BAR_LABELS[key],key))}type.value=M.barline(score,b)}
 edge.onchange=update;update();
 let note=document.createElement('p');note.textContent='Репризы проигрываются дважды, включая MIDI. Вложенные повторы и вольты пока не поддерживаются. «Авто» возвращает обычную разметку и автоматический финал при печати.';
 let error=document.createElement('p');error.className='key-change-error';error.hidden=true;
 let apply=button('Применить',()=>{try{let b=target(),value=type.value;if(M.barline(score,b)===value){close();return}let result=M.setBarline(score,b,value);checkpoint();score=result;close();changed('Тактовая черта: '+BAR_LABELS[value]+'. '+(b===0?'Начало партитуры.':'После такта '+b+'.'))}catch(e){error.textContent=e.message;error.hidden=false}},'primary');apply.id='barlineApply';
 let cancel=button('Отмена',close);cancel.id='barlineCancel';controls.append(edgeLabel,typeLabel,note,error,apply,cancel);body.append(controls);modal('Тактовая черта',body)
}
function changeKeyDialog(value){
 let [key,mode]=value.split('|'),control=$('key'),old=score.key+'|'+score.mode;
 control.value=old;if(value===old)return;
 if(recording){status('Завершите запись, прежде чем менять тональность.','warn');return}
 if(!noteCount()){checkpoint();score.key=key;score.mode=mode;changed('Тональность изменена.');return}
 const options=M.keyIntervals(score.key,score.mode,key,mode),name=v=>[...control.options].find(o=>o.value===v)?.textContent||v;
 let body=document.createElement('div'),desc=document.createElement('p');desc.textContent=name(old)+' → '+name(value)+'. Как изменить записанные ноты?';body.append(desc);
 let wrap=document.createElement('div');wrap.className='key-change-options';
 function go(operation,shift=null){try{let result=M.changeKey(score,key,mode,operation,shift);checkpoint();score=result;close();changed(operation==='respell'?'Запись нот изменена, звучание сохранено.':'Все партии транспонированы ('+(shift>0?'+':'')+shift+' полутонов).')}catch(e){status(e.message,'error');error.textContent=e.message;error.hidden=false}}
 let respell=button('Сохранить звучание, изменить запись',()=>go('respell'),'key-change-button');respell.id='keyRespell';wrap.append(respell);
 let help=document.createElement('p');help.textContent='Высота звука останется прежней; знаки будут согласованы с новой тональностью.';wrap.append(help);
 let label=document.createElement('label');label.textContent='Интервал транспонирования';let chooser=document.createElement('select');chooser.id='keyInterval';
 [...new Set([options.up,options.down])].sort((a,b)=>Math.abs(a)-Math.abs(b)||b-a).forEach(n=>chooser.add(new Option(n===0?'0 полутонов (только название/знаки)':(n>0?'Вверх +':'Вниз −')+Math.abs(n)+' полутонов',String(n))));
 chooser.value=String(options.nearest);label.append(chooser);wrap.append(label);
 let trans=button('Транспонировать в новую тональность',()=>go('transpose',Number(chooser.value)),'primary key-change-button');trans.id='keyTranspose';wrap.append(trans);
 let desc2=document.createElement('p');desc2.textContent='Все партии сдвинутся на выбранный интервал. Ритм, слова, аккорды и связи сохранятся.'+(score.mode!==mode?' При смене мажора/минора интервалы останутся прежними: это не автоматическое преобразование мелодии в другой лад.':'');wrap.append(desc2);
 let error=document.createElement('p');error.className='key-change-error';error.hidden=true;wrap.append(error);
 let cancel=button('Отмена',close);cancel.id='keyCancel';wrap.append(cancel);body.append(wrap);modal('Изменение тональности',body)
}
function newProject(){let g=document.createElement('div');g.className='template-grid';[['voice','𝄞 Вокальная партия','Один нотный стан с текстом'],['piano','🎹 Фортепиано','Правая и левая руки'],['song','♫ Вокал + фортепиано','Мелодия и аккомпанемент'],['bass','𝄢 Басовая партия','Один стан в басовом ключе']].forEach(([id,label,desc])=>{let b=button('',()=>{const go=()=>{checkpoint();useScore(M.create(id));status('Новый проект: выберите длительность и коснитесь стана.');close();revealPianoStaff()};if(score.speech?.length||score.parts.some(p=>p.events.length))confirmAction('Новый проект','Сначала сохраните текущий проект, если он ещё нужен. Открыть новый?',go);else go()},'template');let strong=document.createElement('strong');strong.textContent=label;let sp=document.createElement('span');sp.textContent=desc;b.append(strong,sp);g.appendChild(b)});modal('Выберите партитуру',g)}
let mediaUrl=null,mediaGeneration=0,mediaData=null,mediaMode=null,mediaTimer=null,startedGeneration=-1;
function audioStatus(text,ok=false){let el=$('audioStatus');el.textContent=text;el.classList.toggle('ready',ok)}
function getAudio(){if(!audioCtx||audioCtx.state==='closed'||audioCtx.state==='interrupted'){let AC=window.AudioContext||window.webkitAudioContext;if(!AC)throw Error('Этот браузер не поддерживает звук.');if(audioCtx)try{audioCtx.close().catch(()=>{})}catch(e){}audioCtx=new AC()}try{if(navigator.audioSession)navigator.audioSession.type='playback'}catch(e){}if(audioCtx.state!=='running')audioCtx.resume().catch(()=>{});return audioCtx}
function tone(m,start,dur,volume=.075,kind='note'){let ac=getAudio();let oscillator=ac.createOscillator(),gain=ac.createGain();oscillator.type=kind==='tick'?'sine':'triangle';oscillator.frequency.value=kind==='tick'?m:440*Math.pow(2,(m-69)/12);gain.gain.setValueAtTime(.0001,start);gain.gain.exponentialRampToValueAtTime(volume,start+.012);gain.gain.exponentialRampToValueAtTime(Math.max(.0001,volume*.24),start+Math.max(.02,dur*.65));gain.gain.exponentialRampToValueAtTime(.0001,start+Math.max(.035,dur));oscillator.connect(gain);gain.connect(ac.destination);oscillator.start(start);oscillator.stop(start+Math.max(.06,dur+.02));source.push(oscillator);oscillator.onended=()=>{let idx=source.indexOf(oscillator);if(idx>=0)source.splice(idx,1);oscillator.disconnect();gain.disconnect()};return oscillator}
function resetMedia(){mediaGeneration++;startedGeneration=-1;mediaData=null;mediaMode=null;clearTimeout(mediaTimer);let m=$('audioOut');try{m.pause();m.removeAttribute('src');m.load()}catch(e){}if(mediaUrl){URL.revokeObjectURL(mediaUrl);mediaUrl=null}}
function mediaFailure(err,g){if(g!==mediaGeneration)return;let detail=err?.name==='NotAllowedError'?'Браузер не разрешил звук. Нажмите «Проверка звука» непосредственно пальцем.':'Не удалось начать звук. Проверьте громкость и аудиовыход; затем нажмите «Проверка звука».';stop(false);audioStatus(detail);status(detail,'warn')}
function playMedia(data,kind){resetMedia();let g=mediaGeneration,m=$('audioOut');try{data.tone=document.getElementById("voiceTone")?.value;let bytes=A.wav(data);mediaUrl=URL.createObjectURL(new Blob([bytes],{type:'audio/wav'}));mediaData=data;mediaMode=kind;try{if(navigator.audioSession)navigator.audioSession.type='playback'}catch(e){}m.src=mediaUrl;m.volume=1;m.muted=false; // play is invoked synchronously, inside the actual click/touch/keyboard gesture
 let pending=m.play();if(pending&&pending.then)pending.then(()=>{if(g===mediaGeneration){clearTimeout(mediaTimer);startedGeneration=g;audioStatus(kind==='test'?'Тестовая нота запущена браузером. Если не слышно, проверьте громкость и выбранный аудиовыход.':'Звук воспроизводится локально.',true)}}).catch(err=>mediaFailure(err,g));
 mediaTimer=setTimeout(()=>{if(g===mediaGeneration&&mediaData&&(m.paused||m.readyState<2||startedGeneration!==g))mediaFailure(new Error('Audio start timeout'),g)},3500);return true
 }catch(e){if(g===mediaGeneration){stop(false);audioStatus(e.message);status(e.message,'error')}return false}}
function preview(p,d=currentDuration(),force=false){if((muted&&!force)||!p.length)return;if(playing)stop(false);let data=A.single(p,M,Math.max(.14,d*60/score.tempo/8));playMedia(data,force?'test':'note')}
function stop(msg=true){if(msg)releaseInputs();playing=false;resetMedia();source.splice(0).forEach(n=>{try{n.stop()}catch(e){}});timers.splice(0).forEach(clearTimeout);$('play').disabled=false;$('stop').disabled=true;document.querySelectorAll('.playing-bg').forEach(x=>x.remove());if(msg){status('Воспроизведение остановлено. Можно продолжать редактирование.');audioStatus('Звук включён. Можно проверить отдельной нотой.',true)}}
function play(){if(recording)return;if(!noteCount()){status('Сначала введите хотя бы одну ноту.','warn');return}stop(false);try{let data=A.schedule(score,M,metronome);lastHighlight=-1;playing=true;$('play').disabled=true;$('stop').disabled=false;status('Воспроизведение партитуры. Нажмите «Стоп / правки» или коснитесь ноты для редактирования.');if(!playMedia(data,'score'))stop(false)}catch(e){stop(false);status(e.message,'error')}}
let media=$('audioOut');media.addEventListener('ended',()=>{if(mediaMode==='score'){stop(false);status('Воспроизведение завершено. Можно продолжать редактирование.');audioStatus('Звук включён.',true)}else if(mediaMode==='note'||mediaMode==='test'){let kind=mediaMode;resetMedia();audioStatus(kind==='test'?'Тестовая нота завершилась. Если её не было слышно, проверьте громкость, режим без звука и Bluetooth.':'Звук включён.',true)}});
media.addEventListener('error',()=>{if(mediaData&&media.error)mediaFailure(media.error,mediaGeneration)});media.addEventListener('pause',()=>{if(playing&&mediaMode==='score'&&startedGeneration===mediaGeneration&&media.paused&&!media.ended){stop(false);status('Воспроизведение остановлено. Можно продолжать редактирование.');}});let lastHighlight=-1;
media.addEventListener('timeupdate',()=>{if(mediaMode!=='score'||!mediaData||!playing)return;let t=media.currentTime,mark=null;for(let m of mediaData.marks){if(m.part===part&&m.t<=t&&(!mark||m.t>=mark.t))mark=m}if(mark&&mark.index!==lastHighlight){lastHighlight=mark.index;highlightPlaying(mark.part,mark.index)}});
document.addEventListener('visibilitychange',()=>{if(document.hidden&&playing)stop(false);if(!document.hidden){audioStatus('Звук готов к следующему нажатию. При необходимости нажмите «Проверка звука».');lastHighlight=-1}});
function highlightPlaying(pi,i){document.querySelectorAll('.playing-bg').forEach(x=>x.remove());let mark=rendered.flatMap(s=>s.marks).find(m=>m.part===pi&&m.index===i&&!m.fill);if(!mark)return;let r=svgEl('rect',{x:mark.x-11,y:mark.top-8,width:24,height:mark.bottom-mark.top+16,rx:4,fill:'#b9e8d8',opacity:.6,class:'playing-bg print-hide'});mark.svg.insertBefore(r,mark.svg.firstChild)}
// Keep one logical note. Only contiguous placeholders are available for free.
function planAcross(model,doc,pi,index,start,note,replace){
 const B=model.barLength(doc),events=doc.parts[pi].events
 let end=start+note.d,remove=replace?1:0
 let available=start+(replace?events[index].d:0)
 while(available<end&&events[index+remove]?.placeholder){
  available+=events[index+remove++].d
 }
 const later=index+remove<events.length
 const shift=later?Math.max(0,end-available):0
 const extra=[]
 if(available>end&&(later||!replace))extra.push(model.event([],available-end,{placeholder:true}))
 const result=events.slice()
 result.splice(index,remove,note,...extra)
 if(result.length>1500||model.length({events:result})>256*B)throw Error('Превышен предел партии — 1500 событий или 256 тактов.')
 for(const [bar,sign] of Object.entries(doc.barlines||{})){
  if(!['final','repeat_start','repeat_end','repeat_both'].includes(sign))continue
  const edge=Number(bar)*B
  if(edge>start&&(edge<end||shift&&edge<=model.length({events:result}))){
   throw Error('Изменение затронет '+(sign==='final'?'финальную черту':'репризу')+' после такта '+bar+'. Выберите меньшую длительность или сначала измените черту.')
  }
 }
 return {events:result,shift}
}
function across(pi,i,t,note,replace,source=score){
 const B=M.barLength(score)
 if(recording)return
 let plan
 try{plan=planAcross(M,source,pi,i,t,note,replace)}catch(err){status(err.message,'warn');return}
 const initial=JSON.stringify(score),original=score
 function apply(){
  if(recording||original!==score||JSON.stringify(score)!==initial){status('Проект изменился. Выберите ноту заново.','warn');return}
  stop(false);checkpoint();score.parts[pi].events=plan.events
  part=pi;cursor=i+1;sel={part,index:i};boundaryAcknowledged=false
  activeMeasure=Math.floor((t+note.d-1)/B)
  remember();preview(note.p,note.d);render()
  status((t%B+note.d>B?'Продление лигой до такта '+(activeMeasure+1):'Длительность изменена')+(plan.shift?' · сдвиг на '+frac(plan.shift):'')+'.')
 }
 if(!plan.shift){apply();return}
 const box=document.createElement('div'),message=document.createElement('p')
 message.textContent='Место занято. Все последующие события этой партии сдвинутся на '+frac(plan.shift)+'. Другие партии останутся на месте.'
 const cancel=button('Отмена',close),accept=button('Продлить и сдвинуть следующие ноты этой партии',()=>{close();apply()},'primary')
 accept.style.whiteSpace='normal';accept.style.maxWidth='100%';accept.id='extendShift'
 box.append(message,cancel,accept);modal('Продление ноты',box);cancel.focus()
}
function drawContinuation(a,b){
 const same=a.svg===b.svg
 const arc=(svg,x1,y1,x2,y2,depth)=>{
  svg.appendChild(scoreArcHint(svgEl('path',{class:'score-continuation',d:'M '+x1+' '+y1+' Q '+((x1+x2)/2)+' '+((y1+y2)/2+depth)+' '+x2+' '+y2,fill:'none',stroke:'#25313a','stroke-width':1.4,'pointer-events':'none'}),true))
 }
 const from=a.n.getYs(),to=b.n.getYs()
 from.forEach((y,j)=>{
  const dir=from.length===1?(a.n.getStemDirection()>0?1:-1):(j<from.length/2?1:-1)
  const l=y+dir*4,r=to[j]+dir*4
  if(same)arc(a.svg,a.x+5,l,b.x-4,r,dir*Math.min(15,Math.max(7,(b.x-a.x)/8)))
  else{
   arc(a.svg,a.x+5,l,a.svg.viewBox.baseVal.width-10,l+dir*3,dir*7)
   arc(b.svg,Math.max(10,b.x-27),r+dir*3,b.x-4,r,dir*6)
  }
 })
}
function selectedDuration(newD,makeRest=editRest){let e=chosen();if(!e)return;let p=score.parts[sel.part],i=sel.index,t=timeAt(p,i),B=M.barLength(score),after=p.events[i+1],diff=newD-e.d;
 if(!makeRest&&e.p.length&&!e.placeholder&&diff&&(newD>B-t%B||e.d>B-t%B))return across(sel.part,i,t,{...e,d:newD},true)
 if(newD>B-t%B){status('В такте недостаточно места для этой длительности.','error');return}if(diff>0&&i+1<p.events.length&&(!after.placeholder||after.d<diff)){status('Недостаточно свободного места справа в такте.','warn');return}stop(false);checkpoint();e.d=newD;if(makeRest){e.p=[];e.lyric='';e.art='';e.slur=false;e.tie=false}else if(!e.p.length)e.p=[M.pitch(M.bottom(p.clef)+4,M.keyAlter(score.key,M.bottom(p.clef)+4))];e.placeholder=false;if(diff>0&&after?.placeholder){after.d-=diff;if(!after.d)p.events.splice(i+1,1)}else if(diff<0&&i+1<p.events.length){if(after?.placeholder)after.d+=-diff;else p.events.splice(i+1,0,M.event([],-diff,{placeholder:true}))}remember();preview(e.p,e.d);render();status('Длительность изменена: '+frac(e.d)+'.')}
// A segment inside a split grey rest is a cursor position, not a score edit.
var gapCursor
function entryTime(p){
 const g=gapCursor,B=M.barLength(score)
 if(!sel&&g&&g.p===p&&g.i===cursor&&g.bar===activeMeasure&&g.event===p.events[cursor])return g.t
 const t=timeAt(p,cursor)
 return !sel&&(cursor===p.events.length||p.events[cursor]?.placeholder)?Math.max(t,activeMeasure*B):t
}
function writeRest(t){
 if(recording)return
 stop(false)
 const p=score.parts[part],events=p.events,B=M.barLength(score),d=currentDuration(),end=t+d
 const reject=msg=>{renderControls();status(msg,'warn')}
 if(d>B-t%B)return reject('Пауза не помещается в такт. Осталось '+frac(B-t%B)+'.')
 let i=0,start=0
 while(i<events.length&&start+events[i].d<=t)start+=events[i++].d
 let j=i,until=start
 while(j<events.length&&until<end){
  if(!events[j].placeholder)return reject('Для паузы не хватает места. Следующая нота или пауза сохранена.')
  until+=events[j++].d
 }
 const add=[]
 for(let pos=start;pos<t;){
  const size=Math.min(t-pos,B-pos%B)
  add.push(M.event([],size,{placeholder:true}));pos+=size
 }
 const index=i+add.length
 add.push(M.event([],d))
 if(until>end)add.push(M.event([],until-end,{placeholder:true}))
 if(events.length+add.length-(j-i)>1500||end>256*B)return reject('Достигнут предел 1500 событий или 256 тактов.')
 checkpoint()
 history[history.length-1]={json:history[history.length-1],part,i,t,bar:Math.floor(t/B),next:index+1,undo:true}
 events.splice(i,j-i,...add)
 gapCursor=null;boundaryAcknowledged=false;mode='entry';sel={part,index};cursor=index+1
 activeMeasure=Math.floor(t/B);remember();render()
 status('Пауза '+frac(d)+' · такт '+(activeMeasure+1)+'.')
}
function restoreStep(from,to){
 const beforeQuick=quickLyrics&&sel?{...sel}:null;
 const saved=from.pop()
 gapCursor=null;sel=null
 if(typeof saved==='string'){
  to.push(JSON.stringify(score));score=JSON.parse(saved)
 }else{
  to.push({...saved,json:JSON.stringify(score),undo:!saved.undo})
  score=JSON.parse(saved.json);part=saved.part;mode='entry';rest=true
  activeMeasure=saved.bar;cursor=saved.undo?saved.i:saved.next
  const p=score.parts[part]
  if(saved.undo)gapCursor={p,i:cursor,event:p.events[cursor],bar:saved.bar,t:saved.t}
 }
 validCursor();
 if(beforeQuick&&quickPitched(score.parts[beforeQuick.part]?.events[beforeQuick.index])){mode='select';select(beforeQuick.part,beforeQuick.index)}
}
function setDur(d,direct=false){if(playing)stop(false);if(direct&&chosen()?.placeholder){cursor=sel.index;sel=null;mode='entry';rest=true}if(inEdit()){selectedDuration(d*(selectedDot()&&d>1?1.5:1));return}dur=d;if(d===1)dotted=false;if(direct&&rest)return writeRest(entryTime(score.parts[part]));renderControls()}
function noteOpts(){return {art:pendingArt}}
function ensureBar(p,desired){let t=M.length(p),B=M.barLength(score),target=desired*B;while(t<target){let n=Math.min(B-(t%B),target-t);p.events.push(M.event([],n,{placeholder:true}));t+=n}}
function insert(pitches,targetBar=null){stop(false);let p=score.parts[part],i=M.clip(cursor,0,p.events.length),d=currentDuration(),B=M.barLength(score);let needsGap=targetBar!=null&&i===p.events.length&&M.length(p)<targetBar*B;
 let t=needsGap?targetBar*B:timeAt(p,i),old=p.events[i],avail=B-t%B;
 if(d>avail&&pitches.length&&(!old||old.placeholder)){
  let source=score
  if(needsGap){source=M.clone(score);ensureBar(source.parts[part],targetBar);i=source.parts[part].events.length}
  return across(part,i,t,M.event(pitches,d,noteOpts()),false,source)
 }
 if(d>avail){status('Не помещается в такт. Осталось '+frac(avail)+'. Выберите меньшую длительность или перейдите в следующий такт.','error');return}
 if(old&&!old.placeholder){status('Здесь уже записана нота. Выберите свободное место или нажмите существующую ноту для правки.','warn');return}
 if(old?.placeholder&&d>old.d){status('В этом свободном месте только '+frac(old.d)+'. Выберите меньшую длительность.','warn');return}
 checkpoint();if(needsGap){ensureBar(p,targetBar);i=p.events.length}let ev=M.event(pitches,d,noteOpts());
 if(old){if(old.placeholder){p.events.splice(i,1,ev,...(old.d>d?[M.event([],old.d-d,{placeholder:true})]:[]))}else{ev.lyric=old.lyric;let diff=d-old.d;p.events.splice(i,1,ev);let after=p.events[i+1];if(diff>0&&after?.placeholder){after.d-=diff;if(!after.d)p.events.splice(i+1,1)}else if(diff<0&&i+1<p.events.length)p.events.splice(i+1,0,M.event([],-diff,{placeholder:true}))}}else p.events.push(ev);
 if(p.events.length>1500||M.length(p)/B>256){score=JSON.parse(history.pop());status('Достигнут предел первой версии: 1500 нот или 256 тактов.','warn');render();return}
 boundaryAcknowledged=false;sel={part,index:i};cursor=i+1;activeMeasure=Math.floor(t/B);remember();preview(pitches,d);render();status((pitches.length?pitches.map(M.noteName).join(' + '):'Пауза')+' · такт '+barAt(t)+' · '+frac(B-(t%B+d))+' свободно.')}
function enterPitch(p,targetBar=null){if(recording)return;if(chord&&chosen()?.p.length&&sel.part===part){let e=chosen();if(e.p.length>=8||e.p.some(x=>M.midi(x)===M.midi(p)))return;stop(false);checkpoint();e.p.push(p);e.p.sort((a,b)=>a.s-b.s||a.a-b.a);remember();preview([p],e.d);render();status('Нота добавлена в аккорд.');return}if(inEdit()&&targetBar==null){let e=chosen();if(e.placeholder){mode='entry';cursor=sel.index;insert([p]);return}stop(false);checkpoint();e.p=[p];editRest=false;remember();preview([p],e.d);render();status('Выбранная нота изменена.');return}insert(rest?[]:[p],targetBar)}
function movePitch(delta,semitone){let e=chosen();if(!e?.p.length)return;stop(false);checkpoint();e.p=e.p.map(n=>semitone?M.fromMidiInKey(M.clip(M.midi(n)+delta,12,116),score.key,n):M.pitch(M.clip(n.s+delta,0,62),M.keyAlter(score.key,n.s+delta)));remember();preview(e.p,e.d);render();status('Высота изменена: '+e.p.map(M.noteName).join(' + ')+'.')}
function moveNoteTime(delta){let e=chosen();if(!e)return;let p=score.parts[sel.part],i=sel.index,j=i+delta,B=M.barLength(score);if(j<0||j>=p.events.length){status('Нет соседней позиции.','warn');return}let a=Math.min(i,j),b=Math.max(i,j),start=timeAt(p,a),end=timeAt(p,b)+p.events[b].d;if(Math.floor(start/B)!==Math.floor((end-1)/B)){status('Перемещение через границу такта требует свободного места.','warn');return}checkpoint();[p.events[i],p.events[j]]=[p.events[j],p.events[i]];sel.index=j;cursor=j+1;changed('Позиция ноты изменена.')}
function cursorForBar(p,bi){let B=M.barLength(score),lo=bi*B,hi=lo+B,t=0,first=-1;for(let i=0;i<p.events.length;i++){let e=p.events[i],end=t+e.d;if(end>lo&&t<hi){if(first<0)first=i;if(e.placeholder)return i}if(t>=hi)break;t=end}return t>=lo&&t<hi?p.events.length:first<0?p.events.length:first}
function scrollToActive(){let el=systemForBar(activeMeasure);if(!el||printLayout)return;let vp=$('paperViewport'),nested=verticalPaperScroll(vp);let offset=nested?vp.getBoundingClientRect().top+9:Math.min(window.innerHeight*.55,Math.max(100,(document.querySelector('.palette')?.getBoundingClientRect().height||0)+40));offset=Math.max(offset,navVisibleBottom()+6);let delta=el.getBoundingClientRect().top-offset;restoreSerial++;if(nested)vp.scrollTop+=delta;else window.scrollTo(window.scrollX||0,Math.max(0,(window.scrollY||0)+delta))}
function goMeasure(bi,explicit=false,start=null){gapCursor=null;boundaryAcknowledged=!!explicit;stop(false);let total=M.scoreDisplayBars(score);activeMeasure=M.clip(Math.round(bi)||0,0,total-1);if(start!=null)focusStart=M.clip(start,0,total-2);part=M.clip(part,0,score.parts.length-1);cursor=cursorForBar(score.parts[part],activeMeasure);sel=null;mode='entry';let ok=render(!explicit);if(explicit&&ok!==false){if(!focusEnabled())scrollToActive();else revealPianoStaff(true)}status('Такт '+(activeMeasure+1)+'. Выберите свободное место или существующую ноту.')}
function visiblePair(total=M.scoreDisplayBars(score)){let system=systemForBar(activeMeasure);if(system&&+system.dataset.endBar-+system.dataset.startBar<=1)return {start:+system.dataset.startBar,end:+system.dataset.endBar};let start=Math.floor(activeMeasure/2)*2;return {start,end:Math.min(total-1,start+1)}}
function renderScoreNav(){
 let total=M.scoreDisplayBars(score);clampActive();let mark=M.barline(score,activeMeasure+1);$('barlineBtn').title='Тактовая черта после такта '+(activeMeasure+1)+': '+BAR_LABELS[mark];$('barlineBtn').dataset.type=mark;
 let f=focusEnabled(),range=visiblePair(total),index=f?range.start:activeMeasure;
 let label=f?(range.start===range.end?String(range.start+1):(range.start+1)+'–'+(range.end+1)):(activeMeasure+1)+'/'+total;
 setText('visibleBars',label);$('visibleBars').title=(f?'Такты '+label:'Такт '+(activeMeasure+1)+' из '+total)+'; выбран такт '+(activeMeasure+1);$('visibleBars').setAttribute('aria-label',$('visibleBars').title);
 $('goBar').max=total;if(document.activeElement!==$('goBar'))$('goBar').value=activeMeasure+1;
 $('prevPair').disabled=index<=0;$('nextPair').disabled=f?range.end>=total-1:activeMeasure>=total-1;
 $('focusToggle').setAttribute('aria-pressed',String(f));$('focusToggle').title=f?'Показать до четырёх тактов в строке':'Показать до двух тактов в строке';setText('focusToggle',f?'Все':'2 такта');document.body.classList.toggle('focus-score',f)
}
function nextBar(){if(recording)return;let plan;try{plan=M.advanceMeasure(score,part,activeMeasure,cursor,boundaryAcknowledged)}catch(e){status(e.message,'warn');return}stop(false);if(plan.changed){checkpoint();score.parts[part].events=plan.events;remember()}cursor=plan.cursor;sel=null;mode='entry';rest=false;editRest=false;activeMeasure=plan.targetBar;boundaryAcknowledged=true;let ok=render(false);if(ok!==false){if(!focusEnabled())scrollToActive();else revealPianoStaff(true)}let msg='Такт '+(activeMeasure+1)+' · первая доля. Режим ввода нот.';if(plan.addedRest)msg='Незаполненное время дополнено паузами ('+frac(plan.addedRest)+'). '+msg;if(plan.occupied)msg='Такт '+(activeMeasure+1)+' уже содержит '+(plan.crossing?'продолжение предыдущего события.':'запись на первой доле.')+' Существующие ноты не изменены; выберите свободное место.';status(msg,plan.occupied?'warn':'');}
function removeNote(){let e=chosen();if(!e)return;checkpoint();let p=score.parts[sel.part],i=sel.index;if(i===p.events.length-1)p.events.pop();else p.events.splice(i,1,M.event([],e.d,{placeholder:true}));cursor=i;sel=null;changed('Нота удалена.')}
function nav(delta){if(quickLyrics){quickAdvance(delta);return}let p=score.parts[part],i=sel?sel.index+delta:cursor+(delta<0?-1:0);if(i>=p.events.length){sel=null;cursor=p.events.length;activeMeasure=Math.floor(M.length(p)/M.barLength(score))}else if(i>=0)select(part,i);if(render()!==false)revealPianoStaff(true)}
function svgEl(n,attrs={},text=null){let e=document.createElementNS('http://www.w3.org/2000/svg',n);Object.entries(attrs).forEach(([k,v])=>e.setAttribute(k,String(v)));if(text!=null)e.textContent=text;return e}
let barNumbers=true;
try{barNumbers=localStorage.getItem('velar.score.view.barNumbers')!=='0'}catch(_){ }
function notationHint(el,msg){if(printLayout||!el||!msg)return el;el.setAttribute('data-score-hint',msg);if(document.body.dataset.scoreHints==='1'){el.setAttribute('tabindex','0');el.setAttribute('aria-label',msg)}return el}
function svgText(svg,x,y,txt,attr={},hint=''){let el=svgEl('text',{x,y,fill:'#182938','font-size':12,...attr},txt);svg.appendChild(el);return notationHint(el,hint)}
const NOTE_LENGTH_NAMES={32:'целая',24:'половинная с точкой',16:'половинная',12:'четвертная с точкой',8:'четвертная',6:'восьмая с точкой',4:'восьмая',3:'шестнадцатая с точкой',2:'шестнадцатая',1:'тридцать вторая'};
const DYNAMIC_HINTS={pp:'очень тихо',p:'тихо',mp:'умеренно тихо',mf:'умеренно громко',f:'громко',ff:'очень громко'};
const CLEF_HINTS={treble:'Скрипичный ключ. Определяет высоты нот на стане, обычно для более высоких звуков.',bass:'Басовый ключ. Определяет высоты нот на стане, обычно для низких звуков.',alto:'Альтовый ключ. Показывает положение ноты до первой октавы.',tenor:'Теноровый ключ. Показывает положение ноты до первой октавы.'};
const ART_HINTS={staccato:'Стаккато: короткий, отрывистый звук.',accent:'Акцент: выделите звук сильнее соседних.',tenuto:'Тенуто: выдержите звук.',fermata:'Фермата: задержите звучание ноты или паузы.'};
const BAR_HINTS={single:'Тактовая черта отделяет один такт от другого.',double:'Двойная тактовая черта разделяет части произведения.',final:'Финальная черта: конец произведения.',repeat_start:'Начало репризы: с этого места начинается повтор.',repeat_end:'Конец репризы: вернитесь к началу повтора.',repeat_both:'Конец предыдущего и начало следующего повтора.'};
function annotationForStave(svg,previous,p,bi,right){if(printLayout)return;let left=M.barline(score,bi);for(let el of [...svg.children].slice(previous)){if(el.classList.contains('vf-clef'))notationHint(el,CLEF_HINTS[p.clef]||'Ключ определяет высоты нот на стане.');else if(el.classList.contains('vf-timesignature'))notationHint(el,'Размер '+score.num+'/'+score.den+': в каждом такте '+score.num+' долей, длительность каждой — 1/'+score.den+' целой ноты.');else if(el.classList.contains('vf-keysignature'))notationHint(el,'Ключевые знаки: показывают, какие ноты всегда повышены или понижены в этой тональности.');else if(el.classList.contains('vf-stavebarline')&&el.childElementCount){let barGroup=[...svg.children].slice(previous).filter(g=>g.classList.contains('vf-stavebarline'));const side=barGroup.indexOf(el)===0?left:right;notationHint(el,BAR_HINTS[side]||BAR_HINTS.single)}}}
function annotationForNote(svg,n,seg){if(printLayout)return;let el=svg.querySelector('#vf-'+n.getAttribute('id'));if(!el)return;let e=seg.event,length=NOTE_LENGTH_NAMES[seg.d]||frac(seg.d);let durationLabel=kind=>length.includes(' с точкой')?length.replace(' с точкой','')+' '+kind+' с точкой':length+' '+kind;let name=e.p.length?(durationLabel('нота')+(e.p.length>1?' (аккорд: несколько звуков одновременно).':'.')+' Длительность: '+frac(seg.d)+' целой ноты.'):(e.placeholder||seg.fill?'Серый знак — свободная доля. Если нот нет, вставьте настоящую паузу нужной длительности '+frac(seg.d)+'.':durationLabel('пауза')+'. Молчание в течение '+frac(seg.d)+' целой ноты.');notationHint(el,name.charAt(0).toUpperCase()+name.slice(1));}
// VexFlow draws accidentals, dots and articulations as unlabelled paths inside
// the notehead, rather than individual elements with IDs. Wrap their own draw
// calls in a semantic SVG group without changing the glyph or its hit overlay.
function wrapNotationModifiers(n,e){if(printLayout)return;for(let mod of n.getModifiers()){let category=String(mod.getCategory?.()||'').toLowerCase(),msg='';if(category.includes('accidental')){let sign=mod.type||mod.getType?.();msg=sign==='#'?'Диез: повышает звук на полтона.':sign==='b'?'Бемоль: понижает звук на полтона.':sign==='n'?'Бекар отменяет диез или бемоль.':sign==='##'||sign==='x'?'Двойной диез: повышает звук на два полутона.':sign==='bb'?'Двойной бемоль: понижает звук на два полутона.':'Знак альтерации изменяет высоту ноты.'}else if(category.includes('dot'))msg='Точка увеличивает длительность наполовину.';else if(category.includes('articulation'))msg=ART_HINTS[e.art]||'Артикуляция определяет характер исполнения.';if(!msg)continue;const draw=mod.drawWithStyle;mod.drawWithStyle=function(){const ctx=this.getContext();if(!ctx?.openGroup)return draw.call(this);const g=ctx.openGroup('score-notation-modifier',this.getAttribute('id'));try{return draw.call(this)}finally{ctx.closeGroup();notationHint(g,msg)}}}}
function scoreArcHint(el,tie){return notationHint(el,tie?'Связующая лига: соединяет одинаковые ноты в один непрерывный звук.':'Фразировочная лига: исполните ноты связно, не прерывая музыкальную фразу.')}
// Layout is independent of the musical model and is recalculated from *rendered* lyric widths.
// A single horizontal time grid is shared by every part. Actual VexFlow left/right
// glyph metrics and the lyric's measured width determine minimum clearances.
let lyricMeasureContext=null;
function lyricWidth(text){
  if(!text)return 0;
  try{if(!lyricMeasureContext)lyricMeasureContext=document.createElement('canvas').getContext('2d');lyricMeasureContext.font='15px Georgia, serif';let m=lyricMeasureContext.measureText(text);return Math.ceil(Math.max(m.width,(m.actualBoundingBoxLeft||0)+(m.actualBoundingBoxRight||0)))+5}catch(e){return Array.from(text).length*16+6}
}
function prepareMeasure(bi,isFirst,all,B,spacing,focused,small,total){
  let arr=[],voices=[],noteLists=[],left=M.barline(score,bi),right=M.barline(score,bi+1),types=V.Barline.type;
      for(let pi=0;pi<score.parts.length;pi++){let p=score.parts[pi],y=25+pi*spacing;let stave=new V.Stave(0,y,500,{spacing_between_lines_px:focused&&!printLayout?15:small&&!printLayout?13:10});if(isFirst){stave.addClef(p.clef);if(score.key!=='C')stave.addKeySignature(score.key);if(bi===0||focused)stave.addTimeSignature(score.num+'/'+score.den)}if(left==='repeat_start'||left==='repeat_both'&&isFirst)stave.setBegBarType(types.REPEAT_BEGIN);else if(!isFirst)stave.setBegBarType(types.NONE);
        let rt={single:types.SINGLE,double:types.DOUBLE,final:types.END,repeat_end:types.REPEAT_END,repeat_both:types.REPEAT_BOTH,repeat_start:types.NONE}[right];
        if(rt!==undefined)stave.setEndBarType(rt);else if(printLayout&&bi===total-1)stave.setEndBarType(types.END);
        arr.push(stave);
        let accidentalMap={},refs=[],vnotes=[];let segments=all[pi][bi];let isEmpty=segments.every(s=>s.fill||s.event.placeholder);if(isEmpty&&segments.length>1&&B===32&&segments.every(s=>s.fill))segments=[{...segments[0],d:32}];
        for(let seg of segments){let e=seg.event,di=M.durInfo(seg.d),pitches=e.p.length?e.p:[M.fromMidi(p.clef==='bass'?50:71)],keys=pitches.map(M.vexKey);
          let n=new V.StaveNote({clef:p.clef,keys,duration:di[0]+(di[1]?'d':'')+(e.p.length?'':'r'),auto_stem:true});
          if(di[1]){if(V.Dot?.buildAndAttach)V.Dot.buildAndAttach([n],{all:true});else n.addDotToAll?.()}
          if(e.p.length){pitches.forEach((nt,ni)=>{let previous=p.events[seg.index-1],tied=seg.continuation||!!(previous?.tie&&JSON.stringify(previous.p)===JSON.stringify(e.p));let sign=M.accidentalFor(score.key,accidentalMap,nt,tied);if(sign!==null)n.addModifier(new V.Accidental(sign),ni)});if(e.art&&seg.first){let code={staccato:'a.',accent:'a>',tenuto:'a-',fermata:'a@a'}[e.art];let art=new V.Articulation(code);art.setPosition(V.Modifier.Position.ABOVE);n.addModifier(art,0)}}
          const isSel=sel&&sel.part===pi&&sel.index===seg.index&&!seg.fill;if(!seg.fill&&!e.placeholder&&isSel&&!printLayout&&(e.p.length||mode==='select'))n.setStyle({fillStyle:'#128a7b',strokeStyle:'#128a7b'});if((e.placeholder||seg.fill)&&!printLayout)n.setStyle({fillStyle:'#b0bdc7',strokeStyle:'#b0bdc7'});
          n.setStave(stave);vnotes.push(n);refs.push({n,seg,pi,stave,isSel});
        }
        let vo=new V.Voice({num_beats:score.num,beat_value:score.den});vo.setStrict(false);vo.addTickables(vnotes);voices.push(vo);noteLists.push(refs);
      }
  const prefix=Math.max(...arr.map(st=>st.getNoteStartX()))+(['repeat_start','repeat_both'].includes(left)?18:0);arr.forEach(st=>st.setNoteStartX(prefix));
  let formatter=new V.Formatter();voices.forEach(vo=>formatter.joinVoices([vo]));formatter.format(voices,600);
  let tickGroups=new Map();
  for(let refs of noteLists)for(let {n,seg} of refs){let c=n.getTickContext(),m=c.getMetrics();let v=tickGroups.get(seg.pos);if(!v){v={pos:seg.pos,context:c,left:4,right:4};tickGroups.set(seg.pos,v)}let lyric=seg.first&&!seg.fill&&!seg.event.placeholder&&seg.event.p.length?lyricWidth(seg.event.lyric):0;
    v.left=Math.max(v.left,m.totalLeftPx+3,lyric/2-4);v.right=Math.max(v.right,m.notePx+m.totalRightPx+3,lyric/2+4);
  }
  let sample=noteLists.flat()[0].n,fontPad=sample.getAbsoluteX()-sample.getTickContext().getX()-prefix;
  let ticks=[...tickGroups.values()].sort((a,b)=>a.pos-b.pos);
  let plan=window.ScoreSpacing.minimum(ticks,prefix,fontPad,B);if(['repeat_end','repeat_both'].includes(right))plan.width+=16;else if(right==='double'||right==='final')plan.width+=5;
  return {bi,arr,voices,noteLists,ticks,plan,prefix,fontPad,right};
}
// Measure real note glyphs before drawing. The lowest note anywhere in this
// system moves the entire lyric line, not just one syllable; other parts and
// the SVG/print height expand as necessary. This changes layout only, not score data.
function verticalSystem(bars,spacing,baseHeight,all,B,showTempo=true){
 let rows=score.parts.map((p,pi)=>{
  let st=bars[0].arr[pi],staffTop=st.getYForLine(0)-st.y,staffBottom=st.getYForLine(4)-st.y;
  let row={staffTop,staffBottom,noteTop:staffTop,noteBottom:staffBottom,hasLyric:false,hasDynamic:false,hasMarker:false};
  for(let bar of bars){let stave=bar.arr[pi],actualEnd=M.length(p),missing=all[pi][bar.bi].some(q=>q.event.placeholder),currentEnd=actualEnd>bar.bi*B&&actualEnd<(bar.bi+1)*B;
   if(!printLayout&&(missing||currentEnd))row.hasMarker=true;
   for(let {n,seg} of bar.noteLists[pi]){let e=seg.event;
    if(!seg.fill&&!e.placeholder){if(seg.first&&e.lyric)row.hasLyric=true;if(seg.first&&e.dynamic)row.hasDynamic=true;}
    if(!e.p.length||seg.fill||e.placeholder)continue;
    let ys=n.getYs().filter(Number.isFinite).map(y=>y-stave.y);
    if(ys.length){row.noteTop=Math.min(row.noteTop,Math.min(...ys)-30);row.noteBottom=Math.max(row.noteBottom,Math.max(...ys)+8);}
    // BoundingBox includes stems, flags and modifiers; it is available after formatting.
    try{let box=n.getBoundingBox(),t=box.getY()-stave.y,b=t+box.getH();if(Number.isFinite(t)&&Number.isFinite(b)){row.noteTop=Math.min(row.noteTop,t-4);row.noteBottom=Math.max(row.noteBottom,b+4);}}catch(_){}
   }
  }
  return row;
 });
 let plan=window.ScoreSpacing.vertical(rows,spacing,baseHeight);
 // The first system reserves space for the tempo label. Later systems need
 // only the remaining top clearance; all staff/text/hit bounds move together.
 if(!showTempo){for(let row of plan.parts)row.y-=12;plan.height-=12;}
 for(let bar of bars)bar.arr.forEach((st,pi)=>{st.setY(plan.parts[pi].y);for(let {n} of bar.noteLists[pi])n.setStave(st);});
 return plan;
}
const PAGE_PX=210*96/25.4,PAGE_MARGIN_PX=12*96/25.4;
function applyPaperDimensions(available=$('paperViewport').clientWidth||800){if(printLayout)return;let scale=Math.min(1,Math.max(.60,(available-16)/PAGE_PX))*zoom,paper=$('paper');paper.style.setProperty('--score-page-width',(PAGE_PX*scale)+'px');paper.style.setProperty('--score-page-margin',(PAGE_MARGIN_PX*scale)+'px')}
function syncZoomControls(){$('minusZoom').disabled=$('padMinus').disabled=zoom<=.8;$('plusZoom').disabled=$('padPlus').disabled=zoom>=2.1;setText('zoomLabel',Math.round(zoom*100)+'%')}
function paperAnchor(x,y){let p=$('paper'),r=p.getBoundingClientRect();if(!r.width||!r.height)return null;let system=document.elementFromPoint(x,y)?.closest('.system'),sr=system?.getBoundingClientRect();return {fx:(x-r.left)/r.width,fy:(y-r.top)/r.height,system:system&&p.contains(system)?system:null,sy:sr?.height?(y-sr.top)/sr.height:0}}
function visiblePaperAnchor(){let p=$('paper').getBoundingClientRect(),v=$('paperViewport').getBoundingClientRect(),dock=document.querySelector('.bottom-tools').getBoundingClientRect(),left=Math.max(0,p.left,v.left),right=Math.min(window.innerWidth,p.right,v.right),top=Math.max(0,p.top,v.top),bottom=Math.min(window.innerHeight,p.bottom,v.bottom,dock.top);if(right-left<20||bottom-top<20)return null;let x=(left+right)/2,y=(top+bottom)/2;return {x,y,anchor:paperAnchor(x,y)}}
function placePaperAnchor(a,x,y){if(!a)return;let p=$('paper').getBoundingClientRect(),vp=$('paperViewport'),r=a.system?.isConnected?a.system.getBoundingClientRect():null,dx=p.left+a.fx*p.width-x,dy=(r?r.top+a.sy*r.height:p.top+a.fy*p.height)-y;if(vp.scrollWidth>vp.clientWidth+1&&Math.abs(dx)>1)vp.scrollLeft+=dx;if(Math.abs(dy)>1){if(verticalPaperScroll(vp))vp.scrollTop+=dy;else window.scrollTo(window.scrollX||0,Math.max(0,(window.scrollY||0)+dy))}}
function zoomPaper(value,point=null){if(printLayout)return;zoom=M.clip(value,.8,2.1);applyPaperDimensions();syncZoomControls();if(point)placePaperAnchor(point.anchor,point.x,point.y)}
function stepZoom(delta){let point=motionActive()?null:visiblePaperAnchor();zoomPaper(zoom+delta,point)}
// Two fingers resize the actual white paper, not the application chrome. A
// one-finger touch is always left to the browser's native pan/inertia.
let pinch=null;
function twoFinger(e){if(e.touches.length!==2)return null;let a=e.touches[0],b=e.touches[1];if(![a,b].every(t=>$('paperViewport').contains(t.target)))return null;return {x:(a.clientX+b.clientX)/2,y:(a.clientY+b.clientY)/2,d:Math.hypot(a.clientX-b.clientX,a.clientY-b.clientY)}}
function startPinch(e){if(printLayout)return;let p=twoFinger(e);if(!p||p.d<10)return;pinch={base:zoom,d:p.d,anchor:paperAnchor(p.x,p.y)};panGesture=true;touchMoving=true;invalidateViewport();downPoint=null;if(e.cancelable)e.preventDefault()}
function movePinch(e){if(!pinch)return;let p=twoFinger(e);if(!p)return;if(e.cancelable)e.preventDefault();panGesture=true;touchMoving=true;invalidateViewport();zoomPaper(pinch.base*p.d/pinch.d,{anchor:pinch.anchor,x:p.x,y:p.y})}
function endPinch(e){if(pinch&&(!e.touches||e.touches.length<2)){pinch=null;panGesture=true;downPoint=null}}
$('paperViewport').addEventListener('touchstart',startPinch,{passive:false});$('paperViewport').addEventListener('touchmove',movePinch,{passive:false});$('paperViewport').addEventListener('touchend',endPinch,{passive:true});$('paperViewport').addEventListener('touchcancel',endPinch,{passive:true});
// Older Safari also sends gesture events for the platform page zoom.
for(let name of ['gesturestart','gesturechange'])$('paperViewport').addEventListener(name,e=>{if(pinch&&e.cancelable)e.preventDefault()},{passive:false});
function renderScore(viewportSnap=null,keepViewport=true,pdfOptions=null){
  let snap=keepViewport&&!pdfOptions?(viewportSnap&&typeof viewportSnap==='object'?viewportSnap:takeViewport()):null,wrap=pdfOptions?pdfOptions.target:$('score');
  if(!V?.Renderer){status('Нотный движок недоступен. Перезагрузите страницу.','error');return}
  if(!pdfOptions)renderScoreNav();let oldHeight=wrap.style.minHeight;if(!pdfOptions)wrap.style.minHeight=wrap.getBoundingClientRect().height+'px';let stage=document.createElement('div');stage.className='score-stage';wrap.appendChild(stage);let newRendered=[];
  try {
  let available=$('paperViewport').clientWidth||800;let small=available<520,focused=focusEnabled();let barsPer=focused?2:4;let width=pdfOptions?pdfOptions.width:Math.floor(PAGE_PX-PAGE_MARGIN_PX*2);if(!pdfOptions)applyPaperDimensions(available);let B=M.barLength(score),total=pdfOptions?pdfOptions.total:M.scoreDisplayBars(score,printLayout),firstBar=0,lastBar=total;let all=score.parts.map(p=>M.segments(score,p,total));let spacing=(focused&&!printLayout?22:small&&!printLayout?18:0)+(score.parts.length===1?138:score.parts.length===2?120:113),ht=score.parts.length*spacing+44,drawnByPart=score.parts.map(()=>[]);let margin=18;
  for(let first=firstBar;first<lastBar;){
    let bars=[],sum=0;for(let offset=0;offset<barsPer&&first+offset<lastBar;offset++){if(offset&&score.speech?.some(s=>s.at===first+offset))break;let item=prepareMeasure(first+offset,offset===0,all,B,spacing,focused,small,total);if(bars.length&&sum+item.plan.width>width-margin*2)break;bars.push(item);sum+=item.plan.width;}
    let vertical=verticalSystem(bars,spacing,ht,all,B,first===0),systemHeight=vertical.height;let num=bars.length,actualWidth=Math.max(width,Math.ceil(sum+margin*2));let widths=window.ScoreSpacing.allocate(bars.map(b=>b.plan.width),actualWidth-margin*2);let holder=document.createElement('div');holder.className='system';holder.dataset.startBar=first;holder.dataset.endBar=first+num-1;stage.appendChild(holder);let renderer=new V.Renderer(holder,V.Renderer.Backends.SVG);renderer.resize(actualWidth,systemHeight);let ctx=renderer.getContext();let svg=holder.querySelector('svg');svg.setAttribute('viewBox','0 0 '+actualWidth+' '+systemHeight);svg.style.width='100%';svg.style.height='auto';let sysInfo={svg,marks:[],zones:[]};newRendered.push(sysInfo);if(first===0)svgText(svg,20,16,'♩ = '+score.tempo,{'font-size':13,'font-weight':600,'class':'score-tempo'},'Темп: '+score.tempo+' четвертных долей в минуту. Чем больше число, тем быстрее музыка.');
    let x=margin;
    for(let b=0;b<num;b++){let {bi,arr,voices,noteLists,ticks,plan,prefix,right}=bars[b],measureWidth=widths[b];if(b===num-1){if(right==='repeat_start')arr.forEach(st=>st.setEndBarType(V.Barline.type.SINGLE));if(right==='repeat_both')arr.forEach(st=>st.setEndBarType(V.Barline.type.REPEAT_END));}
      arr.forEach((st,pi)=>{st.setX(x).setWidth(measureWidth);st.setNoteStartX(x+prefix);let previous=svg.childElementCount;st.setContext(ctx).draw();let p=score.parts[pi],y=vertical.parts[pi].y;annotationForStave(svg,previous,p,bi,right);
        if(b===0)svgText(svg,x,st.getYForLine(0)-15,p.name,{'font-size':12,fill:'#60717c','class':'part-label'});
        if(pi===0&&(barNumbers||printLayout))svgText(svg,x+3,y+10,String(bi+1),{'font-size':focused?13:10,fill:!printLayout&&bi===activeMeasure?'#176d68':'#8b9aa5','font-weight':!printLayout&&bi===activeMeasure?700:400,'class':'print-hide score-bar-number'},'Номер такта '+(bi+1)+'. Скрыть: Вид → Номера тактов.');
      });
      const begin=x+prefix;let positions=window.ScoreSpacing.positions(plan,measureWidth);ticks.forEach((t,i)=>t.context.setX(positions[i]));

      for(let pi=0;pi<score.parts.length;pi++){for(let ref of noteLists[pi])wrapNotationModifiers(ref.n,ref.seg.event);voices[pi].draw(ctx,arr[pi]);let st=arr[pi],top=st.getYForLine(0),bottom=st.getYForLine(4),layout=vertical.parts[pi];
        for(let ref of noteLists[pi]){let n=ref.n,seg=ref.seg,e=seg.event,xx=n.getAbsoluteX()+4;annotationForNote(svg,n,seg);
          let m={part:pi,index:seg.index,x:xx,top,bottom,svg,fill:seg.fill,placeholder:e.placeholder,bar:bi,seg,n};sysInfo.marks.push(m);if(!seg.fill&&!e.placeholder){drawnByPart[pi].push(m);if(e.lyric&&seg.first)svgText(svg,xx,layout.y+layout.lyric,e.lyric,{'text-anchor':'middle','font-size':15,'class':'score-lyric','data-part':pi,'data-bar':bi,'data-event':seg.index});if(e.dynamic&&seg.first)svgText(svg,xx,layout.y+layout.dynamic,e.dynamic,{'font-style':'italic','font-weight':'bold','font-size':15},'Динамика '+e.dynamic+': '+(DYNAMIC_HINTS[e.dynamic]||'громкость исполнения')+'.');}
          if(ref.isSel&&!printLayout){svg.appendChild(svgEl('rect',{x:xx-10,y:top-8,width:22,height:bottom-top+16,rx:4,fill:'none',stroke:'#138577','stroke-width':1.4,'stroke-dasharray':'3 2',class:'selected-bg print-hide'}))}
        }
        let actualEnd=M.length(score.parts[pi]),missing=all[pi][bi].reduce((z,q)=>z+(q.event.placeholder?q.d:0),0),currentEnd=actualEnd>bi*B&&actualEnd<(bi+1)*B?(bi+1)*B-actualEnd:0;if((missing||currentEnd)&&!printLayout)svgText(svg,x+measureWidth-6,layout.y+layout.marker,'− '+frac(missing+currentEnd),{'text-anchor':'end',fill:'#b34b43','font-size':11,class:'print-hide score-missing'},'В такте ещё не заполнено '+frac(missing+currentEnd)+' целой ноты. Если нот нет, вставьте паузу соответствующей длительности.');
        let zone={part:pi,bar:bi,x:begin,right:x+measureWidth-4,top:layout.y+layout.top,bottom:layout.y+layout.bottom,staffTop:top,staffBottom:bottom,svg};sysInfo.zones.push(zone);
      }
      if(b===0&&score.parts.length>1){let start=score.template==='song'?1:0;if(score.parts.length-start>=2&&V.StaveConnector){try{let co=new V.StaveConnector(arr[start],arr[start+1]);co.setType(V.StaveConnector.type.BRACE);co.setContext(ctx).draw();let line=new V.StaveConnector(arr[start],arr[start+1]);line.setType(V.StaveConnector.type.SINGLE_LEFT);line.setContext(ctx).draw()}catch(e){}}}
      x+=measureWidth;
    }
    // A caret indicates the next entry position without printing.
    if(!printLayout){let p=score.parts[part],t=entryTime(p),bi=Math.floor(t/B);if(bi>=first&&bi<first+num){let target=sysInfo.marks.find(m=>m.part===part&&m.bar===bi&&m.index===cursor&&m.seg.from===t);let z=sysInfo.zones.find(z=>z.part===part&&z.bar===bi);if(z){let cx=target?.x??z.right-7;svg.appendChild(svgEl('line',{x1:cx,y1:z.staffTop-10,x2:cx,y2:z.staffBottom+9,stroke:'#168a7b','stroke-width':1.6,class:'print-hide'}))}}}
    // Hit areas are only overlays; no printed artefacts.
    if(!printLayout)for(let z of sysInfo.zones){if(z.bar===activeMeasure&&z.part===part){svg.insertBefore(svgEl('rect',{x:z.x-4,y:z.top+11,width:z.right-z.x+8,height:z.bottom-z.top-23,rx:5,fill:'#edf7f4',opacity:.8,class:'active-measure print-hide','pointer-events':'none'}),svg.firstChild)}if($('fragmentPanel').open&&z.bar+1>=+$('fragmentStart').value&&z.bar+1<=+$('fragmentEnd').value&&($('fragmentScope').value==='all'||z.part===part)){svg.insertBefore(svgEl('rect',{x:z.x-4,y:z.top+15,width:z.right-z.x+8,height:z.bottom-z.top-30,rx:5,fill:'#c8ece3',opacity:.8,class:'print-hide','pointer-events':'none'}),svg.firstChild)}let rect=svgEl('rect',{x:z.x,y:z.top,width:Math.max(12,z.right-z.x),height:z.bottom-z.top,fill:'transparent',stroke:'none',class:'hit','data-part':z.part,'data-bar':z.bar});svg.appendChild(rect)}
    svg.addEventListener('pointerdown',e=>onDown(e,sysInfo));svg.addEventListener('pointerup',e=>{if(e.pointerType==='mouse'&&downPoint){let q=point(e,sysInfo.svg);if(Math.abs(q.y-downPoint.y)>8&&Math.abs(q.x-downPoint.x)<20&&mode==='select'){draggedUntil=performance.now()+350;onUp(e,sysInfo,true)}}});svg.addEventListener('click',e=>{if(performance.now()<draggedUntil||skipTouchClick(e))return;onUp(e,sysInfo,false)});
    first+=num;
  }
  // Draw ties and slurs on genuine note glyph coordinates, including across barlines.
  drawnByPart.forEach(marks=>{for(let i=0;i<marks.length-1;i++){let a=marks[i],b=marks[i+1];if(!a.seg.event.p.length||!b.seg.event.p.length)continue;if(a.seg.more&&a.index===b.index){drawContinuation(a,b);continue}let tie=a.seg.more||(a.seg.event.tie&&a.index+1===b.index&&JSON.stringify(a.seg.event.p)===JSON.stringify(b.seg.event.p)),slur=a.seg.event.slur&&!a.seg.more&&b.index===a.index+1;if(!tie&&!slur)continue;if(a.svg===b.svg){let y=Math.min(...a.n.getYs(),...b.n.getYs())-9,dy=Math.min(18,Math.max(9,(b.x-a.x)/11));a.svg.appendChild(scoreArcHint(svgEl('path',{d:'M '+a.x+' '+y+' Q '+((a.x+b.x)/2)+' '+(y-dy)+' '+b.x+' '+y,fill:'none',stroke:'#25313a','stroke-width':1.3,'pointer-events':'none'}),tie))}else{let y=Math.min(...a.n.getYs())-9,by=Math.min(...b.n.getYs())-9,ax=a.x,bx=b.x,w=a.svg.viewBox.baseVal.width;a.svg.appendChild(scoreArcHint(svgEl('path',{d:'M '+ax+' '+y+' Q '+Math.min(w-8,ax+15)+' '+(y-10)+' '+(w-8)+' '+(y-6),fill:'none',stroke:'#25313a','stroke-width':1.3,'pointer-events':'none'}),tie));b.svg.appendChild(scoreArcHint(svgEl('path',{d:'M 10 '+(by-6)+' Q '+Math.max(15,bx-11)+' '+(by-10)+' '+bx+' '+by,fill:'none',stroke:'#25313a','stroke-width':1.3,'pointer-events':'none'}),tie))}}});
  // Keep the old DOM mounted until the new score is fully built. Replacing once
  // avoids a momentarily short document (Safari otherwise clamps page scroll to 0).
  speechSheets(stage,width,pdfOptions,newRendered);wrap.replaceChildren(...stage.childNodes);if(pdfOptions)return newRendered.map(s=>s.svg);rendered=newRendered;if(!printLayout){lastLayoutKey=layoutFingerprint();renderScoreNav();}
  }catch(err){stage.remove();throw err}finally{wrap.style.minHeight=oldHeight}
  restoreViewport(snap);positionQuickLyric();
}
// The gamepad heading and bar row can be wider than narrow viewports. Touch
// scroll works natively; a mouse wheel moves across either row only on overflow.
for(let row of [document.querySelector('.gamepad-head'),$('scoreNav')])row.addEventListener('wheel',e=>{
 if(!document.body.classList.contains('gamepad-mode')||row.scrollWidth<=row.clientWidth+1||Math.abs(e.deltaX)>=Math.abs(e.deltaY))return;
 let before=row.scrollLeft;row.scrollLeft+=e.deltaY*(e.deltaMode?24:1);if(row.scrollLeft!==before)e.preventDefault();
},{passive:false});
let downPoint=null,draggedUntil=0;
function point(e,svg){let pt=svg.createSVGPoint();pt.x=e.clientX;pt.y=e.clientY;return pt.matrixTransform(svg.getScreenCTM().inverse())}
function onDown(e,s){if(recording)return;let target=e.target.closest?.('[data-part][data-bar]');if(!target)return;let pt=point(e,s.svg);downPoint={x:pt.x,y:pt.y,part:+target.dataset.part,bar:+target.dataset.bar};pendingViewport=captureViewport(+target.dataset.bar);}
function onUp(e,s,drag=false){if(recording)return;let target=e.target.closest?.('[data-part][data-bar]');if(!target)return;let xy=point(e,s.svg),pi=+target.dataset.part,bi=+target.dataset.bar,z=s.zones.find(z=>z.part===pi&&z.bar===bi);if(!z)return;stop(false);lastHighlight=-1;let p=score.parts[pi],marks=s.marks.filter(m=>m.part===pi&&m.bar===bi);let near=marks.reduce((a,b)=>!a||Math.abs(b.x-xy.x)<Math.abs(a.x-xy.x)?b:a,null);
 const existing=near&&!near.fill&&!near.placeholder&&Math.abs(near.x-xy.x)<18;
 if(quickLyrics){downPoint=null;if(!drag&&existing&&quickPitched(near.seg.event)){quickCommit();mode='select';select(pi,near.index,bi);render();quickFocus()}else if(!drag)status('Для текста выберите звучащую ноту, а не паузу.','warn');return}
 if(!drag&&near&&(near.fill||near.placeholder)&&(mode==='select'||rest)){
  const selecting=mode==='select'
  part=pi;activeMeasure=bi;cursor=near.index;sel=null;mode='entry';downPoint=null
  gapCursor={p,i:cursor,event:p.events[cursor],bar:bi,t:near.seg.from}
  if(!selecting)return writeRest(near.seg.from)
  rest=true;render();status('Свободное место. Выберите длительность паузы или отключите паузы для ввода нот.');return
 }
 if(rest&&mode==='entry'&&!existing){status('Нажмите серую паузу или выберите свободную позицию.','warn');return}
 if(existing&&(rest||!(chord&&mode==='entry'&&sel?.part===pi&&sel?.index===near.index))){mode='select';select(pi,near.index,bi);$('pasteAfter').value=bi+1;if(drag&&downPoint&&downPoint.part===pi&&downPoint.bar===bi&&chosen()?.p.length){let delta=Math.round((downPoint.y-xy.y)/((z.staffBottom-z.staffTop)/8));if(delta){downPoint=null;movePitch(delta,false);return}}downPoint=null;preview(chosen()?.p||[],chosen()?.d||dur);render();status('Выбрано: '+(chosen()?.p.map(M.noteName).join(' + ')||'пауза')+'. Используйте стрелки или длительность для правки.');return}
 if(mode==='select'){if(near?.placeholder||near?.fill){mode='entry';sel=null}else{status('Нажмите существующую ноту или «Новая нота».');return}}
 part=pi;activeMeasure=bi;let sIndex=M.bottom(p.clef)+Math.round((z.staffBottom-xy.y)/((z.staffBottom-z.staffTop)/8));sIndex=M.clip(sIndex,0,62);let a=acc==='auto'?M.keyAlter(score.key,sIndex):Number(acc);
 if(!(chord&&sel?.part===pi&&chosen()?.p.length)){let gaps=marks.filter(m=>m.placeholder&&!m.fill);if(near?.placeholder&&!near.fill){cursor=near.index;sel=null}else if(gaps.length&&xy.x>=gaps[0].x-10){cursor=gaps[0].index;sel=null}else if(near?.fill||xy.x>(marks.filter(m=>!m.fill).slice(-1)[0]?.x??0)){cursor=p.events.length;sel=null}else{status('Здесь нет свободного места. Выберите пустой участок такта.','warn');return}}
 downPoint=null;enterPitch(M.pitch(sIndex,a),bi);}
function render(keepViewport=true){let snap=keepViewport?takeViewport():null;renderingBoth=true;try{renderControls();renderScore(snap,keepViewport);return true}catch(e){console.error(e);status('Ошибка отображения нот: '+e.message,'error');restoreViewport(snap);return false}finally{renderingBoth=false}}
function saveFile(filename,bytes,type){let blob=new Blob([bytes],{type}),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=filename;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),2000)}
function wordsDialog(){
 const track=score.parts[part],snapshot=JSON.stringify(score);
 return window.ScoreWords.open({track,modal,close,save:saveFile,
 valid:()=>track===score.parts[part]&&JSON.stringify(score)===snapshot,
 apply:plan=>{
  checkpoint();
  for(const [i,text] of plan)track.events[i].lyric=text;
  changed('Слоги назначены. Доступна отмена.');
 }});
}
function basename(){return (score.title||'Velar-score').replace(/[\\/:*?"<>|\x00-\x1f]/g,'-').slice(0,100)||'Velar-score'}
function saveProject(){
 const filename=basename()+'.json',json=JSON.stringify(score,null,2),box=document.createElement('div');box.className='backup-dialog';
 const intro=document.createElement('p');intro.textContent='Резервная копия содержит всю партитуру, включая текст, паузы и тактовые знаки. На iPhone выберите «Поделиться файлом» и «Сохранить в Файлы». Если скачивание недоступно, скопируйте JSON в Заметки или другой локальный документ.';box.appendChild(intro);
 const info=document.createElement('p');info.className='backup-status';info.setAttribute('role','status');info.setAttribute('aria-live','polite');
 const tell=t=>{info.textContent=t};
 const actions=document.createElement('div');actions.className='backup-actions';
 const text=document.createElement('textarea');text.readOnly=true;text.spellcheck=false;text.setAttribute('autocapitalize','off');text.setAttribute('autocomplete','off');text.setAttribute('aria-label','Полный JSON проекта');text.value=json;
 function selectAll(){text.focus();text.select();try{text.setSelectionRange(0,text.value.length)}catch(_){}}
 let file,canShare=false;try{file=new File([json],filename,{type:'application/json'});canShare=typeof navigator.share==='function'&&typeof navigator.canShare==='function'&&navigator.canShare({files:[file]})}catch(_){}
 if(canShare){actions.appendChild(button('Поделиться файлом',async()=>{try{await navigator.share({files:[file],title:'Резервная копия партитуры'});tell('Файл передан системному меню. Проверьте, что копия сохранена в Файлах.')}catch(e){if(e?.name==='AbortError'){tell('Системное меню закрыто. Копия остаётся доступной ниже.')}else tell('Поделиться файлом не удалось. Выберите скачивание или копирование JSON.')}},'success'))}
 actions.appendChild(button('Скачать JSON',()=>{try{saveFile(filename,json,'application/json');tell('Запрос на скачивание отправлен. Проверьте Файлы / Загрузки. Если файла нет, скопируйте JSON ниже.')}catch(_){tell('Скачивание недоступно в этом браузере. Скопируйте JSON ниже.')}}));
 actions.appendChild(button('Копировать JSON',async()=>{try{if(navigator.clipboard&&typeof navigator.clipboard.writeText==='function'){await navigator.clipboard.writeText(json);tell('JSON скопирован. Вставьте его в Заметки или локальный документ и сохраните.');return}}catch(_){}selectAll();let ok=false;try{ok=document.execCommand('copy')}catch(_){}tell(ok?'JSON скопирован. Вставьте его в Заметки или локальный документ и сохраните.':'Выделен полный JSON. Нажмите и удерживайте текст, выберите «Копировать». Если выделение снялось, нажмите «Выделить всё».')}));
 actions.appendChild(button('Выделить всё',()=>{selectAll();tell('Нажмите и удерживайте выделенный текст, затем выберите «Копировать».')}));
 box.append(actions,info,text);backupPanel(box);tell(canShare?'Выберите удобный способ резервного сохранения.':'Системное меню файлов недоступно. Можно скачать или скопировать JSON целиком.');modal('Резервная копия проекта',box);
}
// Shared performance directions, independent of the MIDI timeline.
function speechDialog(index=-1){
 if(recording){status('Сначала завершите запись.','warn');return}
 stop(false);if(quickLyrics){quickCommit();quickEnd();render()}
 const list=score.speech||[],old=list[index],count=M.scoreDisplayBars(score,true)
 const box=document.createElement('div');box.className='backup-dialog'
 function field(tag,label,id){
  const l=document.createElement('label'),el=document.createElement(tag)
  l.className='block';el.id=id;l.append(label,el);box.append(l);return el
 }
 const pick=field('select','Блок','speechPick')
 pick.add(new Option('＋ Новый блок','-1'))
 list.forEach((s,i)=>pick.add(new Option((i+1)+'. '+s.kind+' · '+s.text.slice(0,34),i)))
 pick.value=index;pick.onchange=()=>{if((body.value!==(old?.text||'')||where.value!==initial||kind.value!==(old?.kind||'Речь'))&&!confirm('Отменить изменения в этом блоке?')){pick.value=index;return}speechDialog(+pick.value)}
 const kind=field('select','Обозначение','speechKind')
 for(const k of ['Речь','Речитатив'])kind.add(new Option(k,k))
 kind.value=old?.kind||'Речь'
 const where=field('select','Место во всех партиях','speechPlace')
 for(let i=0;i<count;i++)where.add(new Option(i?'Перед тактом '+(i+1):'В начале',i))
 where.add(new Option('В конце','end'))
 const initial=String(old?.at??Math.min(activeMeasure,count-1));where.value=initial
 const body=field('textarea','Текст без нот и озвучивания','speechBody')
 body.rows=6;body.maxLength=4000;body.value=old?.text||'';body.style.width='100%'
 const info=document.createElement('p');info.setAttribute('role','status')
 info.textContent='Сохраняется в JSON, печати и PDF. Не занимает долей. До 4000 знаков.';box.append(info)
 function apply(remove){
  const items=list.slice()
  if(remove)items.splice(index,1)
  else{
   if(!body.value.trim()){info.textContent='Введите текст.';body.focus();return}
   items[index<0?items.length:index]={at:where.value==='end'?'end':+where.value,kind:kind.value,text:body.value}
  }
  const next={...score,speech:items};if(!items.length)delete next.speech
  try{M.validate(next)}catch(e){info.textContent=e.message;return}
  checkpoint();score=next;close();changed(remove?'Блок удалён.':'Речевой текст сохранён.')
 }
 box.append(button('Применить',()=>apply(false),'primary'),button('Отмена',close))
 if(old)box.append(button('Удалить блок',()=>{if(confirm('Удалить этот речевой блок?'))apply(true)}))
 modal('Речитатив / речевой текст',box)
}
$('speechBtn').onclick=()=>speechDialog()
function speechSheets(stage,width,pdf,systems){
 if(!score.speech?.length)return
 const alone=!score.parts.some(p=>p.events.length)
 if(alone&&printLayout){stage.replaceChildren();systems.length=0}
 const ctx=document.createElement('canvas').getContext('2d')
 ctx.font='18px sans-serif'
 const ordered=score.speech.map((s,i)=>({...s,i})).sort((a,b)=>(a.at==='end'?257:a.at)-(b.at==='end'?257:b.at))
 for(const s of ordered){
  const anchor=s.at==='end'?null:stage.querySelector('[data-start-bar="'+s.at+'"]')
  const lines=[]
  for(const row of s.text.split('\n')){
   let line=''
   for(const token of row.match(/\S+|\s+/gu)||[]){
    if(line&&ctx.measureText(line+token).width>width-88){lines.push(line);line=''}
    for(const c of token){
     if(ctx.measureText(line+c).width>width-88){lines.push(line);line=''}
     line+=c
    }
   }
   lines.push(line)
  }
  for(let n=0;n<lines.length;n+=10){
   const group=document.createElement('div'),chunk=lines.slice(n,n+10)
   group.style.breakInside='avoid';group.className='speech-sheet'
   const svg=svgEl('svg',{viewBox:'0 0 '+width+' '+(50+25*chunk.length),'font-family':'sans-serif'})
   svg.style.width='100%';svg.style.display='block'
   svg.append(svgEl('text',{x:20,y:23,'font-size':16,'font-weight':700,fill:'#185454'},s.kind+(n?' · продолжение':'')))
   chunk.forEach((t,i)=>svg.append(svgEl('text',{x:20,y:49+25*i,'font-size':18,'xml:space':'preserve',fill:'#152128'},t)))
   group.append(svg);stage.insertBefore(group,anchor)
   if(pdf){const pos=systems.findIndex(v=>anchor?.contains(v.svg));systems.splice(pos<0?systems.length:pos,0,{svg})}
   if(!printLayout){
    group.tabIndex=0;group.role='button';group.style.cursor='pointer'
    group.onclick=()=>speechDialog(s.i)
    group.onkeydown=e=>{if(['Enter',' '].includes(e.key)){e.preventDefault();e.stopPropagation();group.click()}}
   }
  }
 }
}
$('removeBars').onclick=()=>{
 if(recording||$('fragmentScope').value!=='all'){setText('fragmentStatus','Завершите запись и выберите «Все партии».');return}
 const first=+$('fragmentStart').value,last=+$('fragmentEnd').value
 try{
  const next=M.removeBars(score,first,last),prior=JSON.stringify(score)
  confirmAction('Удалить такты '+first+'–'+last+'?', 'Во всех партиях ноты и паузы этих тактов будут удалены. Речь сохранится перед следующим тактом или в конце. Отменить можно кнопкой ↶.',()=>{
   if(recording||JSON.stringify(score)!==prior){status('Проект изменился. Выберите такты заново.','warn');return}
   quickEnd();checkpoint();score=next;sel=null;mode='entry';activeMeasure=Math.min(first-1,M.scoreDisplayBars(score,true)-1)
   cursor=score.parts[part].events.length;changed('Такты удалены. Речевые блоки сохранены.')
  })
 }catch(e){setText('fragmentStatus',e.message)}
}
function exportDialog(){let l=document.createElement('div');l.className='exportlist';if(score.speech?.length){let p=document.createElement('p');p.textContent='Речевые блоки входят только в JSON, PDF и печать. MIDI, MusicXML и текст песни их пропускают.';l.append(p)}[['Текст песни · DOCX','Извлечь слова или назначить слоги',wordsDialog],['Скачать MIDI (.mid)','Ноты всех партий, темп и размер',()=>saveFile(basename()+'.mid',M.exportMidi(score),'audio/midi')],['Скачать MusicXML (.musicxml)','Открывается в профессиональных нотных редакторах',()=>saveFile(basename()+'.musicxml',M.exportXml(score),'application/vnd.recordare.musicxml+xml')],['Скачать проект (.json)','Для продолжения редактирования здесь',saveProject],['Скачать PDF (.pdf)','Партитура или выбранная партия, A4 без окна печати',downloadPdfDialog]].forEach(([title,desc,fn])=>{let b=button(title,()=>{close();try{fn()}catch(e){status(e.message,'error')}});let s=document.createElement('small');s.textContent=desc;b.appendChild(s);l.appendChild(b)});modal('Экспорт партитуры',l)}
// Render clean notation into a detached container. All global editor state is
// restored synchronously before rasterization or any asynchronous file operation.
function pdfSystems(snapshot,selected,landscape){
 const priorScore=score,priorPrint=printLayout,total=M.scoreDisplayBars(snapshot,true),target=document.createElement('div'),page=window.ScorePdf.dimensions(landscape);
 const copy=M.clone(snapshot);if(selected>=0){copy.parts=[copy.parts[selected]];copy.template='voice'}
 try{score=copy;printLayout=true;return renderScore(null,false,{target,width:Math.floor((page.width-2*page.marginX)*96/72),total})}finally{score=priorScore;printLayout=priorPrint}
}
function downloadPdfDialog(){
 if(!window.ScorePdf){status('PDF-модуль не загрузился. Перезагрузите страницу.','error');return}
 const snapshot=M.clone(score),selected=part,box=document.createElement('div');box.className='backup-dialog';
 const description=document.createElement('p');description.textContent='PDF A4 без подсказок и водяных знаков. Файл создаётся на вашем устройстве, без передачи нот в интернет.';
 const scopeLabel=document.createElement('label'),scope=document.createElement('select');scope.id='pdfScope';scope.setAttribute('aria-label','Что скачать');scopeLabel.className='block';scopeLabel.append('Что скачать',scope);
 const all=document.createElement('option');all.value='all';all.textContent='Вся партитура';const one=document.createElement('option');one.value='part';one.textContent='Выбранная партия: '+snapshot.parts[selected].name;scope.append(all,one);
 const orientationLabel=document.createElement('label'),orientation=document.createElement('select');orientation.id='pdfOrientation';orientation.setAttribute('aria-label','Ориентация A4');orientationLabel.className='block';orientationLabel.append('Ориентация A4',orientation);
 for(const [v,t] of [['portrait','Книжная'],['landscape','Альбомная']]){const opt=document.createElement('option');opt.value=v;opt.textContent=t;orientation.append(opt)}
 const info=document.createElement('p');info.className='backup-status';info.id='pdfStatus';info.setAttribute('role','status');info.setAttribute('aria-live','polite');
 const actions=document.createElement('div');actions.className='backup-actions';let ready=null,filename='';
 const download=button('Скачать PDF',()=>{if(!ready)return;try{saveFile(filename,ready.blob,'application/pdf');info.textContent='Скачивание запущено. Проверьте папку Загрузки / Файлы.'}catch(e){info.textContent='Скачивание недоступно. Попробуйте поделиться файлом.'}},'success');download.id='pdfDownload';download.hidden=true;
 const share=button('Поделиться файлом',async()=>{if(!ready)return;try{await navigator.share({files:[new File([ready.blob],filename,{type:'application/pdf'})],title:'Партитура PDF'})}catch(e){if(e?.name!=='AbortError')info.textContent='Не удалось поделиться файлом. Используйте «Скачать PDF».'}});share.hidden=true;
 const reset=()=>{ready=null;download.hidden=share.hidden=true;prepare.hidden=false;info.textContent='Выберите вариант PDF.'};scope.onchange=orientation.onchange=reset;
 const prepare=button('Подготовить PDF',async()=>{
  prepare.disabled=scope.disabled=orientation.disabled=true;ready=null;download.hidden=share.hidden=true;
  const isActive=()=>box.isConnected,which=scope.value==='part'?selected:-1,landscape=orientation.value==='landscape';
  try{
   info.textContent='Подготовка нотных систем…';const systems=pdfSystems(snapshot,which,landscape),spec={title:snapshot.title,author:snapshot.author,partName:which>=0?snapshot.parts[which].name:'',landscape};
   const progress=(n,total)=>{if(isActive())info.textContent='Подготовка PDF: '+n+' из '+total+' систем…'};
   ready=await window.ScorePdf.exportPdf(systems,spec,progress,isActive);
   if(!isActive())return;
   const safe=v=>String(v||'').replace(/[\\/:*?"<>|\x00-\x1f]/g,'-').slice(0,100);filename=(safe(snapshot.title)||'Velar-score')+(which>=0?' - '+safe(snapshot.parts[which].name):'')+'.pdf';
   info.textContent='Готово: '+ready.pageCount+' стр., A4. Нажмите «Скачать PDF».';download.hidden=false;prepare.hidden=true;
   try{share.hidden=!(typeof navigator.share==='function'&&typeof navigator.canShare==='function'&&navigator.canShare({files:[new File([ready.blob],filename,{type:'application/pdf'})]}))}catch(_){}
   download.focus({preventScroll:true});
  }catch(e){if(isActive())info.textContent='Не удалось создать PDF: '+e.message}finally{prepare.disabled=scope.disabled=orientation.disabled=false}
 },'primary');prepare.id='pdfPrepare';
 actions.append(prepare,download,share,button('Закрыть',close));box.append(description,scopeLabel,orientationLabel,info,actions);modal('Скачать PDF',box);reset()
}
function restorePrint(){if(printLayout){printLayout=false;let snap=printSnapshot;printSnapshot=null;renderScore(snap)}}
function printScore(){stop(false);printSnapshot=takeViewport();printLayout=true;renderScore(null,false);setTimeout(()=>{window.print();setTimeout(()=>{if(!window.matchMedia('print').matches)restorePrint()},1200)},120)}
window.addEventListener('afterprint',restorePrint);window.addEventListener('beforeprint',()=>{if(document.body.classList.contains('vdPrinting'))return;if(!printLayout){printSnapshot=captureViewport();printLayout=true;renderScore(null,false)}});
let xmlRequest=0;
async function openMusicXML(file,request){
 const original=score,prior=JSON.stringify(score);
 const fail=message=>{if(request===xmlRequest)modal('MusicXML не открыт',message+' Текущий проект не изменён.')};
 try{
  if(/\.mxl$/i.test(file.name))return fail('Сначала распакуйте MXL и выберите файл .musicxml.');
  if(file.size>ScoreXML.MAX)return fail('Максимальный размер MusicXML — 2 МиБ.');
  let xml;
  try{xml=new TextDecoder('utf-8',{fatal:true}).decode(await file.arrayBuffer())}
  catch{return fail('Нужен доступный файл в кодировке UTF-8.')}
  if(request!==xmlRequest)return;
  const {score:next,count,warnings}=ScoreXML.parse(xml,M);
  const view=document.createElement('div');view.style.overflowWrap='anywhere';
  function line(text){const p=document.createElement('p');p.textContent=text;view.append(p)}
  line(next.title+' · '+count+' такт. · '+next.num+'/'+next.den+' · ♩ = '+next.tempo);
  line('Партии ('+next.parts.length+') — '+next.parts.map(x=>x.name).join(', '));
  warnings.forEach(line);
  line('Макет, аккордовые обозначения и часть исполнительских пометок не переносятся. Пустоты заполняются паузами.');
  line('Открыть вместо текущего проекта? Сначала скачайте его JSON, если хотите сохранить копию. Отмена оставит текущую партитуру.');
  const row=document.createElement('div');row.className='dialog-actions';
  row.append(button('Отмена',close),button('Открыть MusicXML',()=>{
   if(request!==xmlRequest||original!==score||prior!==JSON.stringify(score)||recording)return fail('Состояние редактора изменилось. Выберите файл заново.');
   xmlRequest++;checkpoint();close();useScore(next)
  },'primary'));view.append(row);modal('Предпросмотр MusicXML',view)
 }catch(e){fail(e.message||'Не удалось прочитать партитуру.')}
}
function fileRead(f){if(!f)return;const request=++xmlRequest;if(/\.(musicxml|xml|mxl)$/i.test(f.name)||/xml/i.test(f.type))return openMusicXML(f,request);if(f.size>8000000){status('Выберите файл до 8 МБ.','error');return}let go=()=>{const reader=new FileReader();reader.onerror=()=>status('Не удалось прочитать файл.','error');reader.onload=()=>{try{let out;if(/\.midi?$/i.test(f.name)){const grid=$('midiGrid').value==='1'?1:2;let r=M.importMidi(reader.result,grid);out=r.score;out.title=r.title?out.title:f.name.replace(/\.midi?$/i,'');checkpoint();useScore(out);status('MIDI импортирован: '+r.tracks+' партий.'+(r.warning?' Упрощено '+r.warning+' перекрывающихся событий. Проверьте нотацию.':' Ритм округлён до 1/'+(32/grid)+'.'),r.warning?'warn':'')}else{out=M.validate(JSON.parse(reader.result));checkpoint();useScore(out)}}catch(e){status(e.message,'error')}};if(/\.midi?$/i.test(f.name))reader.readAsArrayBuffer(f);else reader.readAsText(f)};if(score.speech?.length||score.parts.some(p=>p.events.length))confirmAction('Открыть файл','Открытие файла заменит текущий проект. Скачайте его заранее, если он ещё нужен.',go);else go()}
// Keep the original pitch until release even when the layout or octave changes.
const physicalKeys=new Map(),screenKeys=new Set()
function pianoKey(e){
 if(/^Key[A-G]$/.test(e.code))return e.code.slice(3)
 const label=(e.key||'').toUpperCase()
 if(/^[A-G]$/.test(label))return label
 if(!e.code||e.code==='Unidentified')return ({С:'C',В:'D',У:'E',А:'F',П:'G',Ф:'A',И:'B'})[label]
}
function keyId(e,letter){return e.code&&e.code!=='Unidentified'?e.code:'Key'+letter}
function highlighted(m,on){
 const b=$('piano').querySelector('[data-m="'+m+'"]')
 if(b)b.classList.toggle('pressed',on)
}
function heldByKeyboard(m){return Array.from(physicalKeys.values()).includes(m)}
function liftPhysical(e){
 const id=keyId(e,pianoKey(e)),m=physicalKeys.get(id)
 if(m===undefined)return
 physicalKeys.delete(id)
 if(!heldByKeyboard(m)&&!screenKeys.has(m)){highlighted(m,false);releasePiano(m)}
}
function releaseInputs(){
 physicalKeys.clear();screenKeys.clear()
 $('piano').querySelectorAll('.pressed').forEach(el=>el.classList.remove('pressed'))
 Object.keys(recordHeld).forEach(m=>releasePiano(m))
}
window.addEventListener('keyup',liftPhysical,true)
window.addEventListener('blur',releaseInputs)
window.addEventListener('pagehide',releaseInputs)
document.addEventListener('visibilitychange',()=>{if(document.hidden)releaseInputs()})
function renderPiano(){const piano=$('piano');piano.replaceChildren();setText('octave','Октава '+oct);for(let i=0;i<14;i++){const m=M.naturalMidi(oct*7+i),b=button(['C','D','E','F','G','A','B'][i%7]+Math.floor((oct*7+i)/7),()=>{});b.dataset.m=m;b.setAttribute('aria-label','Нота '+M.noteName(M.fromMidi(m)));piano.appendChild(b);if([0,1,3,4,5].includes(i%7)){let k=button('♯',()=>{});k.className='black';k.dataset.m=m+1;k.style.left=((i+1)/14*100)+'%';k.setAttribute('aria-label','Нота '+M.noteName(M.fromMidi(m+1)));piano.appendChild(k)}}piano.querySelectorAll('[data-m]').forEach(b=>{let down=e=>{if(e.button!==undefined&&e.button>0)return;if(recording)e.preventDefault();if(e.pointerId!=null&&recording)try{b.setPointerCapture(e.pointerId)}catch(_){}b.classList.add('pressed');if(recording){screenKeys.add(+b.dataset.m);pressPiano(+b.dataset.m)}};let up=e=>{const m=+b.dataset.m;screenKeys.delete(m);if(!heldByKeyboard(m)){b.classList.remove('pressed');releasePiano(m)}};b.addEventListener('pointerdown',down);b.addEventListener('pointerup',up);b.addEventListener('pointercancel',up);b.addEventListener('lostpointercapture',up);b.addEventListener('click',e=>{if(!recording)pressPiano(+b.dataset.m)});if(!window.PointerEvent){b.addEventListener('touchstart',down,{passive:false});b.addEventListener('touchend',up);b.addEventListener('mousedown',down);b.addEventListener('mouseup',up)}b.addEventListener('keydown',e=>{if(recording&&(e.key==='Enter'||e.key===' ')&&!e.repeat){e.preventDefault();screenKeys.add(+b.dataset.m);b.classList.add('pressed');pressPiano(+b.dataset.m)}});b.addEventListener('keyup',e=>{if(e.key==='Enter'||e.key===' ')up(e)})});physicalKeys.forEach(m=>highlighted(m,true))}
function pressPiano(m){if(quickLyrics){status('Завершите ввод текста кнопкой A, чтобы снова играть на пианино.');return}let p=M.fromMidiInKey(m,score.key);if(recording){if(recordHeld[m])return;let now=performance.now(),held={m,start:now-recordStart,sound:null};if(!muted){try{let ac=getAudio(),os=ac.createOscillator(),gn=ac.createGain();os.type=({flute:'sine',strings:'sawtooth'})[document.getElementById('voiceTone')?.value]||'triangle';os.frequency.value=440*Math.pow(2,(m-69)/12);gn.gain.setValueAtTime(.0001,ac.currentTime);gn.gain.exponentialRampToValueAtTime(.06,ac.currentTime+.015);os.connect(gn);gn.connect(ac.destination);os.start();held.sound={os,gn,ac}}catch(e){}}recordHeld[m]=held;return}enterPitch(p);revealPianoStaff()}
// Keep the score in sight after piano input, without disturbing an already visible active staff.
function navVisibleBottom(){let pad=document.body.classList.contains('gamepad-mode'),n=pad?$('scoreNav'):document.querySelector('.duo')||$('scoreNav'),r=n.getBoundingClientRect(),top=parseFloat(getComputedStyle(n).top)||0;return (pad||r.top<=top+3)&&r.bottom>0?r.bottom:0}
function syncScoreNavTop(){let palette=document.querySelector('.palette'),head=document.querySelector('.gamepad-head'),node=document.body.classList.contains('gamepad-mode')?head:palette,r=node.getBoundingClientRect(),top=parseFloat(getComputedStyle(node).top)||0;document.documentElement.style.setProperty('--score-nav-top',Math.max(0,r.height+top)+'px')}
function revealPianoStaff(explicitNavigation=false){
 // Called only by an explicit note-entry/navigation action. No open/load timer,
 // no RAF retry, no passive viewport-change or scroll callback invokes it.
 if(printLayout||!explicitNavigation&&motionActive())return;
 let el=systemForBar(activeMeasure),vp=$('paperViewport');if(!el)return;let hit=el.querySelector('.hit[data-part="'+part+'"][data-bar="'+activeMeasure+'"]')||el,r=hit.getBoundingClientRect(),vr=vp.getBoundingClientRect(),dock=document.querySelector('.bottom-tools').getBoundingClientRect(),palette=document.querySelector('.palette').getBoundingClientRect(),nested=verticalPaperScroll(vp),visibleHeight=window.visualViewport?.height||window.innerHeight,ceiling=nested?Math.max(0,vr.top)+4:Math.max(10,Math.min(visibleHeight*.48,palette.height+(phoneFocusQuery.matches?0:60)+8)),floor=Math.min(visibleHeight,dock.top-8,nested?vr.bottom-4:visibleHeight);ceiling=Math.max(ceiling,navVisibleBottom()+4);if(floor<=ceiling+15)return;
 // A user can pan a wide sheet. Reveal the active note only if outside the
 // viewport; do not jump to the opposite edge simply because the bar is wide.
 let mark=rendered.flatMap(q=>q.marks).find(m=>m.part===part&&m.bar===activeMeasure&&m.index===(sel?.index??cursor));let x=NaN;if(mark)try{let pt=mark.svg.createSVGPoint();pt.x=mark.x;pt.y=mark.top;x=pt.matrixTransform(mark.svg.getScreenCTM()).x}catch(e){}if(!Number.isFinite(x)){if(r.right<vr.left+5)x=r.right;else if(r.left>vr.right-5)x=r.left}
 if(vp.scrollWidth>vp.clientWidth+3&&Number.isFinite(x)){if(x<vr.left+10)vp.scrollLeft+=x-vr.left-10;else if(x>vr.right-10)vp.scrollLeft+=x-vr.right+10;}
 let delta=0;if(r.top<ceiling)delta=r.top-ceiling;else if(r.top>floor-12)delta=r.top-Math.max(ceiling,floor-35);else if(r.height<floor-ceiling&&r.bottom>floor)delta=r.bottom-floor;
 if(Math.abs(delta)>1){restoreSerial++;if(nested)vp.scrollTop+=delta;else window.scrollTo(window.scrollX||0,Math.max(0,window.scrollY+delta));}
}
if(window.ResizeObserver){let scoreNavResize=new ResizeObserver(syncScoreNavTop);scoreNavResize.observe(document.querySelector('.palette'));scoreNavResize.observe(document.querySelector('.gamepad-head'))}window.addEventListener('resize',syncScoreNavTop,{passive:true});
function syncDockHeight(){let dock=document.querySelector('.bottom-tools'),height=Math.ceil(dock.getBoundingClientRect().height);if(height!==lastDockHeight){lastDockHeight=height;document.documentElement.style.setProperty('--dock-height',height+'px')}}
if(window.ResizeObserver)new ResizeObserver(syncDockHeight).observe(document.querySelector('.bottom-tools'));window.addEventListener('resize',syncDockHeight);
function silenceInput(x){if(x.sound){const {os,gn,ac}=x.sound;try{gn.gain.setTargetAtTime(.0001,ac.currentTime,.015);os.stop(ac.currentTime+.07);os.onended=()=>{os.disconnect();gn.disconnect()}}catch(e){}}x.sound=null}
function releasePiano(m){if(!recording||!recordHeld[m])return;let x=recordHeld[m];delete recordHeld[m];silenceInput(x);recordNotes.push({m:x.m,start:x.start,end:performance.now()-recordStart})}
function toggleRecord(){if(recording){finishRecord();return}if(playing)stop(false);let msg='Запись под метроном: используйте клавиши C D E F G A B или экранное пианино. Удерживайте ноты столько, сколько они звучат. Ритм округлится до шестнадцатых. Запись будет добавлена в конец выбранной партии с нового такта.';let box=document.createElement('div');let p=document.createElement('p');p.textContent=msg;box.append(p,button('Начать запись',()=>{close();startRecord()},'primary'));modal('Запись в реальном времени',box)}
function startRecord(){let ac;try{ac=getAudio()}catch(e){status(e.message,'error');return}releaseInputs();$('recordBtn').focus({preventScroll:true});recording=true;recordNotes=[];recordHeld={};recordStart=performance.now();if(ac.state!=='running')audioStatus('Метроном ожидает разрешения браузера. Запись нот продолжится и без звука.');let beat=60000/score.tempo*4/score.den,count=0;let tick=()=>{if(!recording)return;try{tone(count%score.num===0?1450:850,ac.currentTime+.005,.052,count%score.num===0?.10:.055,'tick')}catch(e){}count++};tick();recordTimer=setInterval(tick,beat);renderControls();status('Идёт запись: нажимайте и удерживайте клавиши пианино.','warn')}
function finishRecord(){if(!recording)return;releaseInputs();recording=false;clearInterval(recordTimer);if(!recordNotes.length){renderControls();status('Нет записанных нот.');return}let q=60000/score.tempo/8,notes=recordNotes.map(n=>({m:n.m,t:Math.max(0,Math.round(n.start/q/2)*2),end:Math.max(2,Math.round(n.end/q/2)*2)})).sort((a,b)=>a.t-b.t||a.m-b.m),groups=[];for(let n of notes){let g=groups[groups.length-1];if(!g||g.t!==n.t){g={t:n.t,end:Math.max(n.end,n.t+2),p:[]};groups.push(g)}else g.end=Math.max(g.end,n.end);if(g.p.length<8&&!g.p.some(x=>M.midi(x)===n.m))g.p.push(M.fromMidiInKey(n.m,score.key))}
 checkpoint();let p=score.parts[part],t=M.length(p),B=M.barLength(score);if(t%B)ensureBar(p,Math.ceil(t/B));let pos=0;for(let i=0;i<groups.length;i++){let g=groups[i],gap=g.t-pos;if(gap>0){while(gap>0){let l=Math.min(gap,384);p.events.push(M.event([],l));gap-=l}}let length=Math.max(2,Math.min(g.end,groups[i+1]?.t??g.end)-g.t);while(length>384){p.events.push(M.event(g.p,384,{tie:true}));length-=384}p.events.push(M.event(g.p,length));pos=g.t+Math.max(2,Math.min(g.end,groups[i+1]?.t??g.end)-g.t)}cursor=p.events.length;sel=null;try{M.validate(score)}catch(e){score=JSON.parse(history.pop());render();status(e.message,'warn');return}changed('Запись добавлена. Ритм округлён до 1/16; проверьте перекрытия и длительности.')}
function help(){let box=document.createElement('div');let entries=[['Речитатив / речевой текст','«Речь» рядом с A добавляет общую реплику без нот перед тактом или в конце. Нажмите блок для правки. Сохраняйте JSON. В PDF и печати речь видна, в MIDI, MusicXML и тексте песни её нет. В меню копирования удаление тактов доступно для всех партий с подтверждением.'],['1. Создание','Новый → вокал, фортепиано или вокал с аккомпанементом. Выберите тональность, размер и темп.'],['2. Ввод нот','Выберите длительность, затем нажмите на нужную линию/промежуток нотного стана или клавишу пианино. C D E F G A B на клавиатуре компьютера также работают.'],['3. Правки','Коснитесь существующей ноты — она выделится, не изменится. Стрелками вверх/вниз изменяйте высоту, знаками длительности — ритм. Нажмите «Новая нота» или «Ввод» для продолжения. На компьютере можно перетащить ноту вверх/вниз. «Аккорд» добавляет высоту к выбранной ноте.'],['4. Такты','На телефоне показываются два активных такта; кнопка «Вся партитура» возвращает полный вид, по четыре такта в строке. Клавиатура закреплена внизу. Стрелки переключают фрагмент, номер такта открывает его напрямую. «Следующий такт» оставляет свободное место отмеченным красным. Откройте «Фрагмент», укажите диапазон тактов и скопируйте. Вставка сдвигает существующие такты, не заменяя их. Если нота не помещается в такт, редактор продолжит её лигой в следующий; при занятых долях спросит, сдвинуть ли следующие ноты. Красная отметка показывает незаполненную длительность; заполните её нотой или паузой.'],['5. Запись','«Запись» — удерживайте C D E F G A B или клавиши пианино под метроном. По завершении партия добавится в конец; ритм округляется.'],['6. Текст и печать','Кнопка A открывает ввод текста под нотами, Enter перейдёт к следующей ноте. В «Вид» можно скрыть номера тактов; + и − увеличивают или уменьшают только лист. 🎮 открывает геймпад, «Редактор» возвращает назад. «Экспорт» → «Скачать PDF»: выберите всю партитуру или текущую партию и ориентацию A4, подготовьте файл и скачайте. Печать — отдельная команда.'],['7. Файлы','MIDI импортирует до шести партий, округляет длительности и упрощает перекрытия. MusicXML доступен для внешнего редактора. JSON сохраняет правимые данные.']];entries.forEach(([h,t])=>{let p=document.createElement('p'),strong=document.createElement('strong');strong.textContent=h;p.append(strong,document.createElement('br'),document.createTextNode(t));box.append(p)});modal('Как пользоваться',box)}
// UI bindings
M.KEYS.forEach((k,i)=>{let ru={Cb:'До♭',Gb:'Соль♭',Db:'Ре♭',Ab:'Ля♭',Eb:'Ми♭',Bb:'Си♭',F:'Фа',C:'До',G:'Соль',D:'Ре',A:'Ля',E:'Ми',B:'Си','F#':'Фа♯','C#':'До♯'}[k];$('key').add(new Option(ru+' мажор',k+'|major'))});M.KEYS.forEach(k=>{let relative={Cb:'Ля♭',Gb:'Ми♭',Db:'Си♭',Ab:'Фа',Eb:'До',Bb:'Соль',F:'Ре',C:'Ля',G:'Ми',D:'Си',A:'Фа♯',E:'До♯',B:'Соль♯','F#':'Ре♯','C#':'Ля♯'}[k];$('key').add(new Option(relative+' минор',k+'|minor'))});
let durationDefs=[[32,'целая'],[16,'половинная'],[8,'четвертная'],[4,'восьмая'],[2,'шестнадцатая'],[1,'тридцать вторая']];
function musicIcon(d,isRest){let wrapper=document.createElement('span');wrapper.className='music-icon';wrapper.setAttribute('aria-hidden','true');try{let rr=new V.Renderer(wrapper,V.Renderer.Backends.SVG);rr.resize(34,40);let ctx=rr.getContext();ctx.setFillStyle('#243746');ctx.setStrokeStyle('#243746');if(isRest){let code={32:'restWhole',16:'restHalf',8:'restQuarter',4:'rest8th',2:'rest16th',1:'rest32nd'}[d],g=new V.Glyph(code,34),x=17-g.getMetrics().width/2,y=d===32?18:d===16?23:23;g.render(ctx,x,y);if(d===32||d===16){ctx.beginPath();ctx.moveTo(6,y);ctx.lineTo(28,y);ctx.stroke()}}else{let code=d===32?'noteheadWhole':d===16?'noteheadHalf':'noteheadBlack',g=new V.Glyph(code,36),w=g.getMetrics().width,x=9,y=30;g.render(ctx,x,y);if(d!==32){let sx=x+w-1;ctx.beginPath();ctx.setLineWidth(1.3);ctx.moveTo(sx,y-1);ctx.lineTo(sx,4);ctx.stroke();if(d<=4)new V.Glyph({4:'flag8thUp',2:'flag16thUp',1:'flag32ndUp'}[d],32).render(ctx,sx,4)}}let svg=wrapper.querySelector('svg');svg.setAttribute('viewBox','0 0 34 40');svg.setAttribute('aria-hidden','true')}catch(e){let svg=svgEl('svg',{viewBox:'0 0 34 40',width:34,height:40});svg.appendChild(svgEl('ellipse',{cx:13,cy:28,rx:6,ry:4,fill:d>8?'none':'currentColor',stroke:'currentColor','stroke-width':2,transform:'rotate(-20 13 28)'}));if(d<32)svg.appendChild(svgEl('path',{d:'M18 27V4',stroke:'currentColor','stroke-width':2}));wrapper.appendChild(svg)}return wrapper}
function paintPalette(){let r=paletteIsRest();if(paintedRest===r)return;paintedRest=r;document.querySelectorAll('[data-dur]').forEach(b=>{let d=+b.dataset.dur,label=durationDefs.find(x=>x[0]===d)[1]+' '+(r?'пауза':'нота');b.replaceChildren(musicIcon(d,r));b.title=label;b.setAttribute('aria-label',label)});$('restIcon').replaceChildren(musicIcon(8,true))}
durationDefs.forEach(([d,label])=>{let b=button('',()=>setDur(d,true),'sym duration-symbol');b.dataset.dur=d;b.title=label+' нота';b.setAttribute('aria-label',label+' нота');$('durations').appendChild(b)});

$("toMusic").onclick=()=>revealPianoStaff(true);
$('newBtn').onclick=newProject;$('openBtn').onclick=()=>{$('fileOpen').accept='.musicxml,.xml,application/vnd.recordare.musicxml+xml,application/xml,text/xml,.json,.mid,.midi,application/json,audio/midi,audio/x-midi';$('fileOpen').click()};$('saveBtn').onclick=saveProject;$('downloadProject').onclick=saveProject;$('exportBtn').onclick=exportDialog;$('printBtn').onclick=printScore;$('helpBtn').onclick=help;$('closeModal').onclick=close;$('modal').addEventListener('click',e=>{if(e.target===$('modal'))close()});
$('fileOpen').onchange=e=>{fileRead(e.target.files[0]);e.target.value=''};$('importMidi').onclick=()=>{$('fileOpen').accept='.mid,.midi,audio/midi,audio/x-midi';$('fileOpen').click()};
$('title').onchange=e=>{checkpoint();score.title=e.target.value.trim()||'Без названия';changed()};$('author').onchange=e=>{checkpoint();score.author=e.target.value;changed()};$('tempo').onchange=e=>{checkpoint();score.tempo=M.clip(Math.round(+e.target.value||100),30,300);changed()};$('key').onchange=e=>changeKeyDialog(e.target.value);$('meter').onchange=e=>{checkpoint();[score.num,score.den]=e.target.value.split('/').map(Number);changed('Размер изменён. Ноты переразложены по тактам.')};
$('clef').onchange=e=>{checkpoint();score.parts[part].clef=e.target.value;changed('Ключ изменён; высоты не транспонировались.')};$('partName').onchange=e=>{checkpoint();score.parts[part].name=e.target.value.trim()||'Партия';changed()};$('addPart').onclick=()=>{if(score.parts.length>=6)return;checkpoint();score.parts.push({clef:'treble',name:'Партия '+(score.parts.length+1),events:[]});part=score.parts.length-1;cursor=0;sel=null;score.template='custom';changed()};$('deletePart').onclick=()=>{if(score.parts.length<=1)return;confirmAction('Удалить партию','Удалить выбранную партию из проекта? Действие можно отменить.',()=>{checkpoint();score.parts.splice(part,1);part=0;cursor=0;sel=null;score.template='custom';changed()})};
$('undoBtn').onclick=()=>{if(history.length){boundaryAcknowledged=false;restoreStep(history,future);changed('Изменение отменено.')}};$('redoBtn').onclick=()=>{if(future.length){restoreStep(future,history);changed('Изменение возвращено.')}};
const viewBtn=$('viewMenuBtn'),viewMenu=$('viewMenu'),showBarNumbers=$('showBarNumbers');showBarNumbers.checked=barNumbers;
function closeViewMenu(focus=false){viewMenu.hidden=true;viewBtn.setAttribute('aria-expanded','false');if(focus)viewBtn.focus({preventScroll:true})}
function positionViewMenu(){const r=viewBtn.getBoundingClientRect();viewMenu.style.left=Math.max(5,Math.min(innerWidth-viewMenu.offsetWidth-5,r.left))+'px';viewMenu.style.top=Math.max(5,r.bottom+5+viewMenu.offsetHeight>innerHeight?r.top-viewMenu.offsetHeight-5:r.bottom+5)+'px'}
viewBtn.addEventListener('click',()=>{if(!viewMenu.hidden){closeViewMenu();return}viewMenu.hidden=false;viewBtn.setAttribute('aria-expanded','true');positionViewMenu();showBarNumbers.focus({preventScroll:true})});
showBarNumbers.addEventListener('change',()=>{barNumbers=showBarNumbers.checked;try{localStorage.setItem('velar.score.view.barNumbers',barNumbers?'1':'0')}catch(_){ }closeViewMenu(true);renderScore()});
document.addEventListener('pointerdown',e=>{if(!viewMenu.hidden&&!viewMenu.contains(e.target)&&!viewBtn.contains(e.target))closeViewMenu()},true);
document.addEventListener('keydown',e=>{if(!viewMenu.hidden&&e.key==='Escape'){e.preventDefault();e.stopImmediatePropagation();closeViewMenu(true)}},true);
document.addEventListener('scroll',()=>{if(!viewMenu.hidden)positionViewMenu()},true);window.addEventListener('resize',()=>{if(!viewMenu.hidden)positionViewMenu()});
$('entryMode').onclick=()=>{setMode('entry')};$('selectMode').onclick=()=>{setMode('select')};$('prev').onclick=()=>nav(-1);$('next').onclick=()=>nav(1);$('nextBar').onclick=nextBar;$('entryNextBar').onclick=nextBar;$('barlineBtn').onclick=barlineDialog;$('deleteNote').onclick=removeNote;
$('dot').onclick=()=>{if(inEdit()){let d=selectedBase();if(!d||d===1)return;selectedDuration(d*(selectedDot()?1:1.5));return}if(dur===1)return;dotted=!dotted;renderControls()};$('rest').onclick=()=>{if(inEdit())editRest=!editRest;else rest=!rest;renderControls();status('Выберите знак длительности '+(paletteIsRest()?'паузы.':'ноты.'))};document.querySelectorAll('[data-acc]').forEach(b=>b.onclick=()=>{let a=b.dataset.acc;if(inEdit()&&chosen()?.p.length){stop(false);checkpoint();let e=chosen();e.p=e.p.map(p=>M.pitch(p.s,a==='auto'?M.keyAlter(score.key,p.s):+a));remember();preview(e.p,e.d);render();status('Знак выбранной ноты изменён.')}else{acc=a;renderControls()}});
document.querySelectorAll('[data-art]').forEach(b=>b.onclick=()=>{let e=chosen(),art=b.dataset.art;if(e){checkpoint();e.art=e.art===art?'':art;changed()}else{pendingArt=pendingArt===art?'':art;renderControls()}});$('slur').onclick=()=>{if(!chosen()?.p.length){status('Выберите ноту, чтобы связать её лигой со следующей.','warn');return}checkpoint();chosen().slur=!chosen().slur;changed()};$('tie').onclick=()=>{if(!chosen()?.p.length)return;checkpoint();chosen().tie=!chosen().tie;changed('Связь действует для следующей ноты той же высоты.')};$('dynamic').onchange=e=>{if(!chosen())return;checkpoint();chosen().dynamic=e.target.value;changed()};
$('play').onclick=play;$('stop').onclick=()=>stop();$('testSound').onclick=()=>{stop(false);preview([M.pitch(33)],8,true);status('Проверка звука: отдельная нота ля.');};$('mute').onclick=()=>{muted=!muted;if(muted)Object.values(recordHeld).forEach(silenceInput);if(muted&&!playing)resetMedia();audioStatus(muted?'Звук при вводе выключен. Воспроизведение партитуры остаётся доступным.':'Звук при вводе включён.');renderControls()};$('metronome').onclick=()=>{metronome=!metronome;renderControls()};$('chordBtn').onclick=()=>{chord=!chord;renderControls();status(chord?'Аккорд: следующая высота добавится к выбранной ноте.':'Обычный пошаговый ввод.')};$('recordBtn').onclick=toggleRecord;$('octDown').onclick=()=>{oct=M.clip(oct-1,1,7);renderPiano()};$('octUp').onclick=()=>{oct=M.clip(oct+1,1,7);renderPiano()};$('minusZoom').onclick=()=>stepZoom(-.2);$('plusZoom').onclick=()=>stepZoom(.2);
$('selectedDown').onclick=()=>{if(chosen()){mode='select';syncChosen();movePitch(-1,false)}};$('selectedUp').onclick=()=>{if(chosen()){mode='select';syncChosen();movePitch(1,false)}};$('resumeEntry').onclick=()=>{quickEnd();mode='entry';part=sel?.part??part;cursor=score.parts[part].events.length;sel=null;activeMeasure=Math.floor(M.length(score.parts[part])/M.barLength(score));render();status('Ввод новых нот в конец партии.')}
$('focusToggle').onclick=()=>{let snap=captureViewport();focusChoice=!focusEnabled();renderScore(snap);status(focusChoice?'До двух тактов в строке. Вся партитура доступна прокруткой.':'До четырёх тактов в строке. Вся партитура доступна прокруткой.')};
$('prevPair').onclick=()=>{let range=visiblePair(),target=focusEnabled()?Math.max(0,range.start-1):Math.max(0,activeMeasure-2);let prev=systemForBar(target);goMeasure(focusEnabled()&&prev?+prev.dataset.startBar:target,true)};
$('nextPair').onclick=()=>{let total=M.scoreDisplayBars(score),range=visiblePair(total),target=focusEnabled()?Math.min(total-1,range.end+1):Math.min(total-1,activeMeasure+2);goMeasure(target,true)};
$('goBar').onchange=()=>{let n=+$('goBar').value;if(Number.isFinite(n))goMeasure(n-1,true)};$('goBar').onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();$('goBar').blur()}};
let fragmentMenuAnchor=null;
const fragmentMenuIds=['fragmentMenuBtn','padFragmentMenuBtn'];
function positionFragmentMenu(){let panel=$('fragmentPanel'),anchor=fragmentMenuAnchor;if(!panel.open||!anchor)return;let r=anchor.getBoundingClientRect(),vw=document.documentElement.clientWidth,vh=window.visualViewport?.height||window.innerHeight,vo=window.visualViewport?.offsetTop||0,margin=8,w=Math.min(340,vw-2*margin),dock=document.querySelector('.bottom-tools')?.getBoundingClientRect(),bottom=Math.min(vo+vh,(dock&&dock.top>r.bottom+120)?dock.top:vo+vh),below=bottom-r.bottom-2*margin,above=r.top-vo-2*margin,down=below>=180||below>=above,room=Math.max(100,down?below:above);panel.style.width=w+'px';panel.style.maxHeight=Math.min(400,room)+'px';panel.style.left=Math.max(margin,Math.min(vw-w-margin,r.right-w))+'px';panel.style.top=(down?Math.max(vo+margin,r.bottom+margin):Math.max(vo+margin,r.top-margin-panel.getBoundingClientRect().height))+'px'}
function closeFragmentMenu(returnFocus=false){let panel=$('fragmentPanel'),old=fragmentMenuAnchor;panel.open=false;panel.hidden=true;fragmentMenuAnchor=null;fragmentMenuIds.forEach(id=>$(id).setAttribute('aria-expanded','false'));if(returnFocus&&old)try{old.focus({preventScroll:true})}catch(_){old.focus()}}
function openFragmentMenu(anchor){let panel=$('fragmentPanel');if(panel.open&&fragmentMenuAnchor===anchor){closeFragmentMenu(true);return}fragmentMenuAnchor=anchor;panel.hidden=false;panel.open=true;fragmentMenuIds.forEach(id=>$(id).setAttribute('aria-expanded',String($(id)===anchor)));positionFragmentMenu()}
fragmentMenuIds.forEach(id=>$(id).onclick=()=>openFragmentMenu($(id)));$('fragmentMenuClose').onclick=()=>closeFragmentMenu(true);
function dismissFragmentOutside(e){if($('fragmentPanel').open&&!e.target.closest?.('#fragmentPanel,#fragmentMenuBtn,#padFragmentMenuBtn'))closeFragmentMenu()}
document.addEventListener('pointerdown',dismissFragmentOutside,true);document.addEventListener('click',dismissFragmentOutside,true);window.addEventListener('resize',positionFragmentMenu,{passive:true});window.visualViewport?.addEventListener('resize',positionFragmentMenu,{passive:true});
$('fragmentPanel').addEventListener('toggle',()=>renderScore());['fragmentStart','fragmentEnd','fragmentScope'].forEach(id=>$(id).addEventListener('change',()=>renderScore()));
function copyFragment(){try{fragment=M.copyBars(score,+$('fragmentStart').value,+$('fragmentEnd').value,$('fragmentScope').value==='all'?-1:part);setText('fragmentStatus','Скопировано тактов: '+fragment.bars+'. Можно вставить несколько раз.');$('pasteFragment').disabled=false;$('pasteAfter').value=+$('fragmentEnd').value;status('Фрагмент скопирован.');}catch(e){status(e.message,'warn')}}
function pasteFragment(){if(!fragment)return;try{let at=+$('pasteAfter').value,out=M.pasteBars(score,fragment,at);checkpoint();score=out;mode='entry';sel=null;cursor=score.parts[part].events.length;changed('Фрагмент вставлен после такта '+at+'. Исходные ноты не заменены.');setText('fragmentStatus','Вставлено '+fragment.bars+' тактов; последующие такты сдвинуты.');$('pasteAfter').value=at+fragment.bars;}catch(e){status(e.message,'warn')}}
$('copyFragment').onclick=copyFragment;$('pasteFragment').onclick=pasteFragment;
function lyric(next){if(!chosen())return;let v=$('lyric').value;if(chosen().lyric!==v){checkpoint();chosen().lyric=v;remember()}let old=sel;if(next){let p=score.parts[old.part],i=old.index+next;while(i>=0&&i<p.events.length&&!p.events[i].p.length)i+=next;if(i>=0&&i<p.events.length)select(old.part,i)}render();if(next)try{$('lyric').focus({preventScroll:true})}catch(e){$('lyric').focus()}}
$('lyric').onchange=()=>lyric(0);$('lyric').onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();lyric(1)}};$('applyLyric').onmousedown=e=>e.preventDefault();$('applyLyric').onclick=()=>lyric(1);$('prevLyric').onmousedown=e=>e.preventDefault();$('prevLyric').onclick=()=>lyric(-1);
// A transient lyric-entry tool shares the existing event model and history.
// It never enters a pitch, replaces a rest, changes timing, or expands a sidebar.
let quickLyrics=false,quickTarget=null,quickPositionFrame=0;
function quickPitched(e){return !!e?.p?.length&&!e.placeholder}
function quickFocus(){let field=$('quickLyricInput');if(field.disabled)return;try{field.focus({preventScroll:true})}catch(_){field.focus()}}
function quickRefresh(){
 let btn=$('quickLyricBtn'),panel=$('quickLyricPanel'),field=$('quickLyricInput'),e=chosen(),note=quickLyrics&&quickPitched(e)?e:null;
 btn.classList.toggle('active',quickLyrics);btn.setAttribute('aria-pressed',String(quickLyrics));panel.hidden=!quickLyrics;
 if(!quickLyrics){quickTarget=null;return}
 if(note!==quickTarget){quickTarget=note;field.value=note?.lyric||'';}
 field.disabled=!note;$('quickLyricPrev').disabled=!note;$('quickLyricNext').disabled=!note;
 setText('quickLyricLabel',note?'Слог · такт '+barAt(timeAt(score.parts[sel.part],sel.index))+' · '+note.p.map(M.noteName).join(' + '):'Выберите звучащую ноту на нотном стане');
 if(note){const events=score.parts[sel.part].events;$('quickLyricPrev').disabled=!events.slice(0,sel.index).some(quickPitched);}
 queueQuickPosition();
}
function quickCommit(){
 if(!quickLyrics||!quickTarget||quickTarget!==chosen()||!quickPitched(quickTarget))return false;
 let v=$('quickLyricInput').value;if(quickTarget.lyric===v)return false;
 checkpoint();quickTarget.lyric=v;remember();return true;
}
function quickAdvance(delta){
 if(!quickPitched(chosen()))return;
 let saved=quickCommit(),old=sel,events=score.parts[old.part].events,i=old.index+delta;
 while(i>=0&&i<events.length&&!quickPitched(events[i]))i+=delta;
 if(i>=0&&i<events.length){mode='select';select(old.part,i);render();revealPianoStaff(true);positionQuickLyric();quickFocus();return}
 render();quickFocus();status(saved?'Слог сохранён. Других нот в этом направлении нет.':'Других нот в этом направлении нет.');
}
function quickEnd(returnFocus=false){
 if(!quickLyrics)return;
 quickLyrics=false;quickTarget=null;$('quickLyricPanel').hidden=true;$('quickLyricInput').value='';$('quickLyricBtn').classList.remove('active');$('quickLyricBtn').setAttribute('aria-pressed','false');
 const note=chosen();$('lyric').disabled=!quickPitched(note);$('applyLyric').disabled=$('prevLyric').disabled=$('lyric').disabled;
 if(returnFocus){try{$('quickLyricBtn').focus({preventScroll:true})}catch(_){$('quickLyricBtn').focus()}status('Ввод текста закрыт. Подтверждённые слоги сохранены.')}
}
function quickBegin(){
 if(recording){status('Сначала завершите запись.','warn');return}
 if(quickLyrics){quickEnd(true);renderControls();return}
 stop(false);releaseInputs();quickLyrics=true;mode='select';
 if(!quickPitched(chosen())){const events=score.parts[part].events;let i=events.findIndex((e,j)=>j>=cursor&&quickPitched(e));if(i<0)i=events.findIndex(quickPitched);if(i>=0)select(part,i);else sel=null}
 render();if(quickPitched(chosen()))revealPianoStaff(true);positionQuickLyric();quickFocus();status('Ввод текста. Выберите ноту, введите слог и нажмите Enter или «Слог →».');
}
function queueQuickPosition(){if(quickLyrics&&!quickPositionFrame)quickPositionFrame=requestAnimationFrame(()=>{quickPositionFrame=0;positionQuickLyric()})}
function positionQuickLyric(){
 if(!quickLyrics)return;const panel=$('quickLyricPanel'),visual=window.visualViewport,vw=visual?.width||document.documentElement.clientWidth,vh=visual?.height||innerHeight,vx=visual?.offsetLeft||0,vy=visual?.offsetTop||0,margin=8;
 panel.style.width=Math.max(150,Math.min(290,vw-2*margin))+'px';
 const dock=document.querySelector('.bottom-tools')?.getBoundingClientRect(),strip=document.querySelector('.duo')?.getBoundingClientRect(),navBottom=navVisibleBottom(),stripBottom=strip&&strip.bottom>vy&&strip.top<vy+vh?Math.min(strip.bottom,vy+vh*.60):vy,top=Math.max(vy+margin,navBottom+margin,stripBottom+margin),bottom=Math.min(vy+vh-margin,dock&&dock.top>top+100?dock.top-margin:vy+vh-margin),h=panel.offsetHeight,w=panel.offsetWidth;
 let x=vx+vw-w-margin,y=top;
 if(sel){let mark=rendered.flatMap(s=>s.marks).find(m=>m.part===sel.part&&m.index===sel.index&&!m.fill&&!m.placeholder&&m.seg.first);if(mark&&mark.svg.isConnected){try{let point=mark.svg.createSVGPoint(),zone=rendered.find(s=>s.svg===mark.svg)?.zones.find(z=>z.part===mark.part&&z.bar===mark.bar);point.x=mark.x;point.y=Math.max(mark.bottom,zone?.bottom||mark.bottom);let matrix=mark.svg.getScreenCTM(),upper=mark.svg.createSVGPoint();upper.x=mark.x;upper.y=Math.min(mark.top,zone?.top||mark.top);upper=upper.matrixTransform(matrix);point=point.matrixTransform(matrix);if(point.x>=vx&&point.x<=vx+vw&&point.y>=top-20&&point.y<=bottom){x=point.x-w/2;y=point.y+5;if(y+h>bottom)y=upper.y-h-5>=top?upper.y-h-5:top;}}catch(_){}}}
 panel.style.left=Math.max(vx+margin,Math.min(vx+vw-w-margin,x))+'px';panel.style.top=Math.max(vy+margin,Math.min(Math.max(vy+margin,bottom-h),y))+'px';
}
$('quickLyricBtn').onclick=quickBegin;$('quickLyricClose').onclick=()=>{quickEnd(true);renderControls()};
$('quickLyricPrev').onmousedown=$('quickLyricNext').onmousedown=e=>e.preventDefault();$('quickLyricPrev').onclick=()=>quickAdvance(-1);$('quickLyricNext').onclick=()=>quickAdvance(1);
$('quickLyricInput').addEventListener('keydown',e=>{if(e.isComposing)return;if(e.key==='Enter'){e.preventDefault();e.stopPropagation();quickAdvance(1)}else if(e.key==='Escape'){e.preventDefault();e.stopPropagation();quickEnd(true);renderControls()}});
window.addEventListener('scroll',queueQuickPosition,{passive:true,capture:true});window.addEventListener('resize',queueQuickPosition,{passive:true});window.visualViewport?.addEventListener('resize',queueQuickPosition,{passive:true});window.visualViewport?.addEventListener('scroll',queueQuickPosition,{passive:true});
// Choosing an ordinary note-editing action explicitly exits the text tool,
// rather than accidentally editing a pitch while composing a syllable.
document.addEventListener('click',e=>{if(!quickLyrics)return;let external=e.target.closest?.('#saveBtn,#downloadProject,#exportBtn,#printBtn');if(external){if(quickCommit())render();return}let b=e.target.closest?.('#workspace button');if(!b)return;if(b.matches('#entryMode,#selectMode,#resumeEntry,#deleteNote,#selectedDown,#selectedUp,#rest,#dot,#slur,#tie,#nextBar,#entryNextBar,#addPart,#deletePart,#recordBtn,#chordBtn,[data-dur],[data-acc],[data-art],#selection button')){quickEnd();renderControls()}},true);

document.addEventListener('keydown',e=>{if(e.key==='Escape'){if(quickLyrics){e.preventDefault();quickEnd(true);renderControls();return}if($('fragmentPanel').open){e.preventDefault();closeFragmentMenu(true);return}close();if(recording)finishRecord();else stop();return}if(e.defaultPrevented||e.isComposing||e.altKey||document.querySelector('.guideVeil:not([hidden])'))return;let tag=e.target.tagName;if((e.target.dataset?.m&&(e.key===' '||e.key==='Enter'))||['INPUT','SELECT','TEXTAREA'].includes(tag)||e.target.isContentEditable||!$('modal').hidden)return;if(e.ctrlKey||e.metaKey){if(e.key.toLowerCase()==='z'){e.preventDefault();(e.shiftKey?$('redoBtn'):$('undoBtn')).click()}else if(e.key.toLowerCase()==='y'){e.preventDefault();$('redoBtn').click()}else if(e.key.toLowerCase()==='s'){e.preventDefault();saveProject()}else if(e.key.toLowerCase()==='c'&&$('fragmentPanel').open){e.preventDefault();copyFragment()}else if(e.key.toLowerCase()==='v'&&fragment){e.preventDefault();pasteFragment()}return}if($('fragmentPanel').open||quickLyrics)return
 const k=(e.key||'').toUpperCase(),letter=pianoKey(e)
 if(letter){
  const id=keyId(e,letter)
  e.preventDefault()
  if(e.repeat||physicalKeys.has(id))return
  const step=oct*7+M.LETTERS.indexOf(letter)
  const pitch=M.pitch(step,acc==='auto'?M.keyAlter(score.key,step):+acc)
  const midi=recording?M.naturalMidi(step):M.midi(pitch)
  physicalKeys.set(id,midi);highlighted(midi,true)
  if(recording)pressPiano(midi)
  else{enterPitch(pitch);revealPianoStaff()}
  return
 }
 if(recording||!k)return
 if(e.repeat)return;if('123456'.includes(k)){e.preventDefault();setDur([32,16,8,4,2,1][+k-1])}else if(k===' '){e.preventDefault();insert([])}else if(k==='ARROWLEFT'){e.preventDefault();nav(-1)}else if(k==='ARROWRIGHT'){e.preventDefault();nav(1)}else if(k==='ARROWUP'){e.preventDefault();movePitch(1,e.shiftKey)}else if(k==='ARROWDOWN'){e.preventDefault();movePitch(-1,e.shiftKey)}else if(k==='DELETE'||k==='BACKSPACE'){e.preventDefault();removeNote()}});


const gamePadQuery=window.matchMedia('(orientation: landscape) and (max-height: 550px) and (max-width: 1000px)');
function setPad(on,renderNow=true){if(on===document.body.classList.contains('gamepad-mode'))return;if(on)quickEnd();let snap=renderNow?captureViewport():null;document.body.classList.toggle('gamepad-mode',on);syncScoreNavTop();$('padToggle').setAttribute('aria-pressed',on);if(renderNow)renderScore(snap)}
$('padToggle').onclick=()=>{padDismissed=!document.body.classList.contains('gamepad-mode')?false:true;setPad(!document.body.classList.contains('gamepad-mode'))};$('leavePad').onclick=()=>{padDismissed=true;setPad(false)};
function autoPad(){lastAutoLayoutKey=layoutFingerprint();if(gamePadQuery.matches&&!padDismissed)setPad(true,false);else if(!gamePadQuery.matches){padDismissed=false;setPad(false,false)}}
// Mobile Safari reports visual-height-only resize when its address bar changes
// during a swipe. Reflow score only on a real layout-width/orientation change.
function layoutFingerprint(){let w=document.documentElement.clientWidth||window.innerWidth;let physical=typeof window.orientation==='number'?(Math.abs(window.orientation)%180===90?'L':'P'):(screen.orientation?.type||'');return w+':'+physical}
function applyLayoutResize(){if(printLayout||layoutFingerprint()===lastLayoutKey&&layoutFingerprint()===lastAutoLayoutKey)return;if(motionActive()){renderTimer=setTimeout(applyLayoutResize,180);return}let snap=captureViewport();autoPad();renderScore(snap)}
function queueLayoutResize(){if(printLayout||layoutFingerprint()===lastLayoutKey&&layoutFingerprint()===lastAutoLayoutKey)return;clearTimeout(renderTimer);renderTimer=setTimeout(applyLayoutResize,80)}
// The gamepad media query also changes on browser-chrome height transitions;
// width/orientation, not that threshold alone, authorizes automatic reflow.
if(gamePadQuery.addEventListener)gamePadQuery.addEventListener('change',queueLayoutResize);else gamePadQuery.addListener(queueLayoutResize);
durationDefs.forEach(([d,label])=>{let b=button('',()=>setDur(d),'sym duration-symbol');b.appendChild(musicIcon(d,false));b.dataset.padDur=d;b.setAttribute('aria-label',label+' нота');$('padDurations').appendChild(b)});
$('padUp').onclick=()=>{if(inEdit()){movePitch(1,false);return}padPitch=M.clip(padPitch+1,0,62);padUpdate();preview([M.pitch(padPitch,acc==='auto'?M.keyAlter(score.key,padPitch):+acc)])};$('padDown').onclick=()=>{if(inEdit()){movePitch(-1,false);return}padPitch=M.clip(padPitch-1,0,62);padUpdate();preview([M.pitch(padPitch,acc==='auto'?M.keyAlter(score.key,padPitch):+acc)])};$('padSharp').onclick=()=>{acc=acc==='1'?'auto':'1';padUpdate()};$('padFlat').onclick=()=>{acc=acc==='-1'?'auto':'-1';padUpdate()};$('padNatural').onclick=()=>{acc=acc==='0'?'auto':'0';padUpdate()};$('padConfirm').onclick=()=>{if(inEdit()||score.parts[part].events[cursor]&&!score.parts[part].events[cursor].placeholder){mode='entry';sel=null;cursor=score.parts[part].events.length}rest=false;enterPitch(M.pitch(padPitch,acc==='auto'?M.keyAlter(score.key,padPitch):+acc))};$('padRest').onclick=()=>insert([]);$('padDot').onclick=()=>{if(dur!==1){dotted=!dotted;renderControls()}};$('padDelete').onclick=removeNote;$('padNextBar').onclick=nextBar;
$('padMinus').onclick=()=>$('minusZoom').click();$('padPlus').onclick=()=>$('plusZoom').click();$('padPrev').onclick=()=>nav(-1);$('padNext').onclick=()=>nav(1);
scoreGuideBridge.setPad=on=>setPad(on);scoreGuideBridge.autoPad=()=>{autoPad();renderScore()};scoreGuideBridge.empty=()=>!score.speech?.length&&score.parts.every(p=>p.events.every(e=>e.placeholder));
window.addEventListener('resize',queueLayoutResize,{passive:true});if(window.innerWidth<=650)zoom=1;autoPad();renderPiano();syncDockHeight();syncScoreNavTop();render();
})();

;(()=>{
 const row=document.querySelector('.palette')
 document.querySelector('.toolbar').append(document.querySelector('.scorezoom'))
 row.querySelectorAll('button[title]').forEach(b=>{if(!b.hasAttribute('aria-label'))b.setAttribute('aria-label',b.title)})
 const dyn=document.getElementById('dynamic')
 dyn.setAttribute('aria-label','Динамика')
 dyn.title='Динамика'
 for(const [id,cls,name,label] of [['keys','fold','Пиано','Скрыть или показать пианино'],['wide','wide','Лист','Скрыть или показать боковые панели']]){
  const b=document.createElement('button'),key='velar.score.ribbon.'+id
  b.id=id;b.textContent=name;b.title=label;b.setAttribute('aria-label',label)
  row.querySelector('.fragment-caption').append(b)
  function apply(on){
   document.body.classList.toggle(cls,on)
   b.setAttribute('aria-pressed',String(cls==='fold'?!on:on))
   window.dispatchEvent(new Event('resize'))
  }
  let initial=cls==='fold'&&innerWidth>980
  try{const stored=localStorage.getItem(key);if(stored!==null)initial=stored==='1'}catch{}
  apply(initial)
  b.onclick=()=>{const on=!document.body.classList.contains(cls);apply(on);try{localStorage.setItem(key,on?'1':'0')}catch{}}
 }
 for(const strip of document.querySelectorAll('.palette,.topactions,.toolbar,.projectbar')){
  strip.addEventListener('wheel',e=>{
   if(e.ctrlKey||e.shiftKey||e.deltaX||e.target.closest('select,input'))return
   const x=strip.scrollLeft
   strip.scrollLeft+=e.deltaY*(e.deltaMode?24:1)
   if(strip.scrollLeft!==x)e.preventDefault()
  },{passive:false})
 }
})()

;(()=>{
 const q=s=>document.querySelector(s), id=s=>document.getElementById(s)
 const top=q('.toolbar'),row=q('.palette'),nav=id('scoreNav'),home=nav.parentNode
 const stack=document.createElement('div')
 stack.className='duo no-print'
 top.before(stack);stack.append(top,row)
 const group=id('selectedTools')
 id('deleteNote').removeAttribute('hidden')
 id('resumeEntry').before(id('deleteNote'))
 top.querySelector('.edit-group').append(group)
 const test=id('testSound')
 test.textContent='🔈';test.setAttribute('aria-label','Проверка звука')
 id('stop').textContent='■ Стоп'
 const voice=document.createElement('select')
 voice.id='voiceTone';voice.title='Тембр ввода и воспроизведения';voice.setAttribute('aria-label','Тембр')
 const key='velar.score.ribbon.tone'
 for(const [k,v] of Object.entries({piano:'Фортепиано',flute:'Флейта',strings:'Струнные'}))voice.add(new Option(v,k))
 try{voice.value=localStorage.getItem(key)||'piano'}catch{}
 if(!voice.value)voice.value='piano'
 voice.onchange=()=>{try{localStorage.setItem(key,voice.value)}catch{}}
 top.append(voice,q('.scorezoom'),id('wide'),id('keys'))
 row.append(q('.fragment-caption'))
 function place(){
  if(document.body.classList.contains('gamepad-mode')){
   if(nav.parentNode!==home)home.prepend(nav)
  }else if(nav.parentNode!==row)row.insertBefore(nav,q('.fragment-caption'))
 }
 place();new MutationObserver(place).observe(document.body,{attributes:true,attributeFilter:['class']})
 const foot=document.createElement('div'),status=id('status'),sound=id('audioStatus')
 foot.className='messages no-print';foot.tabIndex=0
 foot.setAttribute('aria-label','Сообщения редактора и звука')
 document.body.append(foot);foot.append(status.parentNode,sound)
 for(const el of [status,sound]){
  el.setAttribute('aria-live','polite')
  new MutationObserver(()=>{
   el.title=el.textContent
   const urgent=el===status?el.parentNode.matches('.error,.warn'):!el.classList.contains('ready')
   if(urgent)foot.scrollLeft=el===status?0:el.offsetLeft
  }).observe(el,{childList:true,subtree:true,characterData:true})
 }
})()
document.getElementById('leavePad').addEventListener('click',()=>{
 requestAnimationFrame(()=>requestAnimationFrame(()=>{
  const y=document.getElementById('paper').getBoundingClientRect().top
  const bottom=document.querySelector('.duo').getBoundingClientRect().bottom
  if(y>=0&&y<bottom)window.scrollBy(0,y-bottom-5)
 }))
})


;(()=>{
 const q=s=>document.querySelector(s),btn=q('#helpBtn'),manual=btn.onclick
 const steps=[
 ['#newBtn','Новый проект','«Новый» открывает выбор состава. Пока просто смотрите. После обучения сохраните свою работу и пробуйте в отдельном пустом проекте.'],
 ['#title','Название','Введите название произведения. Оно появится над нотами и на распечатке.'],
 ['#author','Автор','Укажите автора музыки или оставьте это поле пустым.'],
 ['#clef','Партия и ключ','В «Партиях» выберите голос или инструмент. Плюс добавит партию. У каждой партии свой ключ. На телефоне этот блок под листом.'],
 ['#key','Тональность','Выберите тональность. При её смене проверьте, нужно ли переносить высоту нот.'],
 ['#meter','Размер','В 4/4 в такт помещаются четыре четверти. В 3/4 — три. Выберите размер до ввода нот.'],
 ['#tempo','Темп','Укажите скорость в ударах в минуту. Чем больше число, тем быстрее звучит музыка.'],
 ['#durations','Длительность','В режиме «Ввод» выберите знак ноты во второй ленте. Точка увеличит длительность наполовину. Обе ленты прокручиваются вбок.'],
 ['#score','Нота на стане','Нажмите в свободном месте на линии или между линиями. Высота зависит от места нажатия. На телефоне ведите пальцем для прокрутки листа.'],
 ['#keys','Пианино и клавиатура','«Пиано» показывает клавиши. В режиме ввода нажмите клавишу на экране или букву C, D, E, F, G, A, B по латинским обозначениям, в том числе при русской раскладке.'],
 ['#rest','Паузы и пропуски','Включите «Паузы» и нажмите длительность — пауза запишется сразу. Чтобы заполнить пропуск, нажмите «Выбор», серый знак, затем нужную длительность. Красные −1/4, −3/4 показывают незаполненные доли: если нот нет, вставьте паузу соответствующей длительности. Эти отметки не печатаются.'],
 ['#accidentals','Знаки и динамика','Выберите диез, бемоль или бекар. «Авто» учитывает тональность. Правее находятся артикуляция и громкость от pp до ff.'],
 ['#selectMode','Выбор и правка','Нажмите «Выбор», затем ноту. Стрелки меняют высоту, ⌫ удаляет, ↶ отменяет. «Новая нота» возвращает к вводу. Если длинная нота выходит за такт, она продлится лигой в следующий. При уже занятых долях редактор спросит, сдвинуть ли следующие ноты.'],
 ['#barlineBtn','Такты и репризы','«Такт +1» переводит к следующему такту. Кнопка с тактовой чертой открывает выбор черты и знаков повтора.'],
 ['#fragmentMenuBtn','Копирование тактов','В конце второй ленты задайте первый и последний такты. Скопируйте их и укажите, после какого такта вставить фрагмент.'],
 ['#speechBtn','Речь без нот','Выберите «Речь» рядом с A. Поместите текст в начале, перед тактом или в конце. Нажмите блок на листе для правки. Речь входит в JSON, PDF и печать и не звучит.'],
 ['#quickLyricBtn','Текст песни','Кнопка A открывает компактный ввод текста под нотами, даже в режиме «Лист». Выберите ноту, впишите слог и нажмите Enter или «Слог →» для перехода к следующей ноте.'],
 ['#minusZoom','Масштаб нотного листа','− и + изменяют только размер нотного листа, а панели остаются на месте. 100% — исходный масштаб.'],
 ['#viewMenuBtn','Номера тактов','Цифры над нотными строками — номера тактов. В меню «Вид» можно снять галочку «Номера тактов». Включите подсказки через «?», чтобы узнать значение нотных обозначений.'],
 ['#padToggle','Режим геймпада','В геймпаде ноты вводятся крупными кнопками по краям листа. Нажмите «Открыть геймпад», чтобы увидеть настоящий режим.'],
 ['#padDurations','Геймпад: длительность','Слева выберите длительность, точку или паузу. При обычной работе кнопка «След. такт» переходит к следующему такту.','pad'],
 ['#padPitch','Геймпад: высота','Справа стрелки меняют высоту, знаки ♯, ♮ и ♭ меняют альтерацию. Нота ещё не записана, пока вы не нажали «Ввести».','pad'],
 ['#padConfirm','Геймпад: ввод','Нажмите «Ввести» для записи ноты, затем выберите следующую. При пустой партитуре можно завершить обучение и попробовать самостоятельно; существующие ноты обучение не изменяет.','pad'],
 ['#leavePad','Геймпад: возврат','Кнопка «Редактор» в верхней полосе возвращает в обычный редактор. Далее обучение продолжится здесь.','pad'],
 ['#play','Прослушивание','Нажмите «Слушать», затем «Стоп». Если тихо, проверьте громкость устройства и кнопку проверки звука рядом со «Стоп».'],
 ['#voiceTone','Тембр и метроном','Выберите фортепиано, флейту или струнные. Метроном отмечает доли. Кнопка со звуком «Ввод» управляет прослушиванием при вводе.'],
 ['#saveBtn','Сохранение JSON','«Сохранить» → «Скачать JSON». Сохраните файл на устройстве и вернитесь к нему через «Открыть». Обучение ничего не сохраняет в партитуре.'],
 ['#exportBtn','Экспорт','В меню «Экспорт» скачайте MIDI для звучания, MusicXML для нот, DOCX для текста песни или PDF. Для PDF выберите партитуру/партию и книжную/альбомную ориентацию A4, затем «Подготовить PDF» и «Скачать PDF». Сохраните также исходный JSON.'],
 ['#printBtn','Печать','Откройте печать, проверьте страницы A4 и выберите принтер. Для скачивания PDF без окна печати используйте «Экспорт». Вернуться к обучению можно через «?».']
 ]
 const prefix='velar.score.guide.',read=name=>{const key=prefix+name;try{return localStorage.getItem(key)}catch{}},save=(name,v)=>{const key=prefix+name;try{localStorage.setItem(key,v)}catch{}}
 let wasPad=false,initialWidth,initialHeight,hints=read('hints')==='1',active=false,index=-1,origin,view,frame,timer,tipTarget
 const make=(tag,cls,text)=>{const el=document.createElement(tag);el.className=cls;if(text)el.textContent=text;return el}
 const veil=make('div','guideVeil no-print'),spot=make('div','guideSpot'),card=make('section','guideCard'),tip=make('div','guideTip no-print')
 tip.id='scoreTip';tip.setAttribute('role','tooltip');tip.hidden=veil.hidden=true
 card.setAttribute('role','dialog');card.setAttribute('aria-modal','true');card.setAttribute('aria-labelledby','guideTitle');card.setAttribute('aria-describedby','guideText')
 veil.append(spot,card);document.body.append(veil,tip)
 const pad=make('button','guidePad','?');pad.setAttribute('aria-label','Справка');q('.gamepad-head').append(pad)
 function hintIndicator(){
  document.body.dataset.scoreHints=hints?'1':'0'
  for(const el of document.querySelectorAll('#score [data-score-hint],#zoomLabel')){if(hints){el.setAttribute('tabindex','0');if(el.dataset.scoreHint)el.setAttribute('aria-label',el.dataset.scoreHint)}else{el.removeAttribute('tabindex');if(el.dataset.scoreHint)el.removeAttribute('aria-label')}}
  if(!hints)hideTip()
  for(const el of [btn,pad]){
   el.classList.toggle('guideHintsOn',hints)
   el.setAttribute('aria-label','Открыть меню справки. Подсказки '+(hints?'включены':'выключены'))
   el.setAttribute('aria-haspopup','dialog')
  }
 }
 hintIndicator()
 function hideTip(){clearTimeout(timer);tip.hidden=true;if(tipTarget&&tipTarget.getAttribute('aria-describedby')===tip.id)tipTarget.removeAttribute('aria-describedby');tipTarget=null}
 const tips={speechBtn:'Речитатив или речь без нот. Выберите место и введите текст.',newBtn:'Выбрать состав нового проекта',openBtn:'Открыть JSON, MIDI или MusicXML',saveBtn:'Скачать проект JSON',exportBtn:'Скачать MIDI, MusicXML, текст DOCX или PDF',printBtn:'Напечатать ноты. Для скачивания PDF используйте Экспорт',entryMode:'Вводить новые ноты',selectMode:'Выбрать ноту для правки',rest:'Паузы. Затем нажмите длительность для вставки',play:'Прослушать партитуру',stop:'Остановить воспроизведение',lyric:'Слог для выбранной ноты',helpBtn:'Обучение, подсказки и справка',voiceTone:'Тембр ввода и воспроизведения',meter:'Размер такта',key:'Тональность произведения',tempo:'Удары в минуту',title:'Название произведения',author:'Автор музыки',clef:'Ключ текущей партии',applyLyric:'Применить слог и перейти дальше',resumeEntry:'Продолжить ввод',focusToggle:'Изменить число видимых тактов',minusZoom:'Масштаб нотного листа: уменьшить лист. Панель управления останется на месте.',plusZoom:'Масштаб нотного листа: увеличить лист. Панель управления останется на месте.',padMinus:'Масштаб нотного листа: уменьшить лист.',padPlus:'Масштаб нотного листа: увеличить лист.',viewMenuBtn:'Вид нотного листа: показать или скрыть номера тактов.',showBarNumbers:'Показывать номера тактов в редакторе. Печать не меняется.'}
 // The transparent score hit areas continue to receive clicks and drags as before.
 // Read the underlying glyph without changing pointer-events or forwarding clicks.
 function underlyingGlyph(e){
  const direct=e.target.closest?.('[data-score-hint]');if(direct)return direct
  const loc=e.touches?.[0]||e;if(!Number.isFinite(loc.clientX)||!Number.isFinite(loc.clientY))return null
  const svg=e.target.closest?.('#score svg');if(!svg)return null
  for(const node of document.elementsFromPoint?.(loc.clientX,loc.clientY)||[]){let g=node.closest?.('[data-score-hint]');if(g&&svg.contains(g))return g}
  // Some SVG paths (especially ties) have pointer-events:none. Test only nearby rendered glyph bounds.
  const candidates=[];for(let g of svg.querySelectorAll('[data-score-hint]')){const r=g.getBoundingClientRect();if(!r.width&&!r.height)continue;const path=g.tagName.toLowerCase()==='path',pad=path?3:1.5;if(loc.clientX>=r.left-pad&&loc.clientX<=r.right+pad&&loc.clientY>=r.top-pad&&loc.clientY<=r.bottom+pad)candidates.push([g,(r.width+2*pad)*(r.height+2*pad)])}
  candidates.sort((a,b)=>a[1]-b[1]);return candidates[0]?.[0]||null
 }
 let touchHintTime=-Infinity;
 function hint(e){
  // Compatibility mouseover events (including the old mouse pointer position)
  // must not replace the tooltip a moment after a genuine touch.
  if(e.type==='touchstart')touchHintTime=performance.now();
  else if((e.type==='mouseover'||e.type==='mousemove')&&performance.now()-touchHintTime<900)return;
  let el=e.target.closest?.('button,select,input,#zoomLabel')
  if(!el&&hints)el=underlyingGlyph(e)
  if(!el||active||(!el.closest('#workspace,header,#viewMenu'))||el.closest('.piano')){if(e.type==='mousemove'&&tipTarget?.closest('#score')&&!document.activeElement?.matches('[data-score-hint]:focus'))hideTip();return}
  const msg=el.id==='zoomLabel'?'Масштаб нотного листа: '+el.textContent+'. Изменяется только лист, панель остаётся на месте.':el.dataset.scoreHint||tips[el.id]||el.title||el.dataset.guideTitle
  if(!msg)return
  if(el.title){el.dataset.guideTitle=el.title;el.removeAttribute('title')}
  if(!hints){hideTip();return}
  if(tipTarget===el&&!tip.hidden&&tip.textContent===msg&&e.type==='mousemove')return
  hideTip();tipTarget=el;tip.textContent=msg;tip.hidden=false
  if(!el.hasAttribute('aria-describedby'))el.setAttribute('aria-describedby',tip.id)
  const r=el.getBoundingClientRect()
  tip.style.left=Math.max(6,Math.min(innerWidth-tip.offsetWidth-6,r.left))+'px'
  tip.style.top=Math.max(6,Math.min(innerHeight-tip.offsetHeight-6,r.top>tip.offsetHeight+10?r.top-tip.offsetHeight-6:r.bottom+5))+'px'
  timer=setTimeout(hideTip,4200)
 }
 for(const type of ['mouseover','focusin','touchstart'])document.addEventListener(type,hint,{passive:true})
 document.addEventListener('mousemove',e=>{if(hints&&(e.target.closest?.('#score')||tipTarget?.closest('#score')))hint(e)},{passive:true})
 document.addEventListener('focusout',hideTip,true)
 document.addEventListener('mouseout',e=>{if(tipTarget&&tipTarget.contains(e.target)&&!tipTarget.contains(e.relatedTarget)&&tipTarget!==document.activeElement)hideTip()},true)
 document.addEventListener('scroll',()=>{
  if(!tipTarget)return
  const r=tipTarget.getBoundingClientRect()
  if(tipTarget!==document.activeElement||r.bottom<0||r.top>innerHeight||r.right<0||r.left>innerWidth)hideTip()
  else hint({target:tipTarget})
 },true)
 function close(keepPad=false){
  if(!active)return
  active=false;cancelAnimationFrame(frame);veil.hidden=true;save('seen','1')
  if(keepPad!==true){
   if(initialWidth===innerWidth&&initialHeight===innerHeight)scoreGuideBridge.setPad(wasPad);
   else scoreGuideBridge.autoPad();
   if(origin&&origin.isConnected&&origin!==document.body)try{origin.focus({preventScroll:true})}catch{}
   for(const [el,x,y] of view){el.scrollLeft=x;el.scrollTop=y}
  }
  wasPad=false
 }
 function open(i,back){
  hideTip()
  if(!active){
   origin=back||document.activeElement
   view=[document.scrollingElement,...document.querySelectorAll('body *')].filter(el=>el&&(el.scrollWidth>el.clientWidth||el.scrollHeight>el.clientHeight)).map(el=>[el,el.scrollLeft,el.scrollTop])
   active=true;veil.hidden=false;wasPad=document.body.classList.contains('gamepad-mode');initialWidth=innerWidth;initialHeight=innerHeight
  }
  if(i>=0)scoreGuideBridge.setPad(steps[i]?.[3]==='pad');
  index=i;draw()
 }
 function draw(){
  card.textContent='';spot.hidden=true
  const welcome=index===-1,menu=index===-2,step=steps[index]
  const heading=make('h2','',step?step[1]:menu?'Помощь':'Знакомство со Score'),text=make('p','',step?step[2]:menu?'Выберите, как познакомиться с редактором.':steps.length+' коротких шагов по редактору. Ноты останутся без изменений. Можно пропустить и вернуться через «?».')
  heading.setAttribute('aria-live','polite');heading.id='guideTitle';text.id='guideText'
  const actions=make('div','guideActions')
  card.append(make('strong','guideCount',step?'Шаг '+(index+1)+' из '+steps.length:'VELAR DREAM SCORE'),heading,text,actions)
  function action(id,name,fn,primary=false){
   const b=make('button',primary?'guideMain':'',name);b.type='button';b.id=id;b.onclick=fn;actions.append(b);return b
  }
  let focus
  if(step){
   if(index>0)action('guideBack','Назад',()=>open(index-1))
   if(index<steps.length-1)action('guideSkip','Пропустить',close)
   if(step[0]==='#padConfirm'&&scoreGuideBridge.empty())action('guidePractice','Попробовать в пустой партитуре',()=>close(true));
   focus=action('guideNext',index===steps.length-1?'Закончить':step[0]==='#padToggle'?'Открыть геймпад':step[0]==='#leavePad'?'Вернуться в редактор':'Далее',()=>index===steps.length-1?close():open(index+1),true)
  }else{
   focus=action('guideStart','Пройти обучение',()=>open(0),true)
   if(menu){
    const toggle=action('guideHints','',()=>{hints=!hints;save('hints',hints?'1':'0');sync()})
    function sync(){hintIndicator();toggle.textContent='Подсказки · '+(hints?'Вкл.':'Выкл.');toggle.setAttribute('aria-checked',String(hints))}
    toggle.setAttribute('role','switch');sync()
    action('guideManual','Справка',()=>{close();manual()})
   }
   action('guideDownloadManual','Скачать инструкцию PDF',()=>{
    const link=document.createElement('a');link.href='manual.pdf?v=20270102-speech1';link.download='Velar-Dream-Score-Guide-RU.pdf';document.body.append(link);link.click();link.remove()
   })
   action('guideSkip',welcome?'Пропустить':'Закрыть',close)
  }
  card.scrollTop=0;position();focus.focus({preventScroll:true})
 }
 function position(){
  if(!active)return
  const w=innerWidth,h=innerHeight,step=steps[index]
  let rect=null
  if(step){
   let el=q(step[0]),extra=''
   if(!el||!el.getClientRects().length){el=q('#wide');extra=' Нажмите «Лист», чтобы вернуть боковые панели.'}
   q('#guideText').textContent=step[2]+extra
   if(step[0]==='#score')el=q('#score .hit')||el
   try{el.scrollIntoView({block:'center',inline:'center',behavior:'instant'})}catch{el.scrollIntoView(false)}
   let r=el.getBoundingClientRect()
   if(step[3]!=='pad'&&!el.closest('.duo,.topbar,.projectbar,.gamepad-head')){
    const upper=Math.max(0,q('.duo').getBoundingClientRect().bottom),low=Math.min(h-24,q('.bottom-tools').getBoundingClientRect().top)
    if(r.top<upper||r.bottom>low)window.scrollBy(0,r.top+Math.min(40,r.height/2)-(upper+low)/2)
    r=el.getBoundingClientRect()
   }
   const x=Math.max(4,r.left),y=Math.max(4,r.top),right=Math.min(w-4,r.right),bottom=Math.min(h-4,r.bottom)
   if(right>x&&bottom>y){
    rect={x,y,right,bottom};spot.hidden=false
    Object.assign(spot.style,{left:x-3+'px',top:y-3+'px',width:right-x+6+'px',height:bottom-y+6+'px'})
   }
  }
  veil.classList.toggle('guideSolid',!rect)
  let x=(w-card.offsetWidth)/2,y
  card.style.maxHeight=h-16+'px'
  if(rect){
   const above=rect.y-18,below=h-rect.bottom-18
   if(Math.max(above,below)<190&&Math.max(rect.x,w-rect.right)>card.offsetWidth+20){
    x=rect.x>w/2?rect.x-card.offsetWidth-12:rect.right+12;y=(h-card.offsetHeight)/2
   }else{
    card.style.maxHeight=Math.max(96,Math.max(above,below))+'px'
    y=below>=above?rect.bottom+10:rect.y-card.offsetHeight-10
    x=Math.max(8,Math.min(w-card.offsetWidth-8,(rect.x+rect.right-card.offsetWidth)/2))
   }
  }else y=(h-card.offsetHeight)/2
  card.style.left=x+'px';card.style.top=Math.max(6,y)+'px'
 }
 btn.onclick=pad.onclick=e=>open(-2,e.currentTarget)
 veil.onclick=e=>{if(e.target===veil)close()}
 veil.addEventListener('wheel',e=>{if(!card.contains(e.target))e.preventDefault()},{passive:false})
 veil.addEventListener('touchmove',e=>{if(!card.contains(e.target))e.preventDefault()},{passive:false})
 window.addEventListener('keydown',e=>{
  if(!active){if(e.key==='Escape'&&!tip.hidden){hideTip();e.stopPropagation()}return}
  e.stopPropagation()
  if(e.key==='Escape'){e.preventDefault();close()}
  if(e.key==='Tab'){
   const buttons=Array.from(card.querySelectorAll('button')),i=buttons.indexOf(document.activeElement)
   e.preventDefault();buttons[(i+(e.shiftKey?-1:1)+buttons.length)%buttons.length].focus()
  }
  if(!['Tab','Enter',' ','Escape'].includes(e.key)&&!e.metaKey&&!e.ctrlKey)e.preventDefault()
 },true)
 window.addEventListener('resize',()=>{hideTip();cancelAnimationFrame(frame);frame=requestAnimationFrame(position)})
 function welcome(){
  if(read('seen')==='1'||active)return
  if(q('#modal:not([hidden])'))return
  open(-1)
 }
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',welcome);else welcome()
})()
