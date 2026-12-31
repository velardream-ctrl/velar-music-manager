(()=>{
const enc=new TextEncoder();
const u16=n=>[n&255,n>>>8&255],u32=n=>[...u16(n),...u16(n>>>16)];
function zip(files){
 const parts=[],dir=[];let offset=0;
 for(const [name,value] of Object.entries(files)){
  const data=enc.encode(value),key=enc.encode(name);
  let crc=-1;
  for(const x of data){crc^=x;for(let j=0;j<8;j++)crc=(crc>>>1)^((crc&1)?0xedb88320:0)}
  const base=[...u16(20),0,0,0,0,0,0,33,0,...u32(~crc),...u32(data.length),...u32(data.length),...u16(key.length),0,0];
  const header=Uint8Array.from([80,75,3,4,...base,...key]);
  parts.push(header,data);
  dir.push(80,75,1,2,20,0,...base,...Array(10).fill(0),...u32(offset),...key);
  offset+=header.length+data.length
 }
 const count=u16(parts.length/2);
 return new Blob([...parts,Uint8Array.from(dir),Uint8Array.from([80,75,5,6,0,0,0,0,...count,...count,...u32(dir.length),...u32(offset),0,0])])
}
window.vdDocx=text=>{
 const ns='http://schemas.openxmlformats.org/';
 const esc=s=>s.replace(/[\x00-\x08\x0b\x0c\x0e-\x1f\ufffe\uffff]/g,'�').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
 const ps=text.split(/\r\n?|\n/).map(s=>'<w:p><w:r><w:t xml:space="preserve">'+esc(s).replaceAll('\t','</w:t><w:tab/><w:t xml:space="preserve">')+'</w:t></w:r></w:p>').join('');
 return zip({
 '[Content_Types].xml':'<Types xmlns="'+ns+'package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>',
 '_rels/.rels':'<Relationships xmlns="'+ns+'package/2006/relationships"><Relationship Id="rId1" Type="'+ns+'officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>',
 'word/document.xml':'<w:document xmlns:w="'+ns+'wordprocessingml/2006/main"><w:body>'+ps+'<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1134" w:right="1134" w:bottom="1134" w:left="1134" w:header="0" w:footer="0" w:gutter="0"/></w:sectPr></w:body></w:document>'
 })
};
window.vdWordsPrint=text=>{
 const el=document.createElement('pre');el.id='vdPrintText';el.textContent=text;
 document.body.append(el);document.body.classList.add('vdPrinting');
 const clear=()=>{el.remove();document.body.classList.remove('vdPrinting');removeEventListener('afterprint',clear)};
 addEventListener('afterprint',clear);
 try{window.print()}catch(e){clear();throw e}
};
})();
