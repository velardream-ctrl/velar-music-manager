(()=>{
'use strict';
const check=(ok,message='Некорректный MusicXML.')=>{if(!ok)throw Error(message)};
const all=(node,name)=>Array.from(node?.children||[]).filter(x=>x.localName===name);
const one=(node,name)=>all(node,name)[0];
const str=(node,name)=>one(node,name)?.textContent.trim()||'';
const number=(raw,min,max)=>{
 check(typeof raw==='string'&&/^[+-]?\d+(?:\.0+)?$/.test(raw)&&+raw>=min&&+raw<=max,'Число вне диапазона партитуры.');
 return +raw
};
const MAX=2097152;
function validateTies(events){
 for(const [i,e] of events.entries())if(e.tie){
  const next=events[i+1];
  check(e.p.length&&next&&JSON.stringify(e.p)===JSON.stringify(next.p),'Лига продления требует совпадающих соседних нот.');
 }
}
function parse(xml,M){
 check(xml.length<=MAX,'Предел MusicXML — 2 МиБ.');
 // Strip the conventional declaration without fetching it. No other DTD is accepted.
 xml=xml.replace(/^\uFEFF/,'').replace(/^<\?xml\s+version=["']1\.0["'](?:\s+encoding=["']utf-8["'])?(?:\s+standalone=["'](?:yes|no)["'])?\s*\?>/i,'')
 .replace(/<!DOCTYPE\s+score-partwise\s+PUBLIC\s+["']-\/\/Recordare\/\/DTD MusicXML [1-4]\.\d Partwise\/\/EN["']\s+["']https?:\/\/www\.musicxml\.org\/dtds\/partwise\.dtd["']\s*>/,'');
 check(!/<!(?!--)|<\?|\x00|\b(?:href|src|srcset|style|xmlns)\s*=|<(?:[^\s<>:]+:)?(?:script|iframe|image|img|object|style|link|include|embed|audio|video)\b/i.test(xml),'Внешние ресурсы, инструкции и объявления XML запрещены.');
 check((xml.match(/</g)||[]).length<120000,'Слишком сложный MusicXML.');
 const doc=new DOMParser().parseFromString(xml,'application/xml'),root=doc.documentElement;
 check(root?.nodeName==='score-partwise'&&!doc.querySelector('parsererror'),'Нужен корректный несжатый score-partwise MusicXML.');
 const stack=[[root,1]];
 while(stack.length){
  const [el,depth]=stack.pop();
  check(depth<40&&!el.namespaceURI,'Вложенность или пространство имён не поддерживается.');
  for(const child of el.children)stack.push([child,depth+1])
 }
 check(!root.querySelector('transpose,unpitched,grace,time-modification,ending,measure-repeat,multiple-rest,clef-octave-change,senza-misura,staff-tuning,scordatura,slash,sound[dacapo],sound[dalsegno],sound[tocoda],sound[fine]'),'Транспонирующие инструменты, форшлаги, триоли, вольты и сложные переходы не поддерживаются.');
 const d=M.create();d.template='custom';d.parts=[];
 d.title=str(one(root,'work'),'work-title')||str(root,'movement-title')||'Импорт MusicXML';
 d.author=root.querySelector('identification > creator[type="composer"]')?.textContent.trim()||'';
 check(d.title.length<=200&&d.author.length<=200,'Слишком длинные заголовок или автор.');
 const definitions=all(one(root,'part-list'),'score-part'),parts=all(root,'part');
 const names=new Map(definitions.map(x=>[x.getAttribute('id'),str(x,'part-name')]));
 check(parts.length>0&&parts.length<=6&&names.size===parts.length&&definitions.length===parts.length,'Требуется список от 1 до 6 партий с уникальными ID.');
 const warnings=new Set(),marks={},settings={};
 const warn=t=>warnings.add(t);
 const set=(k,v)=>{
  check(settings[k]===undefined||settings[k]===v,'Смена размера, тональности или темпа пока не поддерживается.');
  d[k]=settings[k]=v
 };
 const count=all(parts[0],'measure').length;
 check(count>0&&count<=256,'Поддерживается от 1 до 256 тактов.');
 for(const part of parts){
  const bars=all(part,'measure');
  check(bars.length===count,'Разное число тактов в партиях.');
  for(const attr of all(bars[0],'attributes')){
   for(const key of all(attr,'key')){
    set('key',M.KEYS[number(str(key,'fifths'),-7,7)+7]);
    const mode=str(key,'mode')||'major';check(['minor','major'].includes(mode),'Лад не поддерживается.');set('mode',mode)
   }
   for(const time of all(attr,'time')){
    check(all(time,'beats').length===1&&['2','4','8'].includes(str(time,'beat-type')),'Сложный размер не поддерживается.');
    set('num',number(str(time,'beats'),1,12));set('den',+str(time,'beat-type'))
   }
  }
 }
 if(!settings.num||!settings.key)warn('Если размер или тональность отсутствуют, приняты 4/4 или До мажор.');
 const B=M.barLength(d);
 function boundary(el,index){
  const loc=el.getAttribute('location')||'right',rep=one(el,'repeat'),style=str(el,'bar-style');
  check(['left','right'].includes(loc),'Черта внутри такта не поддерживается.');
  const i=index+(loc==='right'?1:0);
  let type;
  if(rep){
   check(!rep.hasAttribute('times')||rep.getAttribute('times')==='2','Только двукратные повторы.');
   const dir=rep.getAttribute('direction');
   check((dir==='forward'&&i<count)||(dir==='backward'&&i>0),'Некорректная граница репризы.');
   type=dir==='forward'?'repeat_start':'repeat_end'
  }else{
   if(!style)return;
   type=new Map([['regular','single'],['light-light','double'],['light-heavy','final']]).get(style);
   check(type,'Неподдерживаемый вид тактовой черты.')
  }
  const old=marks[i];
  if(old&&old!==type){
   if(old.startsWith('repeat')&&type.startsWith('repeat'))type='repeat_both';
   else if(type==='single')return;
   else check(old==='single','Несовместимые тактовые черты.')
  }
  marks[i]=type
 }
 for(const part of parts){
  const id=part.getAttribute('id'),base=names.get(id)||'Партия';
  check(id&&names.delete(id),'ID партии отсутствует или повторяется.');
  let div=0,staves=1;
  const clefs=new Map(),lanes=new Map();
  const laneFor=(staff,voice)=>{
   const key=staff+'|'+voice;
   if(!lanes.has(key)){
    check(lanes.size+d.parts.length<6,'После разделения больше 6 партий.');
    lanes.set(key,{staff,voice,events:[],end:0})
   }
   return lanes.get(key)
  };
  for(const [index,bar] of all(part,'measure').entries()){
   let t=0,previous=null,max=0,dynamic='';
   const duration=el=>{
    check(div>0,'Не заданы divisions.');
    const n=number(str(el,'duration'),1,100000000)*8/div;
    check(Number.isInteger(n)&&n<=B,'Длительность не укладывается в сетку 1/32.');return n
   };
   for(const x of bar.children){
    if(x.localName==='attributes'){
     if(one(x,'divisions'))div=number(str(x,'divisions'),1,1000000);
     if(one(x,'staves')){
      const n=number(str(x,'staves'),1,6);check(!index||n===staves,'Меняется число станов.');staves=n
     }
     for(const c of all(x,'clef')){
      const staff=number(c.getAttribute('number')||'1',1,staves);
      const clef={G2:'treble',F4:'bass',C3:'alto',C4:'tenor'}[str(c,'sign')+str(c,'line')];
      check(clef&&(!clefs.has(staff)||clefs.get(staff)===clef)&&(!index&&!t||clefs.has(staff)),'Ключ неизвестен или меняется.');clefs.set(staff,clef)
     }
     for(const k of all(x,'key')){
      check(!t&&str(k,'fifths')!==''&&+str(k,'fifths')===M.KEYS.indexOf(d.key)-7&&(!str(k,'mode')||str(k,'mode')===d.mode),'Смена тональности не поддерживается.')
     }
     for(const m of all(x,'time'))check(!t&&all(m,'beats').length===1&&+str(m,'beats')===d.num&&+str(m,'beat-type')===d.den,'Смена размера не поддерживается.');
     continue
    }
    if(x.localName==='barline'){boundary(x,index);continue}
    if(x.localName==='direction'||x.localName==='sound'){
     const metro=x.querySelector('metronome');
     const tempo=(x.localName==='sound'?x:x.querySelector('sound[tempo]'))?.getAttribute('tempo');
     if(tempo||metro){
      check(!index&&!t&&!one(x,'offset'),'Изменения темпа не поддерживаются.');
      if(!tempo)check(str(metro,'beat-unit')==='quarter'&&!one(metro,'beat-unit-dot'),'Нужен темп четвертями.');
      const bpm=Number(tempo||str(metro,'per-minute'));check(Number.isFinite(bpm)&&bpm>=30&&bpm<=300,'Темп вне 30–300.');
      if(!Number.isInteger(bpm))warn('Темп округлён до целого.');
      set('tempo',Math.round(bpm))
     }
     const dyn=x.querySelector('dynamics')?.firstElementChild?.localName;
     if(dyn&&['pp','p','mp','mf','f','ff'].includes(dyn))dynamic=dyn;
     continue
    }
    if(x.localName==='backup'||x.localName==='forward'){
     t+=duration(x)*(x.localName==='backup'?-1:1);
     check(t>=0&&t<=B,'Сдвиг за границы такта.');max=Math.max(max,t);previous=null;continue
    }
    if(x.localName!=='note'){if(x.localName!=='print')warn('Дополнительные обозначения вне нот пропущены.');continue}
    const staff=number(str(x,'staff')||'1',1,staves),voice=str(x,'voice')||'1';
    check(voice.length<=12,'Слишком длинный ID голоса.');
    const lane=laneFor(staff,voice),len=duration(x),pitch=one(x,'pitch'),rest=one(x,'rest');
    check(all(x,'pitch').length+all(x,'rest').length===1&&all(x,'duration').length===1,'Нужна нота или пауза.');
    let p;
    if(pitch){
     const step=M.LETTERS.indexOf(str(pitch,'step')),oct=number(str(pitch,'octave'),0,8);
     check(step>=0,'Неизвестная высота.');
     const sign=str(x,'accidental'),signs=new Map([['flat-flat',-2],['double-flat',-2],['flat',-1],['natural',0],['sharp',1],['double-sharp',2],['sharp-sharp',2]]);
     const a=one(pitch,'alter')?number(str(pitch,'alter'),-2,2):signs.get(sign)??0;
     check(!sign||signs.get(sign)===a,'Неизвестный или противоречивый знак альтерации.');
     p=M.pitch(7*oct+step,a)
    }
    const tie=!!x.querySelector('tie[type="start"], tied[type="start"]');
    if(x.querySelector('tie[type="stop"], tied[type="stop"]')&&!one(x,'chord')){
     check(lane.events.at(-1)?.tie&&lane.end===index*B+t,'Нет начала лиги продления.');
    }
    const lyrics=all(x,'lyric');
    check(lyrics.length<=1&&all(lyrics[0],'text').length<=1,'Несколько куплетов или текстов на одной ноте не поддерживаются.');
    let lyric=one(lyrics[0],'text')?.textContent||'';
    if(lyric&&['begin','middle'].includes(str(lyrics[0],'syllabic'))&&!lyric.endsWith('-'))lyric+='-';
    check(lyric.length<=100,'Слог длиннее 100 символов.');
    if(one(x,'chord')){
     check(previous?.lane===lane&&previous.e.d===len&&p&&previous.e.p.length&&previous.e.p.length<8&&previous.e.tie===tie&&!lyric,'Несовместимые ноты аккорда.');
     previous.e.p.push(p);continue
    }
    const start=index*B+t;
    check(start>=lane.end&&t+len<=B,'Голос перекрывает себя или такт переполнен.');
    for(let gap=start-lane.end;gap>0;gap-=384)lane.events.push(M.event([],Math.min(gap,384)));
    const art=x.querySelector('fermata,staccato,accent,tenuto')?.localName||'';
    const e=M.event(p?[p]:[],len,{lyric,tie,art,dynamic,slur:!!x.querySelector('slur[type="start"]')});
    dynamic='';previous={lane,e};lane.events.push(e);lane.end=start+len;t+=len;max=Math.max(t,max);
    check(lane.events.length<=1500,'Больше 1500 событий в голосе.')
   }
   check(max===B||index===count-1,'Неполный внутренний такт или затакт не поддерживается.');
   if(max<B)warn('Последний такт дополнен паузами.')
  }
  check(lanes.size,'Пустая партия.');
  for(let i=1;i<=staves;i++)if(!Array.from(lanes.values()).some(l=>l.staff===i))laneFor(i,'1');
  for(const lane of [...lanes.values()].sort((a,b)=>a.staff-b.staff)){
   for(let gap=count*B-lane.end;gap>0;gap-=384)lane.events.push(M.event([],Math.min(gap,384)));
   validateTies(lane.events);
   const suffix=lanes.size>1?' · '+lane.staff+'/'+lane.voice:'';
   if(!clefs.has(lane.staff))warn('Для стана без ключа принят скрипичный ключ.');
   if(base.length+suffix.length>50)warn('Длинные имена партий сокращены.');
   d.parts.push({name:base.slice(0,50-suffix.length)+suffix,clef:clefs.get(lane.staff)||'treble',events:lane.events})
  }
 }
 let repeatOpen=false;
 for(let i=0;i<=count;i++){
  if(['repeat_both','repeat_end'].includes(marks[i]))repeatOpen=false;
  if(['repeat_start','repeat_both'].includes(marks[i])){
   check(!repeatOpen,'Вложенные репризы не поддерживаются.');repeatOpen=true
  }
 }
 if(repeatOpen)warn('Есть реприза без знака окончания.');
 if(!settings.tempo)warn('Темп не указан, принято 100 ударов в минуту.');
 if(Object.keys(marks).length)d.barlines=marks;
 return {score:M.validate(d),count,warnings:[...warnings]}
}
window.ScoreXML={parse,MAX};
})();
