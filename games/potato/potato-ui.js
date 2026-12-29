(function(){
'use strict';var E=window.PotatoGame,SFX=window.PotatoSound,doc=document,el=function(id){return doc.getElementById(id)},c=el('cave'),ctx=c.getContext('2d'),T=48,MUSIC=window.PotatoMusic.create(el('backgroundMusic'));
var langs=['ru','fi','en'],i=0,n=0,s=E.make(0),timer=null,gravity=null,repeat=null,held=null,total=0,best=0,unlocked=0,soundOn=get('vd-potato-sound')!=='off',musicOn=get('vd-potato-music')!=='off',musicVolume=storedVolume('vd-potato-music-volume',30),effectsVolume=storedVolume('vd-potato-effects-volume',85);
var charge=null,centerHeld=false,blastFx=null,blastFrame=null;
var resultNewBest=false;
var cloud=null,cloudLoading=true,cloudRev=0,cloudQueue=[],cloudBusy=false,cloudFingerprint='',cloudAttempt='',cloudDisabled=false,cloudTimer=null;
function cloudNote(message){
  var e=el('cloudSaveStatus');
  if(!e){e=doc.createElement('p');e.id='cloudSaveStatus';e.setAttribute('role','status');e.className='cloud-save-note';el('detail').parentNode.appendChild(e)}
  e.textContent=message;
}
function cloudFail(){cloudDisabled=true;if(s.state==='playing')pause();el('action').disabled=true;el('restart').disabled=true;cloudNote(i===0?'Облачное сохранение остановлено: другая сессия или нет связи. Перезагрузите игру, чтобы продолжить сохранённую партию.':i===1?'Pilvitallennus pysähtyi. Lataa peli uudelleen.':'Cloud saving stopped. Reload to continue your saved game.')}
function cloudSave(force){
 if(!cloud||cloudDisabled||cloudLoading)return;
 var snapshot={level:n,total:total,best:best,state:JSON.parse(JSON.stringify(s))};snapshot.state.events=[];
 var fp=JSON.stringify(snapshot)+'|'+cloudAttempt;if(fp===cloudFingerprint)return;cloudFingerprint=fp;
 if(!force&&cloudBusy){cloudQueue=cloudQueue.filter(x=>x.force);cloudQueue.push({data:snapshot,attempt:cloudAttempt,force:false});return}
 cloudQueue.push({data:snapshot,attempt:cloudAttempt,force:!!force});cloudFlush();
}
async function cloudFlush(){
 if(cloudBusy||cloudDisabled||!cloudQueue.length)return;cloudBusy=true;var next=cloudQueue.shift();
 try{var j=await VDAccount.api('potato-save',{accountId:cloud.id,rev:cloudRev,attempt:next.attempt,data:next.data},true);cloudRev=j.rev}
 catch(e){cloudQueue=[];cloudFail()}
 finally{cloudBusy=false;if(cloudQueue.length&&!cloudDisabled)cloudFlush()}
}
async function cloudInit(){
 try{
  var profile=window.VDAccount&&await VDAccount.ready;if(!profile)return;
  var result=await VDAccount.api('potato');cloud=profile;best=0;
  if(result.profile.id!==profile.id){cloudFail();return}
  cloudAttempt=VDAccount.token();var saved=result.potato;
  if(saved&&saved.data){var d=saved.data;cloudRev=saved.rev;n=d.level;total=d.total;best=d.best;s=d.state;s.events=[];if(s.state==='playing')s.state='paused';cloudAttempt=d.attempt||VDAccount.token()}
  cloudTimer=setInterval(function(){if(s.state==='playing')cloudSave(false)},3000);
  cloudNote(i===0?'☁ Сохраняется в аккаунте '+profile.nick:i===1?'☁ Tallennetaan tilille '+profile.nick:'☁ Saved to '+profile.nick);
 }catch(e){if(window.VDAccount&&VDAccount.profile){cloudDisabled=true;cloudNote(i===0?'Не удалось загрузить сохранение. Перезагрузите страницу.':'Could not load cloud save. Reload the page.')}}
 finally{cloudLoading=false;el('action').disabled=cloudDisabled;el('restart').disabled=cloudDisabled;render()}
}

var words={
blastLabel:['Суперсила: удерживать 3 секунды','Supervoima: pidä 3 sekuntia','Superpower: hold 3 seconds'],
blastAim:['Выбери соседний камень стрелкой.','Valitse viereinen kivi nuolella.','Choose an adjacent rock with an arrow.'],
blastReady:['Удерживай 🥔 3 сек. · −100 очков','Pidä 🥔 3 s · −100 pistettä','Hold 🥔 3 sec · −100 points'],
blastCharge:['Удерживай картошку…','Pidä peruna painettuna…','Keep holding…'],
blastDone:['💥 Путь открыт! −100 очков','💥 Reitti auki! −100 pistettä','💥 Path cleared! −100 points'],
title:['Крот и картошка','Myyrä ja perunat','Mole & Potatoes'],back:['Все игры','Kaikki pelit','All games'],solo:['ОДИНОЧНАЯ ИГРА','YKSI PELAAJA','SOLO GAME'],rules:['Правила','Ohjeet','Rules'],edition:['ПОДЗЕМНОЕ ПРИКЛЮЧЕНИЕ','MAANALAINEN SEIKKAILU','UNDERGROUND ADVENTURE'],bestlabel:['РЕКОРД','ENNÄTYS','BEST'],levellabel:['УРОВЕНЬ','TASO','LEVEL'],collectlabel:['УРОЖАЙ','SATO','HARVEST'],timelabel:['ВРЕМЯ','AIKA','TIME'],scorelabel:['ОЧКИ','PISTEET','SCORE'],settings:['⚙ Настройки','⚙ Asetukset','⚙ Settings'],settingsTitle:['Настройки','Asetukset','Settings'],settingsClose:['Закрыть','Sulje','Close'],pause:['Пауза','Tauko','Pause'],restart:['Заново','Uudelleen','Restart'],hint:['Стрелки / WASD · удерживайте кнопку для движения.','Nuolet / WASD · pidä painiketta pohjassa.','Arrows / WASD · hold a button to move.'],l1:['Собирайте урожай','Kerää perunat','Gather the harvest'],l2:['Остерегайтесь камней','Varo kiviä','Watch for rocks'],l3:['Откройте выход','Avaa uloskäynti','Unlock the exit'],l4:['Алмаз — 300 очков','Timantti — 300 pistettä','Diamond — 300 points'],gemNotice:['💎 Алмаз!','💎 Timantti!','💎 Diamond!'],doubleNotice:['💎💎 Двойной алмаз!','💎💎 Kaksi timanttia!','💎💎 Double diamond!'],how:['Как играть','Pelaaminen','How to play'],helptext:['Крот роет землю. Соберите весь урожай (картошку и алмазы), чтобы открыть светящийся выход. Картошка и алмазы падают, если убрать опору. В любой момент можно выбрать соседний камень стрелкой и удерживать картошку в центре 3 секунды (или зажать картошку и выбрать стрелку): камень исчезнет, а вы потеряете 100 очков. Если падающий камень ударит картошку, она превратится в алмаз. При падении картошки между двумя камнями картошка и нижний камень становятся двумя алмазами; бонусный алмаз даёт очки, но не меняет необходимый урожай. Верхний камень всё ещё опасен: картошка даёт 100, алмаз — 300 очков. Камни падают, если убрать землю или картошку под ними, и катятся с других камней. Неподвижный камень над кротом безопасен: крот его удерживает. Но если уйти вниз, падающий камень может догнать крота. Уворачивайтесь влево или вправо! Камень, картошка и алмаз скатываются с круглой опоры, только когда свободны обе соседние клетки. Пока крот стоит на уровне нижнего предмета сбоку, он блокирует скатывание в свою сторону. Когда он спускается ниже, предмет может скатиться за ним. Плита и земля остаются прочной опорой. Толкайте один неподвижный камень вбок, если за ним свободно. Двигайтесь стрелками, WASD, кнопками или свайпом по полю. Пауза останавливает время; при выходе из вкладки игра автоматически ставится на паузу.','Myyrä kaivaa maata. Kerää kaikki perunat ja timantit avataksesi uloskäynnin. Ne putoavat ilman tukea. Voit milloin tahansa valita viereisen kiven nuolella ja pitää perunaa 3 sekuntia (tai pitää ensin perunaa ja valita nuolen): kivi poistuu, 100 pistettä vähennetään. Putoava kivi muuttaa perunan timantiksi. Kun peruna putoaa kahden kiven välissä, peruna ja alempi kivi muuttuvat timanteiksi; bonustimantti antaa pisteitä eikä muuta satotavoitetta. Ylempi kivi on vaarallinen: peruna antaa 100, timantti 300 pistettä. Kivet putoavat, kun maa tai peruna niiden alta katoaa. Myyrä voi kannatella liikkumatonta kiveä. Jos myyrä siirtyy alaspäin, putoava kivi voi osua; väistä sivulle! Kivet, perunat ja timantit vierivät pyöreältä tuelta vain, jos sivu ja vinottainen alaruutu ovat vapaita. Myyrä estää vierimisen samalla korkeudella kuin alempi esine; siirtyessään alemmas myyrä voi joutua putoavan kiven alle. Laatta ja maa ovat kiinteitä tukia. Voit työntää paikallaan olevaa kiveä sivulle, jos takana on tilaa. Käytä nuolia, WASD-näppäimiä, painikkeita tai pyyhkäise. Tauko pysäyttää ajan; välilehden piilottaminen pysäyttää pelin.','Dig through the soil and collect every potato or diamond to unlock the exit. Crops fall when unsupported. At any time, choose an adjacent rock with an arrow and hold the center potato for 3 seconds (or hold the potato first and select an arrow). The rock disappears and you lose 100 points. A falling rock striking a potato turns it into a diamond. When a potato falls sandwiched between two rocks, the potato and lower rock become diamonds; the bonus diamond adds points without changing the harvest target. The upper rock remains dangerous: potato 100, diamond 300 points. Rocks fall when soil or a potato beneath them is removed. The mole can support a stationary rock overhead. If you move down, a falling rock can catch you. Dodge left or right! Rocks, potatoes and diamonds roll off round supports only when both the side and lower-diagonal cells are clear. A mole standing beside the lower object blocks the roll to that side; moving down can release it. Slabs and soil are stable supports. Push a single stationary rock sideways into clear space. Use arrows, WASD, touch buttons or swipe on the board. Pause stops the clock; switching tabs pauses automatically.'],
play:['Играть','Pelaa','Play'],resume:['Продолжить','Jatka','Resume'],next:['Следующий уровень','Seuraava taso','Next level'],again:['Попробовать снова','Yritä uudelleen','Try again'],paused:['Пауза','Tauko','Paused'],ready:['Соберите картошку и алмазы, чтобы открыть выход!','Kerää perunat ja timantit löytääksesi uloskäynnin!','Gather potatoes and diamonds to unlock the exit!'],won:['Урожай собран!','Sato kerätty!','Harvest complete!'],allwon:['Весь урожай собран!','Koko sato kerätty!','All harvests complete!'],lost:['Ой, камень!','Voi ei, kivi!','Oh no, a rock!'],overtime:['Время вышло','Aika loppui','Time is up'],open:['Выход открыт!','Uloskäynti auki!','Exit unlocked!'],retry:['Успеете в следующий раз.','Seuraavalla kerralla onnistut.','Give it another try.'],score:['Очки','Pisteet','Score'],fresh:['Начать сначала','Aloita alusta','Play again'],music:['Музыка','Musiikki','Music'],musicMute:['Музыка выкл.','Musiikki pois','Music off'],mixlabel:['Громкость','Äänenvoimakkuus','Volume'],musicvolume:['Музыка','Musiikki','Music'],effectsvolume:['Эффекты','Tehosteet','Effects'],testSound:['Проверить звук','Testaa ääni','Test sound'],sound:['Звук','Ääni','Sound'],mute:['Без звука','Äänetön','Muted'],danger:['Камень удерживается. Уходите вбок!','Myyrä kannattelee kiveä. Väistä sivulle!','You are supporting a rock. Step aside!'],up:['Вверх','Ylös','Up'],left:['Влево','Vasen','Left'],right:['Вправо','Oikea','Right'],down:['Вниз','Alas','Down']};
function get(k){try{return localStorage.getItem(k)}catch(e){return null}}
function storedVolume(k,def){var raw=get(k);if(raw===null)return def;var v=Number(raw);return isFinite(v)?Math.max(0,Math.min(100,v)):def}
function save(k,v){try{localStorage.setItem(k,v)}catch(e){}}
var lang=get('vd-games-lang')||(navigator.language||'en').slice(0,2);i=langs.indexOf(lang);if(i<0)i=2;
best=Math.max(0,parseInt(get('vd-potato-best'),10)||0);
function tr(k){return words[k][i]}
function updateLanguage(){doc.documentElement.lang=langs[i];doc.title=tr('title')+' · Velar Dream Games';['title','back','solo','rules','edition','bestlabel','levellabel','collectlabel','timelabel','scorelabel','pause','restart','settings','settingsTitle','testSound','mixlabel','musicvolume','effectsvolume','hint','l1','l2','l3','l4','how','helptext'].forEach(function(k){el(k).textContent=tr(k)});Array.prototype.forEach.call(doc.querySelectorAll('[data-lang]'),function(b){b.classList.toggle('on',b.dataset.lang===langs[i])});['up','left','right','down'].forEach(function(d){doc.querySelector('.'+d).setAttribute('aria-label',tr(d))});el('settingsClose').setAttribute('aria-label',tr('settingsClose'));el('blastCenter').setAttribute('aria-label',tr('blastLabel'));renderSound();render();if(window.PotatoFit)window.PotatoFit.fit()}
function renderSound(){el('sound').textContent=(soundOn?'🔊 ':'🔇 ')+tr(soundOn?'sound':'mute');el('sound').setAttribute('aria-pressed',String(soundOn));el('music').textContent=(musicOn?'♪ ':'♩ ')+tr(musicOn?'music':'musicMute');el('music').setAttribute('aria-pressed',String(musicOn))}
function poly(pts,color,stroke){ctx.beginPath();pts.forEach(function(p,j){if(j===0)ctx.moveTo(p[0],p[1]);else ctx.lineTo(p[0],p[1])});ctx.closePath();ctx.fillStyle=color;ctx.fill();if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=1.5;ctx.stroke()}}
function ellipse(x,y,rx,ry,col){ctx.beginPath();ctx.ellipse(x,y,rx,ry,0,0,Math.PI*2);ctx.fillStyle=col;ctx.fill()}
function tile(v,x,y,k){
ctx.save();ctx.translate(x*T,y*T);
ctx.fillStyle='#231d18';ctx.fillRect(0,0,T,T);ctx.fillStyle='#34291e';ctx.fillRect(1,1,T-2,T-2);
if(v==='#'){ctx.fillStyle='#59615b';ctx.fillRect(0,0,48,48);ctx.fillStyle='#414c48';ctx.fillRect(2,2,44,44);ctx.fillStyle='#65756b';ctx.fillRect(2,2,44,4);ctx.fillStyle='#2e3b36';ctx.fillRect(2,42,44,4);ctx.strokeStyle='#7d8571';ctx.beginPath();ctx.moveTo(1,25);ctx.lineTo(22,18);ctx.lineTo(46,27);ctx.stroke()}
if(v==='.'){ctx.fillStyle='#96633e';ctx.fillRect(0,0,48,48);ctx.fillStyle='#855333';ctx.fillRect(1,35,46,12);for(var z=0;z<8;z++){var a=(k*29+z*13)%43+2,b=(k*17+z*7)%41+2;ellipse(a,b,1.8+(z%3),1.3,z%2?'#b98753':'#70472c')}ctx.fillStyle='#a57548';ctx.fillRect(0,0,48,2)}
if(v==='R'){if(s.warn[k]){ctx.fillStyle='#73582f';ctx.fillRect(1,1,46,46)}poly([[5,15],[16,5],[34,6],[43,19],[38,37],[25,44],[9,38],[3,26]],'#687879','#252f32');poly([[5,15],[16,5],[34,6],[23,18],[9,24]],'#a1a99e');poly([[23,18],[34,6],[43,19],[38,37],[25,44],[25,30]],'#43565b');poly([[9,24],[23,18],[25,30],[25,44],[9,38],[3,26]],'#7b8b86');if(s.warn[k]){ctx.strokeStyle='#ffcb6e';ctx.lineWidth=3;ctx.strokeRect(2,2,44,44)}if(s.fall[k]){ctx.strokeStyle='#d5bc8e';ctx.beginPath();ctx.moveTo(8,3);ctx.lineTo(8,10);ctx.moveTo(35,0);ctx.lineTo(36,8);ctx.stroke()}}
if(v==='P'){ctx.save();ctx.translate(24,24);ctx.rotate(-.48);ellipse(0,2,17,12,'#60391b');ellipse(0,-1,17,12,'#e1aa51');ellipse(-5,-5,10,4,'#facf83');ellipse(-6,2,1.7,1.4,'#855128');ellipse(7,-3,1.7,1.4,'#855128');ellipse(5,6,1.4,1.5,'#855128');ctx.restore();poly([[24,11],[19,4],[27,8]],'#85a85e')}
if(v==='D'||v==='B'){poly([[8,18],[15,9],[33,9],[40,18],[24,41]],'#4aa5ce','#e4faff');poly([[8,18],[15,9],[20,18],[24,41]],'#6edcf1');poly([[20,18],[28,18],[24,41]],'#b8f5ff');poly([[28,18],[33,9],[40,18],[24,41]],'#2085b7');poly([[15,9],[33,9],[28,18],[20,18]],'#d7fcff');if(s.flashes[k]){ctx.strokeStyle='#ffdc7f';ctx.lineWidth=2;ctx.strokeRect(4,4,40,40);ellipse(38,7,3,3,'#fff6b8')}}
if(v==='E'){var open=s.collected===s.total;ctx.fillStyle=open?'#b5df82':'#795b3e';ctx.fillRect(8,6,32,38);ctx.fillStyle=open?'#405b31':'#302a25';ctx.fillRect(12,10,24,33);ctx.fillStyle=open?'#d8f6ac':'#937657';ctx.fillRect(18,14,12,25);if(!open){ctx.fillStyle='#bba15b';ctx.fillRect(17,21,14,10);ctx.strokeStyle='#bba15b';ctx.lineWidth=2;ctx.strokeRect(20,15,8,7)}}
ctx.restore();
}
function mole(){var x=s.player%E.W*T,y=Math.floor(s.player/E.W)*T;ctx.save();ctx.translate(x+24,y+24);ctx.scale(s.face,1);ellipse(0,16,19,4,'#171713');ellipse(-5,12,10,5,'#342b30');ellipse(4,4,15,15,'#59646b');ellipse(0,-6,16,14,'#738089');ellipse(-8,-15,6,6,'#465156');ellipse(-8,-15,3,3,'#d7a698');ellipse(9,-3,12,9,'#bfc4b0');ellipse(17,-4,4,3,'#2d282a');ellipse(8,-9,3,3,'#242329');ellipse(9,-10,1,1,'#fff5dc');ctx.fillStyle='#efb14d';ctx.fillRect(-10,6,22,5);poly([[-6,10],[-3,20],[5,11]],'#cf784c');ellipse(12,12,6,3,'#e0b0a1');ctx.restore()}
function showBlastTarget(){
 if(!E.validBlast(s,s.blastTarget))return;
 var k=s.blastTarget,x=(k%E.W)*T,y=Math.floor(k/E.W)*T;
 ctx.save();ctx.strokeStyle='#ffcb69';ctx.lineWidth=3.5;ctx.strokeRect(x+3,y+3,T-6,T-6);ctx.restore()
}
function drawBlast(){
 if(!blastFx)return;
 var t=Math.min(1,(Date.now()-blastFx.start)/580),k=blastFx.cell,x=(k%E.W+.5)*T,y=(Math.floor(k/E.W)+.5)*T;
 if(t>=1){blastFx=null;return}
 ctx.save();ctx.globalAlpha=(1-t)*.78;
 ctx.fillStyle='#ffae48';ctx.beginPath();ctx.arc(x,y,7+27*t,0,2*Math.PI);ctx.fill();
 ctx.globalAlpha=(1-t)*.95;ctx.strokeStyle='#fff0a1';ctx.lineWidth=3*(1-t)+.4;ctx.beginPath();ctx.arc(x,y,5+31*t,0,2*Math.PI);ctx.stroke();
 for(var j=0;j<12;j++){var a=j*Math.PI/6,dist=7+(28+j%3*3)*t,r=4-j%3;ctx.fillStyle=j%3===0?'#9ca8a3':j%3===1?'#e1a358':'#ffe6a1';ctx.fillRect(x+Math.cos(a)*dist-r,y+Math.sin(a)*dist-r+8*t*t,r*2,r*2)}
 ctx.globalAlpha=1-t;ctx.fillStyle='#ffdc8c';ctx.font='bold 15px sans-serif';ctx.textAlign='center';ctx.fillText('−100',x,y-8-18*t);ctx.restore()
}
function animateBlast(){if(blastFrame!==null)cancelAnimationFrame(blastFrame);function frame(){blastFrame=null;render();if(blastFx)blastFrame=requestAnimationFrame(frame)}blastFrame=requestAnimationFrame(frame)}
function renderBlast(){
 var selected=E.validBlast(s,s.blastTarget),trapped=E.trapped(s),center=el('blastCenter'),hint=el('blastHint');
 if(charge&&(!selected||charge.cell!==s.blastTarget))cancelCharge();
 var near=s.state==='playing'&&[1,-1,E.W,-E.W].some(function(d){return s.b[s.player+d]==='R'});if(!near&&centerHeld)cancelCharge();center.disabled=!near;center.classList.toggle('primed',selected);
 Array.prototype.forEach.call(doc.querySelectorAll('[data-dir]'),function(b){var d=b.dataset.dir.split(',').map(Number);b.classList.toggle('blast-selected',selected&&s.player+d[0]+d[1]*E.W===s.blastTarget)});
 var message=blastFx?tr('blastDone'):charge?tr('blastCharge'):selected?tr('blastReady'):(near&&(trapped||centerHeld))?tr('blastAim'):'';
 hint.hidden=!message||s.state!=='playing';if(hint.textContent!==message)hint.textContent=message;
}
function render(){
ctx.clearRect(0,0,c.width,c.height);s.b.forEach(function(v,k){tile(v,k%E.W,Math.floor(k/E.W),k)});mole();showBlastTarget();drawBlast();renderBlast();
el('level').textContent=(n+1)+' / '+E.levels.length;el('collect').textContent=s.collected+' / '+s.total;el('time').textContent=s.time;el('score').textContent=total+s.score;el('best').textContent=best;el('diamondCount').hidden=s.diamonds===0;el('diamondCount').textContent=' · 💎 '+s.diamonds;el('gemNotice').hidden=s.state!=='playing'||Object.keys(s.flashes).length===0;el('gemNotice').textContent=tr(Object.keys(s.flashes).length>1?'doubleNotice':'gemNotice');
var p=s.state;doc.body.classList.toggle('mole-fit-playing',p==='playing');el('danger').hidden=p!=='playing'||Object.keys(s.warn).length===0;el('danger').textContent=tr('danger');el('overlay').hidden=p==='playing';el('pause').disabled=p!=='playing'&&p!=='paused';el('pause').textContent=p==='paused'?tr('resume'):tr('pause');
if(window.VDResults){var resultHolder=el('vd-potato-results');if(resultHolder){var resultHTML=VDResults.potato({state:p,level:n+1,score:s.score,total:total+s.score,best:best,collected:s.collected,crops:s.total,finalLevel:n===E.levels.length-1,newRecord:resultNewBest&&!cloudDisabled},langs[i]);if(resultHolder._lastResult!==resultHTML){resultHolder.innerHTML=resultHTML;resultHolder._lastResult=resultHTML}resultHolder.hidden=!resultHTML}}
if(p==='playing')return;
var a=el('action'),msg=el('message'),detail=el('detail'),stamp=el('stamp');
if(p==='ready'){stamp.innerHTML='<img class="mascot-stamp" src="/potato-agent-192.png" alt="" width="68" height="68">';msg.textContent=E.levels[n].name[i];detail.textContent=tr('ready');a.textContent=tr('play')}
if(p==='paused'){stamp.textContent='Ⅱ';msg.textContent=tr('paused');detail.textContent=E.levels[n].name[i];a.textContent=tr('resume')}
if(p==='won'){stamp.textContent='🏆';msg.textContent=n===E.levels.length-1?tr('allwon'):tr('won');detail.textContent=tr('score')+': '+(total+s.score);a.textContent=n===E.levels.length-1?tr('fresh'):tr('next')}
if(p==='lost'){stamp.textContent='◈';msg.textContent=tr(s.reason==='time'?'overtime':'lost');detail.textContent=tr('retry');a.textContent=tr('again')}
}
function stopHeld(){if(repeat!==null)clearInterval(repeat);repeat=null;held=null;Array.prototype.forEach.call(doc.querySelectorAll('.dpad button'),function(b){b.classList.remove('active')})}
function stop(keepEffects){cancelCharge();if(timer!==null)clearInterval(timer);if(gravity!==null)clearInterval(gravity);timer=gravity=null;stopHeld();MUSIC.pause();if(!keepEffects&&SFX.stopAll)SFX.stopAll()}
function update(){var effects=s.events.splice(0);if(soundOn&&effects.length){if(SFX.playMany)SFX.playMany(effects);else effects.forEach(function(e){if(e==='dig'&&(effects.indexOf('potato')>=0||effects.indexOf('diamond')>=0||effects.indexOf('slide')>=0||effects.indexOf('win')>=0))return;SFX.play(e)})}if(s.state==='won'||s.state==='lost'){stop(true);if(total+s.score>best){resultNewBest=true;best=total+s.score;if(!cloud)save('vd-potato-best',best)}cloudSave(true)}render()}
function start(){if(cloudLoading||cloudDisabled||s.state==='playing')return;closeSettings();var fresh=s.state!=='paused';if(soundOn)SFX.unlock();stop();s.state='playing';MUSIC.start(n,fresh);timer=setInterval(function(){E.second(s);update()},1000);gravity=setInterval(function(){E.tick(s);update()},[250,230,210,190,170][n]);render()}
function pause(){if(s.state==='playing'){s.state='paused';stop();render();cloudSave(true)}else if(s.state==='paused')start()}
function reset(){if(cloudLoading||cloudDisabled)return;closeSettings();stop();blastFx=null;if(blastFrame!==null){cancelAnimationFrame(blastFrame);blastFrame=null}MUSIC.reset();resultNewBest=false;s=E.make(n);if(cloud)cloudAttempt=VDAccount.token();render();cloudSave(true)}
function action(){if(cloudLoading||cloudDisabled)return;if(s.state==='won'){total+=s.score;if(n===E.levels.length-1){total=0;n=0}else n++;reset();start()}else if(s.state==='lost'){reset();start()}else start()}
function go(dx,dy){if(s.state!=='playing')return;cancelCharge();E.move(s,dx,dy);update()}
function clearChargeTimer(){if(charge){clearTimeout(charge.timer);charge=null}el('blastCenter').classList.remove('charging')}
function cancelCharge(){centerHeld=false;clearChargeTimer()}
function beginCharge(){
 if(!centerHeld||!E.validBlast(s,s.blastTarget))return;
 if(charge&&charge.cell===s.blastTarget)return;clearChargeTimer();
 var cell=s.blastTarget,start=Date.now();charge={cell:cell,start:start,timer:null};el('blastCenter').classList.add('charging');
 function finish(){
  if(!centerHeld||!charge||charge.cell!==cell||!E.validBlast(s,cell)){cancelCharge();render();return}
  var left=3000-(Date.now()-start);if(left>0){charge.timer=setTimeout(finish,left);return}
  cancelCharge();if(E.blast(s)){blastFx={cell:cell,start:Date.now()};update();animateBlast()}else render();
 }
 charge.timer=setTimeout(finish,3000);render();
}
function startCharge(e){
 if(e&&e.cancelable)e.preventDefault();
 if(centerHeld||s.state!=='playing'||el('blastCenter').disabled)return;recoverAudio();
 centerHeld=true;
 var direction=held;stopHeld();
 if(!E.validBlast(s,s.blastTarget)&&direction){var d=direction.split(',').map(Number);E.aimBlast(s,d[0],d[1])}
 if(E.validBlast(s,s.blastTarget))beginCharge();else render();
}
function releaseCharge(e){if(e&&e.cancelable)e.preventDefault();cancelCharge();render()}
var blastButton=el('blastCenter');
blastButton.addEventListener('touchstart',startCharge,{passive:false});
blastButton.addEventListener('touchend',releaseCharge,{passive:false});
blastButton.addEventListener('touchcancel',releaseCharge);
blastButton.addEventListener('touchmove',function(e){if(!centerHeld||!e.touches||!e.touches.length)return;var t=e.touches[0],r=blastButton.getBoundingClientRect();if(t.clientX<r.left||t.clientX>r.right||t.clientY<r.top||t.clientY>r.bottom)releaseCharge(e)},{passive:false});
blastButton.addEventListener('contextmenu',function(e){e.preventDefault()});

blastButton.addEventListener('mousedown',startCharge);
blastButton.addEventListener('mouseup',releaseCharge);
blastButton.addEventListener('mouseleave',releaseCharge);
blastButton.addEventListener('keydown',function(e){if(e.key===' '||e.key==='Enter'){e.preventDefault();if(!e.repeat)startCharge(e)}});
blastButton.addEventListener('keyup',function(e){if(e.key===' '||e.key==='Enter')releaseCharge(e)});
blastButton.addEventListener('blur',releaseCharge);
window.addEventListener('mouseup',function(e){if(centerHeld&&e.target===blastButton)releaseCharge()});
window.addEventListener('orientationchange',function(){if(centerHeld)releaseCharge()});
function recoverAudio(){if(s.state!=='playing')return;if(soundOn&&SFX.recover)SFX.recover();if(musicOn&&MUSIC.recover)MUSIC.recover()}
function hold(dx,dy,b){stopHeld();if(s.state!=='playing')return;recoverAudio();
 if(centerHeld){if(E.aimBlast(s,dx,dy)){beginCharge()}else{clearChargeTimer();render()}return}
 held=dx+','+dy;if(b)b.classList.add('active');go(dx,dy);if(s.state==='playing')repeat=setInterval(function(){go(dx,dy)},120)}
MUSIC.setEnabled(musicOn);MUSIC.setVolume(musicVolume/100);SFX.setVolume(effectsVolume/100);el('musicVol').value=musicVolume;el('effectsVol').value=effectsVolume;
el('music').addEventListener('click',function(){musicOn=!musicOn;save('vd-potato-music',musicOn?'on':'off');MUSIC.setEnabled(musicOn);renderSound()});
el('musicVol').addEventListener('input',function(){musicVolume=Number(this.value);save('vd-potato-music-volume',musicVolume);MUSIC.setVolume(musicVolume/100)});
el('effectsVol').addEventListener('input',function(){effectsVolume=Number(this.value);save('vd-potato-effects-volume',effectsVolume);SFX.setVolume(effectsVolume/100)});
if(!soundOn)SFX.setEnabled(false);el('sound').addEventListener('click',function(){soundOn=!soundOn;save('vd-potato-sound',soundOn?'on':'off');SFX.setEnabled(soundOn);renderSound();if(soundOn)SFX.testSound()});
el('testSound').addEventListener('click',function(){if(!soundOn){soundOn=true;save('vd-potato-sound','on');SFX.setEnabled(true);renderSound()}SFX.testSound()});
function closeSettings(){el('settingsPanel').hidden=true;el('settings').setAttribute('aria-expanded','false')}
el('settings').addEventListener('click',function(){if(!el('settingsPanel').hidden){closeSettings();return}if(s.state==='playing')pause();el('settingsPanel').hidden=false;el('settings').setAttribute('aria-expanded','true');el('settingsClose').focus()});
el('settingsClose').addEventListener('click',function(){closeSettings();el('settings').focus()});
el('settingsPanel').addEventListener('click',function(e){if(e.target===this)closeSettings()});
el('action').addEventListener('click',action);el('pause').addEventListener('click',pause);el('restart').addEventListener('click',reset);el('rules').addEventListener('click',function(){var h=el('help');h.hidden=!h.hidden;el('rules').setAttribute('aria-expanded',!h.hidden);if(!h.hidden&&s.state==='playing')pause()});
Array.prototype.forEach.call(doc.querySelectorAll('[data-lang]'),function(b){b.addEventListener('click',function(){i=langs.indexOf(b.dataset.lang);save('vd-games-lang',langs[i]);updateLanguage()})});
Array.prototype.forEach.call(doc.querySelectorAll('[data-dir]'),function(b){var d=b.dataset.dir.split(',').map(Number);b.addEventListener('touchstart',function(e){e.preventDefault();hold(d[0],d[1],b)},{passive:false});b.addEventListener('touchend',function(e){e.preventDefault();stopHeld()},{passive:false});b.addEventListener('touchcancel',stopHeld);b.addEventListener('mousedown',function(e){e.preventDefault();hold(d[0],d[1],b)});b.addEventListener('mouseup',stopHeld);b.addEventListener('mouseleave',stopHeld);b.addEventListener('click',function(e){if(e.detail===0){recoverAudio();go(d[0],d[1])}})});
var keys={ArrowUp:[0,-1],w:[0,-1],ArrowDown:[0,1],s:[0,1],ArrowLeft:[-1,0],a:[-1,0],ArrowRight:[1,0],d:[1,0]};
doc.addEventListener('keydown',function(e){if(!el('settingsPanel').hidden){if(e.key==='Escape'){e.preventDefault();closeSettings();el('settings').focus()}return}var target=e.target;if(target&&(/^(INPUT|SELECT|TEXTAREA)$/.test(target.tagName)||target.isContentEditable)){stopHeld();return}var d=keys[e.key];if(d){if(s.state==='playing'){e.preventDefault();if(held!==d.join(','))hold(d[0],d[1],null)}}else if((e.key==='Escape'||e.key==='p')&&(s.state==='playing'||s.state==='paused'))pause()});
doc.addEventListener('keyup',function(e){if(keys[e.key])stopHeld()});window.addEventListener('mouseup',stopHeld);window.addEventListener('blur',function(){if(s.state==='playing')pause()});doc.addEventListener('visibilitychange',function(){if(doc.hidden&&s.state==='playing')pause()});
var touch=null;c.addEventListener('touchstart',function(e){if(s.state==='playing'){e.preventDefault();recoverAudio();touch=[e.touches[0].clientX,e.touches[0].clientY]}},{passive:false});c.addEventListener('touchmove',function(e){if(!touch)return;e.preventDefault();var a=e.touches[0].clientX-touch[0],b=e.touches[0].clientY-touch[1];if(Math.max(Math.abs(a),Math.abs(b))>=14){var d=Math.abs(a)>Math.abs(b)?[a>0?1:-1,0]:[0,b>0?1:-1];if(held!==d.join(','))hold(d[0],d[1],null);touch=[e.touches[0].clientX,e.touches[0].clientY]}},{passive:false});c.addEventListener('touchend',function(){touch=null;stopHeld()});c.addEventListener('touchcancel',function(){touch=null;stopHeld()});
updateLanguage();el('action').disabled=true;el('restart').disabled=true;cloudInit();window.addEventListener('pagehide',function(){if(s.state==='playing')pause();cloudSave(true)});
})();
