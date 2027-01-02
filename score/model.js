(function(root,factory){if(typeof module==='object')module.exports=factory();else root.ScoreModel=factory()})(this,function(){
'use strict';
const LETTERS=['C','D','E','F','G','A','B'], SEMI=[0,2,4,5,7,9,11], DUT=[48,32,24,16,12,8,6,4,3,2,1], KEYS=['Cb','Gb','Db','Ab','Eb','Bb','F','C','G','D','A','E','B','F#','C#'], SHARP=[3,0,4,1,5,2,6], FLAT=[6,2,5,1,4,0,3], CLEFS=['treble','bass','alto','tenor'];
const clone=x=>JSON.parse(JSON.stringify(x)),clip=(v,a,b)=>Math.max(a,Math.min(b,v)),mod=(n,m)=>((n%m)+m)%m;
const blank=(name,clef)=>({name,clef,events:[]});
function create(template='voice'){const parts=template==='piano'?[blank('Правая рука','treble'),blank('Левая рука','bass')]:template==='song'?[blank('Вокал','treble'),blank('Правая рука','treble'),blank('Левая рука','bass')]:template==='bass'?[blank('Мелодия','bass')]:[blank('Вокал','treble')];return {format:'velar-score-v1',title:'Без названия',author:'',tempo:100,key:'C',mode:'major',num:4,den:4,template,parts};}
const barLength=d=>d.num*32/d.den;
const duration=e=>e.d;
const length=p=>p.events.reduce((a,e)=>a+e.d,0);
function keyAlter(key,s){let f=KEYS.indexOf(key)-7;let set=f>=0?SHARP.slice(0,f):FLAT.slice(0,-f);return set.includes(mod(s,7))?Math.sign(f):0}
function pitch(s,a=0){return {s,a}}
function midi(p){return (Math.floor(p.s/7)+1)*12+SEMI[mod(p.s,7)]+p.a}
function noteName(p){return LETTERS[mod(p.s,7)]+({'-2':'♭♭','-1':'♭','0':'','1':'♯','2':'𝄪'})[p.a]+Math.floor(p.s/7)}
function vexKey(p){return LETTERS[mod(p.s,7)].toLowerCase()+({'-2':'bb','-1':'b','0':'','1':'#','2':'##'})[p.a]+'/'+Math.floor(p.s/7)}
function fromMidi(m,preferFlat=false){const set=preferFlat?[[0,0],[1,-1],[1,0],[2,-1],[2,0],[3,0],[4,-1],[4,0],[5,-1],[5,0],[6,-1],[6,0]]:[[0,0],[0,1],[1,0],[1,1],[2,0],[3,0],[3,1],[4,0],[4,1],[5,0],[5,1],[6,0]];const q=set[mod(m,12)];return pitch((Math.floor(m/12)-1)*7+q[0],q[1])}
function naturalMidi(s){return midi(pitch(s))}
// The stored key is the major key signature; minor uses its relative tonic.
// Spell an absolute MIDI pitch with the destination signature, never by clipping.
function fromMidiInKey(m,key,preferred=null){
 const fifths=KEYS.indexOf(key)-7,choices=[];
 for(let s=0;s<=62;s++){let a=m-naturalMidi(s);if(!Number.isInteger(a)||Math.abs(a)>2)continue;
 let matches=a===keyAlter(key,s),signCost=fifths===0?0:(a!==0&&Math.sign(a)!==Math.sign(fifths)?1:0);
 let original=preferred&&preferred.s===s&&preferred.a===a?0:1;
 choices.push({p:pitch(s,a),cost:[matches?0:1,Math.abs(a),signCost,original,Math.abs(s-(preferred?.s??s)),s]})}
 if(!choices.length)throw Error('Ноты выходят за допустимый диапазон редактора. Выберите другое направление.');
 choices.sort((a,b)=>{for(let i=0;i<a.cost.length;i++){if(a.cost[i]!==b.cost[i])return a.cost[i]-b.cost[i]}return 0});
 return choices[0].p
}
function tonic(key,mode){
 let s=28+LETTERS.indexOf(key[0]),a=key.endsWith('#')?1:key.endsWith('b')?-1:0;
 if(mode==='minor'){s+=5;a=keyAlter(key,s)}
 return pitch(s,a)
}
function keyIntervals(oldKey,oldMode,key,mode){
 let from=tonic(oldKey,oldMode),to=tonic(key,mode),raw=midi(to)-midi(from),up=mod(raw,12),down=up===0?0:up-12;
 return {up,down,nearest:Math.abs(down)<up?down:up};
}
function changeKey(d,key,mode,operation='respell',delta=null){
 if(!KEYS.includes(key)||!['major','minor'].includes(mode))throw Error('Неизвестная тональность.');
 if(!['respell','transpose'].includes(operation))throw Error('Неизвестный вид изменения тональности.');
 let out=clone(d);out.key=key;out.mode=mode;let steps=0;
 if(operation==='transpose'){
   let from=tonic(d.key,d.mode),to=tonic(key,mode),raw=midi(to)-midi(from);
   let options=keyIntervals(d.key,d.mode,key,mode);if(delta===null)delta=options.nearest;
   if(!Number.isInteger(delta)||![options.up,options.down].includes(delta))throw Error('Интервал не соответствует выбранной тональности.');
   steps=to.s-from.s+(delta-raw)/12*7;
 }
 out.parts.forEach(p=>p.events.forEach(e=>{e.p=e.p.map(n=>{
   let m=midi(n)+(operation==='transpose'?delta:0),s=n.s+steps,a=m-naturalMidi(s);
   if(operation==='transpose'&&s>=0&&s<=62&&Math.abs(a)<=2)return pitch(s,a);
   return fromMidiInKey(m,key,operation==='respell'?n:pitch(s,a));
 })}));
 return out
}
// Accidental state is reset for each measure and staff. Tied continuations
// do not create a new accidental: in a new bar the next attack uses signature.
function accidentalFor(key,map,p,continuation=false){
 if(continuation)return null;
 const previous=map[p.s]===undefined?keyAlter(key,p.s):map[p.s];
 map[p.s]=p.a;return p.a===previous?null:({'-2':'bb','-1':'b','0':'n','1':'#','2':'##'})[p.a];
}

function bottom(clef){return {treble:30,bass:18,alto:24,tenor:22}[clef]||30}
// Barlines are score-wide boundary metadata: 0 before bar 1, n after bar n.
// Missing entry keeps the original automatic notation, including final print line.
const BARLINES=['single','double','final','repeat_start','repeat_end','repeat_both'];
function barline(d,b){return d.barlines?.[b]||'auto'}
function cleanBarlines(raw){
 let out={};if(!raw||typeof raw!=='object'||Array.isArray(raw))return out;
 for(let [k,v] of Object.entries(raw)){let b=Number(k);if(String(b)!==k||!Number.isInteger(b)||b<0||b>256||!BARLINES.includes(v)||b===0&&!['single','repeat_start'].includes(v)||b===256&&['repeat_start','repeat_both'].includes(v))continue;out[b]=v}return out
}
function setBarline(d,b,type){
 if(!Number.isInteger(b)||b<0||b>256||!['auto',...BARLINES].includes(type)||b===0&&!['auto','single','repeat_start'].includes(type)||b===256&&['repeat_start','repeat_both'].includes(type))throw Error('Этот знак нельзя поставить на выбранной границе.');
 let out=clone(d),lines=cleanBarlines(out.barlines);if(type==='auto')delete lines[b];else lines[b]=type;
 if(Object.keys(lines).length)out.barlines=lines;else delete out.barlines;return out
}
function barlineXml(type,location){
 if(location==='left')return ['repeat_start','repeat_both'].includes(type)?'<barline location="left"><bar-style>heavy-light</bar-style><repeat direction="forward"/></barline>':'';
 let rep=['repeat_end','repeat_both'].includes(type);if(rep)return '<barline location="right"><bar-style>light-heavy</bar-style><repeat direction="backward" times="2"/></barline>';
 let style={single:'regular',double:'light-light',final:'light-heavy'}[type];return style?'<barline location="right"><bar-style>'+style+'</bar-style></barline>':''
}
function repeatOrder(d,count){
 const order=[];let start=0;
 for(let b=0;b<count;b++){if(['repeat_start','repeat_both'].includes(barline(d,b)))start=b;order.push(b);if(['repeat_end','repeat_both'].includes(barline(d,b+1))){for(let j=start;j<=b;j++)order.push(j);start=b+1}}
 return order
}
// Flatten simple, non-nested repeats for audible/MIDI playback only. The original
// events/metadata never change. Preserve source index for editor highlighting.
function performanceTimeline(d,p){
 let tl=timeline(d,p),B=barLength(d),written=Math.max(0,...d.parts.map(length)),count=Math.ceil(written/B);
 let order=repeatOrder(d,count);if(order.length===count)return tl;
 // A closing repeat sign denotes the actual measure boundary, even when the
 // last measure contains unwritten (grey) beats. Do not cut those beats off
 // on the jump or the second pass. Ordinary unfinished endings remain unchanged.
 let total=['repeat_end','repeat_both'].includes(barline(d,count))?count*B:written;
 const runs=[];for(let b of order){let last=runs[runs.length-1];if(last&&last.last+1===b)last.last=b;else runs.push({first:b,last:b})}
 let out=[],offset=0;
 for(let run of runs){let from=run.first*B,to=Math.min(total,(run.last+1)*B),len=to-from,first=out.length;
   for(let e of tl){let lo=Math.max(from,e.start),hi=Math.min(to,e.start+e.d);if(hi<=lo)continue;
     let item=clipEvent(e,hi-lo,lo===e.start,hi===e.start+e.d);
     out.push({...item,start:offset+lo-from,index:out.length,noteIndex:e.index});
   }
   if(out.length>first)out[out.length-1].tie=false;
   // Complete the elapsed time in each part, including parts that finish
   // earlier than the shared boundary. These are playback-only silent events.
   let end=offset+len,last=out.length>first?out[out.length-1].start+out[out.length-1].d:offset;
   if(last<end)out.push({...event([],end-last),start:last,index:out.length,noteIndex:p.events.length});
   offset+=len;
 }
 return out
}
function validate(obj){
if(!obj||obj.format!=='velar-score-v1'||!Array.isArray(obj.parts)||!obj.parts.length||obj.parts.length>6)throw Error('Это не поддерживаемый проект Velar Score.');
const d=create();d.title=String(obj.title||'Без названия').slice(0,200);d.author=String(obj.author||'').slice(0,200);d.tempo=clip(Math.round(Number(obj.tempo)||100),30,300);d.key=KEYS.includes(obj.key)?obj.key:'C';d.mode=obj.mode==='minor'?'minor':'major';d.num=clip(Math.round(Number(obj.num)||4),1,12);d.den=[2,4,8].includes(+obj.den)?+obj.den:4;d.template=['voice','piano','song','bass','custom'].includes(obj.template)?obj.template:'custom';if(Object.prototype.hasOwnProperty.call(obj,'barlines')){let raw=obj.barlines,lines=cleanBarlines(raw);if(!raw||typeof raw!=='object'||Array.isArray(raw)||Object.keys(raw).length!==Object.keys(lines).length)throw Error('Некорректная или неподдерживаемая тактовая разметка. Проект не изменён.');d.barlines=lines;}
if('speech' in obj){
 if(!Array.isArray(obj.speech)||obj.speech.length>64)throw Error('Допустимо до 64 речевых блоков.')
 let size=0,rows=0
 d.speech=obj.speech.map(s=>{
  if(!s||!(s.at==='end'||(Number.isInteger(s.at)&&s.at>=0&&s.at<256))||!['Речь','Речитатив'].includes(s.kind)||typeof s.text!=='string'||!s.text.trim()||s.text.length>4000||/[\x00-\x08\x0b-\x1f]/.test(s.text))throw Error('Проверьте текст или позицию речевого блока.')
  size+=s.text.length;rows+=s.text.split('\n').length
  if(size>32000||rows>800)throw Error('До 32 000 знаков и 800 строк речи в проекте.')
  return {at:s.at,kind:s.kind,text:s.text}
 })
}
if(obj.parts.some(p=>Array.isArray(p?.events)&&p.events.length>1500))throw Error('Слишком много нот в партии (до 1500).');
d.parts=obj.parts.map(p=>({name:String(p.name||'Партия').slice(0,50),clef:CLEFS.includes(p.clef)?p.clef:'treble',events:(Array.isArray(p.events)?p.events:[]).slice(0,1500).map(e=>{if(!e||!Number.isInteger(e.d)||e.d<1||e.d>384)throw Error('Некорректная длительность в проекте.');return {d:e.d,p:(Array.isArray(e.p)?e.p:[]).slice(0,8).map(n=>({s:clip(Math.round(+n.s||0),0,62),a:clip(Math.round(+n.a||0),-2,2)})),placeholder:!!e.placeholder,lyric:String(e.lyric||'').slice(0,100),art:['staccato','accent','tenuto','fermata'].includes(e.art)?e.art:'',slur:!!e.slur,tie:!!e.tie,dynamic:['pp','p','mp','mf','f','ff'].includes(e.dynamic)?e.dynamic:''};})}));if(d.parts.some(p=>length(p)/barLength(d)>256))throw Error('Проект слишком большой для первой версии (до 256 тактов).');return d
}
function segments(d,part,totalBars){let B=barLength(d),out=Array.from({length:totalBars},()=>[]),t=0;function add(e,index,fill=false){let remaining=e.d, first=true;while(remaining>0){const bar=Math.floor(t/B);if(bar>=totalBars)return;let n=Math.min(remaining,B-t%B), segs=[];while(n>0){const q=DUT.find(v=>v<=n)||1;segs.push(q);n-=q}for(let a=0;a<segs.length;a++){let q=segs[a], last=remaining===q;out[bar].push({event:e,index,d:q,pos:t%B,from:t,first,continuation:!first,more:!last,fill});remaining-=q;t+=q;first=false}}}part.events.forEach((e,i)=>add(e,i));if(t<totalBars*B)add({d:totalBars*B-t,p:[]},part.events.length,true);return out}
function durInfo(n){const x={48:['w',true,'whole'],32:['w',false,'whole'],24:['h',true,'half'],16:['h',false,'half'],12:['q',true,'quarter'],8:['q',false,'quarter'],6:['8',true,'eighth'],4:['8',false,'eighth'],3:['16',true,'16th'],2:['16',false,'16th'],1:['32',false,'32nd']}[n];if(!x)throw Error('Не поддерживается длительность '+n);return x}
function event(p,d,opts={}){return {p,d,placeholder:false,lyric:'',art:'',slur:false,tie:false,dynamic:'',...opts}}
// Explicit Next Measure action. It changes no pre-existing sounding note, lyric,
// or real rest. Only the unused end of the current part is filled with real rests.
// A placeholder crossing the target boundary may be split without changing time.
function advanceMeasure(d,partIndex,activeBar,cursor,acknowledged=false){
 const p=d.parts[partIndex],B=barLength(d);if(!p||!Number.isInteger(activeBar)||activeBar<0||activeBar>=256||!Number.isInteger(cursor)||cursor<0||cursor>p.events.length)throw Error('Не найдена текущая позиция.');
 const total=length(p),alreadyBoundary=!acknowledged&&cursor===p.events.length&&total>0&&total%B===0&&activeBar===total/B;
 const targetBar=alreadyBoundary?activeBar:activeBar+1;if(targetBar>=256)throw Error('Достигнут предел 256 тактов.');const target=targetBar*B;
 const events=p.events.slice();let t=total,addedRest=0,split=false;
 while(t<target){let remaining=Math.min(B-(t%B),target-t),q=DUT.find(v=>v<=remaining)||1;if(events.length>=1500)throw Error('Достигнут предел 1500 событий в партии.');events.push(event([],q));t+=q;addedRest+=q}
 let pos=0,index=events.length,occupied=false,crossing=false;
 for(let i=0;i<events.length;i++){let e=events[i],end=pos+e.d;if(target===pos){index=i;occupied=!e.placeholder;break}if(target>pos&&target<end){if(e.placeholder){if(events.length>=1500)throw Error('Достигнут предел 1500 событий в партии.');let before=clone(e),after=clone(e);before.d=target-pos;after.d=end-target;events.splice(i,1,before,after);index=i+1;split=true}else{index=i;occupied=true;crossing=true}break}pos=end}
 return {targetBar,cursor:index,events,addedRest,changed:addedRest>0||split,occupied,crossing,alreadyBoundary};
}
function timeline(d,p){let t=0;return p.events.map((e,i)=>{let r={...e,start:t,index:i};t+=e.d;return r})}
function encV(n){let out=[n&127];while(n>>=7)out.unshift((n&127)|128);return out}
const u16=n=>[(n>>>8)&255,n&255],u32=n=>[(n>>>24)&255,(n>>>16)&255,(n>>>8)&255,n&255];
const str=s=>Array.from(s).map(c=>c.charCodeAt(0));
function trackChunk(events,endTick=0){let b=[],last=0;events.sort((a,b)=>a.t-b.t||a.rank-b.rank);for(let e of events){b.push(...encV(e.t-last),...e.b);last=e.t}b.push(...encV(Math.max(0,endTick-last)),255,47,0);return [...str('MTrk'),...u32(b.length),...b]}
function metaText(type,s){let bytes=Array.from(new TextEncoder().encode(s));return [255,type,...encV(bytes.length),...bytes]}
function exportMidi(d){const t=60000000/d.tempo|0,k=KEYS.indexOf(d.key)-7;let tracks=[trackChunk([{t:0,rank:0,b:[255,81,3,(t>>16)&255,(t>>8)&255,t&255]},{t:0,rank:0,b:[255,88,4,d.num,Math.log2(d.den),24,8]},{t:0,rank:0,b:[255,89,2,k&255,d.mode==='minor'?1:0]},{t:0,rank:0,b:metaText(3,d.title)}])];for(let i=0;i<d.parts.length;i++){let p=d.parts[i],ch=i===9?10:i,events=[{t:0,rank:0,b:metaText(3,p.name)},{t:0,rank:0,b:[192|ch,0]}],tl=performanceTimeline(d,p);// Explicit private text tag avoids interpreting conductor/metadata tracks as rests.
if(length(p)>0&&p.events.every(e=>!e.p.length))
 events.push({t:0,rank:0,b:metaText(1,'VelarScore:rests:1:'+p.clef)});
let vel=82;for(let j=0;j<tl.length;j++){let e=tl[j];if(e.dynamic)vel={pp:44,p:56,mp:68,mf:82,f:99,ff:117}[e.dynamic];if(e.lyric)events.push({t:e.start*60,rank:0,b:metaText(5,e.lyric)});if(!e.p.length)continue;if(j&&tl[j-1].tie&&JSON.stringify(tl[j-1].p)===JSON.stringify(e.p))continue;let end=e.start+e.d,tail=e;while(tail.tie&&tl[tail.index+1]&&JSON.stringify(tl[tail.index+1].p)===JSON.stringify(e.p)){tail=tl[tail.index+1];end+=tail.d}let f=e.art==='staccato'?.48:e.art==='tenuto'?.98:1;const dur=Math.max(1,Math.round((end-e.start)*60*f));for(let n of e.p){let m=clip(midi(n),0,127);events.push({t:e.start*60,rank:1,b:[144|ch,m,clip(vel+(e.art==='accent'?12:0),1,127)]},{t:e.start*60+dur,rank:0,b:[128|ch,m,0]})}}tracks.push(trackChunk(events,tl.reduce((end,e)=>Math.max(end,e.start+e.d),0)*60))}return Uint8Array.from([...str('MThd'),...u32(6),...u16(1),...u16(tracks.length),...u16(480),...tracks.flat()])}
function importMidi(buf,quant=2){const a=buf instanceof Uint8Array?buf:new Uint8Array(buf);if(a.length>8e6)throw Error('MIDI больше 8 МБ.');let p=0;const take=n=>{if(p+n>a.length)throw Error('Повреждён MIDI.');let out=a.slice(p,p+n);p+=n;return out};const word=n=>String.fromCharCode(...take(n));const int=n=>Array.from(take(n)).reduce((x,y)=>x*256+y,0);const variable=()=>{let x=0,b;for(let i=0;i<4;i++){b=int(1);x=x*128+(b&127);if(!(b&128))return x}throw Error('Повреждённая длина MIDI.')};if(word(4)!=='MThd')throw Error('Выберите настоящий .mid/.midi файл.');let hl=int(4),fmt=int(2),ntracks=int(2),ppq=int(2);if(hl<6||fmt>1||ppq<1||ppq>=32768||ntracks>128)throw Error('Поддерживается MIDI 0/1 с обычной сеткой PPQ.');take(hl-6);let score=create(),tracks=[],title='',tempo=null,meter=null,key=null,warning=0,allNotes=0;
for(let tr=0;tr<ntracks;tr++){if(word(4)!=='MTrk')throw Error('Повреждён трек MIDI.');let len=int(4),end=p+len;if(end>a.length)throw Error('Повреждён трек MIDI.');let tick=0,last=0,active=new Map(),notes=[],name='',lyrics=new Map(),usedChannels=new Set(),restClef=null;
while(p<end){tick+=variable();let st=a[p];if(st&128)p++;else{st=last;if(st<128)throw Error('Повреждённое MIDI событие.')}if(st===255){let type=int(1),l=variable(),b=take(l);if(type===81&&l===3&&tick===0&&!tempo)tempo=60000000/(b[0]*65536+b[1]*256+b[2]);if(type===88&&l>=2&&tick===0&&!meter)meter=[b[0],2**b[1]];if(type===89&&l===2&&tick===0&&!key)key=[b[0]>127?b[0]-256:b[0],!!b[1]];if(type===3&&!name)name=new TextDecoder().decode(b);if(type===5)lyrics.set(tick,new TextDecoder().decode(b));if(type===1&&tick===0&&l<64){
 const marker=new TextDecoder().decode(b).match(/^VelarScore:rests:1:(treble|bass|alto|tenor)$/);
 if(marker)restClef=marker[1];
}
if(type===47)break;continue}if(st===240||st===247){take(variable());last=0;continue}if(st>=240)throw Error('Неподдерживаемое системное MIDI событие.');last=st;let k=st>>4,ch=st&15,n=int(1),v=(k===12||k===13)?0:int(1);if(ch===9)continue;if(k===9&&v>0){let akey=ch+':'+n;let q=active.get(akey)||[];q.push({m:n,start:tick});active.set(akey,q);usedChannels.add(ch)}else if(k===8||(k===9&&v===0)){let akey=ch+':'+n,q=active.get(akey);if(q&&q.length){let qn=q.shift();if(tick>qn.start)notes.push({...qn,end:tick,ch})}}}
if(tr===0&&fmt===1&&!notes.length)title=name;p=end;allNotes+=notes.length;if(allNotes>10000)throw Error('Слишком много нот для первого выпуска (10 000 MIDI-событий).');if(restClef&&fmt===1&&tr>0&&!notes.length&&!usedChannels.size&&tick>0)
 tracks.push({name,notes,lyrics,endTick:tick,restClef});
if(notes.length){for(let ch of usedChannels){const ns=notes.filter(x=>x.ch===ch);if(ns.length)tracks.push({name:name||(tr?'Трек '+tr:'Партия '+(ch+1)),notes:ns,lyrics,endTick:tick})}}}
if(!tracks.length)throw Error('В MIDI нет завершённых нот (ударные не импортируются).');score.tempo=clip(Math.round(tempo||100),30,300);if(meter&&meter[0]>=1&&meter[0]<=12&&[2,4,8].includes(meter[1]))[score.num,score.den]=meter;if(key&&KEYS[key[0]+7]){score.key=KEYS[key[0]+7];score.mode=key[1]?'minor':'major'}score.title=title||'Импорт MIDI';score.template='custom';
function q(t){return Math.max(0,Math.round(t/ppq*8/quant)*quant)}
score.parts=tracks.slice(0,6).map((tr,idx)=>{if(tr.restClef&&q(tr.endTick)===0)tr.endTick=ppq*quant/8;if(q(tr.endTick)>256*barLength(score))throw Error("MIDI длиннее 256 тактов.");let ns=tr.notes.sort((a,b)=>a.start-b.start||a.m-b.m),avg=ns.reduce((s,n)=>s+n.m,0)/ns.length;let part=blank(tr.name||'Партия '+(idx+1),tr.restClef||(avg<55?'bass':'treble')),groups=[],g=null;for(let n of ns){let start=q(n.start),end=Math.max(start+quant,q(n.end));if(!g||start!==g.start){g={start,end,p:[],lyric:tr.lyrics.get(n.start)||''};groups.push(g)}else if(end!==g.end){g.end=Math.max(g.end,end);warning++}if(!g.p.some(x=>x.m===n.m)){if(g.p.length<8)g.p.push({m:n.m});else warning++}}let t=0;for(let j=0;j<groups.length;j++){let g=groups[j];if(g.start>t){let gap=g.start-t;while(gap>0){let l=Math.min(gap,384);part.events.push(event([],l));gap-=l}}let next=groups[j+1]?.start??g.end,stop=Math.min(g.end,next);if(stop<g.end)warning++;let d=Math.max(quant,stop-g.start);let left=d;while(left>0){let l=Math.min(left,384);part.events.push(event(g.p.map(x=>fromMidiInKey(x.m,score.key)),l,{lyric:left===d?g.lyric:'',tie:left>l}));left-=l}t=g.start+d}
 // End of Track includes silence following the last note-off.
 const end=q(tr.endTick);
 while(t<end){
   const rest=Math.min(384,end-t);
   part.events.push(event([],rest));
   t+=rest;
 }
 return part});if(tracks.length>6)warning+=tracks.length-6;return {score:validate(score),warning,title,tracks:tracks.length}}
const xmlEscape=s=>String(s).replace(/[&<>"']/g,x=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'})[x]);
function exportXml(d){let B=barLength(d),count=scoreDisplayBars(d,true);let xml='<?xml version="1.0" encoding="UTF-8"?>\n<score-partwise version="4.0"><work><work-title>'+xmlEscape(d.title)+'</work-title></work><identification><creator type="composer">'+xmlEscape(d.author)+'</creator></identification><part-list>'+d.parts.map((p,i)=>'<score-part id="P'+(i+1)+'"><part-name>'+xmlEscape(p.name)+'</part-name></score-part>').join('')+'</part-list>';
d.parts.forEach((p,i)=>{xml+='<part id="P'+(i+1)+'">';const ss=segments(d,p,count);let last=null;for(let n=0;n<count;n++){let accidentalMap={};xml+='<measure number="'+(n+1)+'">';if(n===0){xml+='<attributes><divisions>8</divisions><key><fifths>'+(KEYS.indexOf(d.key)-7)+'</fifths><mode>'+d.mode+'</mode></key><time><beats>'+d.num+'</beats><beat-type>'+d.den+'</beat-type></time><clef><sign>'+({treble:'G',bass:'F',alto:'C',tenor:'C'}[p.clef])+'</sign><line>'+({treble:2,bass:4,alto:3,tenor:4}[p.clef])+'</line></clef></attributes>';if(!i)xml+='<direction placement="above"><direction-type><metronome><beat-unit>quarter</beat-unit><per-minute>'+d.tempo+'</per-minute></metronome></direction-type><sound tempo="'+d.tempo+'"/></direction>'}xml+=barlineXml(barline(d,n),'left');for(let seg of ss[n]){const e=seg.event,di=durInfo(seg.d),notes=e.p.length?e.p:[null],manualTie=e.tie&&p.events[seg.index+1]&&JSON.stringify(p.events[seg.index+1].p)===JSON.stringify(e.p);if(seg.first&&e.dynamic)xml+='<direction placement="below"><direction-type><dynamics><'+e.dynamic+'/></dynamics></direction-type></direction>';for(let j=0;j<notes.length;j++){const v=notes[j],startTie=v&&(seg.more||manualTie&&!seg.more),stopTie=v&&(seg.continuation||last?.event.tie&&last.index===seg.index-1&&JSON.stringify(last.event.p)===JSON.stringify(e.p));xml+='<note>'+(j?'<chord/>':'')+(v?'<pitch><step>'+LETTERS[mod(v.s,7)]+'</step><alter>'+v.a+'</alter><octave>'+Math.floor(v.s/7)+'</octave></pitch>':'<rest/>')+'<duration>'+seg.d+'</duration>'+ (stopTie?'<tie type="stop"/>':'')+(startTie?'<tie type="start"/>':'')+'<type>'+di[2]+'</type>'+(di[1]?'<dot/>':'');if(v){let sign=accidentalFor(d.key,accidentalMap,v,!!stopTie);if(sign!==null)xml+='<accidental>'+({'bb':'flat-flat','b':'flat','n':'natural','#':'sharp','##':'double-sharp'})[sign]+'</accidental>';let notations=(stopTie?'<tied type="stop"/>':'')+(startTie?'<tied type="start"/>':'');if(seg.first&&!j){if(last?.event.slur&&last.index===seg.index-1)notations+='<slur type="stop" number="1"/>';if(e.slur)notations+='<slur type="start" number="1"/>';if(e.art==='fermata')notations+='<fermata/>';else if(e.art)notations+='<articulations><'+e.art+'/></articulations>'}if(notations)xml+='<notations>'+notations+'</notations>';if(seg.first&&!j&&e.lyric)xml+='<lyric><text>'+xmlEscape(e.lyric)+'</text></lyric>'}xml+='</note>'}last=seg}xml+=barlineXml(barline(d,n+1),'right');xml+='</measure>'}xml+='</part>'});return xml+'</score-partwise>'}
function clipEvent(e,d,head,tail){const out=clone(e);out.d=d;if(!head){out.lyric='';out.art='';out.dynamic=''}if(!tail){out.slur=false;out.tie=false}return out}
function removeBars(d,first,last){
 const count=scoreDisplayBars(d,true),B=barLength(d)
 if(!Number.isInteger(first)||!Number.isInteger(last)||first<1||last<first||last>count)throw Error('Выберите существующие такты.')
 const out=clone(d),n=last-first+1,lo=(first-1)*B,hi=last*B
 const marks={}
 for(const [key,type] of Object.entries(d.barlines||{})){
  const b=+key
  if(b>=first-1&&b<=last)throw Error('Сначала проверьте и снимите особые тактовые черты на границах и внутри выделения.')
  marks[b>last?b-n:b]=type
 }
 if(d.barlines)out.barlines=marks
 for(const p of out.parts){
  let t=0
  p.events=p.events.filter(e=>{
   const start=t;t+=e.d
   if([lo,hi].some(edge=>start<edge&&(t>edge&&!e.placeholder||t===edge&&(e.tie||e.slur))))throw Error('Граница пересекает ноту, паузу или лигу. Сначала разделите её.')
   if(t<=lo||start>=hi)return true
   if(!e.placeholder)return false
   e.d=Math.max(0,lo-start)+Math.max(0,t-hi);return e.d>0
  })
 }
 if(out.speech)for(const s of out.speech){
  if(s.at==='end'||s.at<first-1)continue
  s.at=s.at<last?first-1:s.at-n
  if(s.at>=count-n)s.at='end'
 }
 return validate(out)
}
function copyBars(d,first,last,scope=-1){let B=barLength(d),total=scoreDisplayBars(d,true);if(!Number.isInteger(first)||!Number.isInteger(last)||first<1||last<first||last>total||last-first>=64)throw Error('Выберите существующие такты (до 64 за раз).');if(scope>=d.parts.length||scope< -1)throw Error('Не найдена партия.');let start=(first-1)*B,stop=last*B,parts=[];d.parts.forEach((p,i)=>{if(scope!==-1&&scope!==i)return;let pos=0,events=[];for(let e of p.events){let tail=pos+e.d,lo=Math.max(pos,start),hi=Math.min(tail,stop);if(hi>lo)events.push(clipEvent(e,hi-lo,lo===pos,hi===tail));pos=tail;if(pos>=stop)break}let sum=events.reduce((a,e)=>a+e.d,0);while(sum<stop-start){let n=Math.min(B-(sum%B),stop-start-sum);events.push(event([],n,{placeholder:true}));sum+=n}if(events.length){events[events.length-1].tie=false;events[events.length-1].slur=false}parts.push({index:i,name:p.name,events})});let frag={format:'velar-fragment-v1',num:d.num,den:d.den,bars:last-first+1,partCount:d.parts.length,scope,first,last,parts};if(scope===-1&&d.barlines){let marks={};for(let b=first;b<=last;b++){let t=barline(d,b);if(t!=='auto')marks[b-first+1]=t}if(Object.keys(marks).length)frag.barlines=marks}if(scope===-1&&d.speech)frag.speech=d.speech.filter(s=>s.at!=='end'&&s.at>=first-1&&s.at<last).map(s=>({...s,at:s.at-first+1}))
return frag}
function pasteBars(d,frag,after){let B=barLength(d),total=scoreDisplayBars(d,true);if(!frag||frag.format!=='velar-fragment-v1'||frag.num!==d.num||frag.den!==d.den||frag.partCount!==d.parts.length||!Number.isInteger(after)||after<0||after>total)throw Error('Фрагмент не совпадает с текущим размером или составом партий.');if(total+frag.bars>256)throw Error('В партитуре не может быть больше 256 тактов.');let out=clone(d),at=after*B,newDuration=frag.bars*B;for(let fp of frag.parts){let p=out.parts[fp.index],before=[],afterEvents=[],pos=0;for(let e of p.events){let end=pos+e.d;if(end<=at)before.push(e);else if(pos>=at)afterEvents.push(e);else{before.push(clipEvent(e,at-pos,true,false));afterEvents.push(clipEvent(e,end-at,false,true))}pos=end}let n=before.reduce((a,e)=>a+e.d,0);while(n<at){let q=Math.min(B-n%B,at-n);before.push(event([],q,{placeholder:true}));n+=q}if(before.length){before[before.length-1].tie=false;before[before.length-1].slur=false}let moved=clone(fp.events);if(moved.reduce((z,e)=>z+e.d,0)!==newDuration)throw Error('Некорректная длина копии.');p.events=[...before,...moved,...afterEvents];}if(frag.scope===-1){
 if(out.speech||frag.speech?.length)out.speech=[...(out.speech||[]).map(s=>s.at!=='end'&&s.at>=after?{...s,at:s.at+frag.bars}:s),...(frag.speech||[]).map(s=>({...s,at:after+s.at}))]
 let marks={};for(let [b,t] of Object.entries(d.barlines||{})){let n=Number(b);marks[n>after?n+frag.bars:n]=t}for(let [b,t] of Object.entries(cleanBarlines(frag.barlines))){let offset=Number(b);if(offset>0&&offset<=frag.bars)marks[after+offset]=t}if(Object.keys(marks).length)out.barlines=marks}return validate(out)}
function scoreDisplayBars(d,printing=false){let B=barLength(d),extra=Object.entries(d.barlines||{}).map(([b,t])=>Number(b)+(['repeat_start','repeat_both'].includes(t)?1:0));return Math.min(256,Math.max(printing?1:2,...extra,...(d.speech||[]).map(s=>s.at==="end"?0:s.at+1),...d.parts.map(p=>Math.ceil((length(p)+(printing?0:1))/B))))}
function focusRange(total,active,previous=null){total=clip(Math.round(total)||2,2,256);active=clip(Math.round(active)||0,0,total-1);let hi=total-2,start;if(Number.isInteger(previous)&&previous>=0&&previous<=hi&&active>=previous&&active<previous+2)start=previous;else start=clip(Math.floor(active/2)*2,0,hi);return {start,end:Math.min(total-1,start+1),active}}
function convertEventToRest(part,index){let e=part?.events?.[index];if(!e)return false;if(!e.p.length&&!e.placeholder)return false;e.p=[];e.placeholder=false;e.art='';e.slur=false;e.tie=false;let before=part.events[index-1];if(before){before.slur=false;before.tie=false;}return true}
return {LETTERS,KEYS,CLEFS,DUT,clone,clip,mod,create,validate,barLength,duration,length,keyAlter,pitch,midi,noteName,vexKey,fromMidi,naturalMidi,bottom,segments,durInfo,event,timeline,exportMidi,importMidi,exportXml,removeBars,copyBars,pasteBars,scoreDisplayBars,focusRange,advanceMeasure,fromMidiInKey,tonic,keyIntervals,changeKey,accidentalFor,BARLINES,barline,setBarline,repeatOrder,performanceTimeline,convertEventToRest}
});
