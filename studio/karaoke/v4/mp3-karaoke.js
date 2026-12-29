(function(root){
'use strict';
const enc=new TextEncoder(),utf=s=>enc.encode(String(s)),ascii=b=>String.fromCharCode(...b),zero=new Uint8Array([0]),MAX=12*1024*1024,KEY='VELAR_KARAOKE_V1';
const sync=n=>new Uint8Array([(n>>>21)&127,(n>>>14)&127,(n>>>7)&127,n&127]);
const readSync=(b,o)=>((b[o]&127)<<21)|((b[o+1]&127)<<14)|((b[o+2]&127)<<7)|(b[o+3]&127);
const be=n=>new Uint8Array([(n>>>24)&255,(n>>>16)&255,(n>>>8)&255,n&255]);
const u32=(b,o)=>new DataView(b.buffer,b.byteOffset,b.byteLength).getUint32(o,false);
function concat(parts){let a=new Uint8Array(parts.reduce((n,x)=>n+x.length,0)),p=0;for(let x of parts){a.set(x,p);p+=x.length}return a}
function frame(id,data){return concat([utf(id),sync(data.length),new Uint8Array(2),data])}
function textFrame(id,t){return frame(id,concat([new Uint8Array([3]),utf(t)]))}
function hasHeader(b){return b.length>=10&&ascii(b.slice(0,3))==='ID3'&&b[3]>=2&&b[3]<=4&&![...b.slice(6,10)].some(n=>n>127)}
function audioStart(b){return hasHeader(b)?10+readSync(b,6)+(b[3]===4&&(b[5]&16)?10:0):0}
function isMP3Frame(b,i=0){return i+4<=b.length&&b[i]===255&&(b[i+1]&224)===224&&((b[i+1]>>3)&3)!==1&&((b[i+1]>>1)&3)===1&&(b[i+2]>>4)>0&&(b[i+2]>>4)<15&&((b[i+2]>>2)&3)!==3}
async function inspect(blob){let h=new Uint8Array(await blob.slice(0,10).arrayBuffer()),off=audioStart(h);if(off>=blob.size||off>MAX)throw Error('Слишком большой или повреждённый заголовок MP3');let bytes=new Uint8Array(await blob.slice(off,off+4096).arrayBuffer());return {offset:off,mp3:isMP3Frame(bytes)}} 
function buildTag(p,cover,language='rus',cues=[]){
 let f=[textFrame('TIT2',p.title||''),textFrame('TPE1',p.artist||'')];
 const payload={version:1,project:p};delete payload.project.audioData;delete payload.project.backgroundData;
 f.push(frame('TXXX',concat([new Uint8Array([3]),utf(KEY),zero,utf(JSON.stringify(payload))])));
 if(p.raw)f.push(frame('USLT',concat([new Uint8Array([3]),utf(language),zero,utf(p.raw)])));
 if(cues.length){
  let entries=[];for(let c of cues){if(!Number.isFinite(c.time)||c.time<0||c.time>4294967295)continue;entries.push(utf(c.text),zero,be(Math.round(c.time)))}
  f.push(frame('SYLT',concat([new Uint8Array([3]),utf(language),new Uint8Array([2,1]),utf('Velar Karaoke'),zero,...entries])));
 }
 if(cover){if(!/^image\/(jpeg|png)$/.test(cover.mime))throw Error('Обложка должна быть JPEG или PNG');f.push(frame('APIC',concat([new Uint8Array([3]),utf(cover.mime),zero,new Uint8Array([3]),utf('Karaoke background'),zero,cover.bytes])))}
 let body=concat(f);if(body.length>MAX)throw Error('Метаданные слишком велики');return concat([utf('ID3'),new Uint8Array([4,0,0]),sync(body.length),body])
}
async function packageMp3(blob,p,cover,cues,language){let info=await inspect(blob);if(!info.mp3)throw Error('Исходные данные не MP3');let tag=buildTag(p,cover,language,cues);return new Blob([tag,blob.slice(info.offset)],{type:'audio/mpeg'})}
function decode(b,encoding){try{return new TextDecoder(encoding===0?'windows-1252':encoding===1?'utf-16':encoding===2?'utf-16be':'utf-8').decode(b).replace(/^\uFEFF/,'').replace(/\0+$/,'')}catch(e){return ''}}
function splitTerm(b,e,from){let step=e===1||e===2?2:1;for(let i=from;i+step<=b.length;i+=step){if(b[i]===0&&(step===1||b[i+1]===0))return {text:decode(b.slice(from,i),e),next:i+step}}return {text:decode(b.slice(from),e),next:b.length}}
async function read(blob){
 let head=new Uint8Array(await blob.slice(0,10).arrayBuffer()),out={};if(!hasHeader(head))return out;let size=readSync(head,6),ver=head[3];if(size>MAX||size+10>blob.size||ver<3)return out;if(head[5]&128)return out; // unsupported global unsynchronisation: never misinterpret data
 let b=new Uint8Array(await blob.slice(10,10+size).arrayBuffer()),i=0;
 if(head[5]&64){if(b.length<4)return out;i=ver===4?readSync(b,0):4+u32(b,0)}
 while(i+10<=b.length){
  let id=ascii(b.slice(i,i+4));if(!/^[A-Z0-9]{4}$/.test(id))break;let len=ver===4?readSync(b,i+4):u32(b,i+4),flags=b[i+9];i+=10;if(len<1||i+len>b.length)break;let data=b.slice(i,i+len);i+=len;if(flags)continue;let e=data[0];if(e>3)continue;
  if(id==='TIT2')out.title=decode(data.slice(1),e);else if(id==='TPE1')out.artist=decode(data.slice(1),e);
  else if(id==='TXXX'){let k=splitTerm(data,e,1);if(k.text===KEY){try{let p=JSON.parse(decode(data.slice(k.next),e));if(p.version===1&&p.project?.version===1)out.project=p}catch(err){}}}
  else if(id==='USLT'){let d=splitTerm(data,e,4);out.lyrics=decode(data.slice(d.next),e)}
  else if(id==='APIC'){let mime=splitTerm(data,0,1),type=data[mime.next],desc=splitTerm(data,e,mime.next+1),img=data.slice(desc.next),m=mime.text.toLowerCase();if(img.length&&img.length<=8*1024*1024&&/^image\/(jpeg|png)$/.test(m)&&(!out.cover||type===3)){let jpeg=img[0]===255&&img[1]===216,png=img[0]===137&&img[1]===80&&img[2]===78&&img[3]===71;if(jpeg||png)out.cover=new Blob([img],{type:jpeg?'image/jpeg':'image/png'})}}
 }
 return out
}
const api={inspect,read,buildTag,packageMp3,audioStart,isMP3Frame};if(typeof module!=='undefined')module.exports=api;else root.KaraokeMP3=api;
})(typeof globalThis!=='undefined'?globalThis:this);
