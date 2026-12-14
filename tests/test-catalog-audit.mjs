import assert from 'node:assert/strict';
globalThis.window={};
await import('../studio/catalog-audit.js');
const {audit,read}=window.VMMCatalogAudit;
const a=Object.freeze({id:'a',title:'Test',artist:'Singer',isrc:'US-ABC-12-12345',upc:'036000291452'});
const b={...a,id:'b',title:' test ',isrc:'usabc1212345'};
const r=audit([a,b,{id:'c',isrc:'?',upc:'036000291453'},{}],
  [{catalogId:'a',driveFileId:'file'},{catalogId:'b',driveFileId:'file',archived:true}]);
assert.deepEqual([r.total,r.isrc,r.upc,r.shared,r.reused,r.similar],[4,2,2,1,1,1]);
assert.equal(r.missing.audio,3);
assert.equal(r.missing.isrc,1);
assert.equal(r.issues[0].notes.some(x=>x.startsWith('Проверить')),false);
assert.equal(r.issues[2].notes.filter(x=>x.startsWith('Проверить')).length,2);
assert.equal(audit([a,{...b,title:'Other',isrc:''}],[]).similar,0);
const docs=Array.from({length:1201},(_,id)=>({id:String(id),data:()=>({id:'wrong'})}));
let offset=0;
const query={
  collection(){return this},orderBy(){return this},limit(n){assert.equal(n,250);return this},
  startAfter(d){offset=Number(d.id)+1;return this},
  async get(options){
    assert.equal(options.source,'server');
    const page=docs.slice(offset,offset+250);
    return {docs:page,size:page.length,metadata:{}};
  }
};
assert.equal((await read(query,'vmm_catalog','id'))[1200].id,'1200');
query.get=async()=>({metadata:{fromCache:true}});
await assert.rejects(read(query),/Unconfirmed/);
query.get=async()=>{throw Error('denied')};
await assert.rejects(read(query),/denied/);
console.log('Catalog audit passed');
