'use strict';
(function(root){
function shuffle(a,rng=Math.random){a=a.slice();for(let i=a.length-1;i>0;i--){let j=Math.floor(rng()*(i+1));[a[i],a[j]]=[a[j],a[i]]}return a}
const zones=[{x:288,y:536,r:47},{x:258,y:840,r:32},{x:1207,y:629,r:40},{x:1496,y:692,r:46},{x:1658,y:460,r:35},{x:1540,y:852,r:28},{x:1127,y:595,r:39},{x:522,y:624,r:32}];
function init({mode='difference',size=5,names=['Игрок'],seconds=0,theme='winter',now=Date.now(),rng=Math.random}={}){
if(!['difference','memory'].includes(mode))throw Error('mode');
if(!(mode==='difference'?[5,8]:[8,12,18]).includes(size))throw Error('size');
if(!Number.isInteger(seconds)||seconds<0||seconds>600||!['winter','forest','music'].includes(theme))throw Error('options');
if(!names.length||names.length>4)throw Error('teams');
return {mode,size,theme,teams:names.map((name,i)=>({name:String(name).trim().slice(0,40)||('Команда '+(i+1)),score:0})),turn:0,endsAt:seconds?now+seconds*1000:0,phase:'playing',found:[],selected:null,open:[],locked:[],busyUntil:0,deck:mode==='memory'?shuffle(Array.from({length:size*2},(_,i)=>i%size),rng):[],tries:0,message:'Начните игру'};
}
function tick(s,now=Date.now()){if(s.phase==='playing'&&s.endsAt&&now>=s.endsAt){s.phase='finished';s.message='Время вышло!';s.open=[];s.selected=null;return s}if(s.phase==='playing'&&s.busyUntil&&now>=s.busyUntil){s.open=[];s.busyUntil=0;s.turn=(s.turn+1)%s.teams.length;s.message='Следующий ход'}return s}
function difference(s,side,x,y,now=Date.now()){tick(s,now);if(s.mode!=='difference'||s.phase!=='playing'||!['a','b'].includes(side)||!Number.isFinite(x)||!Number.isFinite(y))return false;
let z=zones.slice(0,s.size).findIndex(p=>Math.hypot(p.x-x,p.y-y)<=p.r);
if(s.found.includes(z)){s.message='Это отличие уже найдено';return false}
if(!s.selected){if(side!=='a'){s.message='Сначала нажмите на левую картинку';return false}s.selected={z,x,y};s.message='Теперь отметьте то же место справа';return true}
if(side==='a'){s.selected={z,x,y};s.message='Теперь отметьте то же место справа';return true}
s.tries++;if(z>=0&&s.selected.z===z){s.found.push(z);s.teams[s.turn].score++;s.message='Верно! +1 очко';if(s.found.length===s.size){s.phase='finished';s.message='Все отличия найдены!'}}else{s.message='Не совпало. Следующий ход';s.turn=(s.turn+1)%s.teams.length}s.selected=null;return true}
function memory(s,i,now=Date.now()){tick(s,now);if(s.mode!=='memory'||s.phase!=='playing'||s.busyUntil||!Number.isInteger(i)||i<0||i>=s.deck.length||s.locked.includes(i)||s.open.includes(i))return false;s.open.push(i);if(s.open.length===1){s.message='Найдите пару';return true}s.tries++;let [a,b]=s.open;if(s.deck[a]===s.deck[b]){s.locked.push(a,b);s.open=[];s.teams[s.turn].score++;s.message='Пара найдена! +1 очко';if(s.locked.length===s.deck.length){s.phase='finished';s.message='Все пары найдены!'}}else{s.busyUntil=now+1000;s.message='Не пара. Запомните предметы!'}return true}
function view(s){return {mode:s.mode,size:s.size,theme:s.theme,teams:s.teams.map(t=>({...t})),turn:s.turn,endsAt:s.endsAt,phase:s.phase,found:s.found.slice(),selected:s.selected?{x:s.selected.x,y:s.selected.y}:null,open:s.open.slice(),locked:s.locked.slice(),cards:s.deck.map((v,i)=>s.locked.includes(i)||s.open.includes(i)?v:null),tries:s.tries,message:s.message}}
const E={init,tick,difference,memory,view,zones};if(typeof module!=='undefined')module.exports=E;else root.Attention=E;
})(typeof globalThis!=='undefined'?globalThis:this);
