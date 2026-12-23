/* VELAR public song detail storage — pure projection/migration helpers.
   Input is the explicit approved homepage snapshot; no private catalog export. */
(function(){
 'use strict';
 var providers=['spotify','youtube','appleMusic'],canonicalPriority=['spotify','youtube','appleMusic','mp3'];
 function str(v){return typeof v==='string'?v.trim():'';}
 function bounded(v,n){v=str(v);if(v.length>n||/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(v))throw Error('Неверное или слишком длинное поле песни');return v;}
 function identity(raw,api){
   if(!api)return null;var url=api.songUrl(raw,'spotify'),m;
   if(url)return {id:'spotify_'+url.split('/').pop(),provider:'spotify',trackId:url.split('/').pop(),url:url};
   url=api.songUrl(raw,'youtube');if(url)return {id:'youtube_'+url.split('v=')[1],provider:'youtube',trackId:url.split('v=')[1],url:url};
   url=api.songUrl(raw,'appleMusic');
   if(url){
     m=/[?&]i=(\d{1,20})(?:&|$)/.exec(url)||/\/song\/[^?#]+\/(\d{1,20})(?:[?&#]|$)/.exec(url);
     if(m)return {id:'appleMusic_'+m[1],provider:'appleMusic',trackId:m[1],url:url};
   }
   url=api.releaseMediaUrl(raw,'mp3');
   if(url){
     m=/\/release-audio\/([a-z0-9][a-z0-9_-]{0,119})\.mp3$/.exec(url);
     if(m)return {id:'mp3_'+m[1],provider:'mp3',trackId:m[1],url:url};
   }
   return null;
 }
 function links(song){return [song.url,song.alternateUrl,song.thirdUrl].filter(Boolean);}
 function mediaLinks(raw,api){
   var found={};(raw||[]).forEach(function(url){var i=identity(url,api);if(i&&!found[i.provider])found[i.provider]=i.url;});return found;
 }
 function canonical(found,api){
   for(var i=0;i<canonicalPriority.length;i++){var url=found[canonicalPriority[i]];if(url){var key=identity(url,api);if(key)return key;}}return null;
 }
 function values(map){return canonicalPriority.map(function(p){return map[p];}).filter(Boolean);}
 function keysFor(raw,api){return values(mediaLinks(raw,api)).map(function(u){return identity(u,api).id;});}
 function cleanRow(song,raw,api){
   var found=mediaLinks(raw,api),key=canonical(found,api);if(!key)return null;
   return {id:key.id,provider:key.provider,trackId:key.trackId,canonicalUrl:key.url,title:bounded(song.title,110),artist:bounded(song.artist||song.subtitle,110),links:found};
 }
 function list(snapshot,api){
   var data=api.publicSnapshot(api.normalize(snapshot)),rows=[],byUrl=Object.create(null),byId=Object.create(null);
   function add(row){
     if(!row||!row.title)return;
     var collision=values(row.links).map(function(u){return byUrl[u];}).filter(Boolean);
     if(collision.length){
       if(collision.some(function(x){return x!==collision[0];}))throw Error('Неоднозначная связь опубликованных песен');
       return; // identical official recording already in homepage
     }
     if(byId[row.id])throw Error('Повтор идентификатора песни: '+row.id);
     rows.push(row);byId[row.id]=row;values(row.links).forEach(function(u){byUrl[u]=row;});
   }
   api.homepageSongs(data).forEach(function(song){add(cleanRow(song,links(song),api));});
   (data.releases.cards||[]).forEach(function(r){
     if(r.visible!==true||r.kind!=='single')return;
     var raw=[];providers.forEach(function(p){var u=(r.platformLinks||{})[p]||(r.mediaProvider===p?r.mediaUrl:'');if(u)raw.push(u);});
     if(r.mediaProvider==='mp3')raw.push(r.mediaUrl);
     add(cleanRow(r,raw,api));
   });
   return {rows:rows,byId:byId,byUrl:byUrl};
 }
 function manifest(snapshot,revision,api){
   if(!Number.isInteger(revision)||revision<1)throw Error('Нужна актуальная версия публикации.');
   var rows=list(snapshot,api).rows;if(rows.length>1200)throw Error('Слишком много песен для одного манифеста.');
   var urls={};rows.forEach(function(row){urls[row.id]=row.canonicalUrl;});
   return {schemaVersion:1,landingRevision:revision,urls:urls};
 }
 function exact(publicList,url,api){
   var key=identity(url,api);return key?publicList.byUrl[key.url]||null:null;
 }
 function record(row,fields,status,revision){
   if(!row||!row.id||['draft','published'].indexOf(status)<0||!Number.isInteger(revision)||revision<1)throw Error('Недопустимая запись.');
   return {schemaVersion:1,status:status,revision:revision,provider:row.provider,trackId:row.trackId,canonicalUrl:row.canonicalUrl,
     title:bounded(row.title,110),artist:bounded(row.artist,110),links:row.links,
     description:bounded(fields.description,420),keywords:bounded(fields.keywords,250),text:bounded(fields.text,12000)};
 }
 function fieldsFor(row,conf){
   var urls=values(row.links),hist=(conf.entries||[]).filter(function(r){return urls.indexOf(r.url)>=0&&str(r.description);});
   var lyrics=(conf.publicTexts||[]).filter(function(r){return urls.indexOf(r.url)>=0&&r.approved===true;});
   if(hist.length>1&&hist.some(function(r){return r.description!==hist[0].description||str(r.keywords)!==str(hist[0].keywords);}))throw Error('Разные истории: '+row.title);
   if(lyrics.length>1&&lyrics.some(function(r){return r.text!==lyrics[0].text;}))throw Error('Разные тексты: '+row.title);
   return {description:hist.length?hist[0].description:'',keywords:hist.length?hist[0].keywords:'',text:lyrics.length?lyrics[0].text:''};
 }
 function legacyPlan(published,currentDraft,api){
   if(!published||published.status!=='published'||published.schemaVersion!==1||!published.content)throw Error('Нужна опубликованная версия.');
   var l=list(published.content,api),live=published.content.hero.songStories||{},draft=currentDraft&&currentDraft.hero.songStories||live;
   var result={manifest:manifest(published.content,published.revision,api),publicRecords:[],draftRecords:[],unmatched:[],conflicts:[]};
   l.rows.forEach(function(row){
     try{
       var pub=fieldsFor(row,live),priv=fieldsFor(row,draft);
       result.publicRecords.push({id:row.id,data:record(row,pub,'published',1)});
       // Distinct draft content remains private; never publish this row by migration.
       if(priv.description||priv.text||priv.keywords)result.draftRecords.push({id:row.id,data:record(row,priv,'draft',1)});
     }catch(e){result.conflicts.push({id:row.id,title:row.title,reason:e.message});}
   });
   [live,draft].forEach(function(conf,i){
     ['entries','publicTexts'].forEach(function(k){(conf[k]||[]).forEach(function(row){
       if(!exact(l,row.url,api))result.unmatched.push({scope:i?'draft':'published',field:k,url:row.url});
     });});
   });
   return result;
 }
 function compactVerified(content,verifiedDrafts,verifiedPublic,api){
   // Remove only legacy items whose exact content has been copied to both
   // authorized stores as applicable; preserve all unknown or conflicting rows.
   var copy=JSON.parse(JSON.stringify(content)),records=list(content,api),flags={};
   var conf=copy.hero.songStories,removed=0;
   function matched(row,field){
     var id=exact(records,row.url,api);if(!id)return false;
     var draft=verifiedDrafts[id.id],live=verifiedPublic[id.id];
     if(!draft||!live)return false;
     var ok=field==='entries'?str(draft.description)===str(row.description)&&str(draft.keywords)===str(row.keywords):row.approved===true&&str(draft.text)===str(row.text);
     if(ok)removed++;
     return ok;
   }
   conf.entries=conf.entries.filter(function(row){return !matched(row,'entries');});
   conf.publicTexts=conf.publicTexts.filter(function(row){return !matched(row,'publicTexts');});
   records.rows.forEach(function(row){var pub=verifiedPublic[row.id];if(pub&&(pub.description||pub.text))flags[row.id]=(pub.description?1:0)+(pub.text?2:0);});
   conf.detailFlags=flags;conf.detailMode='separate';
   return {content:copy,removed:removed};
 }
 function rollbackLegacy(content,backup,api){
   if(!backup||backup.schemaVersion!==1||!backup.draft||!backup.published)throw Error('Резервная копия не найдена.');
   var copy=JSON.parse(JSON.stringify(content));copy.hero.songStories=JSON.parse(JSON.stringify(backup.draft));
   return api.normalize(copy); // fail without any write if the old document no longer fits.
 }
 function mergeCandidate(row,old,proposal,field,overwrite){
   var fields={description:str(old&&old.description),keywords:str(old&&old.keywords),text:str(old&&old.text)};
   if(field==='story'&&(!fields.description||overwrite)){fields.description=proposal.description;fields.keywords=proposal.keywords;}
   if(field==='text'&&(!fields.text||overwrite))fields.text=proposal.text;
   return record(row,fields,'draft',(old&&old.revision||0)+1);
 }
 function publishField(row,old,draft,field){
   if(!draft||draft.status!=='draft'||draft.canonicalUrl!==row.canonicalUrl)throw Error('Черновик не совпадает с публичной песней.');
   var fields={description:str(old&&old.description),keywords:str(old&&old.keywords),text:str(old&&old.text)};
   if(field==='story'){fields.description=draft.description;fields.keywords=draft.keywords;}
   else if(field==='text')fields.text=draft.text;else throw Error('Выбери одно поле публикации.');
   return record(row,fields,'published',(old&&old.revision||0)+1);
 }
 function same(a,b){
   if(!a||!b)return false;
   return ['provider','trackId','canonicalUrl','title','artist','description','keywords','text'].every(function(k){return a[k]===b[k];})&&JSON.stringify(a.links)===JSON.stringify(b.links);
 }
 var aliases=Object.create(null),separate=false;
 function configure(value,api){aliases=Object.create(null);separate=!!(value&&value.hero&&value.hero.songStories&&value.hero.songStories.detailMode==='separate');try{var l=list(value,api);Object.keys(l.byUrl).forEach(function(url){aliases[url]=l.byUrl[url].canonicalUrl;});}catch(ignore){}}
 function primary(raw,api){
   var keys=mediaLinks(raw,api),urls=values(keys);
   for(var i=0;i<urls.length;i++)if(aliases[urls[i]])return aliases[urls[i]];
   var result=canonical(keys,api);return result?result.url:'';
 }
 window.VELAR_SONG_DETAIL_STORE={identity:identity,keysFor:keysFor,list:list,manifest:manifest,record:record,legacyPlan:legacyPlan,compactVerified:compactVerified,rollbackLegacy:rollbackLegacy,mergeCandidate:mergeCandidate,publishField:publishField,same:same,exact:exact,configure:configure,primary:primary,isSeparate:function(){return separate;}};
}());
