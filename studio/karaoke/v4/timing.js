(function(root){
'use strict';
const valid=t=>Number.isFinite(t)&&t>=0;
const words=text=>String(text).trim().split(/\s+/u).filter(Boolean);
const vowel=/[аеёиоуыэюяaeiouyäöåüàéèêëïîôùû]/iu;
function splitWord(word){
  const chars=Array.from(word), hits=[];
  chars.forEach((c,i)=>{if(vowel.test(c))hits.push(i)});
  if(hits.length<2)return [word];
  const cuts=[0];
  for(let i=1;i<hits.length;i++){
    let cut=hits[i],prev=hits[i-1];
    // Keep an onset consonant with the following vowel, and soft signs with their consonant.
    if(cut-prev>1&&!/[йьъ]/iu.test(chars[cut-1]))cut--;
    cuts.push(cut);
  }
  cuts.push(chars.length);
  return cuts.slice(0,-1).map((a,i)=>chars.slice(a,cuts[i+1]).join('')).filter(Boolean);
}
function groups(line){
  if(line.instrumental)return [];
  let ws=words(line.text);
  if(Array.isArray(line.syllables)&&line.syllables.length===ws.length&&line.syllables.every((v,i)=>Array.isArray(v)&&v.length&&v.every(s=>typeof s==='string'&&s.length)&&v.join('')===ws[i]))return line.syllables;
  return ws.map(splitWord);
}
function segments(line){
  return groups(line).flatMap((g,word)=>g.map((text,i)=>({text,word,first:i===0})));
}
function parseBoundaries(text,line){
  const result=words(text).map(w=>w.split('·'));
  const original=words(line.text);
  if(result.length!==original.length||!result.every((g,i)=>g.every(Boolean)&&g.join('')===original[i]))return null;
  return result;
}
function timeline(line,end){
  const seg=segments(line),n=seg.length,start=line.start;
  if(!valid(start)||!valid(end)||end<=start||!n)return [];
  // At a shared boundary, an explicit end and the following explicit start
  // can differ: the difference is intentional silence, not sung text.
  const events=[{p:0,t:start,kind:'start'},{p:n,t:end,kind:'end'}];
  for(let i=0;i<n;i++){
    const s=seg[i],manual=line.syllableTimes?.[i],word=s.first?line.words?.[s.word]:null;
    const t=valid(manual)?manual:word;
    if(valid(t)&&t>=start&&t<end)events.push({p:i,t,kind:'start'});
    const last=i===n-1||seg[i+1].word!==s.word;
    const se=line.syllableEnds?.[i],we=last?line.wordEnds?.[s.word]:null,e=valid(se)?se:we;
    if(valid(e)&&e>start&&e<=end)events.push({p:i+1,t:e,kind:'end'});
  }
  // Prefer manually marked start for first syllable; for a final explicit
  // word/syllable end, leave trailing silence even before the line ends.
  const byKey=new Map();for(const e of events)byKey.set(e.p+':'+e.kind,e);
  const ordered=[...byKey.values()].sort((a,b)=>a.p-b.p||(a.kind==='end'?-1:1));
  const anchors=[];for(const e of ordered){if(!anchors.length||e.t>=anchors.at(-1).t)anchors.push(e)}
  function at(p,side){
    const same=anchors.filter(x=>x.p===p);
    if(same.length)return (side==='start'?same.at(-1):same[0]).t;
    let a=anchors.filter(x=>x.p<p).at(-1),b=anchors.find(x=>x.p>p);
    if(!a)return start;if(!b)return end;
    return a.t+(b.t-a.t)*(p-a.p)/(b.p-a.p);
  }
  return seg.map((s,i)=>({...s,start:at(i,'start'),end:Math.max(at(i,'start'),at(i+1,'end'))}));
}
const fraction=(s,t)=>Math.max(0,Math.min(1,(t-s.start)/Math.max(.001,s.end-s.start)));
// Display and parsing share centisecond precision with the media marker.
function formatTime(n,dec=false){n=Math.max(0,Number(n)||0);const units=dec?Math.round(n*100):Math.floor(n)*100,m=Math.floor(units/6000),sec=Math.floor(units/100)%60,cs=units%100;return String(m).padStart(2,'0')+':'+String(sec).padStart(2,'0')+(dec?'.'+String(cs).padStart(2,'0'):'')}
function parseTime(value){let t=String(value??'').trim().replace(',','.');if(!t)return null;let n;if(/^\d+(?:\.\d{1,3})?$/.test(t))n=Number(t);else{let m=t.match(/^(\d+):([0-5]?\d)(?:\.(\d{1,3}))?$/);if(!m)return NaN;n=Number(m[1])*60+Number(m[2])+Number('0.'+(m[3]||0))}return Number.isFinite(n)?Math.round(n*100)/100:NaN}
// Determine the lyric-list position from the actual playback time. For an
// incomplete timeline use an explicit placement when the intended order is unknown.
function planInsertion(lines,start,end,duration,placement='auto',selected=0){
  if(start!==null&&(!valid(start)||(duration>0&&start>=duration))||end!==null&&(!valid(end)||!valid(start)||end<=start||(duration>0&&end>duration)))return {error:'Проверь время начала и конца.'};
  const timed=lines.map((l,i)=>({l,i})).filter(x=>valid(x.l.start));
  let i,uncertain=false;
  if(placement==='intro')i=0;
  else if(placement==='outro')i=lines.length;
  else if(placement==='before')i=Math.max(0,Math.min(lines.length,selected));
  else if(!valid(start)||!timed.length){i=Math.max(0,Math.min(lines.length,selected));uncertain=!!lines.length}
  else {const next=timed.find(x=>x.l.start>=start);if(next)i=next.i;else {i=timed.at(-1).i+1;uncertain=i<lines.length}}
  const prev=timed.filter(x=>x.i<i).at(-1)?.l,next=timed.find(x=>x.i>=i)?.l;
  if(valid(start)){
    if(prev&&start<=prev.start||next&&start>=next.start)return {error:'Выбрано время начала уже существующей строки или неверное место. Измени время.'};
    if(prev){const starts=[...(prev.words||[]),...(prev.syllableTimes||[])].filter(valid),ends=[...(prev.wordEnds||[]),...(prev.syllableEnds||[])].filter(valid);if(valid(prev.end)&&start<prev.end||starts.some(t=>t>=start)||ends.some(t=>t>start))return {error:'Время пересекается с размеченным пением предыдущей строки. Уточни её конец или выбери другое время.'}}
    if(valid(end)&&next&&end>next.start)return {error:'Конец выходит за начало следующей строки.'};
  }
  return {index:i,kind:i===0?'Интро':i===lines.length?'Аутро':'Распевка',uncertain}
}
const api={words,splitWord,groups,segments,parseBoundaries,timeline,fraction,formatTime,parseTime,planInsertion};
if(typeof module!=='undefined')module.exports=api;else root.KaraokeTiming=api;
})(typeof globalThis!=='undefined'?globalThis:this);
