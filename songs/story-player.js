/* Public track details. Reads only the already-public snapshot and public catalog.
   No private Studio access, guessed recording metadata, autoplay or audio proxy. ES5. */
(function(){
  'use strict';
  var api=window.VMM_LANDING_SCHEMA;
  var providers=['spotify','youtube','appleMusic'], labels={spotify:'Spotify',youtube:'YouTube',appleMusic:'Apple Music',mp3:'Velar Dream'};
  var publicEndpoint='https://firestore.googleapis.com/v1/projects/velardream-records-studio/databases/(default)/documents/vmm_public_pages/landing';
  var priority=['mp3','youtube','spotify','appleMusic'];
  function byId(id){return document.getElementById(id);}
  function el(tag,cls,value){var n=document.createElement(tag);if(cls)n.className=cls;if(value!==undefined)n.textContent=value;return n;}
  function clear(n){while(n&&n.firstChild)n.removeChild(n.firstChild);}
  function official(raw){for(var i=0;i<providers.length;i++){var url=api.songUrl(raw,providers[i]);if(url)return {provider:providers[i],url:url};}
    var mp3=api.releaseMediaUrl(raw,'mp3');return mp3?{provider:'mp3',url:mp3}:null;}
  function linksFor(song){return [song.url,song.alternateUrl,song.thirdUrl].filter(Boolean);}
  function sources(raw,allowMp3){var rows=[];(raw||[]).forEach(function(url){var src=official(url);
    if(src&&(allowMp3||src.provider!=='mp3')&&!rows.some(function(row){return row.provider===src.provider;}))rows.push(src);});
    return rows.sort(function(a,b){return priority.indexOf(a.provider)-priority.indexOf(b.provider);});}
  function embed(src){
    if(src.provider==='youtube')return 'https://www.youtube-nocookie.com/embed/'+src.url.split('v=')[1];
    if(src.provider==='spotify')return 'https://open.spotify.com/embed/track/'+src.url.split('/').pop()+'?theme=0';
    if(src.provider==='appleMusic')return src.url.replace('https://music.apple.com/','https://embed.music.apple.com/');
    return '';
  }
  function parseField(x){
    if(!x||typeof x!=='object')return null;
    if(x.mapValue){var result=Object.create(null),f=x.mapValue.fields||{};Object.keys(f).forEach(function(k){result[k]=parseField(f[k]);});return result;}
    if(x.arrayValue)return (x.arrayValue.values||[]).map(parseField);
    if(typeof x.stringValue==='string')return x.stringValue;
    if(typeof x.booleanValue==='boolean')return x.booleanValue;
    if(typeof x.integerValue==='string'||typeof x.integerValue==='number')return Number(x.integerValue);
    if(typeof x.doubleValue==='number')return x.doubleValue;
    if(x.nullValue!==undefined)return null;return null;
  }
  function snapshot(raw){
    var d=parseField({mapValue:{fields:raw&&raw.fields}});
    if(!d||d.status!=='published'||d.schemaVersion!==1||!d.content)return null;
    try{return api.publicSnapshot(api.normalize(d.content));}catch(ignore){return null;}
  }
  function exactPublic(value,key){
    if(!value||!key)return null;
    var list=api.homepageSongs(value).filter(function(s){return linksFor(s).indexOf(key)>=0;});
    // A public single can also be the explicitly published Velar MP3 or
    // older single-Spotify or YouTube release, not represented in homepageSongs.
    var release=(value.releases.cards||[]).filter(function(r){
      if(!r.visible||r.kind!=='single')return false;
      if(r.mediaProvider==='mp3')return api.releaseMediaUrl(r.mediaUrl,'mp3')===key;
      return providers.some(function(p){return api.songUrl((r.platformLinks||{})[p]||(r.mediaProvider===p?r.mediaUrl:''),p)===key;});
    });
    if(list.length>1)return null;
    var row=list[0],releaseRow=release.length===1?release[0]:null;
    if(!row&&!releaseRow)return null;
    if(!row&&releaseRow){
      var ls=[];providers.forEach(function(p){var u=api.songUrl((releaseRow.platformLinks||{})[p]||(releaseRow.mediaProvider===p?releaseRow.mediaUrl:''),p);if(u)ls.push(u);});
      if(releaseRow.mediaProvider==='mp3'){var audio=api.releaseMediaUrl(releaseRow.mediaUrl,'mp3');if(audio)ls.push(audio);}
      return {title:releaseRow.title,artist:releaseRow.subtitle||'',links:ls,description:releaseRow.description||'',lyrics:'',allowMp3:true,cover:releaseRow.imageData||releaseRow.imageUrl||''};
    }
    var urls=linksFor(row),conf=value.hero.songStories||{},hist=(conf.entries||[]).filter(function(r){return urls.indexOf(r.url)>=0&&r.description;});
    var approved=(conf.publicTexts||[]).filter(function(r){return r.approved===true&&urls.indexOf(r.url)>=0;});
    // No ambiguous cross-provider lyric association: if conflicting captions
    // are published, show no single lyric instead of guessing the version.
    var text=null,matched=false;
    if(approved.length){matched=true;text=approved[0].text;if(approved.some(function(r){return r.text!==text;}))text='';}
    return {title:row.title,artist:row.artist,links:urls,description:hist.length?hist[0].description:releaseRow&&releaseRow.description||'',lyrics:text,lyricsMatched:matched,allowMp3:false,cover:releaseRow&&(releaseRow.imageData||releaseRow.imageUrl)||''};
  }
  function catalogTrack(rows,key){
    var matches=(Array.isArray(rows)?rows:[]).filter(function(r){return r&&r.links&&Object.keys(r.links).some(function(p){return api.songUrl(r.links[p],p)===key;});});
    if(matches.length!==1)return null;
    var row=matches[0];
    return {title:row.title,artist:row.artist,links:Object.keys(row.links).map(function(p){return api.songUrl(row.links[p],p);}),description:row.description||'',lyrics:null,allowMp3:false};
  }
  function queryKey(){
    var found=/(?:^|[?&])url=([^&]*)/.exec(window.location.search);
    if(!found)return '';
    try{var value=decodeURIComponent(found[1]);if(value.length>600)return '';var safe=official(value);return safe?safe.url:'';}catch(ignore){return '';}
  }
  function individual(raw,identity,store){
    var d=parseField({mapValue:{fields:raw&&raw.fields}});
    if(!d||d.status!=='published'||d.schemaVersion!==1||d.canonicalUrl!==identity.url||d.provider!==identity.provider||d.trackId!==identity.trackId||
      typeof d.title!=='string'||!d.title.trim()||typeof d.description!=='string'||typeof d.text!=='string'||d.text.length>12000||d.description.length>420||!d.links)return null;
    var urls=Object.keys(d.links).map(function(p){return d.links[p];});
    if(!urls.some(function(url){return url===identity.url;})||urls.some(function(url){return !store.identity(url,api);}))return null;
    return {title:d.title,artist:d.artist,links:urls,description:d.description,lyrics:d.text,lyricsMatched:true,individual:true,allowMp3:identity.provider==='mp3'&&urls.indexOf(identity.url)>=0};
  }
  function direct(key,cb){
    var store=window.VELAR_SONG_DETAIL_STORE,i=store&&store.identity(key,api);
    if(!i){cb(null);return;}
    // Only public results; short expiry avoids holding withdrawn lyrics indefinitely.
    var cacheKey='velar-public-song-v1:'+i.id;
    try{var cached=JSON.parse(window.sessionStorage.getItem(cacheKey)||'null');
      if(cached&&cached.until>Date.now()&&cached.until-Date.now()<=60000){
        var result=individual(cached.raw,i,store);if(result){cb(result);return;}
      }}catch(ignore){}
    var url=publicEndpoint.replace('/vmm_public_pages/landing','/vmm_song_details/'+encodeURIComponent(i.id));
    request(url,function(raw){
      var row=individual(raw,i,store);
      if(row)try{window.sessionStorage.setItem(cacheKey,JSON.stringify({until:Date.now()+60000,raw:raw}));}catch(ignore){}
      cb(row);
    });
  }
  function request(url,cb){
    var xhr=new XMLHttpRequest();var ended=false;
    function finish(v){if(ended)return;ended=true;cb(v);}
    xhr.open('GET',url,true);xhr.timeout=12000;
    xhr.onload=function(){if(xhr.status!==200)return finish(null);try{finish(JSON.parse(xhr.responseText));}catch(ignore){finish(null);}};
    xhr.onerror=xhr.ontimeout=function(){finish(null);};xhr.send();
  }
  function revealLyrics(){
    var details=byId('lyrics');
    if(details&&window.location.hash==='#lyrics'){details.open=true;details.scrollIntoView();}
  }
  function setLyrics(text,unavailable){
    var slot=byId('story-text-slot'),prev=byId('lyrics'),expanded=prev&&prev.open;clear(slot);
    if(typeof text==='string'&&text.trim()){
      var details=el('details','story-lyrics');details.id='lyrics';details.open=!!expanded;
      details.appendChild(el('summary','','Читать текст песни'));details.appendChild(el('div','',text));
      slot.appendChild(details);revealLyrics();
    }else slot.appendChild(el('p','story-missing',unavailable?'Не удалось проверить наличие текста. Попробуйте позже.':'Текста песни пока нет.'));
  }
  var playingKey='',currentSource='';
  function player(rows,title){
    var panel=byId('story-player'),controls=byId('story-player-controls'),mount=byId('story-player-frame'),note=byId('story-player-note');
    if(!panel||!controls||!mount||!note)return false;
    var pic=byId('story-cover'),hero=pic&&pic.parentNode;
    var signature=rows.map(function(r){return r.url;}).join('|');
    if(playingKey===signature)return !panel.hidden&&!!controls.firstChild;
    var old=currentSource;playingKey=signature;
    var buttons=[];
    function place(embedded){
      if(pic)pic.hidden=embedded;
      if(hero&&hero.classList){
        hero.classList.toggle('is-provider-open',embedded);
        if(embedded&&mount.parentNode!==hero){hero.appendChild(mount);}
        else if(!embedded&&mount.parentNode===hero){panel.insertBefore(mount,note);}
      }
    }
    function clearPlayer(){
      // A detached iframe cannot keep playing. The existing native audio
      // option likewise stops, rather than carrying on invisibly.
      if(mount.firstChild&&typeof mount.firstChild.pause==='function')mount.firstChild.pause();
      clear(mount);currentSource='';mount.hidden=true;note.hidden=true;note.textContent='';
      place(false);
      buttons.forEach(function(btn){btn.setAttribute('aria-expanded','false');btn.setAttribute('aria-pressed','false');});
    }
    clearPlayer();clear(controls);panel.hidden=!rows.length;if(!rows.length)return false;
    function choose(src){
      clearPlayer();currentSource=src.url;
      buttons.forEach(function(btn){var active=btn.getAttribute('data-provider')===src.provider;btn.setAttribute('aria-expanded',String(active));btn.setAttribute('aria-pressed',String(active));});
      if(src.provider==='mp3'){
        var audio=el('audio','story-audio');audio.controls=true;audio.preload='metadata';audio.src=src.url;mount.appendChild(audio);
        note.textContent='Опубликованная аудиозапись Velar Dream. Нажмите воспроизведение.';
      }else{
        var frame=el('iframe','story-embed story-embed--'+src.provider);frame.title=title+' — '+labels[src.provider];
        frame.src=embed(src);frame.referrerPolicy='strict-origin-when-cross-origin';
        frame.setAttribute('allow','encrypted-media; fullscreen; picture-in-picture');frame.setAttribute('allowfullscreen','');
        mount.appendChild(frame);
        note.textContent=src.provider==='youtube'?'YouTube: официальная запись. Если воспроизведение закрыто, откройте ссылку ниже.':
          labels[src.provider]+': в браузере может быть доступен лишь фрагмент. Полное прослушивание зависит от вашей учётной записи и региона.';
      }
      var external=el('a','story-player-external','Открыть в '+labels[src.provider]);external.href=src.url;
      external.target='_blank';external.rel='noopener noreferrer';mount.appendChild(external);
      mount.hidden=false;note.hidden=false;place(src.provider!=='mp3');
    }
    rows.forEach(function(src){
      var button=el('button','story-provider',labels[src.provider]);button.type='button';
      button.setAttribute('data-provider',src.provider);button.setAttribute('aria-controls','story-player-frame');
      button.setAttribute('aria-expanded','false');button.setAttribute('aria-pressed','false');
      button.onclick=function(){
        // Preserve the position of the clicked control where possible when
        // the large mobile cover is replaced/restored. Never autofocus or
        // scroll on initial data hydration.
        var before=typeof button.getBoundingClientRect==='function'?button.getBoundingClientRect().top:null;
        if(src.url===currentSource)clearPlayer();else choose(src);
        if(before!==null&&typeof window.scrollBy==='function'){
          var delta=button.getBoundingClientRect().top-before;if(Math.abs(delta)>2)window.scrollBy(0,delta);
        }
      };controls.appendChild(button);buttons.push(button);
    });
    // Async public metadata refresh may keep an explicitly selected source.
    // Initial page load and a withdrawn source always remain collapsed.
    var selected=rows.filter(function(r){return r.url===old;})[0];
    if(selected)choose(selected);
    return !!controls.firstChild;
  }
  function coverFor(rows,provided){
    var pic=byId('story-cover');if(!pic)return;
    if(provided&&(/^(?:https:\/\/[^\s]+|data:image\/(?:png|jpeg|webp);base64,[A-Za-z0-9+/=]+)$/.test(provided))){pic.src=provided;pic.className='song-cover';return;}
    if(!pic.className.includes('song-cover--crystal'))return;
    var spotify=rows.filter(function(r){return r.provider==='spotify';})[0];
    if(!spotify)return;
    request('https://open.spotify.com/oembed?url='+encodeURIComponent(spotify.url),function(data){
      var url=data&&data.thumbnail_url;
      if(typeof url==='string'&&/^https:\/\/(?:i\.scdn\.co|image-cdn-[a-z]{2}\.spotifycdn\.com)\/image\/[a-z0-9]+$/i.test(url)){
        pic.onload=function(){pic.className='song-cover';};pic.src=url;
      }
    });
  }
  function render(row,live){
    var rows=sources(row.links,row.allowMp3===true);
    if(!rows.length)return false;
    var title=byId('story-title'),artist=byId('story-artist'),message=byId('story-message'),details=byId('story-content');
    if(title)title.textContent=row.title;
    if(artist)artist.textContent=row.artist||'Velar Dream Records';
    if(details)details.hidden=false;if(message)message.hidden=true;
    document.title=row.title+' — '+(row.artist||'Velar Dream')+' | Velar Dream Records';
    var story=byId('story-description');if(story&&(row.description||!story.textContent.trim()))story.textContent=row.description||'Краткая история песни пока не опубликована.';
    var controlsReady=player(rows,row.title);coverFor(rows,row.cover);
    var list=byId('story-links');clear(list);
    rows.forEach(function(src){var li=el('li'),a=el('a','',labels[src.provider]);a.href=src.url;a.rel='noopener noreferrer';a.target='_blank';li.appendChild(a);list.appendChild(li);});
    // Keep direct links as a no-JS/failed-controls fallback, beside the
    // main controls rather than repeating them at the bottom of the page.
    var fallback=byId('story-links-fallback');if(fallback)fallback.hidden=controlsReady===true;
    if(live){
      if(row.lyricsMatched&&(row.lyrics||!row.individual||!byId('lyrics')))setLyrics(row.lyrics,false);
      else if(!byId('lyrics'))setLyrics(null,false);
    }else if(!byId('lyrics'))setLyrics(null,true);
    return true;
  }
  function fail(text){var message=byId('story-message');if(message){message.textContent=text;message.hidden=false;}}
  function start(){
    if(!api)return;
    var dynamic=byId('story-content'),key='',initial=null;
    if(dynamic){
      key=queryKey();if(!key){fail('Песня не найдена. Вернитесь в каталог.');return;}
    }else{
      var info=document.querySelector('[data-story-links]');
      if(!info)return;
      var ls;try{ls=JSON.parse(info.getAttribute('data-story-links'));}catch(ignore){return;}
      var safe=sources(ls,false);if(!safe.length)return;
      var store=window.VELAR_SONG_DETAIL_STORE;key=store&&store.primary(ls,api)||safe[0].url;
      initial={title:byId('story-title').textContent,artist:byId('story-artist').textContent,links:ls,
        description:byId('story-description').textContent,allowMp3:false};
      render(initial,false);
    }
    var completed=false;
    function legacy(){request(publicEndpoint+'?mask.fieldPaths=status&mask.fieldPaths=schemaVersion&mask.fieldPaths=content',function(raw){
      var live=snapshot(raw),match=exactPublic(live,key);
      if(match){completed=true;render(match,true);return;}
      if(initial){if(live&&!byId('lyrics'))setLyrics(null,false);return;}
      if(live){
        // Public catalog is a separately approved public source; fallback
        // does not expose a private song or assume any lyrics exist.
        request('/songs/catalog-data.json',function(rows){var row=catalogTrack(rows,key);if(row){render(row,true);}else fail('Эта песня пока недоступна на сайте. Вернитесь в каталог.');});
      }else request('/songs/catalog-data.json',function(rows){
        if(completed)return;
        var row=catalogTrack(rows,key);if(row)render(row,false);else fail('Не удалось загрузить песню. Попробуйте позже.');
      });
    });}
    var strict=/(?:^|[?&])details=1(?:&|$)/.test(window.location.search);
    direct(key,function(row){if(row){render(row,true);return;}if(strict){
      if(initial){if(!byId('lyrics'))setLyrics(null,true);}
      else fail('Не удалось открыть опубликованную страницу песни. Попробуйте позже.');
      return;
    }legacy();});
  }
  window.VELAR_STORY_DETAIL={official:official,sources:sources,embed:embed,snapshot:snapshot,exactPublic:exactPublic,catalogTrack:catalogTrack,queryKey:queryKey,individual:individual,direct:direct};
  window.addEventListener('hashchange',revealLyrics);revealLyrics();start();
}());
