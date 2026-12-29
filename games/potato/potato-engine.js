/* Original Velar Dream Games: Mole & Potatoes. No third-party game assets. */
(function(root){
'use strict';
var W=13,H=11;
// Rocks deliberately sit above valuable crops. Later maps add barriers and
// stacked rocks: harvesting can release a further cascade into the escape route.
var levels=[
{name:['Первый урожай','Ensimmäinen sato','First harvest'],time:100,p:[[3,1],[9,1],[5,3],[10,3],[2,5],[6,6],[9,8],[3,9]],rocks:[[5,2],[10,2],[2,4],[6,5],[9,7],[3,8],[7,2],[8,5],[4,7],[11,4]],walls:[[4,3],[6,3],[7,3],[8,3],[4,6],[5,6],[7,6],[8,6]],tunnels:[[2,7,3,7],[10,5,11,5],[9,9,9,9]],exit:[11,9]},
{name:['Каменная шахта','Kivikaivos','Stone mine'],time:110,p:[[3,1],[7,1],[10,2],[4,3],[8,3],[2,4],[11,5],[5,6],[9,6],[3,8],[7,9]],rocks:[[10,1],[4,2],[8,2],[2,3],[11,4],[5,5],[9,5],[3,7],[7,8],[5,4],[8,5],[11,7],[6,3],[9,7]],walls:[[3,3],[5,3],[7,3],[9,3],[3,5],[4,5],[6,5],[7,5],[10,5],[4,8],[5,8],[6,8]],tunnels:[[1,5,2,5],[10,6,11,6]],exit:[11,9]},
{name:['Подземная река','Maanalainen joki','Underground river'],time:120,p:[[3,1],[7,1],[10,1],[2,3],[5,3],[8,3],[11,3],[4,5],[7,5],[10,6],[2,7],[5,8],[8,9],[11,9]],rocks:[[2,2],[5,2],[8,2],[11,2],[4,4],[7,4],[10,5],[2,6],[5,7],[8,8],[11,8],[4,1],[10,3],[3,6],[7,7],[9,8],[6,5],[4,7]],walls:[[3,3],[6,3],[9,3],[3,5],[5,5],[6,6],[8,6],[9,6],[3,8],[6,8]],tunnels:[[1,4,2,4],[8,4,9,4],[10,7,11,7]],exit:[1,9]},
{"name":["Картофельная крепость","Perunalinnoitus","Potato fortress"],"time":130,"p":[[3,6],[4,2],[3,4],[6,8],[6,4],[9,2],[9,8],[7,5],[2,6],[5,6],[4,9],[7,1],[3,7],[1,5],[4,3],[1,8],[10,1]],"rocks":[[3,5],[4,1],[3,3],[6,7],[6,3],[9,1],[9,7],[7,4],[2,5],[5,5],[7,7],[8,3],[3,2],[10,7],[8,1],[9,6],[10,6],[7,6],[5,4],[8,4],[4,8],[4,7]],"walls":[[7,8],[8,5],[9,4],[2,4],[5,8],[9,5],[7,2]],"tunnels":[],"exit":[11,9]},
{"name":["Золотой урожай","Kultainen sato","Golden harvest"],"time":145,"p":[[3,2],[9,5],[5,8],[10,6],[6,8],[9,8],[8,5],[3,6],[2,3],[4,8],[5,4],[7,3],[5,1],[5,9],[11,2],[9,1],[6,1],[11,7],[11,3],[2,8]],"rocks":[[3,1],[9,4],[5,7],[10,5],[6,7],[9,7],[8,4],[3,5],[2,2],[4,7],[5,3],[7,2],[10,1],[2,6],[5,6],[7,5],[7,7],[8,7],[3,8],[3,7],[8,8],[7,8],[7,1],[3,4],[10,2],[8,6]],"walls":[[10,7],[6,2],[9,6],[8,2],[6,5],[6,6],[7,4]],"tunnels":[],"exit":[11,9]}
];
function at(x,y){return y*W+x}
function isRock(v){return v==='R'}
function isCrop(v){return v==='P'||v==='D'||v==='B'}
function isRound(v){return isRock(v)||isCrop(v)}
// A curved support permits a lateral fall only if BOTH the side cell and
// the diagonal cell at the support's height are vacant. The mole occupies
// its cell even though the terrain array marks the tunnel as empty.
function rollDestination(b,i,p){
 var left=i-1,right=i+1;
 if(left!==p&&left+W!==p&&b[left]===' '&&b[left+W]===' ')return left+W;
 if(right!==p&&right+W!==p&&b[right]===' '&&b[right+W]===' ')return right+W;
 return undefined
}

function collect(s,v){if(v!=='B')s.collected++;if(v==='D'||v==='B'){s.diamonds++;s.score+=300;s.events.push('diamond')}else{s.score+=100;s.events.push('potato')}}
function make(n){
var l=levels[n],b=[],x,y,i,q;
for(y=0;y<H;y++)for(x=0;x<W;x++)b.push(x===0||y===0||x===W-1||y===H-1?'#':'.');
l.tunnels.forEach(function(a){for(y=a[1];y<=a[3];y++)for(x=a[0];x<=a[2];x++)b[at(x,y)]=' '});
l.walls.forEach(function(a){b[at(a[0],a[1])]='#'});
l.rocks.forEach(function(a){b[at(a[0],a[1])]='R'});
l.p.forEach(function(a){b[at(a[0],a[1])] = 'P'});
b[at(l.exit[0],l.exit[1])]='E';b[at(1,1)]=' ';
return {level:n,b:b,player:at(1,1),fall:{},warn:{},events:[],diamonds:0,converted:0,flashes:{},blastTarget:null,blasts:0,collected:0,total:l.p.length,time:l.time,score:0,state:'ready',face:1,steps:0};
}
function validDir(dx,dy){return (dx===0&&Math.abs(dy)===1)||(dy===0&&Math.abs(dx)===1)}
function canMove(s,dx,dy){
 if(s.state!=='playing'||!validDir(dx,dy))return false;
 var j=s.player+dx+dy*W,v=s.b[j];
 if(v===undefined||v==='#'||(v==='E'&&s.collected<s.total))return false;
 if(v==='R'&&(!dx||s.fall[j]||s.b[j+dx]!==' '))return false;
 return true
}
function trapped(s){return s.state==='playing'&&!canMove(s,1,0)&&!canMove(s,-1,0)&&!canMove(s,0,1)&&!canMove(s,0,-1)}
function validBlast(s,j){
 return j!==null&&j!==undefined&&s.state==='playing'&&s.b[j]==='R'&&
  (j===s.player-1||j===s.player+1||j===s.player-W||j===s.player+W)
}
function aimBlast(s,dx,dy){
 s.blastTarget=null;
 if(!validDir(dx,dy))return false;
 var j=s.player+dx+dy*W;
 if(!validBlast(s,j))return false;
 s.blastTarget=j;return true
}
function blast(s){
 var j=s.blastTarget;
 if(!validBlast(s,j)){s.blastTarget=null;return false}
 // A fictional, one-cell rescue ability: no damage to slabs, crops or player.
 s.b[j]=' ';delete s.fall[j];delete s.warn[j];delete s.flashes[j];s.blastTarget=null;
 s.score-=100;s.blasts++;s.events.push('blast');return true
}
function move(s,dx,dy){
 if(s.state!=='playing'||!validDir(dx,dy))return false;
 if(dx)s.face=dx;
 if(!canMove(s,dx,dy)){aimBlast(s,dx,dy);return false}
 s.blastTarget=null;
 var i=s.player,j=i+dx+dy*W,v=s.b[j];
 if(v==='R'){s.b[j+dx]='R';s.b[j]=' ';delete s.fall[j];delete s.warn[j];s.events.push('slide')}
 if(isCrop(v))collect(s,v)
 s.player=j;s.steps++;if(v==='R'&&validBlast(s,j+dx))s.blastTarget=j+dx;
 if(v==='E'){s.state='won';s.score+=s.time*10;s.events.push('dig','win');return true}
 s.events.push('dig');s.b[j]=' ';return true
}
function tick(s){
if(s.state!=='playing')return;
var next={},warning={},b=s.b,prior=b.slice(),p=s.player,shifted=false,landed=false;var flashes={};Object.keys(s.flashes).forEach(function(k){if(s.flashes[k]>1)flashes[k]=s.flashes[k]-1});s.flashes=flashes;
for(var y=H-2;y>=1;y--)for(var x=1;x<W-1;x++){
var i=at(x,y),v=b[i],below=i+W,d=undefined;
if(isCrop(v)){
 if(below===p){b[i]=' ';collect(s,v);continue}
 var cropDest=b[below]===' '?below:isRound(b[below])?rollDestination(b,i,p):undefined;
 if(cropDest!==undefined){
  // If a vertical rock-potato-rock stack starts falling together, the
  // potato is squeezed between the two rocks during that very fall.
  var squeezed=v==='P'&&cropDest===below&&prior[i-W]==='R'&&prior[below]==='R'&&next[below+W]&&b[below+W]==='R';
  b[i]=' ';b[cropDest]=squeezed?'D':v;
  if(s.flashes[i]){s.flashes[cropDest]=s.flashes[i];delete s.flashes[i]}
  if(squeezed){var bonus=below+W;b[bonus]='B';delete next[bonus];s.converted++;s.flashes[cropDest]=6;s.flashes[bonus]=6;s.events.push('transform')}
 }
 continue
}
if(!isRock(v))continue;
if(below===p){if(s.fall[i]){s.state='lost';s.reason='rock';s.events.push('crush');return}warning[i]=1;continue}
if(b[below]===' '){d=below}
else if(b[below]==='P'&&s.fall[i]){b[below]='D';s.converted++;s.flashes[below]=6;s.events.push('transform');landed=true;continue}
else if(isRound(b[below]))d=rollDestination(b,i,p);
if(d!==undefined){b[i]=' ';b[d]='R';next[d]=true;shifted=true}else if(s.fall[i])landed=true
}
s.fall=next;s.warn=warning;if(!validBlast(s,s.blastTarget))s.blastTarget=null;if(landed)s.events.push('land');else if(shifted)s.events.push('rock');
}
function second(s){if(s.state==='playing'){s.time--;if(s.time<=0){s.time=0;s.state='lost';s.reason='time';s.events.push('timeout')}}}
var engine={W:W,H:H,levels:levels,make:make,move:move,canMove:canMove,trapped:trapped,validBlast:validBlast,aimBlast:aimBlast,blast:blast,tick:tick,second:second};
if(typeof module!=='undefined'&&module.exports)module.exports=engine;else root.PotatoGame=engine;
})(typeof window!=='undefined'?window:this);
