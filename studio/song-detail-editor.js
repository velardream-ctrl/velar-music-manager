/* Approved song detail store — owner-only Studio flows.
   No automatic publishing, no collection of private lyrics outside Studio. */
(function(){
 'use strict';
 var D=window.VELAR_SONG_DETAIL_STORE,API=window.VMM_LANDING_SCHEMA;
 function refs(db){return {manifest:db.collection('vmm_song_details_manifest').doc('current'),live:db.collection('vmm_public_pages').doc('landing'),landingDraft:db.collection('vmm_public_drafts').doc('landing'),
   draft:function(id){return db.collection('vmm_song_detail_drafts').doc(id);},pub:function(id){return db.collection('vmm_song_details').doc(id);},
   backup:function(rev){return db.collection('vmm_song_detail_migration_backups').doc('landing-'+rev);}};}
 function stamped(record,stamp){var r=Object.assign({},record);r.updatedAt=stamp();return r;}
 // Firestore separately limits access calls and evaluated expressions across each transaction.
 // Keep small groups even when server-side rule caching is unavailable. Never retry a denial.
 var DETAIL_GROUP_SIZE=2;
 function chunks(items,size,work){var p=Promise.resolve();for(var i=0;i<items.length;i+=size)(function(rows,offset){p=p.then(function(){return work(rows).catch(function(e){
   var ids=rows.map(function(x){return x.id||(x.row&&x.row.id)||'unknown';}).join(', ');
   throw Error('Группа '+(offset+1)+'–'+(offset+rows.length)+' ('+ids+'): '+(e&&e.message||e));
 });});}(items.slice(i,i+size),i));return p;}
 function data(s){return s&&s.exists?s.data():null;}
 function readRows(db){return Promise.all(['vmm_song_detail_drafts','vmm_song_details'].map(function(name){
   return db.collection(name).limit(1201).get({source:'server'}).then(function(s){if(s.size>1200)throw Error('Слишком много отдельных песен.');var out={};s.forEach(function(doc){out[doc.id]=doc.data();});return out;});
 }));}
 function readPublicRows(db){return db.collection('vmm_song_details').limit(1201).get({source:'server'}).then(function(s){
   if(s.size>1200)throw Error('Слишком много отдельных песен.');var out={};s.forEach(function(doc){out[doc.id]=doc.data();});return out;
 });}
 function scopedPreview(db,date){
   var r=refs(db);
   return Promise.all([r.live.get({source:'server'}),r.manifest.get({source:'server'}),r.landingDraft.get({source:'server'}),readPublicRows(db)]).then(function(s){
     var live=data(s[0]),manifest=data(s[1]),draft=data(s[2]);
     if(!live||live.status!=='published'||live.schemaVersion!==1||!manifest||manifest.landingRevision!==live.revision)
       throw Error('Публичная версия и манифест не совпадают.');
     var expected=D.manifest(live.content,live.revision,API);
     if(D.stable(expected.urls)!==D.stable(manifest.urls))throw Error('Изменился перечень публичных песен.');
     var next=D.scopedPublic(live.content,s[3],API,date);
     return r.backup(live.revision).get({source:'server'}).then(function(b){
       var backup=data(b),legacy=live.content.hero.songStories;
       if(next.removed&&(!backup||backup.landingRevision!==live.revision||D.stable(backup.published)!==D.stable(legacy)))
         throw Error('Нет точного закрытого резерва текущей публичной структуры.');
       return {revision:live.revision,live:live.content,manifest:manifest.urls,draft:draft,
         next:next,date:date};
     });
   });
 }
 function scopedPublish(db,review,account,stamp){
   // Refresh the public documents and draft separately: fail on any drift
   // before committing the public-only update. The existing draft is read
   // for equality proof only; it is never passed to tx.set.
   return scopedPreview(db,review.date).then(function(fresh){
     if(fresh.revision!==review.revision||D.stable(fresh.live)!==D.stable(review.live)||
         D.stable(fresh.manifest)!==D.stable(review.manifest)||
         D.stable(fresh.next.content)!==D.stable(review.next.content)||
         D.stable(fresh.draft)!==D.stable(review.draft))
       throw Error('Данные изменились после проверки. Повторите проверку, ничего не опубликовано.');
     var r=refs(db);
     return db.runTransaction(function(tx){
       return Promise.all([tx.get(r.live),tx.get(r.manifest),tx.get(r.landingDraft)]).then(function(s){
         var live=data(s[0]),manifest=data(s[1]),draft=data(s[2]);
         if(!live||!manifest||live.revision!==fresh.revision||manifest.landingRevision!==fresh.revision||
             D.stable(live.content)!==D.stable(fresh.live)||D.stable(manifest.urls)!==D.stable(fresh.manifest)||
             D.stable(draft)!==D.stable(fresh.draft))throw Error('Публичная версия или черновик изменились в другом окне.');
         var revision=live.revision+1;
         tx.set(r.live,{schemaVersion:1,status:'published',revision:revision,content:fresh.next.content,updatedBy:account,updatedAt:stamp()});
         tx.set(r.manifest,{schemaVersion:1,landingRevision:revision,urls:manifest.urls,updatedAt:stamp()});
         return revision;
       });
     }).then(function(revision){return Promise.all([r.live.get({source:'server'}),r.manifest.get({source:'server'}),r.landingDraft.get({source:'server'})]).then(function(s){
       var live=data(s[0]),manifest=data(s[1]),draft=data(s[2]);
       if(!live||!manifest||live.revision!==revision||manifest.landingRevision!==revision||
          D.stable(live.content)!==D.stable(fresh.next.content)||D.stable(manifest.urls)!==D.stable(fresh.manifest))
          throw Error('Публикация могла завершиться, но проверка версии не совпала. Не повторяйте без сверки.');
       if(D.stable(draft)!==D.stable(fresh.draft))throw Error('Публичная версия обновлена, но черновик изменился в другом окне. Не повторяйте.');
       return {revision:revision,stories:fresh.next.stories,texts:fresh.next.texts,total:fresh.next.total,removed:fresh.next.removed};
     });});
   });
 }
 function migrate(db,live,draft,stamp){
   var r=refs(db),plan=D.legacyPlan(live,draft,API),conflicts=[];
   // A private rollback snapshot, exact source revision; no full private catalog.
   return db.runTransaction(function(tx){return Promise.all([tx.get(r.live),tx.get(r.backup(live.revision))]).then(function(s){
     var current=data(s[0]);if(!current||current.revision!==live.revision)throw Error('Публичная версия изменилась. Подготовь перенос заново.');
     if(!s[1].exists)tx.set(r.backup(live.revision),{schemaVersion:1,landingRevision:live.revision,
       published:live.content.hero.songStories,draft:draft.hero.songStories,createdAt:stamp()});
     tx.set(r.manifest,stamped(plan.manifest,stamp));
   });}).then(function(){
     // Public docs are copies ONLY of already published legacy descriptions/text.
     // Existing independent documents aren't overwritten; each batch is idempotent.
     var work=plan.publicRecords.map(function(x){return {id:x.id,data:x.data,ref:r.pub(x.id)};})
       .concat(plan.draftRecords.map(function(x){return {id:x.id,data:x.data,ref:r.draft(x.id)};}));
     return chunks(work,DETAIL_GROUP_SIZE,function(batch){return db.runTransaction(function(tx){
       return Promise.all(batch.map(function(item){return tx.get(item.ref);})).then(function(s){
         batch.forEach(function(item,i){var old=data(s[i]);if(old){if(!D.same(old,item.data))conflicts.push(item.id);return;}
           tx.set(item.ref,stamped(item.data,stamp));});
       });
     });});
   }).then(function(){return readRows(db);}).then(function(stored){
     return {drafts:stored[0],published:stored[1],conflicts:conflicts.concat(plan.conflicts.map(function(x){return x.title;})),unmatched:plan.unmatched};
   });
 }
 function stage(db,items,field,overwrite,stamp){
   var r=refs(db);return chunks(items,DETAIL_GROUP_SIZE,function(batch){return db.runTransaction(function(tx){
     var draftRefs=batch.map(function(x){return r.draft(x.row.id);});
     return Promise.all(draftRefs.map(function(ref){return tx.get(ref);}).concat(batch.map(function(x){return tx.get(r.pub(x.row.id));}))).then(function(s){
       batch.forEach(function(x,i){
         var old=data(s[i]),pub=data(s[batch.length+i]);
         if(!old&&pub){old=Object.assign({},pub,{revision:0});}
         var next=D.mergeCandidate(x.row,old,x.proposal,field,overwrite);
         if(!s[i].exists||!D.same(data(s[i]),next))tx.set(draftRefs[i],stamped(next,stamp));
       });
     });
   });});
 }
 function publishField(db,items,field,stamp){
   var r=refs(db);return chunks(items,DETAIL_GROUP_SIZE,function(batch){return db.runTransaction(function(tx){
     return Promise.all([tx.get(r.manifest),tx.get(r.live)].concat(batch.map(function(x){return tx.get(r.draft(x.row.id));}),batch.map(function(x){return tx.get(r.pub(x.row.id));}))).then(function(s){
       var manifest=data(s[0]),live=data(s[1]);if(!manifest||!live||manifest.landingRevision!==live.revision)throw Error('Манифест не соответствует опубликованной версии.');
       batch.forEach(function(x,i){
         if(manifest.urls[x.row.id]!==x.row.canonicalUrl)throw Error('Песня больше не опубликована: '+x.row.title);
         var draft=data(s[2+i]);if(!draft)throw Error('Сначала сохрани отдельный черновик: '+x.row.title);
         // The user approved this exact visible candidate, not an unseen revision.
         if(field==='story'&&(draft.description!==String(x.proposal.description||'').trim()||draft.keywords!==String(x.proposal.keywords||'').trim())||field==='text'&&draft.text!==String(x.proposal.text||'').trim())
           throw Error('Черновик изменён, сначала проверь содержимое: '+x.row.title);
         var old=data(s[2+batch.length+i]),next=D.publishField(x.row,old,draft,field);
         if(!old||!D.same(old,next))tx.set(r.pub(x.row.id),stamped(next,stamp));
       });
     });
   });});
 }
 function activeManifest(db,flags){
   return refs(db).manifest.get({source:'server'}).then(function(s){return data(s);}).catch(function(e){
     if(Object.keys(flags||{}).length)throw e; // fail closed after migration.
     if(e&&e.code==='permission-denied')return null;throw e;
   });
 }
 // Called inside the existing landing publication transaction. No hundreds of
 // reads on a normal public homepage update: compare known manifest, create
 // only missing identities. Recheck the manifest in that same transaction.
 function prepareLanding(tx,db,previous,liveData,revision,stamp){
   if(!previous)return Promise.resolve();
   var r=refs(db),next=D.manifest(liveData,revision,API),rows=D.list(liveData,API).rows;
   return tx.get(r.manifest).then(function(s){
     var current=data(s);if(!current||current.landingRevision!==previous.landingRevision||Object.keys(current.urls||{}).length!==Object.keys(previous.urls||{}).length||Object.keys(current.urls||{}).some(function(k){return current.urls[k]!==previous.urls[k];}))
       throw Error('Манифест песен изменён в другом окне.');
     var add=rows.filter(function(row){return current.urls[row.id]!==row.canonicalUrl;});
     if(add.length>60)throw Error('Слишком много новых песен. Сначала подготовь отдельный перенос.');
     return Promise.all(add.map(function(row){return tx.get(r.pub(row.id));})).then(function(snap){
       add.forEach(function(row,i){var old=data(snap[i]);if(old&&old.canonicalUrl===row.canonicalUrl)return;
         var nextRow=D.record(row,old||{},'published',(old&&old.revision||0)+1);
         tx.set(r.pub(row.id),stamped(nextRow,stamp));
       });
       tx.set(r.manifest,stamped(next,stamp));
     });
   });
 }
 function mount(box,ctx){
   if(!D||!API)return;
   var section=document.createElement('section');section.className='landing-display-group';box.appendChild(section);
   function el(tag,text){var n=document.createElement(tag);if(text)n.textContent=text;return n;}
   function button(text,fn){var b=el('button',text);b.type='button';b.onclick=fn;section.appendChild(b);return b;}
   var note=el('p','Отдельные документы песен: истории и полные тексты не занимают место главной страницы. Только опубликованные песни; запись и публикация раздельны.');section.appendChild(note);
   var status=el('p','Сначала проверьте перенос.');status.className='sync-note';section.appendChild(status);
   var list=el('div'),prepared=null,scoped=null,chosen=[],field='',working=false,saved=false;section.appendChild(list);
   function run(start,fn){if(working)return;working=true;status.textContent=start;
     Promise.resolve().then(ctx.authorize).then(fn).catch(function(e){status.textContent='Операция остановлена: '+e.message;}).then(function(){working=false;});}
   function currentPublic(db){return refs(db).live.get({source:'server'}).then(function(s){var live=data(s);if(!live||live.status!=='published')throw Error('Нет опубликованной главной.');return live;});}
   function renderSelection(items,f){
     while(list.firstChild)list.removeChild(list.firstChild);field=f;saved=false;chosen=[];
     var all=el('button','Отметить все');all.type='button';all.onclick=function(){chosen.forEach(function(x){x.check.checked=true;});};list.appendChild(all);
     items.forEach(function(x){var wrap=el('label');wrap.className='landing-field';var check=el('input');check.type='checkbox';check.checked=false;
       wrap.appendChild(check);wrap.appendChild(el('strong',x.row.title+' · '+x.row.artist));wrap.appendChild(el('p',f==='story'?x.proposal.description:x.proposal.text));list.appendChild(wrap);chosen.push({row:x.row,proposal:x.proposal,check:check});});
     status.textContent='Готово к проверке: '+items.length+'. Отметьте только то, что хотите использовать.';
   }
   function selected(){return chosen.filter(function(x){return x.check.checked;});}
   var title=el('h3','Отдельные истории и тексты — новая схема');section.insertBefore(title,note);
   button('Проверить, что можно перенести без потерь',function(){run('Сверяем актуальные данные…',function(a){
     return currentPublic(a.db).then(function(live){var original=ctx.getData(),p=D.legacyPlan(live,original,API);prepared={live:live,draft:original,plan:p};
       status.textContent='Публичных песен: '+p.publicRecords.length+' · отдельных историй: '+p.publicRecords.filter(function(x){return x.data.description;}).length+
       ' · текстов: '+p.publicRecords.filter(function(x){return x.data.text;}).length+' · неоднозначные: '+p.conflicts.length+' · лишние привязки сохранены: '+p.unmatched.length+'. Ничего не изменено.';});
   });});
   button('Перенести уже опубликованные данные и сохранить закрытые черновики',function(){
     if(!prepared){status.textContent='Сначала проверьте перенос.';return;}
     if(!window.confirm('Скопировать только уже опубликованные данные в отдельные публичные документы? Частные черновики останутся закрыты, старые записи не удаляются.'))return;
     run('Копируем и проверяем отдельные документы…',function(a){return migrate(a.db,prepared.live,prepared.draft,ctx.timestamp).then(function(r){prepared.verified=r;
       rollbackRevision.value=String(prepared.live.revision);status.textContent='Резерв версии '+prepared.live.revision+'. Проверено: '+Object.keys(r.published).length+' публичных записей, '+Object.keys(r.drafts).length+' закрытых черновиков. Конфликты не перезаписаны: '+r.conflicts.length+'.';});});
   });
   button('Освободить место главной страницы (только черновик)',function(){
     if(!prepared||!prepared.verified){status.textContent='Сначала выполните проверенный перенос.';return;}
     if(!window.confirm('Убрать из черновика главной только точно проверенные перенесённые описания и тексты? Резерв и отдельные документы останутся.'))return;
     var r=D.compactVerified(ctx.getData(),prepared.verified.drafts,prepared.verified.published,API);
     ctx.applyCompact(r.content);status.textContent='Из тяжёлого черновика убрано '+r.removed+' точно перенесённых полей. Теперь сохрани черновик и отдельно опубликуй.';
   });
   button('Проверить уплотнение только публичной страницы (черновик не трогаем)',function(){
     run('Проверяем публичную страницу и отдельные документы…',function(a){
       return scopedPreview(a.db,new Date().toISOString().slice(0,10)).then(function(s){scoped=s;
         status.textContent='Публичная версия '+s.revision+': '+s.next.stories+' историй, '+s.next.texts+' текстов, '+s.next.total+
           ' песен. Будет удалено только '+s.next.removed+' точно совпавших прежних полей. Остальные разделы и закрытый черновик без изменений. Ничего не опубликовано.';
       });
     });
   });
   button('Опубликовать только проверенные истории и отметки (без черновика)',function(){
     if(!scoped){status.textContent='Сначала проверьте уплотнение публичной страницы.';return;}
     if(!window.confirm('Обновить только истории, их отметки и счётчик на открытой главной? Существующий черновик и другие разделы останутся без изменений.'))return;
     run('Обновляем только публичные истории…',function(a){return scopedPublish(a.db,scoped,a.user.uid,ctx.timestamp).then(function(r){
       scoped=null;status.textContent='Проверена новая публичная версия '+r.revision+': '+r.stories+' историй, '+r.texts+' текстов из '+r.total+
         ' песен. Старый черновик и другие разделы сохранены. Обновите редактор перед дальнейшими изменениями.';
     });});
   });
   var rollbackRevision=el('input');rollbackRevision.type='number';rollbackRevision.min='1';rollbackRevision.placeholder='Версия резерва главной';section.appendChild(rollbackRevision);
   button('Восстановить старую структуру из резерва (только черновик)',function(){
     var revision=Number(rollbackRevision.value)||(prepared&&prepared.live.revision);if(!Number.isInteger(revision)||revision<1){status.textContent='Укажите версию резервной копии.';return;}
     if(!window.confirm('Восстановить прежние поля историй и текстов в черновике главной? Отдельные документы и прочие разделы не удаляются.'))return;
     run('Проверяем резервную копию…',function(a){return refs(a.db).backup(revision).get({source:'server'}).then(function(s){
       var backup=data(s);ctx.applyCompact(D.rollbackLegacy(ctx.getData(),backup,API));
       status.textContent='Восстановлено в черновике, не опубликовано.';
     });});
   });
   var single=el('select');single.setAttribute('aria-label','Выберите отдельную песню');
   var first=el('option','Выберите песню');first.value='';single.appendChild(first);section.appendChild(single);
   var oneRows=[],loadedOne='',oneStory=el('textarea'),oneKeywords=el('input'),oneText=el('textarea');
   oneStory.placeholder='Краткое описание';oneStory.maxLength=420;oneStory.rows=3;
   oneKeywords.placeholder='Поисковые слова';oneKeywords.maxLength=250;
   oneText.placeholder='Полный текст';oneText.maxLength=12000;oneText.rows=8;
   [oneStory,oneKeywords,oneText].forEach(function(n){section.appendChild(n);});
   button('Загрузить список опубликованных песен для отдельного редактирования',function(){
     run('Загружаем список опубликованных песен…',function(a){return currentPublic(a.db).then(function(live){
       oneRows=D.list(live.content,API).rows;while(single.firstChild)single.removeChild(single.firstChild);
       var o=el('option','Выберите песню');o.value='';single.appendChild(o);
       oneRows.forEach(function(row){var o=el('option',row.title+' · '+row.artist);o.value=row.id;single.appendChild(o);});
       status.textContent='Выберите одну песню.';
     });});
   });
   single.onchange=function(){loadedOne='';oneStory.value=oneKeywords.value=oneText.value='';var row=oneRows.filter(function(x){return x.id===single.value;})[0];if(!row)return;
     run('Читаем только выбранную песню…',function(a){var r=refs(a.db);return Promise.all([r.draft(row.id).get({source:'server'}),r.pub(row.id).get({source:'server'})]).then(function(s){
       if(single.value!==row.id)return;loadedOne=row.id;var d=data(s[0])||data(s[1])||{};oneStory.value=d.description||'';oneKeywords.value=d.keywords||'';oneText.value=d.text||'';status.textContent='Песня загружена; изменения пока не опубликованы.';
     });});
   };
   function saveOne(f){
     var row=oneRows.filter(function(x){return x.id===single.value;})[0];if(!row||row.id!==loadedOne){status.textContent='Сначала полностью загрузите выбранную песню.';return;}
     var proposal=f==='story'?{description:oneStory.value.trim(),keywords:oneKeywords.value.trim()}:{text:oneText.value.trim()};
     run('Сохраняем поле отдельной песни в закрытый черновик…',function(a){return stage(a.db,[{row:row,proposal:proposal}],f,true,ctx.timestamp).then(function(){
       renderSelection([{row:row,proposal:proposal}],f);chosen[0].check.checked=true;saved=true;status.textContent='Черновик сохранён. Проверьте и отдельно опубликуйте выбранное поле.';
     });});
   }
   button('Сохранить отредактированную историю только в черновик',function(){saveOne('story');});
   button('Сохранить отредактированный текст только в черновик',function(){saveOne('text');});
   var input=el('textarea');input.placeholder='Готовый JSON velar-story-results-v1';input.rows=4;input.setAttribute('aria-label','Импорт готовых описаний');section.appendChild(input);
   button('Проверить готовые описания без изменения сайта',function(){run('Сопоставляем описания…',function(a){
     var raw=JSON.parse(input.value);if(!raw||raw.format!=='velar-story-results-v1'||!Array.isArray(raw.items)||raw.items.length>400)throw Error('Неверный формат JSON.');
     return currentPublic(a.db).then(function(live){var l=D.list(live.content,API),seen={};var items=[];
       raw.items.forEach(function(x){var row=D.exact(l,x.url,API);if(!row||row.title!==x.title||seen[row.id]||typeof x.description!=='string'||!x.description.trim()||x.description.length>420)return;
         seen[row.id]=true;items.push({row:row,proposal:{description:x.description.trim(),keywords:String(x.keywords||'').trim().slice(0,250)}});});
       renderSelection(items,'story');
     });
   });});
   button('Подготовить тексты только опубликованных песен',function(){run('Сопоставляем выбранные песни и авторские тексты…',function(a){
     return Promise.all([currentPublic(a.db),ctx.readStoryTexts()]).then(function(s){
       if(!s[1])throw Error('Сессия изменилась.');var l=D.list(s[0].content,API),seen={},items=[];
       s[1].items.forEach(function(x){
         var row=D.exact(l,x.url,API);if(!row||row.title!==x.title||seen[row.id])return;
         var versions=x.versions.map(function(v){return ctx.cleanStoryText(v.text);}).filter(Boolean),text=versions[0];
         if(!text||text.length>12000||versions.some(function(v){return v!==text;}))return;
         seen[row.id]=true;items.push({row:row,proposal:{text:text}});
       });renderSelection(items,'text');
     });
   });});
   button('Сохранить отмеченные только в отдельных закрытых черновиках',function(){
     var items=selected();if(!items.length){status.textContent='Отметьте записи для сохранения.';return;}
     run('Сохраняем закрытые черновики…',function(a){return stage(a.db,items,field,false,ctx.timestamp).then(function(){saved=true;status.textContent='Черновики сохранены: '+items.length+'. Сайт ещё не изменился. Уже заполненные поля защищены от перезаписи.';});});
   });
   button('Опубликовать отмеченные отдельные поля',function(){
     var items=selected();if(!saved||!items.length){status.textContent='Сначала сохрани отмеченные записи в черновик.';return;}
     if(!window.confirm('Открыть всем посетителям выбранные '+(field==='story'?'описания':'полные тексты')+' ('+items.length+')?'))return;
     run('Публикуем только отмеченные поля…',function(a){return publishField(a.db,items,field,ctx.timestamp).then(function(){status.textContent='Опубликовано: '+items.length+'. Другие поля и частные записи не изменены.';});});
   });
   button('Обновить отметки и счётчик отдельных историй в черновике главной',function(){run('Считываем только данные опубликованных отдельных страниц…',function(a){
     return Promise.all([currentPublic(a.db),readRows(a.db)]).then(function(s){var rows=D.list(s[0].content,API).rows,flags={};rows.forEach(function(row){var pub=s[1][1][row.id];if(pub&&pub.canonicalUrl===row.canonicalUrl&&(pub.description||pub.text))flags[row.id]=(pub.description?1:0)+(pub.text?2:0);});ctx.flags(flags);
       status.textContent='Отметок обновлено: '+Object.keys(flags).length+'. Сохрани и опубликуй черновик главной при необходимости.';});
   });});
 }
 window.VELAR_SONG_DETAIL_EDITOR={mount:mount,migrate:migrate,stage:stage,publishField:publishField,activeManifest:activeManifest,prepareLanding:prepareLanding,scopedPreview:scopedPreview,scopedPublish:scopedPublish};
}());
