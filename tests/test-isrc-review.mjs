import assert from 'node:assert/strict';
import {webcrypto} from 'node:crypto';
import {readFileSync} from 'node:fs';
globalThis.window={};
if(!globalThis.crypto)globalThis.crypto=webcrypto;
await import('../studio/isrc-review.js');
const {decode,plan,apply}=window.VMMIsrcReview;
await assert.rejects(decode(new Uint8Array([0])));
const row={artist:'Artist',title:'Title',upc:'000000000000',sourceRow:4,was:'62',isrc:'USABC1212345'};
const track={...row,id:'one',isrc:62};
const changes=plan([row],[track]);
for(const tracks of [[],[track,track],[{...track,isrc:row.isrc}],[{...track,title:'Other'}],[track,{isrc:row.isrc}]]){
  assert.throws(()=>plan([row],tracks));
}
const writes=[];
let saved=false,live=track;
const db={collection:name=>({doc:id=>name+'/'+id}),runTransaction:fn=>fn({
  get:ref=>ref.startsWith('vmm_audit/')?{exists:saved}:{data:()=>live},
  update:(ref,data)=>writes.push([ref,data]),set:(ref,data)=>writes.push([ref,data])
})};
const run=()=>apply(db,changes,'tester',()=>1);
live={...track,isrc:'changed'};
await assert.rejects(run());
assert.equal(writes.length,0);
live=track;
await run();
assert.deepEqual(writes[0],['vmm_catalog/one',{isrc:row.isrc,updatedBy:'tester',updatedAt:1}]);
assert.equal(writes[1][1].changes[0].before,62);
saved=true;
await assert.rejects(run());
assert.equal(writes.length,2);
if(process.argv[2]){
  const rows=await decode(readFileSync(process.argv[2]));
  const tracks=JSON.parse(readFileSync(process.argv[3]));
  assert.equal(plan(rows,tracks).length,43);
}
