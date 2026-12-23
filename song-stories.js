/* Public stories use the approved landing snapshot only. ES5 / no private reads. */
(function(){
 'use strict';
 var data=null,host=null,opened=false,query='',topic='',language='',genre='',page=0;
 var previewHost=null,catalogHost=null,catalogBuilt=false,catalogRefresh=null,catalogRows=null,songsCache=null,openCatalogButton=null;
 function el(tag,cls,t){var n=document.createElement(tag);if(cls)n.className=cls;if(t!==undefined)n.textContent=t;return n;}
 function clear(n){while(n.firstChild)n.removeChild(n.firstChild);}
 function norm(x){return String(x||'').toLowerCase().replace(/ё/g,'е').trim();}
 function urls(s){return [s.url,s.alternateUrl,s.thirdUrl].filter(Boolean);}
 function shares(a,b){return urls(a).some(function(u){return urls(b).indexOf(u)>=0;});}
 function songsFor(value){
   var api=window.VMM_LANDING_SCHEMA;if(!api||!value)return [];
   if(value===data&&songsCache)return songsCache;
   var songs=api.homepageSongs(value);
   if(value===data)songsCache=songs;
   return songs;
 }
 function editorial(value,s){
   var config=value.hero.songStories||{entries:[]},links=urls(s);
   var api=window.VMM_LANDING_SCHEMA,store=window.VELAR_SONG_DETAIL_STORE,key=store&&store.identity(store.primary(links,api),api);
   var flags=key&&config.detailFlags&&config.detailFlags[key.id]||0;
   var r=(config.entries||[]).filter(function(x){return links.indexOf(x.url)>=0;})[0];
   var release=(value.releases.cards||[]).filter(function(x){return x.visible&&x.kind==='single'&&links.indexOf(x.mediaUrl)>=0&&norm(x.title)===norm(s.title);})[0];
   return {hasStory:!!(flags&1),hasLyrics:!!(flags&2),description:r&&r.description||release&&release.description||'',keywords:r&&r.keywords||''};
 }
 function rowFor(value,s,copy){
   var groups=value.genres||{};
   function labels(list){return (list||[]).filter(function(g){return g.visible&&!g.searchOnly&&(g.tracks||[]).some(function(t){return shares(t,s);});}).map(function(g){return g.label;});}
   return {song:s,hasStory:copy.hasStory,hasLyrics:copy.hasLyrics,description:copy.description,keywords:copy.keywords,topics:labels(groups.topics&&groups.topics.entries),languages:labels(groups.languages&&groups.languages.entries),genres:labels(groups.entries)};
 }
 function model(value){
   if(!value)return [];
   if(value===data&&catalogRows)return catalogRows;
   var rows=songsFor(value).map(function(s){return rowFor(value,s,editorial(value,s));});
   if(value===data)catalogRows=rows;
   return rows;
 }
 function dailyStory(value){
   // Determine the daily selection without repeatedly indexing every song
   // into every topic/language/genre while the searchable catalog is closed.
   var described=songsFor(value).map(function(s){return {song:s,copy:editorial(value,s)};}).filter(function(r){return !!r.copy.description||r.copy.hasStory;});
   described.sort(function(a,b){return a.song.title.localeCompare(b.song.title,'ru');});
   var row=described[Math.floor(Date.now()/86400000)%described.length];
   return row?rowFor(value,row.song,row.copy):null;
 }
 function words(q){return norm(q).split(/[^a-zа-яäöå0-9]+/i).filter(function(w){return w.length>1&&['для','мне','про','песня','песню','песни','хочу','есть','подбери','посоветуй','найди','музыку','музыка','которая','чтобы','что','какая','какие','могу','об','на','как','расскажи','о','прошу'].indexOf(w)<0;});}
 function rank(r,q){if(!norm(q))return 1;if(norm(r.song.title)===norm(q))return 100;var hay=norm([r.song.title,r.song.artist,r.description,r.keywords,r.topics.join(' '),r.languages.join(' '),r.genres.join(' ')].join(' '));return words(q).reduce(function(n,w){return n+(hay.indexOf(w)>=0?3:w.length>=5&&hay.indexOf(w.slice(0,-1))>=0?1:0);},0);}
 function lookup(value,q){return model(value).filter(function(r){return (!!r.description||r.hasStory)&&rank(r,q)>0;}).sort(function(a,b){return rank(b,q)-rank(a,q);});}
 function button(t,fn,cls){var n=el('button',cls||'story-chip',t);n.type='button';n.onclick=fn;return n;}
 function grouped(rows,key){var counts=Object.create(null);rows.forEach(function(r){r[key].forEach(function(t){counts[t]=(counts[t]||0)+1;});});return counts;}
 function tone(t){return /любов|расстав|имен|ревност/i.test(t)?'rose':/семь|друж|счаст|надеж|празд|верност/i.test(t)?'gold':/космос|природ|груст|путешеств/i.test(t)?'blue':'violet';}
 function addStoryPage(card,title,song){
   var pages=window.VELAR_STORY_PAGES||{};
   var page=urls(song).map(function(url){return pages[url];}).filter(Boolean)[0];
   var href=window.VELAR_PUBLIC_SONGS&&window.VELAR_PUBLIC_SONGS.pageHref&&window.VELAR_PUBLIC_SONGS.pageHref(song);
   if(!href&&page)href=page.href;
   if(!href)return;
   var link=el('a','story-page-link',title.textContent);
   link.href=href;
   title.textContent='';title.appendChild(link);
   var coverLink=el('a','story-page-cover-link');
   coverLink.href=href;coverLink.setAttribute('aria-label','Открыть страницу песни: '+song.title);
   var cover=el('img','story-page-cover');
   cover.src=page&&page.cover||'/assets/velardream-symbol.svg';cover.alt='';cover.width=72;cover.height=72;cover.loading='lazy';
   coverLink.appendChild(cover);card.insertBefore(coverLink,title);
   if(!page&&window.VELAR_PUBLIC_SONGS&&window.VELAR_PUBLIC_SONGS.requestArtwork)
     window.VELAR_PUBLIC_SONGS.requestArtwork(song,function(src){cover.src=src;});
   return {href:href,lyrics:!!(page&&page.lyrics)};

 }
 function card(r){var a=el('article','story-card'),title=el('h3','',r.song.title),meta=el('p','story-meta',[r.song.artist].concat(r.languages,r.genres).filter(Boolean).join(' · ')),desc=el('p','story-description',r.description||(r.hasStory?'Краткая история доступна на странице песни.':'Краткое описание готовится.'));a.appendChild(title);var storyPage=addStoryPage(a,title,r.song);a.appendChild(meta);a.appendChild(desc);
   var chips=el('div','story-cloud');r.topics.forEach(function(t){var b=button(t,function(){topic=t;query='';page=0;showCatalog(true);});b.setAttribute('data-tone',tone(t));chips.appendChild(b);});a.appendChild(chips);
   var approved=(data.hero.songStories.publicTexts||[]).filter(function(row){
     return row.approved===true&&urls(r.song).indexOf(row.url)>=0;
   })[0];
   if(approved&&approved.text){
     var details=el('details','story-card-lyrics');
     details.appendChild(el('summary','','Показать текст песни'));
     // Keep a closed lyric disclosure empty until first expansion. The
     // already-approved text is then reused locally; never query private data.
     var lyricsBuilt=false;details.ontoggle=function(){
       if(details.open&&!lyricsBuilt){lyricsBuilt=true;details.appendChild(el('div','',approved.text));}
     };
     a.appendChild(details);
   }else if(!approved&&storyPage&&(storyPage.lyrics||r.hasLyrics)){
     var lyricLink=el('a','story-page-link','Читать текст песни');
     lyricLink.href=storyPage.href+'#lyrics';a.appendChild(lyricLink);
   }
   var links=el('div','story-links');[['provider','url'],['alternateProvider','alternateUrl'],['thirdProvider','thirdUrl']].forEach(function(keys){var p=r.song[keys[0]],u=r.song[keys[1]];if(!u)return;var l=el('a','button button-secondary',p==='spotify'?'Spotify':p==='appleMusic'?'Apple Music':'YouTube');l.href=u;l.target='_blank';l.rel='noopener noreferrer';links.appendChild(l);});a.appendChild(links);return a;
 }
 function showPreview(){
   if(catalogHost)catalogHost.hidden=true;
   if(previewHost)previewHost.hidden=false;
   if(openCatalogButton)openCatalogButton.setAttribute('aria-expanded','false');
   opened=false;
   if(openCatalogButton&&openCatalogButton.focus)openCatalogButton.focus();
 }
 function showCatalog(refresh){
   if(!host||!data||(data.hero.songStories||{}).mode==='off')return;
   var fromPreview=previewHost&&previewHost.contains&&previewHost.contains(document.activeElement);
   opened=true;
   if(previewHost)previewHost.hidden=true;
   if(openCatalogButton)openCatalogButton.setAttribute('aria-expanded','true');
   if(!catalogBuilt){
     catalogBuilt=true;buildCatalog(catalogHost);
   }else if(refresh&&catalogRefresh)catalogRefresh();
   catalogHost.hidden=false;
   if(fromPreview&&catalogHost.firstChild&&catalogHost.firstChild.focus)catalogHost.firstChild.focus();
 }
 function draw(){
   if(!host||!data)return;
   clear(host);previewHost=catalogHost=catalogRefresh=openCatalogButton=null;catalogBuilt=false;
   var config=data.hero.songStories||{mode:'showcase'};
   if(config.mode==='showcase'){
     previewHost=el('div','story-preview');host.appendChild(previewHost);
     var selected=dailyStory(data);
     if(selected){previewHost.appendChild(el('p','story-meta','ИСТОРИЯ ДНЯ'));previewHost.appendChild(card(selected));}
     else previewHost.appendChild(el('p','story-meta','Краткие истории готовятся. Уже можно искать музыку по темам, жанрам и языкам.'));
     openCatalogButton=button('Открыть музыкальные истории',function(){showCatalog(false);},'button button-primary');
     openCatalogButton.setAttribute('aria-expanded','false');openCatalogButton.setAttribute('aria-controls','story-catalog-content');
     previewHost.appendChild(openCatalogButton);
   }
   // A lightweight target preserves aria-controls while the full catalog is closed.
   catalogHost=el('div','story-catalog');catalogHost.id='story-catalog-content';catalogHost.hidden=true;host.appendChild(catalogHost);
   if(opened||config.mode!=='showcase')showCatalog(false);
 }
 function buildCatalog(container){
   var rows=model(data),config=data.hero.songStories||{mode:'showcase'};
   if(config.mode==='showcase')container.appendChild(button('Свернуть каталог',showPreview,'story-chip'));
   var cloud=el('div','story-cloud'),counts=grouped(rows,'topics');
   var all=button('Все темы',function(){topic='';page=0;update();});cloud.appendChild(all);
   Object.keys(counts).sort(function(a,b){return counts[b]-counts[a]||a.localeCompare(b,'ru');}).forEach(function(t){var b=button(t+' · '+counts[t],function(){topic=t;page=0;update();});b.style.fontSize=(13+Math.min(10,Math.sqrt(counts[t])*2))+'px';b.setAttribute('data-tone',tone(t));b.setAttribute('data-topic',t);cloud.appendChild(b);});container.appendChild(cloud);
   var filters=el('div','story-filters'),input=el('input','');input.type='search';input.placeholder='Имя, название или смысл песни';input.setAttribute('aria-label','Поиск музыкальных историй');input.value=query;input.oninput=function(){query=input.value;page=0;update();};filters.appendChild(input);
   function dropdown(key,label,current,change){var s=el('select',''),o=el('option','',label);o.value='';s.appendChild(o);Object.keys(grouped(rows,key)).sort().forEach(function(t){var o=el('option','',t);o.value=t;s.appendChild(o);});s.value=current;s.setAttribute('aria-label',label);s.onchange=function(){change(s.value);page=0;update();};filters.appendChild(s);return s;}
   var ls=dropdown('languages','Все языки',language,function(v){language=v;}),gs=dropdown('genres','Все жанры',genre,function(v){genre=v;});
   filters.appendChild(button('Сбросить',function(){query=topic=language=genre='';input.value=ls.value=gs.value='';page=0;update();}));container.appendChild(filters);
   var count=el('p','story-meta'),list=el('div','story-grid'),pager=el('div','story-links');count.setAttribute('aria-live','polite');container.appendChild(count);container.appendChild(list);container.appendChild(pager);
   function update(){clear(list);clear(pager);Array.prototype.forEach.call(cloud.children,function(b){b.setAttribute('aria-pressed',String((b.getAttribute('data-topic')||'')===topic));});
     var found=rows.filter(function(r){return (!topic||r.topics.indexOf(topic)>=0)&&(!language||r.languages.indexOf(language)>=0)&&(!genre||r.genres.indexOf(genre)>=0)&&rank(r,query)>0;});found.sort(function(a,b){return (query?rank(b,query)-rank(a,query):0)||a.song.title.localeCompare(b.song.title,'ru');});
     page=Math.max(0,Math.min(page,Math.max(0,Math.ceil(found.length/12)-1)));count.textContent='Найдено песен: '+found.length;found.slice(page*12,page*12+12).forEach(function(r){list.appendChild(card(r));});if(!found.length)list.appendChild(el('p','story-meta','Нет совпадений. Попробуйте другой запрос.'));
     if(page>0)pager.appendChild(button('← Назад',function(){page--;update();}));if((page+1)*12<found.length)pager.appendChild(button('Ещё песни →',function(){page++;update();}));
   }
   catalogRefresh=function(){input.value=query;ls.value=language;gs.value=genre;update();};
   update();
 }
 function render(v){data=v;catalogRows=songsCache=null;var palette=v.hero.palette==='classic'?'classic':'amethyst';if(document.body&&document.body.setAttribute)document.body.setAttribute('data-velar-palette',palette);
   host=document.getElementById('song-stories-host');var section=document.getElementById('song-stories');if(!section||!host)return;var config=v.hero.songStories||{mode:'showcase'};section.hidden=config.mode==='off';var nav=document.getElementById('story-nav');if(nav)nav.hidden=section.hidden;if(!section.hidden)draw();else{clear(host);previewHost=catalogHost=catalogRefresh=openCatalogButton=null;catalogBuilt=false;}
 }
 function answer(q,v){if(!v||!v.hero.songStories||v.hero.songStories.mode==='off'||!/песн|музык|композиц|послуш|song|music/i.test(q))return null;var found=lookup(v,q).slice(0,3);if(!found.length)return null;return {text:found.map(function(r){return r.song.title+' — '+(r.description||'История доступна на странице песни.');}).join('\n\n'),actions:[{action:'link',target:'#song-stories',query:q,label:'Открыть музыкальные истории'}]};}
 function open(q){if(!data||!host||(data.hero.songStories||{}).mode==='off')return false;query=String(q||'');topic=language=genre='';page=0;showCatalog(true);return true;}
 window.VELAR_STORIES={render:render,model:model,lookup:lookup,answer:answer,open:open};
}());