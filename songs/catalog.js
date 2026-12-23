(function(){
  'use strict';
  function key(value){
    return String(value||'').toLowerCase().replace(/ё/g,'е').replace(/[^a-z0-9а-яäöåà-ÿ\u0400-\u045f]+/g,' ').trim();
  }
  function score(row,query){
    var title=key(row.title),artist=key(row.artist);
    if(query===title||query===title+' '+artist||query===artist+' '+title)return 100;
    var tags=key((row.tags||[]).join(' '));
    var all=[title,artist,tags,key(row.aliases),key(row.keywords),key(row.description)].join(' ');
    var tokens=query.split(' ').filter(function(word){
      return ['песни','песня','песню','для','по','имя','имени','на','про','слушать','о'].indexOf(word)<0;
    });
    if(!tokens.length&&/(?:имя|имени)/.test(query))tokens=['имена'];
    if(!tokens.length||!tokens.every(function(word){
      return (' '+all+' ').indexOf(' '+word+' ')>=0||
        (word.length>=4&&all.indexOf(word)>=0)||
        (/^[а-я]{6,}(?:иями|иях|ием|иям|ие|ию|ия|ии)$/.test(word)&&
          all.indexOf(word.replace(/(?:иями|иях|ием|иям|ие|ию|ия|ии)$/,''))>=0);
    }))return 0;
    if(title.indexOf(query)===0)return 80;
    if((' '+key(row.aliases)+' ').indexOf(' '+query+' ')>=0)return 70;
    if(tags.indexOf(query)>=0)return 50;
    return 40;
  }
  var form=document.getElementById('catalog-search');
  if(!form)return;
  var input=document.getElementById('song-query');
  var list=document.getElementById('catalog-results');
  var status=document.getElementById('catalog-status');
  var request=new XMLHttpRequest();
  request.open('GET','/songs/catalog-data.json',true);
  request.onload=function(){
    if(request.status!==200){status.textContent='Поиск временно недоступен. Подборки можно открыть ниже.';return;}
    var songs;
    try{songs=JSON.parse(request.responseText);}catch(e){status.textContent='Не удалось загрузить каталог.';return;}
    function show(){
      var query=key(input.value);
      while(list.firstChild)list.removeChild(list.firstChild);
      list.hidden=!query;
      status.textContent='';
      if(!query)return;
      var matches=songs.map(function(row){return {row:row,score:score(row,query)};})
        .filter(function(item){return item.score>0;}).sort(function(a,b){
          return b.score-a.score||a.row.title.localeCompare(b.row.title,'ru');
        });
      status.textContent=matches.length?'Найдено: '+matches.length+(matches.length>40?' · первые 40':''):'Песни не найдены. Попробуй другое имя или тему.';
      matches.slice(0,40).forEach(function(item){
        var row=item.row,li=document.createElement('li'),link=document.createElement('a');
        var official=row.links.spotify||row.links.youtube||row.links.appleMusic||'';
        if(row.slug&&/^[a-z0-9-]+$/.test(row.slug))link.href='/songs/'+row.slug+'/';
        else if(/^https:\/\/(?:open\.spotify\.com|www\.youtube\.com|music\.apple\.com)\//.test(official))link.href='/songs/track/?url='+encodeURIComponent(official);
        else return;
        link.textContent=row.title;
        li.appendChild(link);
        if(row.artist){var artist=document.createElement('span');artist.textContent=row.artist;li.appendChild(artist);}
        if(row.description&&typeof row.description==='string'){var detail=document.createElement('p');detail.textContent=row.description;li.appendChild(detail);}
        list.appendChild(li);
      });
    }
    form.hidden=false;
    form.onsubmit=function(event){event.preventDefault();show();};
    input.oninput=show;
    var query=/(?:^|[?&])q=([^&]*)/.exec(window.location.search);
    if(query){try{input.value=decodeURIComponent(query[1].replace(/\+/g,' '));show();}catch(ignore){}}
  };
  request.onerror=function(){status.textContent='Поиск временно недоступен. Подборки можно открыть ниже.';};
  request.send();
}());
