/* Only the owner's verified, same-origin manifest entries appear here. */
export function installPlaylist({tracks,mixer,selects,partySelects=[],files,storage,key='crazy-bobr-music-selection-v1',initialParty=false,previousButton,nextButton,counter,onChoose=()=>{}}){
 const repertoire=tracks.filter(t=>t?.url&&typeof t.title==='string'),localKey='__local__',partyKey=key+'-party';
 const construction=repertoire.filter(t=>!t.partyOnly),partyTracks=repertoire.filter(t=>!t.constructionOnly),pickers=selects.filter(Boolean);
 let party=!!initialParty,current=null,local=null;
 function preferred(list,k){let id;try{id=storage?.getItem(k)}catch{}return list.find(t=>t.url===id)||list[0]}
 const addOption=(picker,t)=>{const option=document.createElement('option');option.value=t.url;option.textContent=t.title;picker.append(option);return option};
 function sync(){
  for(const picker of pickers){
   const list=party||partySelects.includes(picker)?partyTracks:construction;
   picker.replaceChildren();if(!list.length){const option=document.createElement('option');option.textContent='Треки скоро появятся';option.value='';picker.append(option)}else for(const t of list)addOption(picker,t);
   if(local){const own=addOption(picker,{url:localKey,title:'Свой файл: '+local});own.dataset.local='true'}
   if(current===localKey&&local||list.some(t=>t.url===current))picker.value=current;
  }
  if(counter){const position=partyTracks.findIndex(t=>t.url===current);counter.textContent=local?'Свой MP3 / WAV':(position>=0?(position+1)+' / '+partyTracks.length:partyTracks.length+' треков')}
  if(previousButton)previousButton.disabled=!partyTracks.length;
  if(nextButton)nextButton.disabled=!partyTracks.length;
 }
 function choose(t,{resume=mixer.isPlaying,notify=true}={}){
  if(!t||current===t.url)return false;if(notify)onChoose();current=t.url;local=null;
  try{storage?.setItem(t.partyOnly?partyKey:key,t.url)}catch{}
  mixer.loadTrack(t.url,t.title,false);sync();if(resume)void mixer.resume();return true
 }
 for(const picker of pickers)picker.addEventListener('change',()=>{const list=party||partySelects.includes(picker)?partyTracks:construction;const t=list.find(t=>t.url===picker.value);if(!choose(t))sync()});
 for(const input of files.filter(Boolean))input.addEventListener('change',event=>{const f=event?.target?.files?.[0];if(!f)return;current=localKey;local=f.name;onChoose();sync()});
 function shift(delta){if(!partyTracks.length)return;let i=partyTracks.findIndex(t=>t.url===current);if(i<0)i=delta>0?-1:0;choose(partyTracks[(i+delta+partyTracks.length)%partyTracks.length])}
 previousButton?.addEventListener('click',()=>shift(-1));nextButton?.addEventListener('click',()=>shift(1));
 function setParty(value){value=!!value;if(value===party)return;party=value;if(current===localKey&&local){sync();return}const list=party?partyTracks:construction,t=preferred(list,party?partyKey:key);if(!choose(t,{notify:false}))sync()}
 const initial=preferred(party?partyTracks:construction,party?partyKey:key);
 if(initial){current=initial.url;mixer.loadTrack(initial.url,initial.title,false)}sync();
 return {hasDefault:!!initial,setParty,get selected(){return current}};
}
