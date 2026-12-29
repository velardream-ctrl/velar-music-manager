/* Ten user-supplied game tracks; no external music or third-party media. */
(function(root){
'use strict';
var tracks=[["./media/potato-level-a-59711b7e.mp3","./media/potato-level-c-f9d18f25.mp3"],["./media/potato-level-b-1d5d2ca3.mp3","./media/potato-level-d-3365a17a.mp3"],["./media/potato-level-spy1-68b5ec5d.mp3","./media/potato-level-spy2-d63fc8d2.mp3"],["./media/potato-level-mission1-2b4dab63.mp3","./media/potato-level-mission2-da5f095e.mp3"],["./media/potato-level-future1-4d03e653.mp3","./media/potato-level-future2-2d796fdc.mp3"]];
function trackFor(level,variant){var n=Math.max(0,Math.floor(Number(level)||0))%tracks.length;return tracks[n][Math.max(0,Math.floor(Number(variant)||0))%tracks[n].length]}
function create(audio){
 var enabled=true,active=false,selected=null,level=0,volume=.30,attempts=[],pending=null;
 audio.loop=true;audio.preload='none';
 function setVolume(value){volume=Math.max(0,Math.min(1,Number(value)||0));try{audio.volume=volume}catch(e){}return volume}
 function play(){if(!enabled||!active||volume===0)return false;if(pending)return true;try{var p=audio.play();if(p&&p.then){pending=p;p.then(function(){if(pending===p)pending=null},function(){if(pending===p)pending=null})}return true}catch(e){return false}}
 function recover(){return enabled&&active&&volume>0&&audio.paused?play():false}
 function pause(){active=false;pending=null;try{audio.pause()}catch(e){}}
 function reset(){pause();try{audio.currentTime=0}catch(e){}}
 function start(nextLevel,restart){level=nextLevel;active=true;var n=Math.max(0,Math.floor(Number(level)||0));if(restart||attempts[n]===undefined)attempts[n]=(attempts[n]===undefined?-1:attempts[n])+1;var next=trackFor(n,attempts[n]);if(next!==selected){try{audio.pause()}catch(e){}audio.src=next;selected=next}else if(restart){try{audio.currentTime=0}catch(e){}}setVolume(volume);return play()}
 function setEnabled(v){enabled=!!v;if(!enabled){pending=null;try{audio.pause()}catch(e){}}else if(active)play()}
 function setLevelVolume(v){setVolume(v);if(volume===0){pending=null;try{audio.pause()}catch(e){}}else if(active&&enabled&&audio.paused)play();return volume}
 return {recover:recover,start:start,pause:pause,reset:reset,setEnabled:setEnabled,setVolume:setLevelVolume,trackFor:trackFor};
}
var api={create:create,trackFor:trackFor,tracks:tracks};if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.PotatoMusic=api;
})(typeof window!=='undefined'?window:this);
