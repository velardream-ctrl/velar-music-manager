// Run only against the designated local demo emulator, never production.
import fs from 'node:fs';
import assert from 'node:assert/strict';
import {initializeTestEnvironment,assertFails,assertSucceeds} from '@firebase/rules-unit-testing';
import {doc,collection,getDoc,getDocs,setDoc,writeBatch,serverTimestamp} from 'firebase/firestore';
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
 const nextLanding={...fixture,revision:2,updatedAt:serverTimestamp(),updatedBy:'owner'};
 await assertFails(setDoc(doc(owner,'vmm_public_pages/landing'),nextLanding));
 const batch=writeBatch(owner);batch.set(doc(owner,'vmm_public_pages/landing'),nextLanding);batch.set(doc(owner,'vmm_song_details_manifest/current'),{...manifest,landingRevision:2,urls:{},updatedAt:serverTimestamp()});
 await assertSucceeds(batch.commit());
 await assertFails(getDoc(doc(anonymous,'vmm_song_details/'+id)));
 const preserved=await assertSucceeds(getDoc(doc(owner,'vmm_song_details/'+id)));
 assert.equal(preserved.data().text,'Approved');
 console.log('PASS local emulator: owner-only drafts, whitelist, public exact GET, no list/private, atomic revision and revocation');
}finally{await env.cleanup();}
