/* Native owner-only showcase tab. Tokens and unpublished copy stay in memory. */
(function(){
  'use strict';
  var BASE='https://studio.velardream.com';
  var state=null, current='copy', language='ru', epoch=0, controller=null, busy=false, loading=false;
  var tabs=[['copy','Тексты'],['videos','Ролики и клипы'],['projects','Сайты и приложения'],['visibility','Видимость']];
  var sections={services:'Услуги',work:'Рекламные работы',clips:'Видеоклипы',websites:'Сайты и приложения',songs:'Песни на заказ',about:'О студии'};
  function id(x){return document.getElementById(x);}
  function node(tag,text){var n=document.createElement(tag);if(text!=null)n.textContent=String(text);return n;}
  function add(p,tag,text){var n=node(tag,text);p.appendChild(n);return n;}
  function clear(n){while(n&&n.firstChild)n.removeChild(n.firstChild);}
  function own(x,k){return !!x&&Object.prototype.hasOwnProperty.call(x,k);}
  function status(text,error){var n=id('showcase-status');if(n){n.textContent=text;n.classList.toggle('sc-error',!!error);}}
  function button(parent,title,fn){var b=add(parent,'button',title);b.type='button';b.className='btn-small';b.addEventListener('click',fn);return b;}
  function validState(x){return x&&Array.isArray(x.cases)&&Array.isArray(x.projects)&&x.copy&&x.defaults&&x.copyGroups&&x.visibilityKeys&&x.stages;}
  function auth(force){
    var studio=window.VMM_STUDIO;
    if(!studio||!studio.showcaseToken)return Promise.reject(new Error('Войдите как владелец.'));
    return studio.showcaseToken(force);
  }
  function call(path,body,signal){
    function send(force){
      return auth(force).then(function(token){
        if(!token)throw new Error('Войдите как владелец.');
        var opts={method:body?'POST':'GET',headers:{Authorization:'Bearer '+token,Accept:'application/json'},cache:'no-store',credentials:'omit',mode:'cors',redirect:'error'};
        if(signal)opts.signal=signal;
        if(body)opts.body=body;
        return window.fetch(BASE+'/studio-api/'+path,opts);
      });
    }
    return send(false).then(function(r){return r.status===401?send(true):r;}).then(function(r){
      if(r.status===401||r.status===403)throw new Error('Витрина доступна только владельцу. Проверьте вход в мастерскую.');
      if(r.status===422)throw new Error('Проверьте значения полей, затем попробуйте снова.');
      if(r.status===413)throw new Error('Превышен размер файла или общий лимит изображений.');
      if(!r.ok)throw new Error('Не удалось связаться с витриной. Попробуйте позже.');
      return r.json();
    });
  }
  function isDirty(){var root=id('showcase-content');return !!(root&&root.querySelector('form[data-sc-dirty]'));}
  function canLeave(){
    if(busy){status('Дождитесь окончания сохранения.');return false;}
    return !isDirty()||window.confirm('В витрине остались несохранённые изменения. Выйти без сохранения?');
  }
  function reset(){
    epoch++;state=null;busy=false;loading=false;if(controller)controller.abort();controller=null;
    clear(id('showcase-content'));status('');
  }
  function leave(){
    var p=id('panel-showcase');
    if(!p||p.classList.contains('hidden'))return true;
    if(!canLeave())return false;
    reset();p.classList.add('hidden');return true;
  }
  function field(parent,name,label,value,opts){
    opts=opts||{};var l=add(parent,'label',label);l.className='sc-field';
    var f=add(l,opts.type==='textarea'?'textarea':opts.type==='select'?'select':'input');f.name=name;
    if(f.tagName==='SELECT'){
      (opts.options||[]).forEach(function(pair){var o=add(f,'option',pair[1]);o.value=pair[0];});
    }else if(f.tagName==='TEXTAREA'){f.rows=opts.rows||2;}
    else{f.type=opts.type||'text';if(f.type==='number'){f.min='0';f.max='9999';f.step='1';}if(f.type==='file')f.accept='image/jpeg,image/png,image/webp';}
    if(f.type==='checkbox'){l.className+=' sc-check';l.insertBefore(f,l.firstChild);f.checked=!!value;f.value='yes';}
    else if(f.type!=='file')f.value=value==null?'':String(value);
    if(opts.required)f.required=true;
    if(opts.max)f.maxLength=opts.max;
    return f;
  }
  function hidden(form,name,value){var f=add(form,'input');f.type='hidden';f.name=name;f.value=value;}
  function makeDetails(parent,title){var d=add(parent,'details');d.className='sc-card';add(d,'summary',title);return d;}
  function result(v){if(!v||v.ok!==true)throw new Error('Сохранение не подтверждено.');}
  function editorForm(p,path,title,multipart,refresh){
    var f=add(p,'form');
    f.addEventListener('input',function(){f.setAttribute('data-sc-dirty','yes');});
    f.addEventListener('change',function(){f.setAttribute('data-sc-dirty','yes');});
    f.addEventListener('submit',function(e){
      e.preventDefault();if(busy)return;
      var data=new FormData(f);
      if(multipart){
        var file=data.get('image');if(!file||!file.size||file.size>2*1024*1024){status('Выберите изображение до 2 МБ.',true);return;}
      }else{
        var params=new URLSearchParams();data.forEach(function(value,key){params.append(key,value);});data=params;
      }
      var other=Array.prototype.some.call(id('showcase-content').querySelectorAll('form[data-sc-dirty]'),function(x){return x!==f;});
      if(refresh&&other){status('Сначала сохраните другие изменённые поля, затем повторите это действие.',true);return;}
      var ver=epoch;busy=true;status('Сохраняем…');
      var buttons=f.querySelectorAll('button');for(var i=0;i<buttons.length;i++)buttons[i].disabled=true;
      call(path,data,controller&&controller.signal).then(result).then(function(){
        if(ver!==epoch)return;
        busy=false;f.removeAttribute('data-sc-dirty');
        if(refresh){load('Сохранено.');return;}
        if(path==='showcase/converter-track'){
          var link=data.get('spotify_url').trim();
          state.converterTrack={enabled:data.get('enabled')==='yes',title:data.get('title').trim(),spotifyUrl:link?link.split(/[?#]/)[0].replace(/\/$/,''):''};
          status(state.converterTrack.enabled?'Подсказка включена.':'Подсказка выключена.');return;
        }
        if(path==='showcase/copy'){
          var lang=data.get('lang'), spec=state.copyGroups[data.get('section')], dst=state.copy[lang]||(state.copy[lang]={});
          Object.keys(spec.keys).forEach(function(k){dst[k]=data.get(k).trim();});
        }else if(path==='showcase/visibility'){
          var list=Array.isArray(state.visibilityKeys)?state.visibilityKeys:Object.keys(state.visibilityKeys), rules={};
          list.forEach(function(k){rules[k]=data.get(k)!=='yes';});state.copy.hidden=rules;
        }
        status('Сохранено.');
      }).catch(function(err){if(ver===epoch){busy=false;status(err.message||'Не удалось сохранить.',true);}}).then(function(){for(var i=0;i<buttons.length;i++)buttons[i].disabled=false;});
    });
    f.finish=function(){var save=add(f,'button',title||'Сохранить');save.type='submit';save.className='btn-small sc-action';};
    return f;
  }
  function controls(root){
    var bar=add(root,'div');bar.className='sc-toolbar';bar.setAttribute('role','group');bar.setAttribute('aria-label','Разделы витрины');
    tabs.concat(state.school?[['school','Школа']]:[]).forEach(function(pair){
      var b=button(bar,pair[1],function(){if(current===pair[0]||!canLeave())return;current=pair[0];render();status('');});
      b.setAttribute('aria-pressed',String(current===pair[0]));if(current===pair[0])b.classList.add('sc-selected');
    });
    button(bar,'Обновить',function(){if(canLeave())load();});
  }
  function copyEditor(root){
    var bar=add(root,'div');bar.className='sc-toolbar';
    [['ru','Русский'],['en','English']].forEach(function(pair){
      var b=button(bar,pair[1],function(){if(language===pair[0]||!canLeave())return;language=pair[0];render();status('');});
      b.setAttribute('aria-pressed',String(language===pair[0]));if(language===pair[0])b.classList.add('sc-selected');
    });
    var layers=state.copy[language]||{}, fallback=state.defaults[language]||{};
    Object.keys(state.copyGroups).forEach(function(group){
      var spec=state.copyGroups[group];if(!spec||!spec.keys)return;
      var d=makeDetails(root,spec.label||group),f=editorForm(d,'showcase/copy','Сохранить текст',false,false);
      hidden(f,'section',group);hidden(f,'lang',language);
      Object.keys(spec.keys).forEach(function(k){
        var stored=own(layers,k)?layers[k]:fallback[k];
        field(f,k,spec.keys[k],stored,{type:'textarea',max:1000,required:true,rows:String(stored||'').length>180?4:2});
      });f.finish();
    });
  }
  function visibility(root){
    var box=add(root,'div');box.className='sc-card';
    add(box,'p','Показывать на публичной странице:');
    var f=editorForm(box,'showcase/visibility','Сохранить видимость',false,false);
    var list=Array.isArray(state.visibilityKeys)?state.visibilityKeys:Object.keys(state.visibilityKeys);
    list.forEach(function(k){field(f,k,sections[k]||state.visibilityKeys[k]||k,!(state.copy.hidden||{})[k],{type:'checkbox'});});f.finish();
    if(state.converterTrack)trackSettings(root,state.converterTrack);
  }
  function trackSettings(root,values){
    var box=add(root,'div');box.className='sc-card';
    add(box,'h3','Музыка в аудиоконвертере');
    add(box,'p','Подсказка появляется после нажатия «Конвертировать». Звук сам не запускается: посетитель решает, открывать ли Spotify.');
    var f=editorForm(box,'showcase/converter-track','Сохранить подсказку',false,false);
    var toggle=field(f,'enabled','Показывать один трек Velar Dream',values.enabled===true,{type:'checkbox'});
    var title=field(f,'title','Название трека',values.title,{max:120});
    var url=field(f,'spotify_url','Ссылка на трек Spotify',values.spotifyUrl,{type:'url',max:500});
    url.placeholder='https://open.spotify.com/track/…';
    function required(){title.required=toggle.checked;url.required=toggle.checked;}
    toggle.addEventListener('change',required);required();f.finish();
  }
  function posterUrl(s){
    var path=/^\/project-assets\/[a-z0-9][a-z0-9-]{0,80}\.(?:webp|png|jpg)$/;
    try{var u=new URL(String(s||''),BASE);if(u.origin!==BASE||u.username||u.password||u.search||u.hash)return '';
      return path.test(u.pathname)||/^\/media\/(?:rengas|encanta|bella)\.jpg$/.test(u.pathname)?u.href:'';
    }catch(ignore){return '';}
  }
  function card(root,row,isProject){
    var d=makeDetails(root,String(row.title||'Без названия')+(row.published?' · показано':' · скрыто'));
    var poster=posterUrl(row.poster);
    if(poster&&row.published){var img=add(d,'img');img.className='sc-thumb';img.alt='Текущее изображение';img.referrerPolicy='no-referrer';img.loading='lazy';img.src=poster;}
    var f=editorForm(d,isProject?'project':'case','Сохранить карточку',false,true);
    hidden(f,'id',row.id);
    var props=add(f,'div');props.className='sc-fields';
    field(props,'title','Название (RU)',row.title,{required:true,max:130});
    field(props,'title_en','Название (EN)',row.title_en,{required:isProject,max:130});
    field(props,'notes','Описание (RU)',row.notes,{type:'textarea',required:isProject,max:600});
    field(props,'notes_en','Описание (EN)',row.notes_en,{type:'textarea',required:isProject,max:600});
    field(props,'sort','Позиция (меньше — выше)',row.sort,{type:'number',required:true});
    if(isProject){
      var choices=Object.keys(state.stages).map(function(k){var name=state.stages[k];return [k,Array.isArray(name)?name[0]:name];});
      var stage=field(props,'stage','Статус проекта',row.stage,{type:'select',options:choices});
      if(row.id==='pult'||row.id==='pypitr')add(props,'p','Для этого закрытого приложения публичная ссылка недоступна.');
      else{
        var url=field(props,'url','Публичная ссылка (HTTPS, только действующий сайт)',row.url,{type:'url',max:500});
        function stageChanged(){url.disabled=stage.value!=='public';if(url.disabled)url.value='';}
        stage.addEventListener('change',stageChanged);stageChanged();
      }
    }else field(props,'url','Ссылка на видео (HTTPS)',row.url,{type:'url',max:500});
    field(f,'poster',isProject?'Скриншот (/project-assets/…)':'Обложка (HTTPS или /project-assets/…)',row.poster,{max:isProject?100:500});
    field(f,'published','Показывать на сайте',!!row.published,{type:'checkbox'});f.finish();
    if(state.imageUploads===true){
      var up=editorForm(d,'showcase/image',isProject?'Загрузить скриншот':'Загрузить обложку',true,true);
      hidden(up,'id',row.id);hidden(up,'target',isProject?'project':'case');
      field(up,'image','JPG, PNG или WebP до 2 МБ',null,{type:'file',required:true});up.finish();
    }
  }
  function projects(root){
    if(state.projectCreate===true){
      var box=makeDetails(root,'Добавить сайт или приложение');
      add(box,'p','Новая карточка всегда скрыта. Ссылку, статус и публикацию можно настроить отдельно после сохранения.');
      if(state.projects.length>=100){add(box,'p','Достигнут лимит в 100 проектов.');}
      else {
        var f=editorForm(box,'project/new','Создать скрытый проект',false,true);
        var props=add(f,'div');props.className='sc-fields';
        field(props,'title','Название (RU)','',{required:true,max:130});
        field(props,'title_en','Название (EN)','',{required:true,max:130});
        field(props,'notes','Описание (RU)','',{type:'textarea',required:true,max:600});
        field(props,'notes_en','Описание (EN)','',{type:'textarea',required:true,max:600});
        f.finish();
      }
    }
    state.projects.forEach(function(row){card(root,row,true);});
  }

  function videos(root){
    var box=makeDetails(root,'Добавить ролик или клип'), f=editorForm(box,'new','Добавить',false,true);
    field(f,'kind','Тип','ad',{type:'select',options:[['ad','Рекламный ролик'],['clip','Видеоклип']]});f.finish();
    [['ad','Рекламные работы'],['clip','Видеоклипы']].forEach(function(g){
      var h=add(root,'h3',g[1]);h.className='sc-title';
      state.cases.filter(function(row){return row.kind===g[0];}).forEach(function(row){card(root,row,false);});
    });
  }
  function school(root){
    var box=makeDetails(root,'Velar Dream School');box.open=true;
    var copy=state.school, f=editorForm(box,'showcase/school','Сохранить школу',false,true);
    var blob=add(f,'input');blob.type='hidden';blob.name='school_json';
    var enabled=field(f,'schoolEnabled','Показывать школу на сайте',copy.enabled,{type:'checkbox'});
    var fields={}, specs=[['title','Название школы',90],['headline','Заголовок',100],['intro','Вступление',400],['teacher','Имя преподавателя',100],['bio','О преподавателе',800],['section','Заголовок списка направлений',70],['cta','Подпись кнопки заявки',60]];
    specs.forEach(function(s){fields[s[0]]=field(f,'',s[1],copy[s[0]],{required:true,max:s[2],type:s[2]>=400?'textarea':'text'});});
    var list=add(f,'div');list.className='sc-card';
    add(list,'h3','Направления');
    var rows=add(list,'div');
    function dirty(){f.setAttribute('data-sc-dirty','yes');}
    function lesson(title,text){
      var row=add(rows,'fieldset');row.className='sc-card';add(row,'legend','Направление');
      var name=field(row,'','Название',title,{required:true,max:85});name.setAttribute('data-school-title','');
      var description=field(row,'','Описание',text,{type:'textarea',required:true,max:400});description.setAttribute('data-school-text','');
      button(row,'Выше',function(){if(row.previousElementSibling){rows.insertBefore(row,row.previousElementSibling);dirty();}});
      button(row,'Ниже',function(){if(row.nextElementSibling){rows.insertBefore(row.nextElementSibling,row);dirty();}});
      button(row,'Удалить',function(){if(rows.children.length<=1){status('Оставь хотя бы одно направление.',true);return;}row.remove();dirty();});
    }
    copy.lessons.forEach(function(x){lesson(x.title,x.text);});
    button(list,'Добавить направление',function(){if(rows.children.length>=12){status('Максимум 12 направлений.',true);return;}lesson('','');dirty();rows.lastElementChild.querySelector('input').focus();});
    f.addEventListener('submit',function(){
      var doc={enabled:enabled.checked};
      specs.forEach(function(s){doc[s[0]]=fields[s[0]].value;});
      doc.lessons=Array.prototype.map.call(rows.children,function(row){return {title:row.querySelector('[data-school-title]').value,text:row.querySelector('[data-school-text]').value};});
      blob.value=JSON.stringify(doc);
    },true);
    f.finish();
    var link=add(box,'a','Открыть страницу школы');link.href=BASE+'/school/';link.target='_blank';link.rel='noopener';
  }
  function render(){
    var root=id('showcase-content');clear(root);if(!state||!root)return;
    controls(root);
    var intro=add(root,'p','Изменения витрины сохраняются на сайте после нажатия «Сохранить».');intro.className='sync-note';
    if(current==='copy')copyEditor(root);
    else if(current==='visibility')visibility(root);
    else if(current==='videos')videos(root);
    else if(current==='school'&&state.school)school(root);
    else projects(root);
  }
  function load(note){
    if(loading||busy)return;
    var ver=++epoch;loading=true;state=null;clear(id('showcase-content'));
    if(controller)controller.abort();
    controller=typeof AbortController==='function'?new AbortController():null;
    status('Загружаем витрину…');
    call('state',null,controller&&controller.signal).then(function(x){
      if(ver!==epoch)return;
      if(!validState(x))throw new Error('Ответ витрины не распознан.');
      state=x;loading=false;render();status(note||'');
    }).catch(function(err){
      if(ver!==epoch)return;
      loading=false;status(err.message||'Не удалось загрузить витрину.',true);
      var root=id('showcase-content');
      if(!state&&root){clear(root);button(root,'Повторить',function(){load();});}
    });
  }
  window.VMM_SHOWCASE={open:function(){if(!state)load();},leave:leave,reset:reset,isDirty:isDirty,canLeave:canLeave};
}());
