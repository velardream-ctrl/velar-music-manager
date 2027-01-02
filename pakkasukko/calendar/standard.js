(function(){
'use strict';
var tr=window.PakkCalendarLocale.t,d=document, canvas=d.getElementById('calendar'), g=canvas.getContext('2d'), W=700,H=993;
function id(n){return d.getElementById(n);}
function automaticYear(now){return now.getFullYear()+(now.getMonth()>=10?1:0);}
function parseYear(raw){var value=String(raw).trim();return /^[1-9][0-9]{0,3}$/.test(value)?Number(value):null;}
function calendarDate(year,month,day){var date=new Date(0);date.setUTCFullYear(year,month,day);return date;}
var year=automaticYear(new Date()), santa=new Image(), santaReady=false, pdfURL='';
var months=['Январь','Февраль','Март','Апрель','Май','Июнь','Июль','Август','Сентябрь','Октябрь','Ноябрь','Декабрь'],week=['Пн','Вт','Ср','Чт','Пт','Сб','Вс'];
var palettes={
 winter:{header:'#eaf3f9',ink:'#153b57',accent:'#205e84',border:'#d1e0e9',title:'ЗИМНИЙ КАЛЕНДАРЬ',subtitle:'Загадки Деда Мороза',desc:'Пусть каждый месяц дарит радость.',notes:['Начало нового пути','Тепло в каждом доме','Первые лучи весны','Время новых надежд','Цветущие мечты','Солнечные дни','Море улыбок','Светлые мгновения','Золотая осень','Уют и вдохновение','Тихие добрые вечера','Время чудес']},
 trick:{header:'#f9e6e7',ink:'#293040',accent:'#b4233b',border:'#efc7c9',title:'Вопросы с подвохом',desc:'Улыбка на каждый месяц',notes:['Настроение: съесть мандарин и начать год заново.','Снег обещал уйти. Но передумал!','Весна приходит строго без предупреждения.','План на день: удивиться и улыбнуться.','Шашлык не ждёт понедельника.','Отпуск начался. Компьютер ещё не знает.','Солнце вышло — срочно отменяем дела!','Арбуз — самый вкусный способ умыться.','Осень: листья тоже решили сменить работу.','Тёплый чай — официальный обогрев души.','Снег: главное — не перепутать дорогу с катком.','Ёлка наряжена. Теперь очередь за нами!']},
 mixed:{header:'#f2eefb',ink:'#49356d',accent:'#71539c',border:'#d7dce9',title:'СЕМЕЙНЫЙ КАЛЕНДАРЬ',subtitle:'Год волшебных чудес',desc:'12 маленьких семейных традиций',notes:['Устройте семейный вечер без телефонов.','Скажите близким что-нибудь доброе.','Поймайте первые солнечные лучи.','Придумайте смешную семейную загадку.','Посадите маленький цветок.','Отправьтесь на прогулку вместе.','Устройте пикник под открытым небом.','Сохраните одно летнее воспоминание.','Создайте семейную традицию.','Испеките ароматное печенье.','Помогите кому-нибудь просто так.','Загадайте желание вместе.']}
};
function text(t,x,y,size,color,weight,align,family){g.font=(weight||'normal')+' '+size+'px '+(family||'Arial, sans-serif');g.textAlign=align||'center';g.textBaseline='middle';g.fillStyle=color;g.fillText(t,x,y);}
function roundedRect(x,y,w,h,r,fill,stroke){g.beginPath();g.moveTo(x+r,y);g.arcTo(x+w,y,x+w,y+h,r);g.arcTo(x+w,y+h,x,y+h,r);g.arcTo(x,y+h,x,y,r);g.arcTo(x,y,x+w,y,r);g.closePath();g.fillStyle=fill;g.fill();if(stroke){g.strokeStyle=stroke;g.lineWidth=.8;g.stroke();}}
function photo(x,y,w,h,p){roundedRect(x-4,y-4,w+8,h+8,8,'#fff',p.border);if(santaReady){var sw=santa.naturalWidth,sh=santa.naturalHeight,sc=Math.max(w/sw,h/sh),dw=sw*sc,dh=sh*sc;g.save();g.beginPath();g.rect(x,y,w,h);g.clip();g.drawImage(santa,x+(w-dw)/2,y+(h-dh)/2,dw,dh);g.restore();}else{roundedRect(x,y,w,h,4,p.header);text(tr('Дед Мороз'),x+w/2,y+h/2,13,p.ink,'bold');}}
function note(t,x,y,w,color){var words=t.split(' '),line='',lines=[];g.font='normal 10.5px Arial, sans-serif';for(var i=0;i<words.length;i++){var next=line?(line+' '+words[i]):words[i];if(line&&g.measureText(next).width>w){lines.push(line);line=words[i];}else line=next;}if(line)lines.push(line);for(var n=0;n<lines.length;n++)text(lines[n],x,y+(n-(lines.length-1)/2)*11,10.5,color);}
function snow(x,y,r,color){g.strokeStyle=color;g.lineWidth=1;for(var i=0;i<6;i++){var a=i*Math.PI/3;g.beginPath();g.moveTo(x,y);g.lineTo(x+Math.cos(a)*r,y+Math.sin(a)*r);g.stroke();}}
function drawMonth(m,x,y,w,h,theme,p){
 roundedRect(x,y,w,h,10,'#fff',p.border);
 var trick=theme==='trick',step=(w-14)/7,first=(calendarDate(year,m,1).getUTCDay()+6)%7,days=calendarDate(year,m+1,0).getUTCDate();
 if(trick){roundedRect(x+9,y+8,34,25,6,p.accent);text(String(m+1).length===1?'0'+(m+1):String(m+1),x+26,y+20.5,12,'#fff','bold');text(tr(months[m]),x+52,y+21,16,p.ink,'bold','left');}
 else {if(theme==='winter')roundedRect(x+10,y+8,w-20,3,1.5,p.accent);else{g.fillStyle=p.accent;g.beginPath();g.arc(x+14,y+16,4,0,Math.PI*2);g.fill();}text(tr(months[m]),x+w/2,y+22,16,p.ink,'bold');}
 var wy=y+(trick?45:42),dy=wy+16,spacing=trick?16.8:13.6;
 for(var j=0;j<7;j++)text(tr(week[j]),x+7+(j+.5)*step,wy,10,j>=5?'#b4233b':'#597084','bold');
 g.fillStyle=p.border;g.fillRect(x+7,wy+8,w-14,0.8);
 for(var a=1;a<=days;a++){var pos=first+a-1,col=pos%7,row=Math.floor(pos/7);text(String(a),x+7+(col+.5)*step,dy+row*spacing,trick?15:13.2,col>=5?'#bc2039':p.ink,col>=5?'bold':'normal');}
 note(tr(p.notes[m]),x+w/2,y+h-(trick?18:12),w-14,p.accent);
}
function clearExport(){if(pdfURL&&window.URL&&URL.revokeObjectURL)URL.revokeObjectURL(pdfURL);pdfURL='';id('open-pdf').removeAttribute('href');id('open-pdf').removeAttribute('download');id('open-pdf').hidden=true;id('open-image').removeAttribute('href');id('open-image').removeAttribute('download');id('open-image').hidden=true;id('saved-image').removeAttribute('src');id('saved-image').hidden=true;id('export-result').hidden=true;id('export-status').textContent='';}
function syncYear(){
 var auto=id('year-mode').value==='auto',input=id('year-input'),suggested=auto?automaticYear(new Date()):year;
 if(suggested!==year){year=suggested;clearExport();}
 input.disabled=auto;id('year-input-row').hidden=auto;if(auto||!input.value)input.value=String(year);
 d.title=tr('Новогодний календарь {n} от Деда Мороза',year);
 id('year-heading').textContent=tr('Ваш календарь на {n} год',year);
 id('year-footer').textContent=tr('С Новым {n} годом! · Winter Quest',year);
 canvas.setAttribute('aria-label',tr('Новогодний календарь {n} года',year));
 id('saved-image').alt=tr('Готовый календарь {n}',year);
 id('year-hint').textContent=auto?tr('Автоматически выбран {n} год. В ноябре и декабре предлагается следующий год.',year):tr('Выбран {n} год. Даты и дни недели пересчитываются автоматически.',year);
}
function readYear(revertInvalid){if(id('year-mode').value!=='manual')return;var input=id('year-input'),v=parseYear(input.value);if(v===null){if(revertInvalid){input.value=String(year);id('year-hint').textContent=tr('Введите целый год от 1 до 9999. Оставлен {n} год.',year);}return;}if(v!==year){year=v;clearExport();}render();}
function render(){
 syncYear();var theme=id('theme').value,p=palettes[theme]||palettes.winter,trick=theme==='trick';
 W=trick?993:700;H=trick?700:993;var pw=trick?2480:1748,ph=trick?1748:2480;
 if(canvas.width!==pw||canvas.height!==ph){canvas.width=pw;canvas.height=ph;g=canvas.getContext('2d');}
 d.body.className=trick?'landscape':'portrait';id('format-hint').textContent='A4 · '+(trick?tr('альбомная ориентация'):tr('книжная ориентация'))+' · '+pw+' × '+ph+' px.';
 g.setTransform(canvas.width/W,0,0,canvas.height/H,0,0);g.fillStyle='#fff';g.fillRect(0,0,W,H);
 if(trick){
  roundedRect(21,24,208,612,16,p.header);text(String(year),125,75,52,p.accent,'bold','center','Georgia, serif');text(tr('Вопросы'),125,114,21,p.ink,'bold');text(tr('с подвохом'),125,139,21,p.ink,'bold');text(tr(p.desc),125,168,12,p.ink);photo(45,198,160,240,p);text(tr('Пусть смех'),125,470,17,p.accent,'bold','center','Georgia, serif');text(tr('не знает каникул!'),125,494,16,p.accent,'bold','center','Georgia, serif');snow(56,580,6,'#cf795a');snow(190,580,7,'#cf795a');
  for(var m=0;m<12;m++)drawMonth(m,239+(m%4)*186,24+Math.floor(m/4)*207,177,198,theme,p);
 }else{
  roundedRect(28,26,645,225,17,p.header);
  var mixed=theme==='mixed',tx=mixed?47:203,px=mixed?512:41;
  photo(px,32,134,201,p);text(tr(p.title),tx,57,14,p.accent,'bold','left');text(String(year),tx,111,76,p.ink,'bold','left','Georgia, serif');text(tr(p.subtitle),tx,167,25,p.ink,'bold','left','Georgia, serif');text(tr(p.desc),tx,203,15,p.ink,'normal','left','Georgia, serif');
  snow(mixed?480:645,58,8,p.accent);snow(mixed?464:616,130,6,p.accent);snow(mixed?484:650,208,8,p.accent);
  for(var k=0;k<12;k++)drawMonth(k,28+(k%3)*218,266+Math.floor(k/3)*167,211,158,theme,p);
 }
 text(tr('С Новым {n} годом! Дед Мороз',year),W/2,H-51,15,'#223b58','bold','center','Georgia, serif');
 text('pakkasukko.velardream.com',W/2,H-30,11,'#b4233b','bold');
}
function pdfFromJPEG(jpeg,width,height,landscape){
 var pageW=landscape?841.89:595.28,pageH=landscape?595.28:841.89,contents='q\n'+pageW+' 0 0 '+pageH+' 0 0 cm\n/Im0 Do\nQ\n';
 var objects=['<< /Type /Catalog /Pages 2 0 R >>','<< /Type /Pages /Kids [3 0 R] /Count 1 >>','<< /Type /Page /Parent 2 0 R /MediaBox [0 0 '+pageW+' '+pageH+'] /Resources << /XObject << /Im0 4 0 R >> >> /Contents 5 0 R >>','<< /Type /XObject /Subtype /Image /Width '+width+' /Height '+height+' /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length '+jpeg.length+' >>\nstream\n'+jpeg+'\nendstream','<< /Length '+contents.length+' >>\nstream\n'+contents+'endstream'];
 var pdf='%PDF-1.4\n%\xE2\xE3\xCF\xD3\n',offsets=[0];
 for(var i=0;i<objects.length;i++){offsets.push(pdf.length);pdf+=(i+1)+' 0 obj\n'+objects[i]+'\nendobj\n';}
 var xref=pdf.length;pdf+='xref\n0 '+offsets.length+'\n0000000000 65535 f \n';
 for(var k=1;k<offsets.length;k++)pdf+=('0000000000'+offsets[k]).slice(-10)+' 00000 n \n';
 pdf+='trailer\n<< /Size '+offsets.length+' /Root 1 0 R >>\nstartxref\n'+xref+'\n%%EOF\n';
 var bytes=new Uint8Array(pdf.length);for(var n=0;n<bytes.length;n++)bytes[n]=pdf.charCodeAt(n)&255;
 return new Blob([bytes],{type:'application/pdf'});
}
function prepare(){if(id('year-mode').value==='manual')readYear(true);render();}
function isIOS(){return /iPad|iPhone|iPod/.test(navigator.userAgent)||(/Mac/.test(navigator.platform||'')&&navigator.maxTouchPoints>1);}
function downloadPdf(){
 try{prepare();var url=canvas.toDataURL('image/jpeg',.95);if(!/^data:image\/jpeg;base64,/.test(url))throw Error('JPEG');
  var b=pdfFromJPEG(atob(url.split(',')[1]),canvas.width,canvas.height,id('theme').value==='trick');
  if(pdfURL&&window.URL&&URL.revokeObjectURL)URL.revokeObjectURL(pdfURL);pdfURL=URL.createObjectURL(b);
  var a=id('open-pdf');a.href=pdfURL;a.download='pakkasukko-'+id('theme').value+'-'+year+'.pdf';a.hidden=false;id('export-result').hidden=false;
  id('export-status').textContent=isIOS()?tr('PDF готов. Нажмите ссылку ниже, чтобы открыть и сохранить.'):tr('PDF готов. Если загрузка не началась, нажмите ссылку ниже.');
  if(!isIOS())a.click();else id('export-result').scrollIntoView();
 }catch(e){id('export-status').textContent=tr('Не удалось создать PDF. Скачайте PNG или воспользуйтесь печатью.');}
}
function downloadPng(){try{prepare();var url=canvas.toDataURL('image/png');if(!url||url==='data:,')throw Error('PNG');var a=id('open-image');a.href=url;a.download='pakkasukko-'+id('theme').value+'-'+year+'.png';a.hidden=false;id('saved-image').src=url;id('saved-image').hidden=false;id('export-result').hidden=false;id('export-status').textContent=isIOS()?tr('Изображение готово. Нажмите и удерживайте картинку ниже, чтобы сохранить.'):tr('Изображение готово. Если загрузка не началась, нажмите ссылку ниже.');if(!isIOS())a.click();else id('export-result').scrollIntoView();}catch(e){id('export-status').textContent=tr('Не удалось сохранить PNG. Попробуйте PDF или печать.');}}
id('year-mode').addEventListener('change',function(){id('year-input').value=String(year);render();});
id('year-input').addEventListener('change',function(){readYear(true);});
id('year-input').addEventListener('input',function(){if(/^[1-9][0-9]{3}$/.test(this.value))readYear(false);});
function syncSystemYear(){if(id('year-mode').value==='auto'&&automaticYear(new Date())!==year)render();}
window.addEventListener('focus',syncSystemYear);d.addEventListener('visibilitychange',syncSystemYear);
id('theme').addEventListener('change',function(){clearExport();render();});
id('save-pdf').addEventListener('click',downloadPdf);
id('save-png').addEventListener('click',downloadPng);
id('print').addEventListener('click',function(){prepare();window.print();});
var themeMatch=location.search.match(/[?&]theme=(winter|trick|mixed)(?:&|$)/);if(themeMatch)id('theme').value=themeMatch[1];
santa.onload=function(){santaReady=true;render();};window.PakkCalendarLocale.init(function(){clearExport();render();});santa.src='ded-moroz.jpg';render();
}());
