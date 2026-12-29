/* V12: a full-height board to the left, live game stats/control panel to the right. */
(function(root){
'use strict';
function measure(width,height,metaHeight){
 width=Math.floor(width);height=Math.max(100,Math.floor(height)-3);
 // Fit the field itself (13:11), without a HUD or heading consuming its height.
 var board=Math.max(80,Math.min(800,width-162-12,Math.floor((height-2)*13/11)+2));
 var side=Math.max(110,Math.min(350,width-board-12));
 var cell=Math.max(32,Math.min(72,Math.floor((height-metaHeight-52)/3),Math.floor((side-10)/3)));
 return {cell:cell,pad:side,board:board,height:height};
}
function install(win,doc){
 var selector=win.matchMedia('(orientation: landscape) and (max-height: 600px)');
 var layout=doc.querySelector('.layout'),hud=doc.querySelector('.hud'),meta=doc.getElementById('landscapeMeta'),style=doc.documentElement.style,scheduled=null,moved=false;
 var records=[doc.querySelector('header'),doc.querySelector('.topline'),doc.querySelector('.heading'),hud].map(function(node){
  var anchor=doc.createComment('portrait position'),parent=node.parentNode;parent.insertBefore(anchor,node.nextSibling);return{node:node,anchor:anchor,parent:parent};
 });
 function arrange(landscape){
  if(landscape===moved)return;
  records.forEach(function(r){if(landscape)meta.appendChild(r.node);else r.parent.insertBefore(r.node,r.anchor)});
  meta.hidden=!landscape;moved=landscape;
 }
 function sizes(r){
  style.setProperty('--mole-board-width',r.board+'px');style.setProperty('--mole-pad-width',r.pad+'px');style.setProperty('--mole-cell',r.cell+'px');style.setProperty('--mole-room-height',r.height+'px');
 }
 function fit(){
  if(!selector.matches){arrange(false);doc.documentElement.classList.remove('mole-narrow');['--mole-board-width','--mole-pad-width','--mole-cell','--mole-room-height'].forEach(function(k){style.removeProperty(k)});return}
  arrange(true);
  var view=win.visualViewport,height=Math.min(win.innerHeight,view&&view.height>0?view.height:win.innerHeight);
  var top=layout.getBoundingClientRect().top+(win.pageYOffset||0),safe=doc.getElementById('moleSafeBottom'),safeBottom=safe?safe.offsetHeight||0:0;
  var available=height-top-safeBottom,first=measure(layout.clientWidth,available,100);
  sizes(first);doc.documentElement.classList.toggle('mole-narrow',first.pad<220);
  var second=measure(layout.clientWidth,available,meta.offsetHeight||100);sizes(second);
 }
 function refresh(){if(scheduled!==null)win.cancelAnimationFrame(scheduled);scheduled=win.requestAnimationFrame(function(){scheduled=null;fit()})}
 win.addEventListener('resize',refresh);
 if(win.visualViewport&&win.visualViewport.addEventListener)win.visualViewport.addEventListener('resize',refresh);
 win.addEventListener('orientationchange',function(){win.scrollTo(0,0);refresh();win.setTimeout(refresh,100);win.setTimeout(refresh,300)});
 win.addEventListener('pageshow',refresh);
 fit();refresh();return fit;
}
if(typeof module!=='undefined'&&module.exports)module.exports={measure:measure,install:install};else if(root.document)root.PotatoFit={measure:measure,fit:install(root,root.document)};
})(typeof window!=='undefined'?window:this);
