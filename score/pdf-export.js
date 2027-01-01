/* Client-only A4 PDF writer for clean, high-resolution score systems.
   No resources, fonts or score data leave the device. */
(function(root){
'use strict';
const MM=72/25.4,DEFAULT_DPI=288;
const dimensions=landscape=>({width:(landscape?297:210)*MM,height:(landscape?210:297)*MM,marginX:12*MM,marginY:13*MM});
function wrap(ctx,value,width){
 let lines=[],line='';
 const words=String(value||'').trim().split(/\s+/).filter(Boolean);
 for(const word of words){
  if(ctx.measureText(line?line+' '+word:word).width<=width){line=line?line+' '+word:word;continue}
  if(line){lines.push(line);line=''}
  for(const c of Array.from(word)){if(line&&ctx.measureText(line+c).width>width){lines.push(line);line=''}line+=c}
 }
 if(line)lines.push(line);return lines;
}
function header(ctx,spec,width){
 const out=[];let y=0;
 function block(value,font,size,step){
  if(!value)return;ctx.font=font;
  for(const line of wrap(ctx,value,width)){out.push({line,font,y:y+size});y+=step}
 }
 block(spec.title||'Без названия','bold 20px Georgia, serif',20,25);
 if(spec.author)block(spec.author,'12px Georgia, serif',12,17);
 if(spec.partName)block('Партия: '+spec.partName,'11px Georgia, serif',11,15);
 return {items:out,height:y+12};
}
function asBlob(canvas){
 if(typeof canvas.toBlob==='function')return new Promise((resolve,reject)=>canvas.toBlob(b=>b&&b.size?resolve(b):reject(Error('Не удалось сохранить изображение страницы.')),'image/jpeg',.97));
 let s=canvas.toDataURL('image/jpeg',.97);if(s.indexOf('data:image/jpeg;base64,')!==0)return Promise.reject(Error('Браузер не смог подготовить изображение страницы.'));
 let v=atob(s.split(',')[1]),bytes=new Uint8Array(v.length);for(let i=0;i<v.length;i++)bytes[i]=v.charCodeAt(i);return Promise.resolve(new Blob([bytes],{type:'image/jpeg'}));
}
function bytesOf(blob){if(blob.arrayBuffer)return blob.arrayBuffer().then(a=>new Uint8Array(a));return new Promise((resolve,reject)=>{let r=new FileReader();r.onload=()=>resolve(new Uint8Array(r.result));r.onerror=()=>reject(Error('Не удалось прочитать изображение страницы.'));r.readAsArrayBuffer(blob)})}
function svgImage(original,width,height){
 return new Promise((resolve,reject)=>{
  const svg=original.cloneNode(true);
  svg.querySelectorAll('.print-hide,.hit,.selected-bg,.active-measure,.guideVeil,.guideTip,.guidePad').forEach(n=>n.remove());
  // SVG images have their own document; use explicit fonts, dimensions and print colours.
  svg.setAttribute('xmlns','http://www.w3.org/2000/svg');svg.setAttribute('width',String(width));svg.setAttribute('height',String(height));
  svg.removeAttribute('style');svg.setAttribute('font-family','Georgia, serif');
  svg.querySelectorAll('.part-label').forEach(n=>{n.setAttribute('fill','#000');n.setAttribute('font-family','sans-serif')});
  const xml=new XMLSerializer().serializeToString(svg),url=URL.createObjectURL(new Blob([xml],{type:'image/svg+xml;charset=utf-8'})),img=new Image();
  const done=()=>URL.revokeObjectURL(url);
  img.onload=()=>{done();resolve(img)};img.onerror=()=>{done();reject(Error('Не удалось подготовить нотную систему для PDF.'))};img.src=url;
 });
}
// All structural strings are ASCII, and each binary stream has a byte count and
// exact xref offset. JPEG data stays binary: no data-URI expansion in the PDF.
function makePdf(pages,width,height){
 let chunks=[],offsets=[0],offset=0;
 function push(v){if(typeof v==='string'){let b=new Uint8Array(v.length);for(let i=0;i<v.length;i++)b[i]=v.charCodeAt(i);v=b}chunks.push(v);offset+=v.byteLength}
 function obj(n,body,stream){offsets[n]=offset;push(n+' 0 obj\n'+body);if(stream){push('\nstream\n');push(stream);push('\nendstream')}push('\nendobj\n')}
 const num=v=>String(Math.round(v*100000)/100000),w=num(width),h=num(height),ids=pages.map((_,i)=>3+3*i);
 push('%PDF-1.4\n%\xe2\xe3\xcf\xd3\n');obj(1,'<< /Type /Catalog /Pages 2 0 R >>');obj(2,'<< /Type /Pages /Count '+pages.length+' /Kids ['+ids.map(i=>i+' 0 R').join(' ')+'] >>');
 pages.forEach((p,i)=>{const a=ids[i],s='q\n'+w+' 0 0 '+h+' 0 0 cm\n/Im0 Do\nQ';obj(a,'<< /Type /Page /Parent 2 0 R /MediaBox [0 0 '+w+' '+h+'] /Resources << /XObject << /Im0 '+(a+1)+' 0 R >> >> /Contents '+(a+2)+' 0 R >>');obj(a+1,'<< /Type /XObject /Subtype /Image /Width '+p.width+' /Height '+p.height+' /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length '+p.bytes.length+' >>',p.bytes);obj(a+2,'<< /Length '+s.length+' >>',s)});
 const start=offset,count=offsets.length;push('xref\n0 '+count+'\n0000000000 65535 f \n');for(let i=1;i<count;i++)push(String(offsets[i]).padStart(10,'0')+' 00000 n \n');push('trailer\n<< /Size '+count+' /Root 1 0 R >>\nstartxref\n'+start+'\n%%EOF\n');return new Blob(chunks,{type:'application/pdf'});
}
async function exportPdf(systems,spec,progress=()=>{},isActive=()=>true,dpi=DEFAULT_DPI){
 if(!systems.length)throw Error('Партитура не содержит нотных систем.');
 const {width,height,marginX,marginY}=dimensions(!!spec.landscape),usableW=width-2*marginX,bottom=height-marginY;
 let canvas=document.createElement('canvas'),scale=dpi/72,pages=[],ctx,y;
 // A4 at 288 dpi is under 9 megapixels. Render one page at a time.
 function start(first){
  canvas.width=Math.ceil(width*scale);canvas.height=Math.ceil(height*scale);ctx=canvas.getContext('2d',{alpha:false});if(!ctx)throw Error('Недостаточно памяти для PDF.');
  ctx.scale(canvas.width/width,canvas.height/height);ctx.fillStyle='#fff';ctx.fillRect(0,0,width,height);ctx.fillStyle='#000';ctx.textBaseline='alphabetic';y=marginY;
  if(first){const head=header(ctx,spec,usableW);ctx.textAlign='center';for(const line of head.items){ctx.font=line.font;ctx.fillText(line.line,width/2,y+line.y)}y+=head.height}
 }
 async function finish(){
  if(!isActive())throw Error('Отменено.');
  const bytes=await bytesOf(await asBlob(canvas));if(bytes[0]!==255||bytes[1]!==216)throw Error('Изображение страницы имеет неверный формат.');pages.push({width:canvas.width,height:canvas.height,bytes});
  // Yield and release the page backing store before the next page.
  canvas.width=1;canvas.height=1;
 }
 try{
  start(true);
  for(let i=0;i<systems.length;i++){
   if(!isActive())throw Error('Отменено.');
   const svg=systems[i],vb=svg.getAttribute('viewBox').split(/\s+/).map(Number),sw=vb[2],sh=vb[3];if(!Number.isFinite(sw)||!Number.isFinite(sh)||sw<=0||sh<=0)throw Error('Неверные размеры нотной системы.');
   let w=usableW,h=sh*w/sw;
   // Never split a system; if it is taller than one page scale it proportionally.
   if(i>0&&y>marginY+.1&&y+h>bottom){await finish();start(false)}
   if(y+h>bottom){h=Math.max(1,bottom-y);w=h*sw/sh}
   const img=await svgImage(svg,Math.max(1,Math.ceil(w*scale)),Math.max(1,Math.ceil(h*scale)));
   if(!isActive())throw Error('Отменено.');
   ctx.drawImage(img,(width-w)/2,y,w,h);img.removeAttribute('src');y+=h+4;progress(i+1,systems.length);
  }
  await finish();return {blob:makePdf(pages,width,height),pageCount:pages.length,dpi};
 }finally{canvas.width=1;canvas.height=1}
}
// Some older mobile browsers have a smaller canvas memory budget. Retry only
// when the page backing store/encoding failed (not on cancellation or SVG errors).
async function exportWithFallback(systems,spec,progress,isActive){
 try{return await exportPdf(systems,spec,progress,isActive)}catch(e){
  if(!/изображение страницы|памяти для PDF/.test(String(e?.message||''))||isActive&&!isActive())throw e;
  return exportPdf(systems,spec,progress,isActive,192);
 }
}
root.ScorePdf={dimensions,exportPdf:exportWithFallback};
})(window);
