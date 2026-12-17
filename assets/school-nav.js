(function(){
  var link=document.getElementById('velar-school-nav');
  if(!link||!window.fetch)return;
  window.fetch('https://studio.velardream.com/api/school-visible',{mode:'cors',credentials:'omit',cache:'no-store',redirect:'error'}).then(function(r){return r.ok?r.json():null;}).then(function(x){if(x&&x.enabled===true)link.hidden=false;}).catch(function(){});
}());
