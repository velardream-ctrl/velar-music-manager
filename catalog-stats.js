(function(){
 'use strict';
 var keys=['songs','pending','missing','spotify','appleMusic','youtube','eligible','textTotal','textCompleted','storiesTotal','storiesCompleted'];
 var platforms=['spotify','appleMusic','youtube'];
 function extra(links){
   return /^https:\/\/music\.yandex\.(?:ru|com)\/(?:album\/\d+\/track\/\d+|track\/\d+)(?:[?#][^\s]*)?$/i.test(links.yandexTrack||links.yandex||'') ||
     /^https:\/\/(?:music\.)?vk\.(?:com|ru)\/audio[-\d_]+(?:[?#][^\s]*)?$/i.test(links.vk||'') ||
     /^https:\/\/zvuk\.(?:ru|com)\/track\/[^\s]+$/i.test(links.zvuk||'');
 }
 // The published landing snapshot is the source of truth for story coverage.
 // Numeric stats may come from an older Studio tab; never let those override
 // the approved public story flags. No private reads, and no extra network calls.
 function publicStories(landing,api){
   if(!landing||!landing.hero||!landing.hero.songStories||!api)return null;
   var conf=landing.hero.songStories,flags=conf.detailFlags||{},entries=conf.entries||[],releases=landing.releases&&landing.releases.cards||[];
   var songs=api.homepageSongs(landing);
   function norm(x){return String(x||'').trim().toLowerCase().replace(/ё/g,'е').replace(/\s+/g,' ');}
   function id(url){
     var u=api.songUrl(url,'spotify'),m;if(u)return 'spotify_'+u.split('/').pop();
     u=api.songUrl(url,'youtube');if(u)return 'youtube_'+u.split('v=')[1];
     u=api.songUrl(url,'appleMusic');if(u){m=/[?&]i=(\d{1,20})(?:&|$)/.exec(u)||/\/song\/[^?#]+\/(\d{1,20})(?:[?&#]|$)/.exec(u);if(m)return 'appleMusic_'+m[1];}
     return '';
   }
   function described(s){
     var links=[s.url,s.alternateUrl,s.thirdUrl].filter(Boolean);
     return links.some(function(u){var k=id(u);return k&&!!(flags[k]&1);})||
       entries.some(function(r){return norm(r.description)&&links.indexOf(r.url)>=0;})||
       releases.some(function(r){return r.visible&&r.kind==='single'&&norm(r.title)===norm(s.title)&&links.indexOf(r.mediaUrl)>=0&&norm(r.description);});
   }
   return {storiesTotal:songs.length,storiesCompleted:songs.filter(described).length};
 }
 function calculate(catalog,lyrics,landing,api,story){
   var s={songs:0,pending:0,missing:0,spotify:0,appleMusic:0,youtube:0,eligible:0},visible=[];
   catalog.forEach(function(row){
     var links=row.links||{}, n=0, matched={};
     platforms.forEach(function(k){matched[k]=!!api.songUrl(links[k]||'',k);if(matched[k])n++;});
     var hasLink=!!(n||extra(links)), status=row.releaseStatus||'released';
     if(status==='draft')return;
     s.songs++;visible.push(row);
     if(!hasLink&&status==='scheduled'){s.pending++;return;}
     if(!hasLink)s.missing++;
     s.eligible++;
     platforms.forEach(function(k){if(matched[k])s[k]++;});
   });
   var c=story.coverage(landing,visible,lyrics,api);
   ['textTotal','textCompleted','storiesTotal','storiesCompleted'].forEach(function(k){s[k]=c[k];});
   var published=publicStories(landing,api);if(published){s.storiesTotal=published.storiesTotal;s.storiesCompleted=published.storiesCompleted;}
   return s;
 }
 function parse(raw){
   if(!raw||raw.schemaVersion!==1||!raw.updatedAt||typeof raw.updatedAt.toDate!=='function')return null;
   var d=raw.updatedAt.toDate(),s={};
   if(!d||!isFinite(d.getTime()))return null;
   for(var i=0;i<keys.length;i++){var k=keys[i],n=raw[k];if(typeof n!=='number'||n<0||n>1000000||Math.floor(n)!==n)return null;s[k]=n;}
   if(s.songs!==s.pending+s.eligible||s.missing>s.eligible||platforms.some(function(k){return s[k]>s.eligible;})||
     s.textTotal>s.songs||s.textCompleted>s.textTotal||s.storiesCompleted>s.storiesTotal)return null;
   s.date=d.toISOString().slice(0,10);return s;
 }
 function overlay(p,s,publishedStories){
   if(!p||!p.autoCatalog)return p;
   var result=Object.assign({},p);
   if(!s){if(publishedStories&&p.coverage&&p.coverage.automatic!==false)result.coverage=Object.assign({},p.coverage,publishedStories);return result;}
   var known={'Композиции в каталоге':s.songs,'Ссылки на площадки':s.spotify+s.appleMusic+s.youtube,
     'Spotify':s.spotify,'Apple Music':s.appleMusic,'YouTube':s.youtube,
     'Готовятся к публикации':s.pending,'Выпущены, без ссылки':s.missing};
   result.metrics=p.metrics.map(function(m){return Object.prototype.hasOwnProperty.call(known,m.label)?
     Object.assign({},m,{value:known[m.label]}):m;});
   Object.keys(known).forEach(function(label){if(!result.metrics.some(function(m){return m.label===label;}))result.metrics.push({label:label,value:known[label],visible:true});});
   result.completed=known['Ссылки на площадки'];result.total=s.eligible*3;result.updatedAt=s.date;
   result.intro='Показатели обновляются из каталога. Песни, которые ждут публикации, не входят в расчёт заполненности ссылок.';
   result.coverage=Object.assign({},p.coverage,{textTotal:s.textTotal,textCompleted:s.textCompleted,
     storiesTotal:s.storiesTotal,storiesCompleted:s.storiesCompleted,updatedAt:s.date});
   if(publishedStories&&p.coverage&&p.coverage.automatic!==false)result.coverage=Object.assign(result.coverage,publishedStories);
   return result;
 }
 var stop=function(){};
 function start(db,uid,stamp){
   stop();
   var api=window.VMM_LANDING_SCHEMA,story=window.VMM_STORY_BATCH;
   if(!api||!story)return;
   var closed=false, unsubLanding, subs=[], timer, progress, cat, lyr;
   var ref=db.collection('vmm_public_stats').doc('catalog'), landingRef=db.collection('vmm_public_pages').doc('landing');
   function detach(){subs.forEach(function(f){f();});subs=[];cat=lyr=null;clearTimeout(timer);}
   stop=function(){closed=true;if(unsubLanding)unsubLanding();detach();};
   function ready(s){return !s.metadata.fromCache&&!s.metadata.hasPendingWrites;}
   function rows(s){var list=[];s.forEach(function(doc){list.push(Object.assign({},doc.data(),{id:doc.id}));});return list;}
   function schedule(){
     clearTimeout(timer);
     if(!cat||!lyr||!progress||closed||cat.length>=1200||lyr.length>=1000)return;
     timer=setTimeout(reconcile,1200);
   }
   function version(s){
     var t=s.exists&&s.data().updatedAt;
     return t ? String(t.seconds)+':'+String(t.nanoseconds) : '';
   }
   function sameFresh(doc,next){
     var data=doc.exists?doc.data():{}, old=parse(data);
     return old&&Date.now()-data.updatedAt.toDate().getTime()<=86400000&&keys.every(function(k){return old[k]===next[k];});
   }
   function reconcile(){
     if(closed||!cat||!lyr||!progress)return;
     var p=progress, cc=cat, ll=lyr, candidate=calculate(cc,ll,p.content,api,story);
     return ref.get({source:'server'}).then(function(base){
       if(closed||p!==progress||cc!==cat||ll!==lyr||sameFresh(base,candidate))return;
       // Before any write, bracket fresh full server reads with the aggregate
       // version. Older snapshots from a concurrent Studio tab cannot overwrite
       // an aggregate committed since these reads began. No reread on no-op.
       var expected=version(base);
       return Promise.all([db.collection('vmm_catalog').limit(1200).get({source:'server'}),
         db.collection('vmm_lyrics').limit(1000).get({source:'server'})]).then(function(s){
         if(closed||p!==progress||cc!==cat||ll!==lyr||!ready(s[0])||!ready(s[1])||
            s[0].size>=1200||s[1].size>=1000)return;
         var next=calculate(rows(s[0]),rows(s[1]),p.content,api,story);
         return db.runTransaction(function(tx){
           return Promise.all([tx.get(landingRef),tx.get(ref)]).then(function(d){
             if(closed||cc!==cat||ll!==lyr||p!==progress||!d[0].exists)return;
             var live=d[0].data();
             if(live.revision!==p.revision||live.status!=='published'||!live.content||!live.content.about||!live.content.about.progress||!live.content.about.progress.enabled||!live.content.about.progress.autoCatalog)return;
             if(sameFresh(d[1],next))return;
             if(version(d[1])!==expected)return 'retry';
             tx.set(ref,Object.assign({},next,{schemaVersion:1,updatedAt:stamp()}));
           });
         }).then(function(result){if(result==='retry'&&!closed)schedule();});
       });
     }).catch(function(e){if(!closed)console.warn('Catalog metrics not synchronized:',e.code||e.message);});
   }
   function fail(){detach();progress=null;}
   unsubLanding=landingRef.onSnapshot({includeMetadataChanges:true},function(s){
     if(closed||!ready(s))return;
     var d=s.exists?s.data():{};
     if(d.status!=='published'||!d.content||!d.content.about||!d.content.about.progress||
        !d.content.about.progress.enabled||!d.content.about.progress.autoCatalog){detach();progress=null;return;}
     progress=d;
     if(!subs.length){
       subs.push(db.collection('vmm_catalog').limit(1200).onSnapshot({includeMetadataChanges:true},function(s){if(ready(s)){cat=rows(s);schedule();}},fail));
       subs.push(db.collection('vmm_lyrics').limit(1000).onSnapshot({includeMetadataChanges:true},function(s){if(ready(s)){lyr=rows(s);schedule();}},fail));
     }
     schedule();
   },fail);
 }
 window.VMM_CATALOG_STATS={calculate:calculate,parse:parse,overlay:overlay,publicStories:publicStories,start:start,stop:function(){stop();}};
}());
