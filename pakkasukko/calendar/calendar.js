(function(){
'use strict';
var tr=window.PakkCalendarLocale.t,d=document, canvas=d.getElementById('calendar'), g=canvas.getContext('2d'), W=700,H=993;
var img=[null,null,null,null,null], transforms=[{z:1,x:0,y:0},{z:1,x:0,y:0},{z:1,x:0,y:0},{z:1,x:0,y:0},{z:1,x:0,y:0}], serial=[0,0,0,0,0], active=[true,false,false,false,false], santa=new Image(), santaReady=false;
var months=['ЯНВАРЬ','ФЕВРАЛЬ','МАРТ','АПРЕЛЬ','МАЙ','ИЮНЬ','ИЮЛЬ','АВГУСТ','СЕНТЯБРЬ','ОКТЯБРЬ','НОЯБРЬ','ДЕКАБРЬ'];
var week=['Пн','Вт','Ср','Чт','Пт','Сб','Вс'];
var palettes={winter:{top:'#0b3859',bottom:'#1a8b99',accent:'#f2ce88',body:'#f3f9f8'},humor:{top:'#802c48',bottom:'#e87956',accent:'#ffcf73',body:'#fff8eb'},mixed:{top:'#382b68',bottom:'#21888a',accent:'#cce89e',body:'#eef7f7'}};
function id(n){return d.getElementById(n);}
function automaticYear(now){return now.getFullYear()+(now.getMonth()>=10?1:0);}
function parseYear(raw){var value=String(raw).trim();return /^[1-9][0-9]{0,3}$/.test(value)?Number(value):null;}
function calendarDate(year,month,day){var date=new Date(0);date.setUTCFullYear(year,month,day);return date;}
var calendarYear=automaticYear(new Date());
function updateCalendarYear(){
 var auto=id('year-mode').value==='auto',input=id('year-input');
 var year=auto?automaticYear(new Date()):calendarYear;
 if(year!==calendarYear){calendarYear=year;clearExport();}
 input.disabled=auto;id('year-input-row').hidden=auto;
 if(auto||!input.value)input.value=String(calendarYear);
 d.title=tr('Новогодний фотокалендарь {n}',calendarYear);
 id('year-heading').textContent=tr('Ваш календарь на {n} год',calendarYear);
 id('year-footer').textContent=tr('С Новым {n} годом! · Winter Quest',calendarYear);
 canvas.setAttribute('aria-label',tr('Персональный календарь {n}',calendarYear));
 id('saved-image').alt=tr('Готовый календарь {n} — удерживайте изображение для сохранения',calendarYear);
 id('year-hint').textContent=auto?tr('Автоматически выбран {n} год. В ноябре и декабре предлагается следующий год.',calendarYear):tr('Выбран {n} год. Даты и дни недели пересчитываются автоматически.',calendarYear);
 return calendarYear;
}
function clearExport(){
 var a=id('open-image');a.removeAttribute('href');a.removeAttribute('download');
 id('saved-image').removeAttribute('src');id('export-result').hidden=true;exportStatus('');
}
function readManualYear(revertInvalid){
 if(id('year-mode').value!=='manual')return;
 var input=id('year-input'),year=parseYear(input.value);
 if(year===null){
  if(revertInvalid){input.value=String(calendarYear);id('year-hint').textContent=tr('Введите целый год от 1 до 9999. Оставлен {n} год.',calendarYear);}
  return;
 }
 if(year!==calendarYear){calendarYear=year;clearExport();}
 render();
}
function circle(x,y,r,c){g.fillStyle=c;g.beginPath();g.arc(x,y,r,0,Math.PI*2);g.fill();}
function path(pts,c){g.fillStyle=c;g.beginPath();g.moveTo(pts[0][0],pts[0][1]);for(var i=1;i<pts.length;i++)g.lineTo(pts[i][0],pts[i][1]);g.closePath();g.fill();}
function round(x,y,w,h,r,c){g.fillStyle=c;g.beginPath();g.moveTo(x+r,y);g.arcTo(x+w,y,x+w,y+h,r);g.arcTo(x+w,y+h,x,y+h,r);g.arcTo(x,y+h,x,y,r);g.arcTo(x,y,x+w,y,r);g.closePath();g.fill();}
function text(t,x,y,size,color,weight){g.font=(weight||'normal')+' '+size+'px Arial, sans-serif';g.textAlign='center';g.textBaseline='middle';g.fillStyle=color;g.fillText(t,x,y);}
function crop(photo,cx,cy,r,t){g.save();g.beginPath();g.arc(cx,cy,r,0,Math.PI*2);g.clip();if(photo){var iw=photo.naturalWidth||photo.width,ih=photo.naturalHeight||photo.height;var scale=Math.max(r*2/iw,r*2/ih)*t.z,ww=iw*scale,hh=ih*scale;var ox=(ww-r*2)*t.x/200,oy=(hh-r*2)*t.y/200;g.drawImage(photo,cx-ww/2+ox,cy-hh/2+oy,ww,hh);}else{circle(cx,cy,r,'#f8d3ad');circle(cx-r*.27,cy-r*.1,r*.07,'#23475a');circle(cx+r*.27,cy-r*.1,r*.07,'#23475a');g.strokeStyle='#b35e63';g.lineWidth=2;g.beginPath();g.arc(cx,cy+r*.1,r*.25,0,Math.PI);g.stroke();}g.restore();}
function character(x,y,kind,photo,t){g.save();g.translate(x,y);
var c=kind==='snowgirl'?'#65c5dc':kind==='snowman'?'#fff':kind==='reindeer'?'#9b643d':'#3c9b73', edge=kind==='snowgirl'?'#dceff5':'#eec76e';
if(kind==='snowman'){circle(0,79,49,c);circle(0,35,38,c);for(var k=0;k<3;k++)circle(0,40+k*18,3,'#26465a');round(-32,14,64,10,5,'#c0445b');}
else{path([[-27,6],[-46,94],[46,94],[27,6]],c);round(-44,94,88,10,5,edge);path([[-27,15],[-52,51],[-39,63],[-13,26]],c);path([[27,15],[52,51],[39,63],[13,26]],c);round(-31,102,25,15,4,'#203c48');round(6,102,25,15,4,'#203c48');round(-24,48,48,8,2,edge);}
if(kind==='reindeer'){g.strokeStyle='#6b442d';g.lineWidth=7;g.lineCap='round';[-1,1].forEach(function(sign){g.beginPath();g.moveTo(sign*24,-22);g.lineTo(sign*39,-61);g.lineTo(sign*48,-70);g.moveTo(sign*34,-48);g.lineTo(sign*20,-62);g.stroke();});circle(-31,-22,13,'#c38958');circle(31,-22,13,'#c38958');}
circle(0,-12,39,edge);crop(photo,0,-12,34,t);
if(kind==='elf'){path([[-38,-37],[4,-88],[38,-37]],'#b83e51');round(-39,-43,78,12,5,'#f3d87c');circle(4,-88,7,'#fff5b9');}
if(kind==='snowgirl'){path([[-37,-38],[-18,-71],[0,-84],[18,-71],[37,-38]],'#76c3dd');round(-38,-43,76,12,5,'#f4fcff');for(var i=-2;i<=2;i++)circle(i*10,-53,2,'#fff');}
if(kind==='snowman'){round(-38,-47,76,10,3,'#243b4b');round(-23,-80,46,38,5,'#243b4b');round(-23,-53,46,6,2,'#c0445b');}
if(kind==='reindeer'){circle(0,20,7,'#db3d4d');}
g.restore();}
function render(){
var year=updateCalendarYear();
var pal=palettes[id('theme').value]||palettes.winter;g.setTransform(canvas.width/W,0,0,canvas.height/H,0,0);g.fillStyle=pal.body;g.fillRect(0,0,W,H);
var grad=g.createLinearGradient(0,0,W,340);grad.addColorStop(0,pal.top);grad.addColorStop(1,pal.bottom);g.fillStyle=grad;g.fillRect(0,0,W,344);
for(var i=0;i<62;i++){var xx=(i*127+13)%W, yy=(i*67+11)%340;circle(xx,yy,1+(i%3)*.65,'rgba(255,255,255,.55)');}
text(tr('С НОВЫМ ГОДОМ!'),350,31,16,pal.accent,'bold');text(String(year),350,83,60,'#fff','bold');
var caption=id('caption').value.trim();text(caption||tr('Ваш волшебный год'),350,126,17,'#e7f8f6','bold');
var people=[];for(var k=0;k<5;k++)if(active[k])people.push(k);
var scx=people.length===5?308:people.length===4?350:people.length===3?126:166;
if(santaReady){g.save();g.beginPath();g.arc(scx,230,83,0,Math.PI*2);g.clip();var sw=santa.naturalWidth,sh=santa.naturalHeight,sq=Math.min(sw,sh)*.58;g.drawImage(santa,(sw-sq)/2,0,sq,sq,scx-83,147,166,166);g.restore();g.strokeStyle=pal.accent;g.lineWidth=3;g.beginPath();g.arc(scx,230,85,0,Math.PI*2);g.stroke();}
else{circle(scx,230,83,'#f4dfb6');text(tr('Дед Мороз'),scx,230,16,pal.top,'bold');}
var positions=[[476],[370,538],[300,462,618],[83,202,498,617],[58,164,451,551,651]][people.length-1];
for(var k=0;k<people.length;k++){var n=people[k];if(people.length===5){g.save();g.translate(positions[k],230);g.scale(.9,.9);character(0,0,id(characterId(n)).value,img[n],transforms[n]);g.restore();}else{character(positions[k],230,id(characterId(n)).value,img[n],transforms[n]);}}
var margin=20,gap=10,cw=(W-margin*2-gap*2)/3,ch=148;
for(var m=0;m<12;m++){var x=margin+(m%3)*(cw+gap), y=356+Math.floor(m/3)*(ch+8);round(x,y,cw,ch,10,'#fff');text(tr(months[m]),x+cw/2,y+15,13,pal.top,'bold');var step=cw/7;
for(var j=0;j<7;j++)text(tr(week[j]),x+(j+.5)*step,y+33,10.5,j>=5?'#b65255':'#557579','bold');
var first=(calendarDate(year,m,1).getUTCDay()+6)%7,days=calendarDate(year,m+1,0).getUTCDate();
for(var day=1;day<=days;day++){var pos=first+day-1,col=pos%7,row=Math.floor(pos/7);text(String(day),x+(col+.5)*step,y+49+row*16,12,col>=5?'#bf5162':'#163b4b','normal');}}
text(tr('Пусть каждый день приносит радость  •  Winter Quest'),350,980,11,pal.top,'bold');renderCrop();
}
function selected(){var n=+id('edit').value||0;return active[n]?n:0;}
function characterId(n){return n?'character'+(n+1):'character';}
function syncSlots(){var count=0;for(var n=0;n<5;n++){if(active[n])count++;id('edit').options[n].disabled=!active[n];if(n)id('slot'+(n+1)).hidden=!active[n];}if(!active[+id('edit').value||0])id('edit').value='0';id('hero-count').textContent=tr('{n} из 5 персонажей',count);id('add-hero').disabled=count===5;updateControls();}
var cropCanvas=id('crop-preview'),cropG=cropCanvas.getContext('2d');
function renderCrop(){var original=g,s=selected();g=cropG;try{g.setTransform(2,0,0,2,0,0);var pal=palettes[id('theme').value]||palettes.winter;g.fillStyle=pal.top;g.fillRect(0,0,150,150);g.save();g.translate(75,70);g.scale(1.45,1.45);character(0,0,id(characterId(s)).value,img[s],transforms[s]);g.restore();}finally{g=original;}}
function showCrop(){id('crop-editor').scrollIntoView();}
function updateControls(){var s=selected(),t=transforms[s];id('zoom').value=t.z;id('panx').value=t.x;id('pany').value=t.y;}
function status(s){id('status').textContent=s;id('crop-status').textContent=s;}
function fileChange(input,n){var file=input.files&&input.files[0];if(!file)return;if(file.size>15*1024*1024){status(tr('Файл слишком большой. Выберите фото до 15 МБ.'));input.value='';return;}if(file.type&&!/^image\//i.test(file.type)){status(tr('Выберите изображение JPG или PNG.'));input.value='';return;}var ticket=++serial[n], reader=new FileReader();reader.onerror=function(){status(tr('Не удалось прочитать фото. Попробуйте JPG или PNG.'));};reader.onload=function(){var picture=new Image();picture.onerror=function(){status(tr('Фото не открылось. Выберите JPG или PNG.'));};picture.onload=function(){if(ticket!==serial[n])return;var w=picture.naturalWidth,h=picture.naturalHeight;if(!w||!h||w*h>40000000){status(tr('Слишком большое разрешение. Выберите фото меньшего размера.'));return;}var sc=Math.min(1,1200/Math.max(w,h)),small=d.createElement('canvas');small.width=Math.max(1,Math.round(w*sc));small.height=Math.max(1,Math.round(h*sc));try{small.getContext('2d').drawImage(picture,0,0,small.width,small.height);img[n]=small;transforms[n]={z:1,x:0,y:0};id('edit').value=String(n);updateControls();status(tr('Фото добавлено. Настройте масштаб и положение.'));render();showCrop();}catch(e){status(tr('Не удалось открыть фото. Попробуйте другое.'));}};picture.src=reader.result;};reader.readAsDataURL(file);input.value='';}
[['selfie',0],['upload',0],['selfie2',1],['upload2',1],['selfie3',2],['upload3',2],['selfie4',3],['upload4',3],['selfie5',4],['upload5',4]].forEach(function(p){id(p[0]).addEventListener('change',function(){fileChange(this,p[1]);});});
id('add-hero').addEventListener('click',function(){for(var n=1;n<5;n++)if(!active[n]){active[n]=true;id('edit').value=String(n);syncSlots();render();break;}});
[1,2,3,4].forEach(function(n){id('remove-slot'+(n+1)).addEventListener('click',function(){active[n]=false;serial[n]++;img[n]=null;transforms[n]={z:1,x:0,y:0};syncSlots();render();});});
id('edit').addEventListener('change',function(){updateControls();render();});
id('year-mode').addEventListener('change',function(){id('year-input').value=String(calendarYear);render();});
id('year-input').addEventListener('change',function(){readManualYear(true);});
id('year-input').addEventListener('input',function(){if(/^[1-9][0-9]{3}$/.test(this.value))readManualYear(false);});
function syncSystemYear(){if(id('year-mode').value==='auto'&&automaticYear(new Date())!==calendarYear)render();}
window.addEventListener('focus',syncSystemYear);d.addEventListener('visibilitychange',syncSystemYear);
['zoom','panx','pany'].forEach(function(name){id(name).addEventListener('input',function(){var t=transforms[selected()];t[name==='zoom'?'z':name==='panx'?'x':'y']=+this.value;render();});});
var drag=null;
function dragStart(e){var s=selected();if(!img[s])return;var pt=e.touches?e.touches[0]:e;drag={x:pt.clientX,y:pt.clientY,s:s,tx:transforms[s].x,ty:transforms[s].y};if(e.cancelable)e.preventDefault();}
function dragMove(e){if(!drag||!active[drag.s]||!img[drag.s])return;if(e.cancelable)e.preventDefault();var pt=e.touches?e.touches[0]:e,t=transforms[drag.s],photo=img[drag.s],rect=cropCanvas.getBoundingClientRect(),iw=photo.width,ih=photo.height,diam=rect.width*68*1.45/150,sc=Math.max(diam/iw,diam/ih)*t.z;
t.x=Math.max(-100,Math.min(100,drag.tx+200*(pt.clientX-drag.x)/Math.max(1,iw*sc-diam)));
t.y=Math.max(-100,Math.min(100,drag.ty+200*(pt.clientY-drag.y)/Math.max(1,ih*sc-diam)));
updateControls();render();}
function dragEnd(){drag=null;}
cropCanvas.addEventListener('mousedown',dragStart);d.addEventListener('mousemove',dragMove);d.addEventListener('mouseup',dragEnd);
cropCanvas.addEventListener('touchstart',dragStart,{passive:false});cropCanvas.addEventListener('touchmove',dragMove,{passive:false});cropCanvas.addEventListener('touchend',dragEnd);cropCanvas.addEventListener('touchcancel',dragEnd);
['character','character2','character3','character4','character5','theme','caption'].forEach(function(name){id(name).addEventListener(name==='caption'?'input':'change',render);});
id('reset').addEventListener('click',function(){transforms[selected()]={z:1,x:0,y:0};updateControls();render();});
id('remove').addEventListener('click',function(){var n=selected();serial[n]++;img[n]=null;transforms[n]={z:1,x:0,y:0};updateControls();render();status(tr('Фото удалено из календаря.'));});
function prepareExport(){if(id('year-mode').value==='manual')readManualYear(true);render();}
function exportStatus(msg){id('export-status').textContent=msg;}
id('save').addEventListener('click',function(){try{prepareExport();var data=canvas.toDataURL('image/png');if(!data||data==='data:,')throw new Error('Empty image');var a=id('open-image'),saved=id('saved-image');a.href=data;a.download='winter-quest-'+calendarYear+'.png';saved.src=data;id('export-result').hidden=false;var iOS=/iPad|iPhone|iPod/.test(navigator.userAgent)||(/Mac/.test(navigator.platform||'')&&navigator.maxTouchPoints>1);if(iOS||!('download' in a)){exportStatus(tr('Календарь готов. Удерживайте картинку ниже, чтобы сохранить её.'));id('export-result').scrollIntoView();}else{a.click();exportStatus(tr('Календарь готов. Если загрузка не началась, нажмите ссылку ниже.'));}}catch(e){exportStatus(tr('Не удалось сохранить PNG. Попробуйте «Распечатать / PDF».'));}});
id('print').addEventListener('click',function(){prepareExport();window.print();});
santa.onload=function(){santaReady=true;render();};santa.onerror=function(){status(tr('Фото Деда Мороза не загрузилось. Проверьте подключение и обновите страницу.'));};window.PakkCalendarLocale.init(function(){clearExport();syncSlots();status('');render();});santa.src='ded-moroz.jpg';syncSlots();render();
}());
