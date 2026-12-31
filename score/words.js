(function(){
'use strict';
function split(text,lang){
 const vowels={ru:'аеёиоуыэюя',fi:'aeiouyäö',en:'aeiouy'}[lang];
 const pairs='ai ei oi ui yi äi öi au eu iu ou ey äy öy ie uo yö'.split(' ');
 return text.replace(/\p{L}+/gu,word=>{
  const s=word.toLowerCase(),cuts=[];
  let prev=-1;
  for(let i=0;i<s.length;i++){
   if(!vowels.includes(s[i]))continue;
   if(lang==='en'&&i===s.length-1&&s[i]==='e'&&prev>=0&&!s.endsWith('le'))break;
   if(prev>=0){
    let gap=i-prev;
    const joined=gap===1&&(lang==='en'||lang==='fi'&&(s[i]===s[prev]||pairs.includes(s.slice(prev,i+1))));
    if(!joined){
     let cut=gap===1?i:i-1;
     if(lang==='en'&&gap>2&&/^(sh|th|ph|ch)$/.test(s.slice(i-2,i)))cut--;
     if(lang==='ru'&&'ьъй'.includes(s[cut]))cut++;
     cuts.push(cut);
    }
   }
   prev=i;
  }
  for(const n of cuts.reverse())word=word.slice(0,n)+'·'+word.slice(n);
  return word;
 });
}
function units(text){
 const out=[];
 for(const word of text.trim().split(/\s+/u)){
  if(!word)continue;
  if(!/[\p{L}\p{N}]/u.test(word)&&out.length){out[out.length-1]+=' '+word;continue}
  const parts=word.split('·');
  if(parts.some(x=>!x))throw Error('Уберите пустой слог.');
  parts.forEach((x,i)=>out.push(x+(i+1<parts.length?'-':'')));
 }
 if(out.some(x=>x.length>100))throw Error('На одну ноту можно назначить до 100 символов.');
 return out;
}
function join(events){
 let s='';
 for(const {lyric} of events){
  const t=lyric.trim();if(!t)continue;
  if(/[-‐\u00ad]$/.test(s)&&/^\p{L}/u.test(t))s=s.slice(0,-1);
  else if(s&&!/^[.,!?;:…»)]/.test(t)&&!/[«(]$/.test(s))s+=' ';
  s+=t;
 }
 return s;
}
function rtf(text){
 return '{\\rtf1\\ansi\\uc1\\fs24 '+text.replace(/[\\{}\n\u0080-\uffff]/g,c=>{
  const n=c.charCodeAt(0);
  return c==='\n'?'\\par\n':n<128?String.fromCharCode(92)+c:'\\u'+(n>32767?n-65536:n)+'?';
 })+'}';
}
const sources=new WeakMap();
function open({track,valid,apply,save,modal,close}){
 const root=document.createElement('div');root.className='words';
 function add(tag,text,parent=root){
  const e=document.createElement(tag);e.textContent=text;parent.append(e);return e;
 }
 function action(label,fn,parent=root){let b=add('button',label,parent);b.type='button';b.onclick=fn;return b}
 function area(label,rows){
  let a=add('textarea','',add('label',label));a.rows=rows;a.spellcheck=false;return a
 }
 add('small','Партия «'+track.name+'». Текст обрабатывается на устройстве.');
 const tabs=add('div',''),out=add('section',''),input=add('section','');
 function tab(importing){out.hidden=importing;input.hidden=!importing}
 action('Текст и файлы',()=>tab(false),tabs);action('Слоги из текста',()=>tab(true),tabs);
 const editor=area('Текст без нот · проверьте дефисы и строки',7);
 out.append(editor.parentNode);editor.value=join(track.events);
 const headings=add('div','',out);
 for(const h of ['Куплет','Припев'])action('+ '+h,()=>{
  let i=editor.selectionStart;
  editor.setRangeText((i?'\n\n':'')+h+'\n',i,i,'end');editor.focus()
 },headings);
 const files=add('div','',out),note=add('small','',out);
 action('Скачать DOCX',()=>save('lyrics.docx',window.vdDocx(editor.value),'application/vnd.openxmlformats-officedocument.wordprocessingml.document'),files);
 action('Печать текста / PDF',()=>window.vdWordsPrint(editor.value),files);
 action('Копировать',async()=>{try{await navigator.clipboard.writeText(editor.value);note.textContent='Скопировано'}catch{editor.focus();editor.select();note.textContent='Скопируйте выделенный текст вручную.'}},files);
 action('Word · RTF',()=>save('lyrics.rtf',rtf(editor.value),'application/rtf'),files);
 action('TXT',()=>save('lyrics.txt',editor.value,'text/plain;charset=utf-8'),files);
 add('small','После назначения исходник доступен в этой вкладке до смены партии или перезагрузки. Скачайте его отдельно. Разметку сохраните до закрытия окна. В партитуре сохраняются только назначенные слоги.',input);
 const src=area('Вставьте строки без заголовков',3);input.append(src.parentNode);src.value=sources.get(track)||"";
 const controls=add('div','',input),lang=add('select','',controls);
 lang.setAttribute('aria-label','Язык');
 for(const l of ['ru','fi','en'])add('option',l.toUpperCase(),lang).value=l;
 action('Скачать исходник',()=>save('source.txt',src.value,'text/plain;charset=utf-8'),controls);
 const preview=area('Исправьте слоги · точка между слогами, пробел между словами',4);input.append(preview.parentNode);
 const start=add('input','',add('label','Начать с события №',input));start.type='number';start.value=start.min=1;start.max=track.events.length;
 const info=add('small','',input),mapping=add('pre','',input);
 const commit=action('Назначить на свободные ноты',()=>{
  const plan=refresh();if(!plan)return;
  sources.set(track,src.value);apply(plan);close()
 },input);
 let original=null;
 function refresh(){
  commit.disabled=true;mapping.textContent='';
  if(!valid()){info.textContent='Партитура изменилась. Откройте окно заново.';return}
  if(original!==src.value||!preview.value.trim()){info.textContent='Нажмите «Разделить» и проверьте результат.';return}
  let words;try{words=units(preview.value)}catch(e){info.textContent=e.message;return}
  if(!start.checkValidity()||!start.value){info.textContent='Проверьте номер события.';return}
  // Do not split a word across an existing lyric.
  const slots=[];
  let run=[];
  function flush(){
   let used=0;
   while(slots.length<words.length){
    let n=1;
    while(slots.length+n<words.length&&words[slots.length+n-1].endsWith('-'))n++;
    if(used+n>run.length)break;
    slots.push(...run.slice(used,used+n));used+=n;
   }
   run=[];
  }
  let free=0;
  track.events.forEach((e,i)=>{
   if(e.lyric){flush();return}
   if(i+1>=+start.value&&e.p.length&&!e.placeholder&&!track.events[i-1]?.tie){
    run.push(i);free++;
   }
  });
  flush();
  info.textContent='Слогов '+words.length+' · свободных нот '+free+(slots.length<words.length?' · нужны свободные ноты подряд':'');
  mapping.textContent=words.map((x,i)=>(i<slots.length?slots[i]+1:'—')+'  '+x).join('\n');
  if(words.length&&words.length<=slots.length){commit.disabled=false;return words.map((text,i)=>[slots[i],text])}
 }
 action('Разделить',()=>{
  if(src.value.includes('·')){info.textContent='Символ · зарезервирован для границы слога.';return}
  original=src.value;preview.value=split(original,lang.value);refresh()
 },controls);
 src.oninput=preview.oninput=start.oninput=refresh;
 lang.onchange=()=>{original=null;refresh()};
 action('Отмена',close);tab(false);refresh();modal('Текст песни',root);
 return text=>{tab(true);src.value=text;refresh();src.focus()};
}
window.ScoreWords={open,join,split,units,rtf};
})();
