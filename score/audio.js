(function(root,factory){if(typeof module==='object')module.exports=factory();else root.ScoreAudio=factory()})(this,function(){
'use strict';
const RATE=22050;
function schedule(score,M,metro=false){
 let unit=60/score.tempo/8,notes=[],marks=[],lasts=0;
 for(let pi=0;pi<score.parts.length;pi++){let tl=M.performanceTimeline(score,score.parts[pi]),vol=.18;for(let i=0;i<tl.length;i++){let e=tl[i];if(e.dynamic)vol={pp:.055,p:.085,mp:.13,mf:.18,f:.23,ff:.29}[e.dynamic];lasts=Math.max(lasts,e.start+e.d);if(!e.p.length)continue;marks.push({part:pi,index:e.noteIndex??i,t:e.start*unit});if(i&&tl[i-1].tie&&JSON.stringify(tl[i-1].p)===JSON.stringify(e.p))continue;let end=e.start+e.d,tail=e;while(tail.tie&&tl[tail.index+1]&&JSON.stringify(tl[tail.index+1].p)===JSON.stringify(e.p)){tail=tl[tail.index+1];end+=tail.d}let f=(e.start%M.barLength(score)+end-e.start>M.barLength(score))?1:e.art==='staccato'?.48:e.art==='tenuto'?.98:e.slur?1:.94;e.p.forEach(n=>notes.push({f:440*Math.pow(2,(M.midi(n)-69)/12),t:e.start*unit,d:(end-e.start)*unit*f,v:vol*(e.art==='accent'?1.25:1)/Math.sqrt(e.p.length)}))}}
 if(metro){let beat=32/score.den,B=M.barLength(score);for(let t=0;t<lasts;t+=beat)notes.push({f:t%B===0?1350:880,t:t*unit,d:.055,v:t%B===0?.12:.07,tick:true})}
 return {notes,marks,length:lasts*unit}
}
function single(pitches,M,d=.23){d=Math.max(.10,Math.min(3,d));return {notes:pitches.map(n=>({f:440*Math.pow(2,(M.midi(n)-69)/12),t:0,d,v:.30/Math.sqrt(Math.max(1,pitches.length))})),marks:[],length:d}}
function wav(data,rate=RATE,max=600){
 if(!data||!Number.isFinite(data.length)||data.length<0||data.length>max)throw Error('Для совместимого воспроизведения длина партитуры не должна превышать '+Math.round(max/60)+' минут.');
 let n=Math.max(1,Math.ceil((data.length+.035)*rate)),mix=new Float32Array(n);
 for(let e of data.notes){if(!(e.f>0&&e.f<rate/2&&e.d>0&&e.t>=0&&e.v>0))continue;let s=Math.max(0,Math.round(e.t*rate)),len=Math.max(1,Math.round(e.d*rate)),end=Math.min(n,s+len),phase=2*Math.PI*e.f/rate,attack=Math.min(rate*.009,len*.18),release=Math.min(rate*.035,len*.40),third=e.f*3<rate/2;
if(!e.tick && (data.tone==='strings'||data.tone==='flute'||true)){
    const bow=data.tone==='strings',wind=data.tone==='flute',step=2*Math.PI*e.f/rate,rise=Math.min(len*.24,rate*(bow?.055:wind?.026:.005)),tail=Math.min(len*.34,rate*.065)
    for(let i=s;i<end;i++){
     const j=i-s,t=j/rate,x=step*j+(bow?.09:wind?.035:0)*Math.sin(33*t),env=Math.min(1,j/rise,(len-j)/tail)
     let a=Math.sin(x)
     if(e.f*2<rate*.47)a+=(bow?.43:wind?.07:.34*Math.exp(-4*t))*Math.sin(2*x)
     if(e.f*3<rate*.47)a+=(bow?.25:wind?.025:.18*Math.exp(-6*t))*Math.sin(3*x)
     mix[i]+=a*env*e.v*(bow?.70:wind?.9:Math.exp(-2*t))
    }
    continue
   }
 for(let i=s;i<end;i++){let j=i-s,env=Math.min(1,j/Math.max(1,attack),(len-j)/Math.max(1,release)),a=Math.sin(phase*j);if(!e.tick&&third)a=.86*a+.14*Math.sin(phase*j*3);mix[i]+=a*e.v*env*(e.tick?1:1-.20*j/len)}}
 let peak=0;for(const a of mix)peak=Math.max(peak,Math.abs(a));const gain=Math.min(1,.92/(peak||1));let bytes=new Uint8Array(44+n*2),view=new DataView(bytes.buffer);let tag=(i,s)=>{for(let k=0;k<s.length;k++)bytes[i+k]=s.charCodeAt(k)};
 tag(0,'RIFF');view.setUint32(4,36+n*2,true);tag(8,'WAVE');tag(12,'fmt ');view.setUint32(16,16,true);view.setUint16(20,1,true);view.setUint16(22,1,true);view.setUint32(24,rate,true);view.setUint32(28,rate*2,true);view.setUint16(32,2,true);view.setUint16(34,16,true);tag(36,'data');view.setUint32(40,n*2,true);
 for(let i=0;i<n;i++)view.setInt16(44+i*2,Math.round(Math.max(-1,Math.min(1,mix[i]*gain))*32767),true);return bytes;
}
return {RATE,schedule,single,wav}
});
