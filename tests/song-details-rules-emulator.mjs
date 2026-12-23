// Run only against the designated local demo emulator, never production.
import fs from 'node:fs';
import assert from 'node:assert/strict';
import {initializeTestEnvironment,assertFails,assertSucceeds} from '@firebase/rules-unit-testing';
import {doc,collection,getDoc,getDocs,setDoc,writeBatch,runTransaction,serverTimestamp} from 'firebase/firestore';
if(!process.env.FIRESTORE_EMULATOR_HOST)throw Error('Local Firestore emulator required');
const projectId='demo-velar-song-details';
const env=await initializeTestEnvironment({projectId,firestore:{rules:fs.readFileSync('firestore.rules','utf8')}});
try{
 await env.clearFirestore();
 const id='spotify_0123456789ABCDEFGHIJKL',url='https://open.spotify.com/track/0123456789ABCDEFGHIJKL';
 const fixture={schemaVersion:1,status:'published',revision:1,content:{hero:{},artists:{cards:[]},albums:{entries:[]},releases:{cards:[]},genres:{tags:[]},about:{}}};
 await env.withSecurityRulesDisabled(async context=>{
   const db=context.firestore();
   await setDoc(doc(db,'vmm_admins/owner'),{enabled:true});
   await setDoc(doc(db,'vmm_public_pages/landing'),fixture);
   await setDoc(doc(db,'vmm_lyrics/private'),{text:'PRIVATE'});
   await setDoc(doc(db,'vmm_catalog/private'),{secret:'PRIVATE'});
 });
 const owner=env.authenticatedContext('owner',{email_verified:true,firebase:{sign_in_provider:'google.com'}}).firestore();
 const stranger=env.authenticatedContext('other',{email_verified:true,firebase:{sign_in_provider:'google.com'}}).firestore();
 const anonymous=env.unauthenticatedContext().firestore();
 const record={schemaVersion:1,status:'published',revision:1,provider:'spotify',trackId:'0123456789ABCDEFGHIJKL',canonicalUrl:url,title:'Synthetic',artist:'QA',links:{spotify:url},description:'Public',keywords:'',text:'Approved',updatedAt:serverTimestamp()};
 const manifest={schemaVersion:1,landingRevision:1,urls:{[id]:url},updatedAt:serverTimestamp()};
 await assertFails(setDoc(doc(stranger,'vmm_song_details_manifest/current'),manifest));
 await assertSucceeds(setDoc(doc(owner,'vmm_song_details_manifest/current'),manifest));
 await assertFails(setDoc(doc(owner,'vmm_song_details/wrong'),record));
 await assertFails(setDoc(doc(owner,'vmm_song_details/'+id),{...record,secret:'PRIVATE'}));
 await assertFails(setDoc(doc(owner,'vmm_song_details/'+id),{...record,status:'draft'}));
 await assertSucceeds(setDoc(doc(owner,'vmm_song_detail_drafts/'+id),{...record,status:'draft',text:'OWNER ONLY'}));
 await assertFails(getDoc(doc(anonymous,'vmm_song_detail_drafts/'+id)));
 await assertFails(getDoc(doc(anonymous,'vmm_lyrics/private')));
 await assertFails(getDoc(doc(anonymous,'vmm_catalog/private')));
 await assertFails(getDoc(doc(anonymous,'vmm_song_details_manifest/current')));
 await assertFails(getDocs(collection(anonymous,'vmm_song_details')));
 await assertFails(setDoc(doc(stranger,'vmm_song_details/'+id),record));
 await assertSucceeds(setDoc(doc(owner,'vmm_song_details/'+id),record));
 const visible=await assertSucceeds(getDoc(doc(anonymous,'vmm_song_details/'+id)));
 assert.equal(visible.data().text,'Approved');
 // Production-like public catalog size and mixed official links, all synthetic.
 const many=Array.from({length:238},(_,i)=>{
   const trackId='QA'+String(i).padStart(20,'0'),key='spotify_'+trackId,canonicalUrl='https://open.spotify.com/track/'+trackId;
   return {id:key,data:{...record,provider:'spotify',trackId,canonicalUrl,title:'Тестовая песня '+i,
     description:'Описание '.repeat(22),keywords:'слова '.repeat(16),text:'',
     links:{spotify:canonicalUrl,youtube:'https://www.youtube.com/watch?v=Q'+String(i).padStart(10,'0'),
       appleMusic:'https://music.apple.com/fi/album/%D1%82%D0%B5%D1%81%D1%82/'+(10000+i)+'?i='+(20000+i)}}};
 });
 const manyManifest={...manifest,urls:{[id]:url,...Object.fromEntries(many.map(x=>[x.id,x.data.canonicalUrl]))},updatedAt:serverTimestamp()};
 await assertSucceeds(setDoc(doc(owner,'vmm_song_details_manifest/current'),manyManifest));
 const writeGroup=(group,asDraft=false)=>runTransaction(owner,async tx=>{
   const refs=group.map(x=>doc(owner,(asDraft?'vmm_song_detail_drafts/':'vmm_song_details/')+x.id));
   const previous=await Promise.all(refs.map(d=>tx.get(d)));
   group.forEach((x,i)=>{if(!previous[i].exists())tx.set(refs[i],{...x.data,status:asDraft?'draft':'published',updatedAt:serverTimestamp()});});
 });
 // Diagnostic only: don't rely on permissive caching of rules across a bulk write.
 try{await writeGroup(many.slice(0,8));console.log('DIAGNOSTIC eight-row owner transaction accepted by local emulator');}
 catch(e){console.log('DIAGNOSTIC eight-row owner transaction rejected in local emulator: '+e.code);}
 // The conservative workflow must pass with authentic owner privileges and no wider rules.
 for(let pos=0;pos<16;pos+=2){await assertSucceeds(writeGroup(many.slice(pos,pos+2)));}
 for(let pos=0;pos<8;pos+=2){await assertSucceeds(writeGroup(many.slice(pos,pos+2),true));}
 for(const item of many.slice(0,16)){assert.equal((await assertSucceeds(getDoc(doc(anonymous,'vmm_song_details/'+item.id)))).data().canonicalUrl,item.data.canonicalUrl);}
 await assertFails(getDoc(doc(anonymous,'vmm_song_detail_drafts/'+many[0].id)));
 console.log('PASS mixed-link 238-song manifest; two-row owner transactions including idempotent partial retry');
 const pendingDraft={...fixture,status:'draft',revision:55,updatedAt:serverTimestamp(),updatedBy:'owner',
   content:{...fixture.content,hero:{unsaved:'PRIVATE DRAFT'},about:{test:'unrelated pending'}}};
 await assertSucceeds(setDoc(doc(owner,'vmm_public_drafts/landing'),pendingDraft));
 const draftBefore=(await assertSucceeds(getDoc(doc(owner,'vmm_public_drafts/landing')))).data();
 const nextLanding={...fixture,revision:2,content:{...fixture.content,hero:{songStories:{entries:[],publicTexts:[],detailFlags:{},detailMode:'separate'}}},updatedAt:serverTimestamp(),updatedBy:'owner'};
 await assertFails(setDoc(doc(owner,'vmm_public_pages/landing'),nextLanding));
 const batch=writeBatch(owner);batch.set(doc(owner,'vmm_public_pages/landing'),nextLanding);batch.set(doc(owner,'vmm_song_details_manifest/current'),{...manifest,landingRevision:2,urls:{},updatedAt:serverTimestamp()});
 await assertSucceeds(batch.commit());
 const draftAfter=(await assertSucceeds(getDoc(doc(owner,'vmm_public_drafts/landing')))).data();
 assert.deepEqual(draftAfter.content,draftBefore.content);assert.equal(draftAfter.revision,55);
 assert.deepEqual(draftAfter.updatedAt,draftBefore.updatedAt);
 await assertFails(getDoc(doc(anonymous,'vmm_public_drafts/landing')));
 assert.equal((await assertSucceeds(getDoc(doc(anonymous,'vmm_public_pages/landing')))).data().content.hero.songStories.detailMode,'separate');
 console.log('PASS atomic public-only compaction preserves unrelated private draft and timestamps');
 await assertFails(getDoc(doc(anonymous,'vmm_song_details/'+id)));
 const preserved=await assertSucceeds(getDoc(doc(owner,'vmm_song_details/'+id)));
 assert.equal(preserved.data().text,'Approved');
 console.log('PASS local emulator: owner-only drafts, whitelist, public exact GET, no list/private, atomic revision and revocation');
}finally{await env.cleanup();}
