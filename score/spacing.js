(function(root,factory){if(typeof module==='object')module.exports=factory();else root.ScoreSpacing=factory()})(this,function(){
'use strict';
// x is the note's absolute anchor after the stave start and music-font padding.
// Extents include glyphs and centered lyric text, not estimated by note duration.
const GAP=8, EDGE=5, TAIL=12;
function minimum(ticks,prefix,fontPad,barDuration){
 if(!ticks.length)throw Error('Missing rhythmic grid');
 let start=Math.max(0,ticks[0].left+EDGE-fontPad),gaps=[],weights=[],span=0;
 for(let i=1;i<ticks.length;i++){let a=ticks[i-1],b=ticks[i];let delta=Math.max(1,b.pos-a.pos),gap=Math.max(16,a.right+b.left+GAP);gaps.push(gap);span+=gap;weights.push(Math.sqrt(delta));}
 let tailWeight=Math.sqrt(Math.max(1,barDuration-ticks[ticks.length-1].pos))*.7;
 let width=Math.ceil(Math.max(92,prefix+fontPad+start+span+ticks[ticks.length-1].right+TAIL));
 return {start,gaps,weights,tailWeight,width};
}
function positions(plan,width){
 let slack=Math.max(0,width-plan.width),total=plan.weights.reduce((a,b)=>a+b,plan.tailWeight),x=plan.start,positions=[x];
 for(let i=0;i<plan.gaps.length;i++){x+=plan.gaps[i]+slack*plan.weights[i]/total;positions.push(x)}return positions;
}
function allocate(minima,available){let total=minima.reduce((a,b)=>a+b,0),slack=Math.max(0,available-total),n=minima.length;
 // Larger/dense measures get the width they require; modest equal stretch also
 // keeps an empty or sparse adjacent measure visually coherent.
 return minima.map(m=>m+slack/n);
}
// Compute a common lyric baseline for all measures of each system/part. Bounds
// are actual VexFlow glyph bounds relative to the stave's original y coordinate.
// Reserve the complete text ink and staff/selection hit area before placing the next part.
function vertical(rows,spacing,baseHeight){
 let placed=[],y=25;
 for(let r of rows){
  let lyric=Math.max(r.staffBottom+24,r.noteBottom+22),dynamic=Math.max(r.staffBottom+38,r.noteBottom+22,r.hasLyric?lyric+20:0),marker=Math.max(r.staffBottom+47,r.noteBottom+18,r.hasLyric?lyric+18:0,r.hasDynamic?dynamic+18:0);
  let top=Math.min(r.staffTop-31,r.noteTop-4),bottom=Math.max(r.staffBottom+32,r.noteBottom+6);
  let min=Math.min(0,top),max=Math.max(bottom,r.hasLyric?lyric+5:0,r.hasDynamic?dynamic+5:0,r.hasMarker?marker+5:0);
  if(placed.length){let prev=placed[placed.length-1];y=Math.max(prev.y+spacing,prev.y+prev.max+12-min)}else y=Math.max(25,16-min);
  placed.push({y,lyric,dynamic,marker,min,max,top,bottom});
 }
 let last=placed[placed.length-1],height=Math.ceil(Math.max(baseHeight,last?last.y+last.max+12:baseHeight));
 return {parts:placed,height};
}
return {minimum,positions,allocate,vertical};
});
